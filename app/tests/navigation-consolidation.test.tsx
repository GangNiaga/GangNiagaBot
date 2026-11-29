import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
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
import { cleanup, render, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { AppSidebar } from "@/components/app-sidebar/app-sidebar";
import { RoutinesList } from "@/components/routines/routines-list";
import { SidebarProvider } from "@/components/ui/sidebar";
import { LEGACY_PAGES, legacyAgentsTarget } from "@/lib/agents/legacy-routes";
import { agentKeys } from "@/lib/agents/queries";
import { authKeys } from "@/lib/auth/queries";
import { botLifecycleKeys } from "@/lib/bot-lifecycle/queries";
import { channelKeys } from "@/lib/channels/queries";
import { deploymentKeys } from "@/lib/deployment/queries";
import { personalAdminRedirect } from "@/lib/manage-paths";
import {
  groupedNavigationFor,
  navigationFor,
  STUDIO_NAV_ITEM,
} from "@/lib/navigation";
import { routineKeys } from "@/lib/routines/queries";
import { userPreferencesQueryOptions } from "@/lib/settings/message-list";
import { settleReactWork } from "./settle-react-work";

class OfflineWebSocket extends EventTarget {
  readyState = 0;
  close() {}
  send() {}
}

const originalFetch = globalThis.fetch;
const originalWebSocket = globalThis.WebSocket;
const clients: QueryClient[] = [];

beforeAll(() => {
  GlobalRegistrator.register({ url: "http://localhost/" });
  globalThis.WebSocket = OfflineWebSocket as unknown as typeof WebSocket;
});

beforeEach(() => {
  globalThis.fetch = Object.assign(
    async () => Response.json({ error: "not served" }, { status: 404 }),
    { preconnect: originalFetch.preconnect },
  );
});

afterEach(() => {
  cleanup();
  for (const client of clients) client.clear();
  clients.length = 0;
  globalThis.fetch = originalFetch;
});

afterAll(async () => {
  await settleReactWork();
  globalThis.WebSocket = originalWebSocket;
  GlobalRegistrator.unregister();
});

function renderInRouter(element: React.ReactElement, queryClient: QueryClient) {
  clients.push(queryClient);
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => element,
    }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

test("navigationFor and groupedNavigationFor preserve team/personal and admin/member scopes including /studio", () => {
  const toPath = (item: { kind?: string; id: string; to?: string }) =>
    item.kind === "dialog" ? item.id : item.to;

  const adminTeam = groupedNavigationFor("admin", "team");
  expect(adminTeam.work.map(toPath)).toEqual([
    "/studio",
    "/bots",
    "/routines",
  ]);
  expect(adminTeam.capabilities.map(toPath)).toEqual([
    "/capabilities",
    "/connections",
  ]);
  expect(adminTeam.account.map((i) => i.id)).toEqual(["admin", "settings"]);

  const memberTeam = groupedNavigationFor("user", "team");
  expect(memberTeam.account.map((i) => i.id)).toEqual(["settings"]);

  const personal = groupedNavigationFor("admin", "personal");
  expect(personal.work.map(toPath)).toEqual([
    "/studio",
    "/bots",
    "/routines",
  ]);
  expect(personal.capabilities.map(toPath)).toEqual(["/connections"]);
  expect(personal.account.map((i) => i.id)).toEqual([
    "team-features",
    "settings",
  ]);

  expect(navigationFor("user", "team").map((i) => i.id)).toEqual([
    "bots",
    "routines",
    "capabilities",
    "connections",
    "settings",
  ]);
  expect(STUDIO_NAV_ITEM.to).toBe("/studio");
});

test("AppSidebar exposes grouped Workspace (/studio) and primary footer links with role parity", async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  queryClient.setQueryData(deploymentKeys.capabilities(), {
    generativeUi: true,
    selfHostBanner: false,
    localEvaluation: false,
    edition: "team",
  });
  queryClient.setQueryData(authKeys.currentUser(), {
    id: "u1",
    name: "Amina",
    email: "amina@example.com",
    role: "user",
    onboarding: null,
  });
  queryClient.setQueryData(userPreferencesQueryOptions("u1").queryKey, {
    messageListEmphasis: "thread",
    selfHostBannerDismissed: true,
    narration: null,
    skin: "openbot",
    proactive: "on",
  });
  queryClient.setQueryData(agentKeys.list(false), []);
  queryClient.setQueryData(botLifecycleKeys.attention, {
    bots: [],
    lastPingId: null,
  });
  queryClient.setQueryData(channelKeys.list(), {
    pages: [{ channels: [], nextCursor: null }],
    pageParams: [""],
  });

  const view = renderInRouter(
    <SidebarProvider>
      <AppSidebar />
    </SidebarProvider>,
    queryClient,
  );

  const studioLink = await view.findByRole("link", { name: "Studio" });
  expect(studioLink.getAttribute("href")).toBe("/studio");

  const footer = view.container.querySelector<HTMLElement>(
    '[data-sidebar="footer"]',
  );
  expect(footer).toBeTruthy();
  expect(
    within(footer!).getByRole("link", { name: "Bots" }).getAttribute("href"),
  ).toBe("/bots");
  expect(
    within(footer!)
      .getByRole("link", { name: "Routines" })
      .getAttribute("href"),
  ).toBe("/routines");
});

test("legacy routes and personalAdminRedirect resolve canonical destinations", () => {
  expect(legacyAgentsTarget({})).toEqual({ to: "/bots", replace: true });
  expect(legacyAgentsTarget({ new: true })).toEqual({
    to: "/bots",
    search: { new: true },
    replace: true,
  });
  expect(legacyAgentsTarget({ agent: "finance-specialist" })).toEqual({
    to: "/bots/$agentId",
    params: { agentId: "finance-specialist" },
    replace: true,
  });

  expect(LEGACY_PAGES).toEqual({
    "/approvals": "/settings/approvals",
    "/memory": "/capabilities/memory",
    "/reachability": "/settings/notifications",
    "/responsibilities": "/bots",
    "/group/new": "/channel/new",
  });

  expect(personalAdminRedirect("/admin/plugins")).toBe("/connections");
  expect(personalAdminRedirect("/admin/plugins/composio")).toBe(
    "/connections/browse/composio",
  );
  expect(personalAdminRedirect("/admin/credentials/new")).toBe(
    "/settings/credentials/new",
  );
  expect(personalAdminRedirect("/admin/computers")).toBe("/settings/computer");
  expect(personalAdminRedirect("/admin/audit")).toBe("/settings/activity");
  expect(personalAdminRedirect("/admin/people")).toBe("/settings");
});

test("RoutinesList offers scoped Bot and status filters on global /routines and hides Bot filter when agentId is fixed", async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  queryClient.setQueryData(agentKeys.list(false), [
    { id: "bot-a", name: "Alpha Bot", avatarSeed: "a" },
    { id: "bot-b", name: "Beta Bot", avatarSeed: "b" },
  ]);
  queryClient.setQueryData(agentKeys.list(true), []);
  queryClient.setQueryData(routineKeys.list(), {
    sweep: { lastSweptAt: new Date().toISOString() },
    routines: [
      {
        id: "r1",
        agentId: "bot-a",
        title: "Morning Digest",
        schedule: "0 9 * * 1-5",
        timezone: "Asia/Kuala_Lumpur",
        instruction: "Summarize daily sales",
        enabled: true,
        nextRunAt: new Date(Date.now() + 3600_000).toISOString(),
        lastRun: null,
        channel: { id: "c1", title: "Digest", gone: false },
      },
      {
        id: "r2",
        agentId: "bot-b",
        title: "Nightly Audit",
        schedule: "0 22 * * *",
        timezone: "Asia/Kuala_Lumpur",
        instruction: "Check anomalies",
        enabled: false,
        nextRunAt: new Date(Date.now() + 7200_000).toISOString(),
        lastRun: null,
        channel: { id: "c2", title: "Audit", gone: false },
      },
    ],
  });

  const user = userEvent.setup({ document });
  const globalView = renderInRouter(<RoutinesList />, queryClient);

  expect(await globalView.findByText("Morning Digest")).toBeTruthy();
  expect(globalView.getByText("Nightly Audit")).toBeTruthy();

  await user.click(globalView.getByRole("button", { name: "Paused" }));
  expect(globalView.queryByText("Morning Digest")).toBeNull();
  expect(globalView.getByText("Nightly Audit")).toBeTruthy();

  await user.click(globalView.getByRole("button", { name: "All statuses" }));
  await user.selectOptions(
    globalView.getByRole("combobox", { name: "Filter routines by Bot" }),
    "bot-a",
  );
  await waitFor(() => {
    expect(globalView.getByText("Morning Digest")).toBeTruthy();
    expect(globalView.queryByText("Nightly Audit")).toBeNull();
  });

  cleanup();
  const scopedView = renderInRouter(
    <RoutinesList agentId="bot-a" />,
    queryClient,
  );
  expect(await scopedView.findByText("Morning Digest")).toBeTruthy();
  expect(scopedView.queryByText("Nightly Audit")).toBeNull();
  expect(
    scopedView.queryByRole("combobox", { name: "Filter routines by Bot" }),
  ).toBeNull();
});
