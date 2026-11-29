import { describe, expect, test } from "bun:test";
import type { MiddlewareHandler } from "hono";
import type { AppVariables } from "../src/auth/guards";
import { personSeat } from "../src/computer/computer-key";
import type { ComputerGateway } from "../src/computer/gateway";
import type { PolicyStore } from "../src/computer/policy-store";
import { createComputerRoutes } from "../src/computer/routes";
import { TuningBridge, type TuningTweak } from "../src/computer/tuning";

const TWEAKS: readonly TuningTweak[] = [
  {
    id: "game_speed",
    name: "Game speed",
    description: "How fast the game runs.",
    kind: "number",
    min: 0.5,
    max: 3,
    step: 0.5,
    defaultValue: 1,
  },
  {
    id: "fullscreen",
    name: "Fullscreen",
    description: "Whether the preview fills the screen.",
    kind: "boolean",
    defaultValue: false,
  },
];

function routesFor(register = TWEAKS) {
  const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
    context,
    next,
  ) => {
    context.set("actor", { id: "user-1", email: "u@openbot.test" } as never);
    await next();
  };
  const bridge = new TuningBridge();
  bridge.registerTweaks("bot-1", register);
  const gateway = {
    seatFor: async (botId: string, personId: string) =>
      personSeat(personId, botId),
    runCommand: async () => ({
      command: "",
      exitCode: 0,
      stdout: "",
      stderr: "",
      truncated: false,
      timedOut: false,
      elapsedMs: 1,
    }),
  } as unknown as ComputerGateway;
  const routes = createComputerRoutes(
    gateway,
    {} as PolicyStore,
    requireUser,
    async () => true,
    undefined,
    undefined,
    undefined,
    undefined,
    bridge,
  );
  return { routes, bridge };
}

describe("tuning routes", () => {
  test("issues a nonce", async () => {
    const { routes } = routesFor();
    const response = await routes.request(
      "http://openbot.test/bot-1/tuning/nonce",
    );
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(typeof body.nonce).toBe("string");
    expect(body.nonce.length).toBeGreaterThan(0);
  });

  test("connects with a fresh nonce and origin", async () => {
    const { routes } = routesFor();
    const nonceResponse = await routes.request(
      "http://openbot.test/bot-1/tuning/nonce",
    );
    const { nonce } = await nonceResponse.json();

    const connect = await routes.request(
      "http://openbot.test/bot-1/tuning/connect",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: "session-1",
          origin: "https://preview.example.com",
          nonce,
        }),
      },
    );
    expect(connect.status).toBe(200);
    expect(await connect.json()).toEqual({
      ok: true,
      sessionId: "session-1",
    });
  });

  test("refuses to reuse a nonce", async () => {
    const { routes } = routesFor();
    const nonceResponse = await routes.request(
      "http://openbot.test/bot-1/tuning/nonce",
    );
    const { nonce } = await nonceResponse.json();

    await routes.request("http://openbot.test/bot-1/tuning/connect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: "session-1",
        origin: "https://preview.example.com",
        nonce,
      }),
    });
    const again = await routes.request(
      "http://openbot.test/bot-1/tuning/connect",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: "session-2",
          origin: "https://preview.example.com",
          nonce,
        }),
      },
    );
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({
      error: "The nonce is unknown or has already been used.",
    });
  });

  test("refuses connect with an invalid origin", async () => {
    const { routes } = routesFor();
    const nonceResponse = await routes.request(
      "http://openbot.test/bot-1/tuning/nonce",
    );
    const { nonce } = await nonceResponse.json();
    const connect = await routes.request(
      "http://openbot.test/bot-1/tuning/connect",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: "session-1",
          origin: "ftp://preview.example.com",
          nonce,
        }),
      },
    );
    expect(connect.status).toBe(200);
    expect(await connect.json()).toEqual({
      error: "A valid http or https origin is required.",
    });
  });

  test("refuses describe before connect", async () => {
    const { routes } = routesFor();
    const response = await routes.request(
      "http://openbot.test/bot-1/tuning/describe?sessionId=ghost",
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ error: "No such session." });
  });

  test("connect, describe, read, apply and disconnect round trip", async () => {
    const { routes } = routesFor();
    const nonceResponse = await routes.request(
      "http://openbot.test/bot-1/tuning/nonce",
    );
    const { nonce } = await nonceResponse.json();

    const connect = await routes.request(
      "http://openbot.test/bot-1/tuning/connect",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: "session-1",
          origin: "https://preview.example.com",
          nonce,
        }),
      },
    );
    expect(connect.status).toBe(200);

    const describe = await routes.request(
      "http://openbot.test/bot-1/tuning/describe?sessionId=session-1",
    );
    expect(describe.status).toBe(200);
    const { tweaks } = await describe.json();
    expect(Array.isArray(tweaks)).toBe(true);
    expect(tweaks.some((t: { id: string }) => t.id === "game_speed")).toBe(
      true,
    );

    const read = await routes.request(
      "http://openbot.test/bot-1/tuning/read?sessionId=session-1",
    );
    expect(read.status).toBe(200);
    expect((await read.json()).tweaks).toEqual({});

    const apply = await routes.request(
      "http://openbot.test/bot-1/tuning/apply",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: "session-1",
          tweakId: "game_speed",
          value: 2,
          files: { "main.ts": "const x: any = 1;\n" },
        }),
      },
    );
    expect(apply.status).toBe(200);
    const applied = await apply.json();
    expect(applied.capture.tweakId).toBe("game_speed");
    expect(applied.capture.value).toBe(2);
    expect(applied.capture.diagnostics.length).toBeGreaterThan(0);

    const readAgain = await routes.request(
      "http://openbot.test/bot-1/tuning/read?sessionId=session-1",
    );
    expect((await readAgain.json()).tweaks.game_speed).toBe(2);

    const captures = await routes.request(
      "http://openbot.test/bot-1/tuning/captures?sessionId=session-1",
    );
    expect((await captures.json()).captures).toHaveLength(1);

    const disconnect = await routes.request(
      "http://openbot.test/bot-1/tuning/disconnect",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId: "session-1" }),
      },
    );
    expect(disconnect.status).toBe(200);
    expect(await disconnect.json()).toEqual({ ok: true });
  });

  test("refuses apply to an unknown session", async () => {
    const { routes } = routesFor();
    const apply = await routes.request(
      "http://openbot.test/bot-1/tuning/apply",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: "ghost",
          tweakId: "game_speed",
          value: 1,
        }),
      },
    );
    expect(apply.status).toBe(200);
    expect(await apply.json()).toEqual({ error: "No such session." });
  });

  test("refuses apply with an out-of-range value", async () => {
    const { routes } = routesFor();
    const nonceResponse = await routes.request(
      "http://openbot.test/bot-1/tuning/nonce",
    );
    const { nonce } = await nonceResponse.json();
    await routes.request("http://openbot.test/bot-1/tuning/connect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: "session-1",
        origin: "https://preview.example.com",
        nonce,
      }),
    });
    const apply = await routes.request(
      "http://openbot.test/bot-1/tuning/apply",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: "session-1",
          tweakId: "game_speed",
          value: 10,
        }),
      },
    );
    expect(apply.status).toBe(200);
    expect(await apply.json()).toEqual({
      error: "The value is not valid for Game speed.",
    });
  });

  test("tuning never reaches the production export route", async () => {
    const { routes } = routesFor();
    const exportResponse = await routes.request(
      "http://openbot.test/bot-1/export",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          command: "npm run build",
          targetPath: "site",
        }),
      },
    );
    expect(exportResponse.status).toBe(200);
    const body = await exportResponse.json();
    expect(body.command).toBe("npm run build");
    expect(body.targetPath).toBe("site");
    expect(body.tuning).toBeUndefined();
  });
});
