import { expect, test } from "bun:test";
import type { MiddlewareHandler } from "hono";
import type { AppVariables } from "../src/auth/guards";
import {
  RemoteControlError,
  type RemoteControlProvider,
  type RemoteControlSession,
} from "../src/recorder/remote-control-provider";
import { createRemoteControlRoutes } from "../src/recorder/remote-control-routes";

const actor = {
  id: "user-1",
  email: "user@example.com",
  role: "user",
} as const;
const user: MiddlewareHandler<{ Variables: AppVariables }> = async (
  context,
  next,
) => {
  context.set("actor", actor);
  await next();
};
const capabilities = { pointer: true, keyboard: false, clipboard: false };
const target = "install-abc123";
const session: RemoteControlSession = {
  transport: "webrtc",
  sessionId: "session-1",
  controlUrl: "wss://control.example.com/control",
};
function request(body: unknown = { capabilities, target }): RequestInit {
  return {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-openbot-remote-control": "1",
    },
    body: JSON.stringify(body),
  };
}

test("authentication and the remote-control header precede provider access", async () => {
  let calls = 0;
  const provider: RemoteControlProvider = {
    transport: "webrtc",
    connect: async () => {
      calls++;
      return session;
    },
  };
  const unauthorized = createRemoteControlRoutes(
    async (context) => context.json({ error: "Unauthorized" }, 401),
    provider,
  );
  expect((await unauthorized.request("/session", request())).status).toBe(401);
  expect((await unauthorized.request("/config")).status).toBe(401);
  const app = createRemoteControlRoutes(user, provider);
  expect(
    (
      await app.request("/session", {
        ...request(),
        headers: { "content-type": "application/json" },
      })
    ).status,
  ).toBe(403);
  expect(calls).toBe(0);
});

test("disabled service returns 503 and successful handshakes return uncached session details", async () => {
  expect(
    (
      await createRemoteControlRoutes(user, undefined).request(
        "/session",
        request(),
      )
    ).status,
  ).toBe(503);
  expect(
    (await createRemoteControlRoutes(user, undefined).request("/config"))
      .status,
  ).toBe(503);
  const app = createRemoteControlRoutes(user, {
    transport: "webrtc",
    connect: async (input) => {
      expect(input.capabilities).toEqual(capabilities);
      expect(input.target).toBe(target);
      expect(input.signal).toBeInstanceOf(AbortSignal);
      return session;
    },
  });
  const configResponse = await app.request("/config");
  expect(configResponse.headers.get("cache-control")).toBe("no-store");
  expect(await configResponse.json()).toEqual({ transport: "webrtc" });
  const response = await app.request("/session", request());
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual(session);
});

test("authenticated signaling reaches the provider with the person's capabilities and target", async () => {
  let calls = 0;
  const app = createRemoteControlRoutes(user, {
    transport: "webrtc",
    connect: async (input) => {
      calls++;
      expect(input.capabilities).toEqual(capabilities);
      expect(input.target).toBe(target);
      expect(input.signal).toBeInstanceOf(AbortSignal);
      return session;
    },
  });
  expect((await app.request("/session", request())).status).toBe(200);
  expect(calls).toBe(1);
});

test("rejects missing capabilities, invalid target, and oversized bodies before provider access", async () => {
  let calls = 0;
  const provider: RemoteControlProvider = {
    transport: "webrtc",
    connect: async () => {
      calls++;
      return session;
    },
  };
  for (const body of [
    {},
    { capabilities },
    { target },
    { capabilities: { pointer: false, keyboard: false, clipboard: false } },
    { capabilities, target: "bad id" },
    {
      capabilities,
      target: `${target}${"x".repeat(128 * 1024)}`,
    },
  ]) {
    const response = await createRemoteControlRoutes(user, provider).request(
      "/session",
      request(body),
    );
    expect([400, 413]).toContain(response.status);
  }
  const response = await createRemoteControlRoutes(user, provider).request(
    "/session",
    { ...request(), body: "{" },
  );
  expect(response.status).toBe(400);
  expect(calls).toBe(0);
});

test("provider errors do not leak secrets; attempts are bounded", async () => {
  const app = createRemoteControlRoutes(user, {
    transport: "webrtc",
    connect: async () => {
      throw new Error("remote-control-secret");
    },
  });
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await app.request("/session", request());
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("remote-control-secret");
  }
  expect((await app.request("/session", request())).status).toBe(429);
});

test("a caller is told what the control service said when it gave a safe reason", async () => {
  const app = createRemoteControlRoutes(user, {
    transport: "webrtc",
    connect: async () => {
      throw new RemoteControlError(
        "The control service is busy. Please retry shortly.",
      );
    },
  });
  const response = await app.request("/session", request());
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({
    error: "The control service is busy. Please retry shortly.",
  });
});

test("allows one handshake per user, propagates cancellation, and releases its slot", async () => {
  const started = Promise.withResolvers<void>();
  const controller = new AbortController();
  let upstreamSignal: AbortSignal | undefined;
  let calls = 0;
  const app = createRemoteControlRoutes(user, {
    transport: "webrtc",
    connect: async ({ signal }) => {
      calls++;
      if (calls > 1) return session;
      upstreamSignal = signal;
      started.resolve();
      return new Promise<RemoteControlSession>((_resolve, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        }),
      );
    },
  });
  const first = app.request("/session", {
    ...request(),
    signal: controller.signal,
  });
  await started.promise;
  expect((await app.request("/session", request())).status).toBe(429);
  controller.abort();
  expect((await first).status).toBe(504);
  expect(upstreamSignal?.aborted).toBe(true);
  expect((await app.request("/session", request())).status).toBe(200);
});

test("revoke ends a live session and emergency-stop ends all of them", async () => {
  let calls = 0;
  const app = createRemoteControlRoutes(user, {
    transport: "webrtc",
    connect: async () => {
      calls++;
      return { ...session, sessionId: `session-${calls}` };
    },
  });
  const first = await app.request("/session", request());
  expect(first.status).toBe(200);
  const { sessionId } = (await first.json()) as { sessionId: string };
  // Revoking an unknown session is a miss, not a live session.
  expect(
    (await app.request("/session/not-a-session/revoke", { method: "POST" }))
      .status,
  ).toBe(404);
  // Revoking the live session ends it.
  expect(
    (await app.request(`/session/${sessionId}/revoke`, { method: "POST" }))
      .status,
  ).toBe(204);
  expect(
    (await app.request(`/session/${sessionId}/revoke`, { method: "POST" }))
      .status,
  ).toBe(404);
  // emergency-stop clears every live session for the person.
  const second = await app.request("/session", request());
  expect(second.status).toBe(200);
  const { sessionId: secondId } = (await second.json()) as {
    sessionId: string;
  };
  expect(
    (await app.request("/emergency-stop", { method: "POST" })).status,
  ).toBe(204);
  expect(
    (await app.request(`/session/${secondId}/revoke`, { method: "POST" }))
      .status,
  ).toBe(404);
  expect(calls).toBe(2);
});

test("reports remote control availability at /config without exposing secrets", async () => {
  const provider: RemoteControlProvider = {
    transport: "webrtc",
    connect: async () => session,
  };
  const app = createRemoteControlRoutes(user, provider);
  expect((await app.request("/config")).status).toBe(200);
  expect(await (await app.request("/config")).json()).toEqual({
    transport: "webrtc",
  });
  const secretApp = createRemoteControlRoutes(user, {
    transport: "webrtc",
    connect: async () => {
      throw new Error("remote-control-secret");
    },
  });
  const response = await secretApp.request("/session", request());
  expect(await response.text()).not.toContain("remote-control-secret");
});
