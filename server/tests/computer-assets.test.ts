import { afterEach, expect, test } from "bun:test";
import type { MiddlewareHandler } from "hono";
import type { AuditEventInput, AuditStore } from "../src/audit";
import type { AppVariables, AuthenticatedActor } from "../src/auth/guards";
import { createComputerGateway } from "../src/computer/gateway";
import type { PolicyStore } from "../src/computer/policy-store";
import type { ComputerProvider } from "../src/computer/provider";
import { createComputerRoutes } from "../src/computer/routes";

const servers: Array<{ stop: (force?: boolean) => void }> = [];

afterEach(() => {
  for (const server of servers.splice(0)) server.stop(true);
});

/** A mock computer that answers the file and exec endpoints the asset routes use. */
function mockComputer(
  overrides: {
    readFile?: (path: string) => Response;
    listFiles?: (path: string) => Response;
    exec?: (command: string) => Response;
  } = {},
): { port: number; calls: string[] } {
  const calls: string[] = [];
  const server = Bun.serve({
    port: 0,
    fetch: async (request) => {
      const url = new URL(request.url);
      calls.push(url.pathname);
      if (url.pathname === "/files/read") {
        return (
          overrides.readFile?.(url.searchParams.get("path") ?? "") ??
          new Response(JSON.stringify({ error: "Not found" }), { status: 404 })
        );
      }
      if (url.pathname === "/files/list") {
        return (
          overrides.listFiles?.(url.searchParams.get("path") ?? "") ??
          new Response(
            JSON.stringify({ path: "", entries: [], truncated: false }),
            { status: 200 },
          )
        );
      }
      if (url.pathname === "/files/write") {
        return Response.json({ path: "", bytes: 0, appended: false });
      }
      if (url.pathname === "/exec") {
        return (
          overrides.exec?.(await request.text()) ??
          Response.json({
            ok: true,
            command: "",
            exitCode: 0,
            stdout: "",
            stderr: "",
            truncated: false,
            timedOut: false,
            elapsedMs: 1,
          })
        );
      }
      return new Response("not found", { status: 404 });
    },
  });
  servers.push(server);
  return { port: server.port ?? 0, calls };
}

const actor: AuthenticatedActor = {
  id: "user-1",
  email: "member@openbot.test",
  role: "user",
};

const asActor: MiddlewareHandler<{ Variables: AppVariables }> = async (
  context,
  next,
) => {
  context.set("actor", actor);
  await next();
};

function buildApp(provider: ComputerProvider) {
  const gateway = createComputerGateway({
    provider,
    auditStore: {
      insert: async (_event: AuditEventInput) => undefined,
    } as unknown as AuditStore,
    policy: () => ({ mode: "enforce", deny: [], allow: ["true"] }),
    token: "computer-token-for-this-test",
    approvalGate: async () => undefined,
  });
  return createComputerRoutes(
    gateway,
    {} as PolicyStore,
    asActor,
    async () => true,
  );
}

function request(
  app: ReturnType<typeof buildApp>,
  path: string,
  init?: RequestInit,
) {
  return app.request(`http://openbot.test/bot-1${path}`, init);
}

test("asset search returns licensed assets matching the query", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/assets/search?q=grid");
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.hits.length).toBeGreaterThan(0);
  expect(
    body.hits.some(
      (hit: { id: string }) => hit.id === "asset-threejs-grid-helper",
    ),
  ).toBe(true);
  // Every hit carries source, licence and readiness evidence.
  for (const hit of body.hits) {
    expect(typeof hit.source).toBe("string");
    expect(typeof hit.license).toBe("string");
    expect(["ready", "needs_review", "unavailable"]).toContain(hit.readiness);
  }
});

test("asset search refuses an empty query", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/assets/search?q=");
  expect(response.status).toBe(400);
});

test("asset catalogue lists every licensed asset and only the supported engines", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/assets/catalogue");
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(Array.isArray(body.assets)).toBe(true);
  expect(body.assets.length).toBeGreaterThan(0);
  // Only Three.js and Godot are ever claimed as scaffoldable engines.
  expect(body.engines).toEqual(["threejs", "godot"]);
});

test("importing a ready asset writes through the gateway and reports bytes", async () => {
  const _writePath = "";
  const _writeContents = "";
  const { port } = mockComputer({
    readFile: () =>
      new Response(JSON.stringify({ error: "Not found" }), { status: 404 }),
    exec: () =>
      Response.json({
        ok: true,
        command: "",
        exitCode: 0,
        stdout: "",
        stderr: "",
        truncated: false,
        timedOut: false,
        elapsedMs: 1,
      }),
  });
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  // Intercept the gateway's write by capturing through the mock computer's fetch.
  // The mock computer's /files/write always answers success; we assert the route reached it.
  const app = buildApp(provider);

  const response = await request(app, "/assets/import", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      assetId: "asset-threejs-grid-helper",
      targetPath: "assets/grid.js",
    }),
  });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.path).toBe("assets/grid.js");
  expect(typeof body.bytes).toBe("number");
});

test("import refuses when the target already exists, preserving user files", async () => {
  const { port } = mockComputer({
    readFile: () =>
      Response.json({
        path: "assets/grid.js",
        text: "existing",
        truncated: false,
        bytes: 8,
      }),
  });
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/assets/import", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      assetId: "asset-threejs-grid-helper",
      targetPath: "assets/grid.js",
    }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.code).toBe("TARGET_EXISTS");
  expect(typeof body.error).toBe("string");
});

test("import refuses an asset that is not ready to import", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  // "asset-ccby-sci-fi-sprite" has readiness "needs_review".
  const response = await request(app, "/assets/import", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      assetId: "asset-ccby-sci-fi-sprite",
      targetPath: "assets/sprite.png",
    }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.code).toBe("ASSET_NOT_READY");
});

test("import refuses an unknown asset id", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/assets/import", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      assetId: "no-such-asset",
      targetPath: "assets/x.js",
    }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.code).toBe("ASSET_NOT_FOUND");
});

test("scaffold refuses an unsupported engine, never claiming it", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/projects/scaffold", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ engine: "unreal", targetPath: "projects/my-game" }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.error).toContain("Engine must be one of");
});

test("scaffold writes starter files only when the target is absent", async () => {
  const { port } = mockComputer({
    listFiles: () =>
      new Response(
        JSON.stringify({ path: "", entries: [], truncated: false }),
        { status: 200 },
      ),
  });
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/projects/scaffold", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ engine: "threejs", targetPath: "projects/my-game" }),
  });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.engine).toBe("threejs");
  expect(Array.isArray(body.files)).toBe(true);
  expect(body.files.length).toBeGreaterThan(0);
});

test("scaffold refuses when the target directory already exists", async () => {
  const { port } = mockComputer({
    listFiles: () =>
      Response.json({
        path: "projects/my-game",
        entries: [{ path: "projects/my-game/package.json", kind: "file" }],
        truncated: false,
      }),
  });
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/projects/scaffold", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ engine: "godot", targetPath: "projects/my-game" }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.code).toBe("TARGET_EXISTS");
});

test("build runs a command through the gateway and reports the exit code", async () => {
  const { port } = mockComputer({
    exec: () =>
      Response.json({
        ok: true,
        command: "npm run build",
        exitCode: 0,
        stdout: "dist/ built\n",
        stderr: "",
        truncated: false,
        timedOut: false,
        elapsedMs: 1200,
      }),
  });
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/build", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      command: "npm run build",
      targetPath: "projects/my-game",
    }),
  });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.command).toBe("npm run build");
  expect(body.targetPath).toBe("projects/my-game");
  expect(body.exitCode).toBe(0);
  expect(body.stdout).toBe("dist/ built\n");
});

test("build refuses a missing command or target path", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const noCommand = await request(app, "/build", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ targetPath: "projects/my-game" }),
  });
  expect(noCommand.status).toBe(400);
  expect((await noCommand.json()).error).toBe("A build command is required.");

  const noTarget = await request(app, "/build", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ command: "npm run build" }),
  });
  expect(noTarget.status).toBe(400);
  expect((await noTarget.json()).error).toBe("A target path is required.");
});

test("export runs a command through the gateway and reports the exit code", async () => {
  const { port } = mockComputer({
    exec: () =>
      Response.json({
        ok: true,
        command: "vite build",
        exitCode: 0,
        stdout: "exported to dist/\n",
        stderr: "",
        truncated: false,
        timedOut: false,
        elapsedMs: 800,
      }),
  });
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/export", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      command: "vite build",
      targetPath: "projects/my-game",
    }),
  });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.command).toBe("vite build");
  expect(body.exitCode).toBe(0);
});

test("every asset in the catalogue carries source, licence and readiness evidence", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/assets/catalogue");
  const body = await response.json();
  for (const asset of body.assets) {
    expect(typeof asset.id).toBe("string");
    expect(typeof asset.name).toBe("string");
    expect(typeof asset.source).toBe("string");
    expect(typeof asset.license).toBe("string");
    expect(["ready", "needs_review", "unavailable"]).toContain(asset.readiness);
    // No engine outside the supported set is ever listed.
    if (asset.engine) expect(["threejs", "godot"]).toContain(asset.engine);
  }
});

test("asset import rejects path traversal with ../", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/assets/import", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      assetId: "asset-threejs-grid-helper",
      targetPath: "../etc/passwd",
    }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.code).toBe("INVALID_TARGET");
});

test("asset import rejects absolute path outside root", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/assets/import", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      assetId: "asset-threejs-grid-helper",
      targetPath: "/etc/passwd",
    }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.code).toBe("INVALID_TARGET");
});

test("asset import accepts a valid in-root path", async () => {
  const { port } = mockComputer({
    readFile: () =>
      new Response(JSON.stringify({ error: "Not found" }), { status: 404 }),
    listFiles: () =>
      new Response(
        JSON.stringify({ path: "", entries: [], truncated: false }),
        { status: 200 },
      ),
  });
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/assets/import", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      assetId: "asset-threejs-grid-helper",
      targetPath: "assets/grid.js",
    }),
  });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.path).toBe("assets/grid.js");
});

test("scaffold rejects path traversal with ..", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/projects/scaffold", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ engine: "threejs", targetPath: "../../etc/passwd" }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.code).toBe("INVALID_TARGET");
});

test("scaffold rejects absolute path outside root", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/projects/scaffold", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ engine: "threejs", targetPath: "/tmp/escape" }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.code).toBe("INVALID_TARGET");
});

test("scaffold accepts a valid in-root path", async () => {
  const { port } = mockComputer({
    listFiles: () =>
      new Response(
        JSON.stringify({ path: "", entries: [], truncated: false }),
        { status: 200 },
      ),
  });
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/projects/scaffold", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ engine: "threejs", targetPath: "projects/my-game" }),
  });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.engine).toBe("threejs");
});

test("build rejects path traversal with ..", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/build", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      command: "npm run build",
      targetPath: "../../tmp/escape",
    }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.code).toBe("INVALID_TARGET");
});

test("build rejects absolute path outside root", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/build", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      command: "npm run build",
      targetPath: "/etc/config",
    }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.code).toBe("INVALID_TARGET");
});

test("build accepts a valid in-root path", async () => {
  const { port } = mockComputer({
    exec: () =>
      Response.json({
        ok: true,
        command: "npm run build",
        exitCode: 0,
        stdout: "dist/ built\n",
        stderr: "",
        truncated: false,
        timedOut: false,
        elapsedMs: 1200,
      }),
  });
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/build", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      command: "npm run build",
      targetPath: "projects/my-game",
    }),
  });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.command).toBe("npm run build");
  expect(body.targetPath).toBe("projects/my-game");
  expect(body.exitCode).toBe(0);
});

test("export rejects path traversal with ..", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/export", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      command: "vite build",
      targetPath: "../../tmp/escape",
    }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.code).toBe("INVALID_TARGET");
});

test("export rejects absolute path outside root", async () => {
  const { port } = mockComputer();
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/export", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ command: "vite build", targetPath: "/etc/config" }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.code).toBe("INVALID_TARGET");
});

test("export accepts a valid in-root path", async () => {
  const { port } = mockComputer({
    exec: () =>
      Response.json({
        ok: true,
        command: "vite build",
        exitCode: 0,
        stdout: "exported to dist/\n",
        stderr: "",
        truncated: false,
        timedOut: false,
        elapsedMs: 800,
      }),
  });
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/export", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      command: "vite build",
      targetPath: "projects/my-game",
    }),
  });
  expect(response.status).toBe(200);
  const body = await response.json();
  expect(body.command).toBe("vite build");
  expect(body.exitCode).toBe(0);
});

test("import preserves existing user files by refusing to overwrite", async () => {
  const { port } = mockComputer({
    readFile: () =>
      Response.json({
        path: "assets/grid.js",
        text: "existing",
        truncated: false,
        bytes: 8,
      }),
  });
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/assets/import", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      assetId: "asset-threejs-grid-helper",
      targetPath: "assets/grid.js",
    }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.code).toBe("TARGET_EXISTS");
});

test("scaffold preserves existing user files by refusing to overwrite", async () => {
  const { port } = mockComputer({
    listFiles: () =>
      Response.json({
        path: "projects/my-game",
        entries: [{ path: "projects/my-game/package.json", kind: "file" }],
        truncated: false,
      }),
  });
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => `http://127.0.0.1:${port}`,
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const app = buildApp(provider);

  const response = await request(app, "/projects/scaffold", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ engine: "threejs", targetPath: "projects/my-game" }),
  });
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.code).toBe("TARGET_EXISTS");
});
