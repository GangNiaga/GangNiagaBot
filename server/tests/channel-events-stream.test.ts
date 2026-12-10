import { describe, expect, test } from "bun:test";
import type { MiddlewareHandler } from "hono";
import type { AppVariables } from "../src/auth/guards";
import { createChannelEventHub } from "../src/channels/events";
import { type ChannelStore, createChannelRoutes } from "../src/channels/routes";

const stubStore = {} as unknown as ChannelStore;

function makeAuthMiddleware(
  actorId: string | null,
): MiddlewareHandler<{ Variables: AppVariables }> {
  return async (context, next) => {
    if (!actorId) {
      return context.json({ error: "Unauthorized" }, 401);
    }
    context.set("actor", {
      id: actorId,
      email: `${actorId}@example.test`,
      role: "user",
      roles: ["user"],
      isAdmin: false,
    } as unknown as AppVariables["actor"]);
    await next();
  };
}

describe("GET /events/stream (same-origin SSE)", () => {
  test("rejects unauthenticated callers with 401", async () => {
    const hub = createChannelEventHub();
    const routes = createChannelRoutes(
      stubStore,
      makeAuthMiddleware(null),
      hub,
    );
    const response = await routes.fetch(
      new Request("http://localhost/events/stream"),
    );
    expect(response.status).toBe(401);
  });

  test("streams channel activity only to the authenticated member and detaches on abort", async () => {
    const hub = createChannelEventHub();
    const routes = createChannelRoutes(
      stubStore,
      makeAuthMiddleware("user-a"),
      hub,
    );
    const controller = new AbortController();
    const response = await routes.fetch(
      new Request("http://localhost/events/stream", {
        signal: controller.signal,
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(response.headers.get("cache-control")).toContain("no-cache");

    const reader = response.body?.getReader();
    expect(reader).toBeDefined();
    const decoder = new TextDecoder();

    // First chunk is the retry directive.
    const first = await reader!.read();
    expect(decoder.decode(first.value)).toContain("retry: 2000");

    // Event for another user must not be delivered to user-a.
    hub.deliver({
      channelId: "ch-other",
      memberIds: ["user-b"],
      lastMessage: "secret",
      lastMessageAt: "2026-12-10T00:00:00.000Z",
      lastMessageAgentId: null,
    });

    // Event for user-a is delivered as an SSE data frame.
    hub.deliver({
      channelId: "ch-a",
      memberIds: ["user-a"],
      lastMessage: "hello\nworld",
      lastMessageAt: "2026-12-10T00:00:01.000Z",
      lastMessageAgentId: null,
    });

    const second = await reader!.read();
    const frame = decoder.decode(second.value);
    expect(frame).toStartWith("data: ");
    expect(frame).toContain('"channelId":"ch-a"');
    expect(frame).not.toContain("ch-other");

    controller.abort();
    const done = await reader!.read();
    expect(done.done).toBe(true);
  });
});
