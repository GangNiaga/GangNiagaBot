import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { Browser, Page } from "playwright";
import {
  describeTarget,
  LocatorNotFoundError,
  locate,
  observePage,
  snapshotElements,
} from "../src/semantic-locator";

/**
 * The pure half runs everywhere: a descriptor names what to look for, and `describeTarget` turns it
 * into the sentence an error or an audit row would read.
 *
 * The browser half is asked for by name: it launches a real Chromium, which the machine running
 * `bun test` is not required to have, so Playwright is imported only then.
 *
 *   cd agent-computer && bunx playwright install chromium
 *   OPENBOT_COMPUTER_BROWSER=1 bun test tests/semantic-locator.test.ts
 */
const asked = process.env.OPENBOT_COMPUTER_BROWSER === "1";
let browser: Browser;
let server: ReturnType<typeof Bun.serve>;
let origin = "";

const pageHtml = (body: string) =>
  new Response(`<!doctype html><html><body>${body}</body></html>`, {
    headers: { "content-type": "text/html" },
  });

beforeAll(async () => {
  server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const url = new URL(request.url);
      if (url.pathname === "/")
        return pageHtml(
          `<button id="submit">Submit order</button>` +
            `<input id="email" type="email" aria-label="Email address">` +
            `<div id="greeting">Hello, person</div>` +
            `<iframe id="frame" src="/frame"></iframe>` +
            `<iframe id="nested" src="/nested"></iframe>`,
        );
      if (url.pathname === "/frame")
        return pageHtml(
          `<button id="inner">Inner button</button>` +
            `<input id="frame-field" aria-label="Frame field">`,
        );
      if (url.pathname === "/nested")
        return pageHtml(`<iframe id="deep" src="/deep"></iframe>`);
      if (url.pathname === "/deep")
        return pageHtml(`<button id="deep-button">Deep button</button>`);
      if (url.pathname === "/file.txt")
        return new Response("the person's file", {
          headers: {
            "content-type": "text/plain",
            "content-disposition": 'attachment; filename="file.txt"',
          },
        });
      if (url.pathname === "/download")
        return pageHtml(
          `<a id="get-file" download href="/file.txt">Get file</a>`,
        );
      if (url.pathname === "/choose")
        return pageHtml(`<input id="picker" type="file">`);
      if (url.pathname === "/gone") return pageHtml("<p>moved on</p>");
      return new Response("not found", { status: 404 });
    },
  });
  origin = `http://127.0.0.1:${server.port}`;
  if (!asked) return;
  const { chromium } = await import("playwright");
  browser = await chromium.launch({ channel: "chromium" });
});

afterAll(async () => {
  await browser?.close();
  server?.stop(true);
});

async function open(path: string): Promise<Page> {
  const tab = await browser.newPage();
  await tab.goto(`${origin}${path}`);
  return tab;
}

describe("describeTarget, without a browser", () => {
  test("a role names the control and its accessible name", () => {
    expect(
      describeTarget({ kind: "role", role: "button", name: "Submit order" }),
    ).toBe('the button labelled "Submit order"');
    expect(describeTarget({ kind: "role", role: "link" })).toBe("a link");
  });

  test("text reports whether it must match exactly", () => {
    expect(describeTarget({ kind: "text", text: "person" })).toBe(
      'text containing "person"',
    );
    expect(describeTarget({ kind: "text", text: "person", exact: true })).toBe(
      'the text "person"',
    );
  });

  test("label reports whether it must match exactly", () => {
    expect(describeTarget({ kind: "label", label: "Email address" })).toBe(
      'a field labelled "Email address"',
    );
    expect(
      describeTarget({ kind: "label", label: "Email address", exact: true }),
    ).toBe('the field labelled "Email address"');
  });

  test("a filter narrows what came before", () => {
    expect(
      describeTarget({
        kind: "filter",
        target: { kind: "role", role: "button", name: "Submit order" },
        hasText: "order",
      }),
    ).toBe('that the button labelled "Submit order"');
  });

  test("a frame names the iframe it looks inside", () => {
    expect(
      describeTarget({
        kind: "frame",
        selector: "#frame",
        target: { kind: "role", role: "button", name: "Inner button" },
      }),
    ).toBe("inside the frame #frame");
  });
});

describe.skipIf(!asked)("against a real page", () => {
  test("a role locator finds the control by its accessible name", async () => {
    const tab = await open("/");
    const located = await locate(tab, {
      kind: "role",
      role: "button",
      name: "Submit order",
    });
    expect(await located.count()).toBe(1);
    expect(await tab.locator("#submit").count()).toBe(1);
    await tab.close();
  });

  test("a text locator finds the text on the page", async () => {
    const tab = await open("/");
    const located = await locate(tab, { kind: "text", text: "Hello, person" });
    expect(await located.count()).toBeGreaterThan(0);
    await tab.close();
  });

  test("a label locator finds the field the label names", async () => {
    const tab = await open("/");
    const located = await locate(tab, {
      kind: "label",
      label: "Email address",
    });
    expect(await located.count()).toBe(1);
    await tab.close();
  });

  test("a filter narrows a locator by the text it holds", async () => {
    const tab = await open("/");
    const located = await locate(tab, {
      kind: "filter",
      target: { kind: "role", role: "button" },
      hasText: "order",
    });
    expect(await located.count()).toBe(1);
    await tab.close();
  });

  test("a frame locator finds a control inside an iframe", async () => {
    const tab = await open("/");
    const located = await locate(tab, {
      kind: "frame",
      selector: "#frame",
      target: { kind: "role", role: "button", name: "Inner button" },
    });
    expect(await located.count()).toBe(1);
    await tab.close();
  });

  test("frames nest: a frame inside a frame still resolves", async () => {
    const tab = await open("/");
    const located = await locate(tab, {
      kind: "frame",
      selector: "#nested",
      target: {
        kind: "frame",
        selector: "#deep",
        target: { kind: "role", role: "button", name: "Deep button" },
      },
    });
    expect(await located.count()).toBe(1);
    await tab.close();
  });

  test("a stale target matches nothing and refuses with a clear error", async () => {
    const tab = await open("/");
    await expect(
      locate(tab, { kind: "role", role: "button", name: "No such thing" }),
    ).rejects.toBeInstanceOf(LocatorNotFoundError);
    await tab.close();
  });

  test("navigation tells the handler the page it reached", async () => {
    const tab = await open("/");
    const urls: string[] = [];
    const { cancel } = observePage(tab, {
      onNavigation: (url) => urls.push(url),
    });
    await tab.goto(`${origin}/gone`);
    // The navigation detector fires on the main frame's navigation.
    expect(urls.some((url) => url.endsWith("/gone"))).toBe(true);
    cancel();
    await tab.close();
  });

  test("download tells the handler a file is coming", async () => {
    const tab = await open("/download");
    let got = false;
    const { cancel } = observePage(tab, {
      onDownload: () => {
        got = true;
      },
    });
    await tab.locator("#get-file").click();
    expect(got).toBe(true);
    cancel();
    await tab.close();
  });

  test("filechooser tells the handler a picker opened", async () => {
    const tab = await open("/choose");
    let opened = false;
    const { cancel } = observePage(tab, {
      onFileChooser: () => {
        opened = true;
      },
    });
    await tab.locator("#picker").click();
    expect(opened).toBe(true);
    cancel();
    await tab.close();
  });

  test("an element snapshot describes what the page shows", async () => {
    const tab = await open("/");
    const { elements, truncated } = await snapshotElements(tab);
    const roles = elements.map((element) => element.role);
    expect(roles).toContain("button");
    expect(truncated).toBe(false);
    await tab.close();
  });
});
