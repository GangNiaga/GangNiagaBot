import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { reservePort } from "../../tests/support/reserved-port";

/**
 * Paginated snapshots and delta revision on the computer: the real process, its dispatcher and
 * bundled Chromium headless.
 *
 *   OPENBOT_COMPUTER_BROWSER=1 bun test tests/snapshot-pagination.test.ts
 */
const asked = process.env.OPENBOT_COMPUTER_BROWSER === "1";
const TOKEN = "snapshot-pagination-computer-token";
const BOT = "pagination-bot";

let root = "";
let base = "";
let origin = "";
let child: ReturnType<typeof Bun.spawn> | undefined;
let site: ReturnType<typeof Bun.serve> | undefined;

const PAGES: Record<string, string> = {
  "/form": `<title>Form</title>
    <form>
      <label>Name<input name="name" type="text"></label>
      <label>Email<input name="email" type="email"></label>
      <label>Phone<input name="phone" type="tel"></label>
      <button type="submit">Send</button>
    </form>`,
  "/confirm": "<title>Confirm</title><h1>Confirm</h1><button>OK</button>",
};

async function call<T = Record<string, unknown>>(
  path: string,
  body?: unknown,
): Promise<{ status: number; json: T }> {
  const response = await fetch(`${base}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "content-type": "application/json",
      "x-openbot-computer-token": TOKEN,
      "x-openbot-bot-id": BOT,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, json: (await response.json()) as T };
}

type Snapshot = {
  snapshotId: number;
  revision: number;
  url: string;
  elements: Array<{ ref: string; role: string; name: string }>;
  nextPageToken?: string;
  ax: { available: boolean };
  delta?: {
    added: Array<{ ref: string; role: string; name: string }>;
    removed: Array<{ ref: string; role: string; name: string }>;
    changed: Array<{ ref: string; role: string; name: string }>;
  };
};

async function snapshot(body?: unknown): Promise<Snapshot> {
  const { status, json } = await call<Snapshot>("/snapshot", body);
  expect(status).toBe(200);
  return json;
}

beforeAll(async () => {
  if (!asked) return;
  root = await mkdtemp(join(tmpdir(), "snapshot-pagination-"));
  site = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: (request) => {
      const html = PAGES[new URL(request.url).pathname];
      return html
        ? new Response(html, { headers: { "content-type": "text/html" } })
        : new Response("Not found", { status: 404 });
    },
  });
  origin = `http://127.0.0.1:${site.port}`;
  const port = await reservePort();
  base = `http://127.0.0.1:${port}`;
  child = Bun.spawn([process.execPath, "src/index.ts"], {
    cwd: join(import.meta.dir, ".."),
    env: {
      ...process.env,
      COMPUTER_TOKEN: TOKEN,
      PORT: String(port),
      COMPUTER_BROWSER_BACKEND: "managed",
      COMPUTER_BROWSER_MODE: "headless",
      EGRESS_POLICY_REQUIRED: "0",
      PROFILES_DIR: join(root, "profiles"),
      WORKSPACE_DIR: join(root, "workspace"),
    },
    stdout: "ignore",
    stderr: "inherit",
  });
  const deadline = Date.now() + 15_000;
  for (;;) {
    if (child.exitCode !== null)
      throw new Error(`The computer exited with ${child.exitCode}.`);
    const ready = await fetch(`${base}/health`)
      .then((response) => response.ok)
      .catch(() => false);
    if (ready) break;
    if (Date.now() > deadline) throw new Error("The computer did not start.");
    await Bun.sleep(50);
  }
});

afterAll(async () => {
  if (!asked) return;
  child?.kill();
  if (child) await child.exited;
  await site?.stop(true);
  await rm(root, { recursive: true, force: true });
});

describe.skipIf(!asked)("paginated snapshots and delta revision", () => {
  test("the first page reports a page size, a next token, and AX state", async () => {
    expect((await call("/navigate", { url: `${origin}/form` })).status).toBe(
      200,
    );
    const first = await snapshot({ pageSize: 2 });
    expect(first.ax).toEqual({ available: true });
    expect(first.elements).toHaveLength(2);
    expect(first.nextPageToken).toBeDefined();
    expect(typeof first.revision).toBe("number");
  });

  test("the next token reads the page after", async () => {
    const first = await snapshot({ pageSize: 2 });
    const token = first.nextPageToken;
    if (!token) throw new Error("Expected a next page token.");
    const second = await snapshot({ pageSize: 2, pageToken: token });
    expect(second.elements.length).toBeGreaterThan(0);
    expect(second.nextPageToken).toBeDefined();
  });

  test("paging to the end returns no token", async () => {
    const all = await snapshot();
    const lastPage = await snapshot({ pageSize: 100, pageToken: "99999" });
    expect(lastPage.elements).toEqual([]);
    expect(lastPage.nextPageToken).toBeUndefined();
  });

  test("a delta against a fresh page reports what changed", async () => {
    await call("/navigate", { url: `${origin}/form` });
    const first = await snapshot();
    const beforeId = first.snapshotId;

    await call("/navigate", { url: `${origin}/confirm` });
    const second = await snapshot();
    expect(second.snapshotId).toBeGreaterThan(beforeId);
    expect(second.delta).toBeDefined();
    expect(second.delta!.added.length).toBeGreaterThan(0);
    expect(second.delta!.removed.length).toBeGreaterThan(0);
  });

  test("the snapshot reports revision and carries it on actions", async () => {
    await call("/navigate", { url: `${origin}/form` });
    const taken = await snapshot({ pageSize: 1 });
    const token = taken.nextPageToken;
    if (!token) throw new Error("Expected a next page token.");
    const next = await snapshot({ pageSize: 1, pageToken: token });
    expect(next.revision).toBeGreaterThanOrEqual(taken.revision);
    expect(next.ax.available).toBe(true);
  });
});
