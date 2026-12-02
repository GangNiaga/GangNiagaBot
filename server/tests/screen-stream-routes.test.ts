import { expect, test } from "bun:test";
import type { MiddlewareHandler } from "hono";
import type { AppVariables } from "../src/auth/guards";
import {
  type ScreenStreamConnection,
  ScreenStreamError,
  type ScreenStreamProvider,
} from "../src/recorder/screen-stream-provider";
import { createScreenStreamRoutes } from "../src/recorder/screen-stream-routes";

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
const sdp = "v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n";
const connection: ScreenStreamConnection = { transport: "webrtc", sdp };
function request(body: unknown = { channelId: "stream-1", sdp }): RequestInit {
  return {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-openbot-screen-stream": "1",
    },
    body: JSON.stringify(body),
  };
}

test("authentication and the screen-stream header precede provider access", async () => {
  let calls = 0;
  const provider: ScreenStreamProvider = {
    transport: "webrtc",
    connect: async () => {
      calls++;
      return connection;
    },
  };
  const unauthorized = createScreenStreamRoutes(
    async (context) => context.json({ error: "Unauthorized" }, 401),
    provider,
  );
  expect((await unauthorized.request("/stream", request())).status).toBe(401);
  expect((await unauthorized.request("/config")).status).toBe(401);
  const app = createScreenStreamRoutes(user, provider);
  expect(
    (
      await app.request("/stream", {
        ...request(),
        headers: { "content-type": "application/json" },
      })
    ).status,
  ).toBe(403);
  expect(calls).toBe(0);
});

test("disabled service returns 503 and successful handshakes return uncached connection details", async () => {
  expect(
    (
      await createScreenStreamRoutes(user, undefined).request(
        "/stream",
        request(),
      )
    ).status,
  ).toBe(503);
  expect(
    (await createScreenStreamRoutes(user, undefined).request("/config")).status,
  ).toBe(503);
  const app = createScreenStreamRoutes(user, {
    transport: "webrtc",
    connect: async (input) => {
      expect(input).toMatchObject({ sdp });
      expect(input.signal).toBeInstanceOf(AbortSignal);
      return connection;
    },
  });
  const configResponse = await app.request("/config");
  expect(configResponse.headers.get("cache-control")).toBe("no-store");
  expect(await configResponse.json()).toEqual({ transport: "webrtc" });
  const response = await app.request("/stream", request());
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual(connection);
});

test("authenticated signaling reaches the provider with the person's SDP offer", async () => {
  let calls = 0;
  const app = createScreenStreamRoutes(user, {
    transport: "webrtc",
    connect: async (input) => {
      calls++;
      expect(input.sdp).toBe(sdp);
      expect(input.signal).toBeInstanceOf(AbortSignal);
      return connection;
    },
  });
  expect((await app.request("/stream", request())).status).toBe(200);
  expect(calls).toBe(1);
});

test("rejects malformed, non-SDP, and oversized request bodies before provider access", async () => {
  let calls = 0;
  const provider: ScreenStreamProvider = {
    transport: "webrtc",
    connect: async () => {
      calls++;
      return connection;
    },
  };
  for (const body of [
    null,
    {},
    { sdp: "" },
    { sdp: "not sdp" },
    { sdp: `${sdp}${"x".repeat(128 * 1024)}` },
  ]) {
    const response = await createScreenStreamRoutes(user, provider).request(
      "/stream",
      request(body),
    );
    expect([400, 413]).toContain(response.status);
  }
  const response = await createScreenStreamRoutes(user, provider).request(
    "/stream",
    { ...request(), body: "{" },
  );
  expect(response.status).toBe(400);
  expect(calls).toBe(0);
});

test("provider errors do not leak secrets; attempts are bounded", async () => {
  const app = createScreenStreamRoutes(user, {
    transport: "webrtc",
    connect: async () => {
      throw new Error("screen-stream-secret");
    },
  });
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await app.request("/stream", request());
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("screen-stream-secret");
  }
  expect((await app.request("/stream", request())).status).toBe(429);
});

test("a caller is told what the screen service said when it gave a safe reason", async () => {
  const app = createScreenStreamRoutes(user, {
    transport: "webrtc",
    connect: async () => {
      throw new ScreenStreamError(
        "The screen service is busy. Please retry shortly.",
      );
    },
  });
  const response = await app.request("/stream", request());
  expect(response.status).toBe(502);
  expect(await response.json()).toEqual({
    error: "The screen service is busy. Please retry shortly.",
  });
});

test("allows one handshake per user, propagates cancellation, and releases its slot", async () => {
  const started = Promise.withResolvers<void>();
  const controller = new AbortController();
  let upstreamSignal: AbortSignal | undefined;
  let calls = 0;
  const app = createScreenStreamRoutes(user, {
    transport: "webrtc",
    connect: async ({ signal }) => {
      calls++;
      if (calls > 1) return connection;
      upstreamSignal = signal;
      started.resolve();
      return new Promise<ScreenStreamConnection>((_resolve, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        }),
      );
    },
  });
  const first = app.request("/stream", {
    ...request(),
    signal: controller.signal,
  });
  await started.promise;
  expect((await app.request("/stream", request())).status).toBe(429);
  controller.abort();
  expect((await first).status).toBe(504);
  expect(upstreamSignal?.aborted).toBe(true);
  expect((await app.request("/stream", request())).status).toBe(200);
});

test("reports streaming availability at /config without exposing secrets", async () => {
  const provider: ScreenStreamProvider = {
    transport: "webrtc",
    connect: async () => connection,
  };
  const app = createScreenStreamRoutes(user, provider);
  expect((await app.request("/config")).status).toBe(200);
  expect(await (await app.request("/config")).json()).toEqual({
    transport: "webrtc",
  });
  const secretApp = createScreenStreamRoutes(user, {
    transport: "webrtc",
    connect: async () => {
      throw new Error("screen-stream-secret");
    },
  });
  const response = await secretApp.request("/stream", request());
  expect(await response.text()).not.toContain("screen-stream-secret");
});
