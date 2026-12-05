import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { browserStateQueryOptions } from "@/lib/browser/queries";
import { useChannelEvents } from "@/lib/channels/use-channel-events";
import { computerStatusQueryOptions } from "@/lib/computers/queries";

const originalFetch = globalThis.fetch;
const originalWebSocket = globalThis.WebSocket;

beforeAll(() => GlobalRegistrator.register());
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  globalThis.WebSocket = originalWebSocket;
});
afterAll(() => GlobalRegistrator.unregister());

test("browserStateQueryOptions returns unavailable on 404 and disables poll", async () => {
  globalThis.fetch = (async () =>
    new Response(null, { status: 404 })) as unknown as typeof fetch;
  const opts = browserStateQueryOptions({ poll: true });
  const state = await opts.queryFn?.({} as never);
  expect(state?.available).toBe(false);
  expect(state?.open).toBe(false);

  const interval =
    typeof opts.refetchInterval === "function"
      ? opts.refetchInterval({ state: { data: state } } as never)
      : opts.refetchInterval;
  expect(interval).toBe(false);
});

test("browserStateQueryOptions throws on 500", async () => {
  globalThis.fetch = (async () =>
    Response.json(
      { error: "Server down" },
      { status: 500 },
    )) as unknown as typeof fetch;
  const opts = browserStateQueryOptions();
  await expect(opts.queryFn?.({} as never)).rejects.toThrow("Server down");
});

test("computerStatusQueryOptions returns absent on 404 and throws on 500", async () => {
  globalThis.fetch = (async () =>
    new Response(null, { status: 404 })) as unknown as typeof fetch;
  const okOpts = computerStatusQueryOptions("general-assistant");
  expect(await okOpts.queryFn?.({} as never)).toEqual({
    botId: "general-assistant",
    state: "absent",
  });

  globalThis.fetch = (async () =>
    Response.json(
      { error: "Status failed" },
      { status: 500 },
    )) as unknown as typeof fetch;
  await expect(okOpts.queryFn?.({} as never)).rejects.toThrow("Status failed");
});

test("useChannelEvents caps initial WebSocket handshake failures at 3", async () => {
  let socketCreations = 0;
  class FailingWebSocket {
    onopen: (() => void) | null = null;
    onmessage: ((event: MessageEvent) => void) | null = null;
    onclose: (() => void) | null = null;
    constructor(_url: string) {
      socketCreations += 1;
      queueMicrotask(() => this.onclose?.());
    }
    close() {}
  }
  globalThis.WebSocket = FailingWebSocket as unknown as typeof WebSocket;

  const qc = new QueryClient();
  function Probe() {
    useChannelEvents();
    return null;
  }
  const rootRoute = createRootRoute({ component: Probe });
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });

  render(
    createElement(
      QueryClientProvider,
      { client: qc },
      createElement(RouterProvider, { router }),
    ),
  );

  await waitFor(() => expect(socketCreations).toBe(3), { timeout: 5_000 });
  await Bun.sleep(2_200);
  expect(socketCreations).toBe(3);
});
