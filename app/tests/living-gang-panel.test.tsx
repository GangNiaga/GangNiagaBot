import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, waitFor } from "@testing-library/react";
import { LivingGangPanel } from "@/components/agents/living-gang";

function renderLivingGang(client: QueryClient) {
  const rootRoute = createRootRoute({ component: LivingGangPanel });
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
}

const originalFetch = globalThis.fetch;

beforeAll(() => GlobalRegistrator.register({ url: "http://localhost/" }));
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});
afterAll(async () => GlobalRegistrator.unregister());

describe("LIVE-03: LivingGangPanel Virtual Office & Project Room presentation", () => {
  test("renders authorized roster, scoped working/waiting status, and real room/bot navigation links without invented activity", async () => {
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url === "/api/agents") {
          return Response.json({
            agents: [
              {
                id: "general-assistant",
                name: "Chief Coordinator",
                avatarSeed: "general-assistant",
                hidden: false,
              },
              {
                id: "finance-specialist",
                name: "Finance Broker",
                avatarSeed: "finance-specialist",
                hidden: false,
              },
              {
                id: "spoofed-bot",
                name: "Copied Seed Bot",
                avatarSeed: "general-assistant",
                hidden: false,
              },
              {
                id: "developer",
                name: "Hidden Engineer",
                avatarSeed: "developer",
                hidden: true,
              },
            ],
          });
        }
        if (url === "/api/bots/attention") {
          return Response.json({
            bots: [
              {
                agentId: "general-assistant",
                name: "Chief Coordinator",
                questions: 0,
                approvals: 0,
                handoffs: 0,
                unread: 0,
                paused: false,
                notify: "all",
                items: 0,
                tasks: { running: 1, ready: 0, failed: 0, needsInput: 0 },
              },
              {
                agentId: "finance-specialist",
                name: "Finance Broker",
                questions: 0,
                approvals: 1,
                handoffs: 0,
                unread: 0,
                paused: false,
                notify: "all",
                items: 1,
                tasks: { running: 0, ready: 0, failed: 0, needsInput: 1 },
              },
            ],
          });
        }
        if (url === "/api/bots/general-assistant/activity") {
          return Response.json({
            activity: {
              inProgress: [],
              scheduled: [],
              completed: [],
              localRuntimeActive: true,
            },
          });
        }
        if (url === "/api/bots/finance-specialist/activity") {
          return Response.json({
            activity: {
              inProgress: [],
              scheduled: [],
              completed: [],
            },
          });
        }
        return new Response("Not found", { status: 404 });
      },
      { preconnect: originalFetch.preconnect },
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const rendered = renderLivingGang(client);

    await waitFor(() => {
      expect(rendered.container.textContent).toContain("THE BOSS");
      expect(rendered.container.textContent).toContain("Active runtime turn");
    });

    // Authorized mapped Bots render; spoofed seed and hidden Bot are excluded
    expect(rendered.container.textContent).toContain("THE BROKER");
    expect(rendered.container.textContent).toContain("Approval needed");
    expect(rendered.container.textContent).not.toContain("Copied Seed Bot");
    expect(rendered.container.textContent).not.toContain("Hidden Engineer");

    // Actual navigation links for Boardroom, Bots roster, and individual Bot rooms
    const hrefs = Array.from(rendered.container.querySelectorAll("a")).map(
      (a) => a.getAttribute("href"),
    );
    expect(hrefs).toContain("/boardroom");
    expect(hrefs).toContain("/bots");
    expect(hrefs).toContain("/bots/general-assistant");
    expect(hrefs).toContain("/bots/finance-specialist");
  });

  test("fails closed on unauthorized 401/403 roster fetch without inventing agents or activity", async () => {
    globalThis.fetch = Object.assign(
      async () => Response.json({ error: "Unauthorized" }, { status: 403 }),
      { preconnect: originalFetch.preconnect },
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const rendered = renderLivingGang(client);

    await waitFor(() => {
      expect(rendered.container.textContent).toContain(
        "Workforce status unavailable.",
      );
    });
    expect(rendered.container.textContent).not.toContain("Active runtime turn");
  });

  test("fails closed to Status unavailable when activity snapshot is absent or unauthorized", async () => {
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url === "/api/agents") {
          return Response.json({
            agents: [
              {
                id: "general-assistant",
                name: "Chief Coordinator",
                avatarSeed: "general-assistant",
                hidden: false,
              },
            ],
          });
        }
        if (url === "/api/bots/attention") {
          return Response.json({
            bots: [
              {
                agentId: "general-assistant",
                name: "Chief Coordinator",
                questions: 0,
                approvals: 0,
                handoffs: 0,
                unread: 0,
                paused: false,
                notify: "all",
                items: 0,
                tasks: { running: 0, ready: 0, failed: 0, needsInput: 0 },
              },
            ],
          });
        }
        // Activity endpoint fails with 403 / unavailable
        return Response.json({ error: "Forbidden" }, { status: 403 });
      },
      { preconnect: originalFetch.preconnect },
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const rendered = renderLivingGang(client);

    await waitFor(() => {
      expect(rendered.container.textContent).toContain("THE BOSS");
      expect(rendered.container.textContent).toContain("Status unavailable");
    });
    expect(rendered.container.textContent).not.toContain("Active runtime turn");
  });
});
