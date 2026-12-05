import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  spyOn,
  test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AutomationPage } from "@/components/automation/automation-page";
import { BentoCommandDeck } from "@/components/dashboard/bento-command-deck";
import { GALLERY as CARDS } from "@/components/gallery/cards";
import { GALLERY as CHARTS } from "@/components/gallery/charts";
import { SkillsPage } from "@/components/manage/skills-page";
import { agentListQueryOptions } from "@/lib/agents/queries";
import { type ComponentRecord, componentKeys } from "@/lib/components/queries";
import * as gallery from "@/lib/copilot/gallery-registry";
import { deploymentKeys } from "@/lib/deployment/queries";
import type { PluginsPage } from "@/lib/plugins/queries";
import { Route as GalleryIndexRoute } from "@/routes/_authed/settings/components-gallery/index";
import { settleReactWork } from "./settle-react-work";

const originalFetch = globalThis.fetch;

beforeAll(() => GlobalRegistrator.register({ url: "http://localhost:3010/" }));
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});
afterAll(async () => {
  await settleReactWork();
  GlobalRegistrator.unregister();
});

describe("GANGNIAGA product quality upgrades", () => {
  test("BentoCommandDeck renders single Omni-Spotlight trigger and keeps expandable details outside card action button", () => {
    const view = render(<BentoCommandDeck />);
    const spotlightButtons = view.getAllByRole("button", {
      name: /Omni-Spotlight \(Ctrl\+K\)/,
    });
    expect(spotlightButtons).toHaveLength(1);
    const details = view.container.querySelectorAll("details");
    expect(details.length).toBeGreaterThan(0);
    for (const el of details) {
      expect(el.closest("button")).toBeNull();
    }
  });

  test("Components Gallery filters by search and category and surfaces honest renderer readiness", async () => {
    const allSpecs = [...CARDS, ...CHARTS];
    const spy = spyOn(gallery, "galleryComponent").mockImplementation((name) =>
      allSpecs.find((s) => s.name === name),
    );
    const records: ComponentRecord[] = [
      {
        name: allSpecs[0]!.name,
        title: allSpecs[0]!.title,
        kind: allSpecs[0]!.kind,
        draftDescription: allSpecs[0]!.description,
        publishedDescription: allSpecs[0]!.description,
        published: true,
        publishedAt: "2026-12-03T00:00:00Z",
        updatedBy: "build",
        updatedAt: "2026-12-03T00:00:00Z",
        hasUnpublishedChanges: false,
        withheldFrom: [],
        functions: ["activity"],
      },
      {
        name: "unrenderedExternalWidget",
        title: "Unrendered Widget",
        kind: "decision",
        draftDescription: "External",
        publishedDescription: "External summary",
        published: true,
        publishedAt: "2026-12-03T00:00:00Z",
        updatedBy: "admin",
        updatedAt: "2026-12-03T00:00:00Z",
        hasUnpublishedChanges: false,
        withheldFrom: ["bot-2"],
        functions: [],
      },
    ];

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    client.setQueryData(deploymentKeys.capabilities(), {
      generativeUi: true,
      selfHostBanner: false,
      localEvaluation: false,
      edition: "team",
    });
    client.setQueryData(componentKeys.list(), records);

    const rootRoute = createRootRoute({ component: Outlet });
    const indexRoute = createRoute({
      path: "/settings/components-gallery",
      getParentRoute: () => rootRoute,
      component: GalleryIndexRoute.options.component,
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([indexRoute]),
      history: createMemoryHistory({
        initialEntries: ["/settings/components-gallery"],
      }),
    });

    try {
      const user = userEvent.setup({ document });
      const view = render(
        <QueryClientProvider client={client}>
          <RouterProvider router={router as never} />
        </QueryClientProvider>,
      );

      expect(await view.findByText("Renderer compiled")).toBeTruthy();
      expect(view.getByText("No local renderer")).toBeTruthy();
      expect(view.getByText("Access: all Bots")).toBeTruthy();
      expect(view.getByText("Restricted (1 Bot withheld)")).toBeTruthy();
      expect(view.getAllByText("Runtime not probed").length).toBeGreaterThan(0);
      expect(view.getByText("1 data source")).toBeTruthy();

      await user.click(view.getByRole("button", { name: "decision" }));
      expect(view.queryByTestId(`gallery-${allSpecs[0]!.name}`)).toBeNull();
      expect(view.getByTestId("gallery-unrenderedExternalWidget")).toBeTruthy();

      await user.type(view.getByLabelText("Search components"), "nothing-here");
      expect(view.getByText("No matching components")).toBeTruthy();
      await user.click(view.getByRole("button", { name: "Clear filters" }));
      expect(view.getByTestId(`gallery-${allSpecs[0]!.name}`)).toBeTruthy();
    } finally {
      spy.mockRestore();
    }
  });

  test("SkillsPage filters by search and assignment and flags missing tool servers", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    client.setQueryData(deploymentKeys.capabilities(), {
      generativeUi: true,
      selfHostBanner: false,
      localEvaluation: false,
      edition: "team",
    });
    client.setQueryData(agentListQueryOptions().queryKey, [
      {
        id: "bot-1",
        name: "Boss",
        title: "Supervisor",
        roleDescription: "Reviews SOPs",
        avatarSeed: "boss",
        visibility: "private",
        endpoint: null,
        builtIn: true,
        hasAuth: false,
        hasCallbackToken: false,
        hidden: false,
        pinned: false,
        systemOwned: false,
        canManage: true,
        mine: true,
        isolated: false,
        isolationActive: false,
        isolationOffReason: null,
      },
    ]);
    client.setQueryData(agentListQueryOptions(true).queryKey, []);
    client.setQueryData(["plugins", "page"], {
      catalogue: [],
      servers: [{ id: "notion" } as PluginsPage["servers"][number]],
      skills: [
        {
          id: "s1",
          slug: "sop-lookup",
          ownerUserId: null,
          title: "SOP Lookup",
          summary: "Search company SOPs",
          instructions: "Look up SOP.",
          origin: "admin",
          installedBy: null,
          grantedTo: ["bot-1"],
          tools: ["notion/search"],
        },
        {
          id: "s2",
          slug: "diagram-design",
          ownerUserId: null,
          title: "Diagram Design",
          summary: "Generate technical diagrams",
          instructions: "Draw diagram.",
          origin: "admin",
          installedBy: null,
          grantedTo: [],
          tools: ["computer-use/render"],
        },
      ],
      botsMayCallBack: true,
      redirectUri: null,
      composioConfigured: false,
      authorizesPerAction: false,
    } satisfies PluginsPage);

    const root = createRootRoute({ component: Outlet });
    const skillsRoute = createRoute({
      path: "/admin/skills",
      getParentRoute: () => root,
      component: SkillsPage,
    });
    const router = createRouter({
      routeTree: root.addChildren([skillsRoute]),
      history: createMemoryHistory({ initialEntries: ["/admin/skills"] }),
    });

    const user = userEvent.setup({ document });
    const view = render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router as never} />
      </QueryClientProvider>,
    );

    expect(await view.findByText("SOP Lookup")).toBeTruthy();
    expect(view.getByText("Diagram Design")).toBeTruthy();
    expect(view.getByText("Tool missing")).toBeTruthy();

    await user.click(view.getByRole("button", { name: "Unassigned" }));
    expect(view.queryByText("SOP Lookup")).toBeNull();
    expect(view.getByText("Diagram Design")).toBeTruthy();

    await user.click(view.getByRole("button", { name: "Assigned" }));
    expect(view.getByText("SOP Lookup")).toBeTruthy();
    expect(view.queryByText("Diagram Design")).toBeNull();
  });

  test("AutomationPage exposes Routine History tab with honest routine-only scope", async () => {
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/automation/workflows") {
          return Response.json({ workflows: [] });
        }
        if (url === "/api/routines") {
          return Response.json({
            sweep: { lastSweptAt: new Date().toISOString(), working: true },
            routines: [
              {
                id: "rt-1",
                agentId: "bot-1",
                schedule: "0 9 * * 1-5",
                timezone: "Asia/Kuala_Lumpur",
                instruction: "Daily digest",
                title: "Morning Digest",
                channel: {
                  id: "c1",
                  name: "Digest",
                  title: "Digest",
                  gone: false,
                },
                enabled: true,
                nextRunAt: new Date(Date.now() + 3600_000).toISOString(),
                lastRun: { status: "succeeded", at: new Date().toISOString() },
              },
            ],
          });
        }
        if (url === "/api/routines/rt-1/runs") {
          return Response.json({
            runs: [
              {
                id: "run-1",
                status: "succeeded",
                startedAt: new Date().toISOString(),
                finishedAt: new Date().toISOString(),
                error: null,
                source: "schedule",
              },
            ],
          });
        }
        return Response.json({ error: "not found" }, { status: 404 });
      },
      { preconnect: originalFetch.preconnect },
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const user = userEvent.setup({ document });
    const view = render(
      <QueryClientProvider client={client}>
        <AutomationPage />
      </QueryClientProvider>,
    );

    const historyTab = await view.findByRole("tab", {
      name: "Routine History",
    });
    await user.click(historyTab);
    expect(await view.findByText("Morning Digest")).toBeTruthy();
    expect(view.container.textContent).toContain(
      "workflow run history is not aggregated here",
    );
    await user.click(view.getByRole("button", { name: "Inspect" }));
    await waitFor(() => {
      expect(view.container.textContent).toContain("schedule");
    });
  });
});
