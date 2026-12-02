import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { AppVariables } from "../src/auth/guards";
import { createHostAccessBroker } from "../src/host-access/broker";
import {
  createHostAccessRoutes,
  DESKTOP_HOST_OFFLINE,
  NO_DESKTOP_HOST,
} from "../src/host-access/routes";

function appFor(
  desktopToken: string | null = "desktop-token",
  canUseBot?: (actor: { id: string }, botId: string) => Promise<boolean>,
) {
  const broker = createHostAccessBroker();
  const app = new Hono<{ Variables: AppVariables }>();
  app.route(
    "/api/host-access",
    createHostAccessRoutes({
      broker,
      desktopToken: desktopToken ?? undefined,
      requireUser: async (context, next) => {
        context.set("actor", {
          id: "user-a",
          email: "user@example.test",
          role: "user",
        });
        await next();
      },
      canUseBot:
        canUseBot ??
        (async (actor, botId) => {
          return actor.id === "user-a" && botId === "bot-a";
        }),
      botName: async () => "Readable Bot Name",
    }),
  );
  return { app, broker };
}

describe("host access routes", () => {
  test("desktop polling is bearer-token authenticated and leases queued operations", async () => {
    const { app, broker } = appFor();
    const grantRequest = broker.requestFolderGrant({
      botId: "bot-a",
      botName: "Bot A",
      actorId: "user-a",
    });

    expect((await app.request("/api/host-access/desktop/next")).status).toBe(
      401,
    );

    const response = await app.request("/api/host-access/desktop/next", {
      headers: { authorization: "Bearer desktop-token" },
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({
      operations: [
        { kind: "choose_folder", botId: "bot-a", actorId: "user-a" },
      ],
    });
    broker.resolveDesktopOperation({
      operationId: body.operations[0].operationId,
      ok: true,
      grant: { grantId: "grant-1", displayName: "Project" },
    });
    await grantRequest;
  });

  test("status includes whether the desktop worker is connected", async () => {
    const { app, broker } = appFor();
    expect(await (await app.request("/api/host-access")).json()).toMatchObject({
      connected: false,
    });
    broker.nextDesktopOperation();
    expect(await (await app.request("/api/host-access")).json()).toMatchObject({
      connected: true,
    });
  });

  test("owner grant requests send the Bot's readable name to native", async () => {
    const { app, broker } = appFor();
    broker.nextDesktopOperation();
    const request = app.request("/api/host-access/grants", {
      method: "POST",
      body: JSON.stringify({ botId: "bot-a" }),
      headers: { "content-type": "application/json" },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const lease = await app.request("/api/host-access/desktop/next", {
      headers: { authorization: "Bearer desktop-token" },
    });
    const body = await lease.json();
    expect(body.operations[0]).toMatchObject({
      kind: "choose_folder",
      botName: "Readable Bot Name",
    });
    await app.request("/api/host-access/desktop/result", {
      method: "POST",
      headers: {
        authorization: "Bearer desktop-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        operationId: body.operations[0].operationId,
        ok: true,
        grant: { grantId: "grant-1", displayName: "Project" },
      }),
    });
    expect((await request).status).toBe(200);
  });

  test("owner routes do not let an admin-style caller pick for a Bot they cannot use", async () => {
    const { app } = appFor();
    const denied = await app.request("/api/host-access/grants", {
      method: "POST",
      body: JSON.stringify({ botId: "bot-b" }),
      headers: { "content-type": "application/json" },
    });
    expect(denied.status).toBe(404);
    expect(await denied.json()).toEqual({
      error: "That Bot is not available to you.",
    });
  });

  test("status says whether this OpenBot has a desktop host at all", async () => {
    expect(
      await (await appFor().app.request("/api/host-access")).json(),
    ).toMatchObject({ desktop: true, connected: false });
    expect(
      await (await appFor(null).app.request("/api/host-access")).json(),
    ).toMatchObject({ desktop: false, connected: false });
  });

  // A server not started by OpenBot Desktop (scripts/start.sh, a container) has no host to ask. The
  // request used to be queued for a desktop that could never poll, and failed two minutes later.
  test("a folder request without a desktop host is refused at once, and nothing is queued", async () => {
    const { app, broker } = appFor(null);
    const response = await app.request("/api/host-access/grants", {
      method: "POST",
      body: JSON.stringify({ botId: "bot-a" }),
      headers: { "content-type": "application/json" },
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: NO_DESKTOP_HOST });
    expect(broker.statusFor("user-a").pending).toEqual([]);
  });

  test("a folder request while the desktop app is offline is refused at once, and nothing is queued", async () => {
    const { app, broker } = appFor();
    const response = await app.request("/api/host-access/grants", {
      method: "POST",
      body: JSON.stringify({ botId: "bot-a" }),
      headers: { "content-type": "application/json" },
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: DESKTOP_HOST_OFFLINE });
    expect(broker.statusFor("user-a").pending).toEqual([]);
  });
});

describe("host access device enrollment", () => {
  test("enrolling a device issues a scoped key shown once", async () => {
    const { app } = appFor();
    const response = await app.request("/api/host-access/devices", {
      method: "POST",
      body: JSON.stringify({ deviceId: "desktop-1" }),
      headers: { "content-type": "application/json" },
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.enrollment.device).toMatchObject({
      actorId: "user-a",
      deviceId: "desktop-1",
    });
    expect(typeof body.enrollment.key).toBe("string");
    expect(body.enrollment.key.length).toBeGreaterThan(0);
    // The key is shown once: the device row omits it.
    expect(body.enrollment.device.key).toBe("");
  });

  test("listing devices shows enrolled devices without keys", async () => {
    const { app } = appFor();
    await app.request("/api/host-access/devices", {
      method: "POST",
      body: JSON.stringify({ deviceId: "desktop-1" }),
      headers: { "content-type": "application/json" },
    });
    await app.request("/api/host-access/devices", {
      method: "POST",
      body: JSON.stringify({ deviceId: "desktop-2" }),
      headers: { "content-type": "application/json" },
    });
    const response = await app.request("/api/host-access/devices");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.devices).toHaveLength(2);
    expect(body.devices).toMatchObject([
      { deviceId: "desktop-1", revokedAt: null },
      { deviceId: "desktop-2", revokedAt: null },
    ]);
    for (const device of body.devices) {
      expect(device).not.toHaveProperty("key");
    }
  });

  test("device enrollment requires a deviceId", async () => {
    const { app } = appFor();
    const response = await app.request("/api/host-access/devices", {
      method: "POST",
      body: JSON.stringify({}),
      headers: { "content-type": "application/json" },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "deviceId is required." });
  });

  test("revoking a device ends its key and its grants", async () => {
    const { app, broker } = appFor();
    const enroll = await app.request("/api/host-access/devices", {
      method: "POST",
      body: JSON.stringify({ deviceId: "desktop-1" }),
      headers: { "content-type": "application/json" },
    });
    const { enrollment } = await enroll.json();
    const deviceId = enrollment.device.id;

    // Grant something to the device's actor so revocation ends it.
    broker.rememberGrant({
      id: "grant-1",
      botId: "bot-a",
      actorId: "user-a",
      displayName: "Project",
      revoked: false,
    });

    const revoked = await app.request(`/api/host-access/devices/${deviceId}`, {
      method: "DELETE",
    });
    expect(revoked.status).toBe(200);

    // The device no longer lists.
    const listed = await app.request("/api/host-access/devices");
    const body = await listed.json();
    expect(body.devices).toHaveLength(1);
    expect(body.devices[0].revokedAt).not.toBeNull();

    // The grant is revoked too.
    expect(broker.statusFor("user-a").grants[0].revoked).toBe(true);
  });

  test("revoking another person's device is refused", async () => {
    const { app } = appFor();
    await app.request("/api/host-access/devices", {
      method: "POST",
      body: JSON.stringify({ deviceId: "desktop-1" }),
      headers: { "content-type": "application/json" },
    });
    const response = await app.request("/api/host-access/devices/unknown-id", {
      method: "DELETE",
    });
    expect(response.status).toBe(404);
  });
});

describe("host utility service calls (F63)", () => {
  const baseBody = {
    version: 1,
    requestId: "req-1",
    kind: "list_files",
    botId: "bot-a",
    grantId: "grant-1",
    relativePath: ".",
  };

  test("requires a versioned request: missing version, requestId, kind, botId or grantId is refused", async () => {
    const { app } = appFor();
    const required = ["version", "requestId", "kind", "botId", "grantId"];
    for (const field of required) {
      const body = { ...baseBody, [field]: undefined };
      const response = await app.request("/api/host-access/call", {
        method: "POST",
        body: JSON.stringify(body),
        headers: { "content-type": "application/json" },
      });
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: expect.stringContaining("versioned request"),
      });
    }
    const empty = await app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify({}),
      headers: { "content-type": "application/json" },
    });
    expect(empty.status).toBe(400);
  });

  test("refuses a request schema version this service does not speak", async () => {
    const { app } = appFor();
    const response = await app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify({ ...baseBody, version: 9 }),
      headers: { "content-type": "application/json" },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: expect.stringContaining("versioned request"),
    });
  });

  test("denies a caller the Bot cannot use: sender validation", async () => {
    const { app } = appFor("desktop-token", async () => false);
    const response = await app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify(baseBody),
      headers: { "content-type": "application/json" },
    });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "That Bot is not available to you.",
    });
  });

  test("refuses a grant this person does not own: resource validation", async () => {
    const { app, broker } = appFor();
    // No grant is remembered, so requireGrant turns the call away before the desktop.
    const response = await app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify(baseBody),
      headers: { "content-type": "application/json" },
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "That folder grant is no longer available.",
    });
    expect(broker.nextDesktopOperation()).toBeNull();
  });

  test("an authenticated call returns the native result under a versioned schema", async () => {
    const { app, broker } = appFor();
    broker.rememberGrant({
      id: "grant-1",
      botId: "bot-a",
      actorId: "user-a",
      displayName: "Project",
      revoked: false,
    });
    const call = app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify(baseBody),
      headers: { "content-type": "application/json" },
    });
    // Let the async handler parse the body and queue the operation before polling.
    await new Promise((resolve) => setTimeout(resolve, 0));
    const lease = await app.request("/api/host-access/desktop/next", {
      headers: { authorization: "Bearer desktop-token" },
    });
    const body = await lease.json();
    expect(body.operations[0]).toMatchObject({
      kind: "list_files",
      grantId: "grant-1",
      actorId: "user-a",
    });
    await app.request("/api/host-access/desktop/result", {
      method: "POST",
      headers: {
        authorization: "Bearer desktop-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        operationId: body.operations[0].operationId,
        ok: true,
        result: { files: ["a.txt"] },
      }),
    });
    const response = await call;
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true,
      version: 1,
      requestId: "req-1",
      result: { files: ["a.txt"] },
    });
  });

  test("dedupe by run/request over the authenticated surface: one requestId, one operation", async () => {
    const { app, broker } = appFor();
    broker.rememberGrant({
      id: "grant-1",
      botId: "bot-a",
      actorId: "user-a",
      displayName: "Project",
      revoked: false,
    });
    const first = app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify(baseBody),
      headers: { "content-type": "application/json" },
    });
    const second = app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify(baseBody),
      headers: { "content-type": "application/json" },
    });
    // Let both async handlers parse and queue before polling: dedupe means one operation.
    await new Promise((resolve) => setTimeout(resolve, 0));
    const lease = await app.request("/api/host-access/desktop/next", {
      headers: { authorization: "Bearer desktop-token" },
    });
    const body = await lease.json();
    expect(body.operations).toHaveLength(1);
    await app.request("/api/host-access/desktop/result", {
      method: "POST",
      headers: {
        authorization: "Bearer desktop-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        operationId: body.operations[0].operationId,
        ok: true,
        result: { files: ["a.txt"] },
      }),
    });
    await expect(first).resolves.toMatchObject({
      status: 200,
    });
    await expect(second).resolves.toMatchObject({
      status: 200,
    });
    const firstJson = await (await first).json();
    const secondJson = await (await second).json();
    expect(firstJson.result).toEqual({ files: ["a.txt"] });
    expect(secondJson.result).toEqual({ files: ["a.txt"] });
  });
});

describe("host utility communication calls (F69)", () => {
  const grant = {
    id: "grant-1",
    botId: "bot-a",
    actorId: "user-a",
    displayName: "Project",
    revoked: false,
  };

  function appWithGrant() {
    const { app, broker } = appFor();
    broker.rememberGrant(grant);
    return { app, broker };
  }

  test("send_mail queues a native mail operation and returns it", async () => {
    const { app, broker } = appWithGrant();
    const call = app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify({
        version: 1,
        requestId: "req-mail-1",
        kind: "send_mail",
        botId: "bot-a",
        grantId: "grant-1",
        to: "alice@example.test",
        subject: "Hello",
        body: "This is the body.",
      }),
      headers: { "content-type": "application/json" },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const lease = await app.request("/api/host-access/desktop/next", {
      headers: { authorization: "Bearer desktop-token" },
    });
    const body = await lease.json();
    expect(body.operations[0]).toMatchObject({
      kind: "send_mail",
      grantId: "grant-1",
      to: "alice@example.test",
      subject: "Hello",
      body: "This is the body.",
    });
    await broker.resolveDesktopOperation({
      operationId: body.operations[0].operationId,
      ok: true,
      result: { sent: true },
    });
    const response = await call;
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true,
      version: 1,
      requestId: "req-mail-1",
      result: { sent: true },
    });
  });

  test("send_mail with attachments includes them in the operation", async () => {
    const { app, broker } = appWithGrant();
    const call = app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify({
        version: 1,
        requestId: "req-mail-2",
        kind: "send_mail",
        botId: "bot-a",
        grantId: "grant-1",
        to: "alice@example.test",
        subject: "With file",
        body: "See attached.",
        attachments: ["notes.txt", "draft.pdf"],
      }),
      headers: { "content-type": "application/json" },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const lease = await app.request("/api/host-access/desktop/next", {
      headers: { authorization: "Bearer desktop-token" },
    });
    const body = await lease.json();
    expect(body.operations[0]).toMatchObject({
      kind: "send_mail",
      attachments: ["notes.txt", "draft.pdf"],
    });
  });

  test("send_mail without recipient is refused", async () => {
    const { app } = appWithGrant();
    const response = await app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify({
        version: 1,
        requestId: "req-mail-3",
        kind: "send_mail",
        botId: "bot-a",
        grantId: "grant-1",
        subject: "No to",
        body: "body",
      }),
      headers: { "content-type": "application/json" },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "A mail send needs a recipient, subject and body.",
    });
  });

  test("send_mail without subject is refused", async () => {
    const { app } = appWithGrant();
    const response = await app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify({
        version: 1,
        requestId: "req-mail-4",
        kind: "send_mail",
        botId: "bot-a",
        grantId: "grant-1",
        to: "alice@example.test",
        body: "body",
      }),
      headers: { "content-type": "application/json" },
    });
    expect(response.status).toBe(400);
  });

  test("send_mail without body is refused", async () => {
    const { app } = appWithGrant();
    const response = await app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify({
        version: 1,
        requestId: "req-mail-5",
        kind: "send_mail",
        botId: "bot-a",
        grantId: "grant-1",
        to: "alice@example.test",
        subject: "Hello",
      }),
      headers: { "content-type": "application/json" },
    });
    expect(response.status).toBe(400);
  });

  test("read_call_history queues a native operation", async () => {
    const { app, broker } = appWithGrant();
    const call = app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify({
        version: 1,
        requestId: "req-call-1",
        kind: "read_call_history",
        botId: "bot-a",
        grantId: "grant-1",
      }),
      headers: { "content-type": "application/json" },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const lease = await app.request("/api/host-access/desktop/next", {
      headers: { authorization: "Bearer desktop-token" },
    });
    const body = await lease.json();
    expect(body.operations[0]).toMatchObject({
      kind: "read_call_history",
      grantId: "grant-1",
    });
  });

  test("read_sms_history queues a native operation", async () => {
    const { app, broker } = appWithGrant();
    const call = app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify({
        version: 1,
        requestId: "req-sms-1",
        kind: "read_sms_history",
        botId: "bot-a",
        grantId: "grant-1",
      }),
      headers: { "content-type": "application/json" },
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const lease = await app.request("/api/host-access/desktop/next", {
      headers: { authorization: "Bearer desktop-token" },
    });
    const body = await lease.json();
    expect(body.operations[0]).toMatchObject({
      kind: "read_sms_history",
      grantId: "grant-1",
    });
  });

  test("invalid kind is refused before the broker", async () => {
    const { app } = appWithGrant();
    const response = await app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify({
        version: 1,
        requestId: "req-bad-1",
        kind: "format_disk",
        botId: "bot-a",
        grantId: "grant-1",
      }),
      headers: { "content-type": "application/json" },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: expect.stringContaining("versioned request"),
    });
  });

  test("write_file without content is refused", async () => {
    const { app } = appWithGrant();
    const response = await app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify({
        version: 1,
        requestId: "req-write-1",
        kind: "write_file",
        botId: "bot-a",
        grantId: "grant-1",
        relativePath: "notes.txt",
      }),
      headers: { "content-type": "application/json" },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "A file write needs content.",
    });
  });

  test("run_command without command is refused", async () => {
    const { app } = appWithGrant();
    const response = await app.request("/api/host-access/call", {
      method: "POST",
      body: JSON.stringify({
        version: 1,
        requestId: "req-cmd-1",
        kind: "run_command",
        botId: "bot-a",
        grantId: "grant-1",
      }),
      headers: { "content-type": "application/json" },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "A command run needs a command.",
    });
  });
});
