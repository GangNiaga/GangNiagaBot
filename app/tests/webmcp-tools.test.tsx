import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
} from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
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
import type { ReactNode } from "react";
import { ThemeProvider } from "@/components/theme-provider";
import { agentKeys } from "@/lib/agents/queries";
import { deploymentKeys } from "@/lib/deployment/queries";
import { pluginKeys } from "@/lib/plugins/queries";
import { setUiLanguage } from "@/lib/ui-language";
import {
  WebMcpAuthedTools,
  WebMcpRootTools,
} from "@/lib/webmcp/gangniaga-tools";
import {
  type BrowserModelContext,
  resolveBrowserModelContext,
  type WebMcpToolDefinition,
} from "@/lib/webmcp/model-context";
import { settleReactWork } from "./settle-react-work";

beforeAll(() => GlobalRegistrator.register({ url: "https://gangniaga.my/" }));
afterAll(async () => {
  await settleReactWork();
  await GlobalRegistrator.unregister();
});

type RegisteredEntry = {
  tool: WebMcpToolDefinition;
  signal?: AbortSignal;
};

let registered: Map<string, RegisteredEntry>;
let fakeContext: BrowserModelContext;

function installFakeModelContext() {
  registered = new Map();
  fakeContext = {
    registerTool(tool, options) {
      registered.set(tool.name, { tool, signal: options?.signal });
      options?.signal?.addEventListener(
        "abort",
        () => {
          registered.delete(tool.name);
        },
        { once: true },
      );
    },
    unregisterTool(name) {
      registered.delete(name);
    },
    getTools() {
      return [...registered.values()].map((entry) => entry.tool);
    },
  };
  (document as Document & { modelContext?: BrowserModelContext }).modelContext =
    fakeContext;
}

function removeFakeModelContext() {
  delete (document as Document & { modelContext?: BrowserModelContext })
    .modelContext;
  delete (navigator as Navigator & { modelContext?: BrowserModelContext })
    .modelContext;
}

beforeEach(() => {
  setUiLanguage("en");
  window.localStorage.clear();
  installFakeModelContext();
});

afterEach(() => {
  cleanup();
  removeFakeModelContext();
});

function createTestHarness(children: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
    },
  });
  queryClient.setQueryData(deploymentKeys.capabilities(), {
    generativeUi: true,
    selfHostBanner: false,
    localEvaluation: false,
    edition: "team",
    transcription: true,
    voice: false,
    channelEventsStream: true,
  });
  queryClient.setQueryData(agentKeys.list(false), [
    {
      id: "general-assistant",
      name: "General Assistant",
      title: "CEO / General Assistant",
      roleDescription: "Coordinates specialist Bots and Boardroom mandates.",
      avatarSeed: "boss",
      visibility: "public",
      endpoint: null,
      builtIn: true,
      hasAuth: false,
      hasCallbackToken: false,
      hidden: false,
      pinned: true,
      systemOwned: true,
      canManage: false,
      mine: false,
    },
  ]);
  queryClient.setQueryData(
    ["ceo", "mandates"],
    [
      {
        mandate: {
          kind: "ceo_mandate",
          mandateId: "mandate-1",
          projectId: "proj-1",
          taskId: "task-1",
          ownerUserId: "u-1",
          objective: "Prepare weekly RM0 sales summary for Boardroom review",
          budgetCapSen: 0,
          scope: "plan",
          status: "active",
          createdAt: "2026-12-10T00:00:00Z",
        },
        proposals: [],
        challenges: [],
        decisions: [],
        unlocks: [],
      },
    ],
  );
  queryClient.setQueryData(pluginKeys.page(), {
    catalogue: [],
    servers: [],
    skills: [
      {
        id: "sk-1",
        slug: "weekly-sales-check",
        title: "Weekly Sales Check",
        summary: "Summarize weekly revenue with RM0 budget guardrails.",
        ownerUserId: "u-1",
      },
    ],
    botsMayCallBack: true,
    redirectUri: null,
    composioConfigured: false,
    authorizesPerAction: false,
  });

  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider>
        {children}
        <Outlet />
      </ThemeProvider>
    ),
  });
  const paths = [
    "/",
    "/boardroom",
    "/bots",
    "/automation",
    "/capabilities/skills",
    "/customers",
    "/browser",
    "/settings",
    "/welcome",
    "/sign",
  ];
  const routeTree = rootRoute.addChildren(
    paths.map((path) =>
      createRoute({
        getParentRoute: () => rootRoute,
        path,
        component: () => <div data-testid="route-path">{path}</div>,
      }),
    ),
  );
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree,
  });
  return {
    router,
    view: render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router as never} />
      </QueryClientProvider>,
    ),
  };
}

test("app/index.html embeds the valid first-party WebMCP Origin-Trial meta tag", () => {
  const html = readFileSync(join(import.meta.dir, "..", "index.html"), "utf8");
  const match = html.match(
    /<meta[^>]*http-equiv="origin-trial"[^>]*content="([^"]+)"/,
  );
  expect(match).not.toBeNull();
  const raw = Buffer.from(match![1], "base64");
  const payloadLen = raw.readUInt32BE(65);
  const payload = JSON.parse(
    raw.subarray(69, 69 + payloadLen).toString("utf8"),
  ) as {
    origin?: string;
    feature?: string;
    isSubdomain?: boolean;
    isThirdParty?: boolean;
  };
  expect(payload.origin).toBe("https://gangniaga.my:443");
  expect(payload.feature).toBe("WebMCP");
  expect(payload.isSubdomain).toBe(true);
  expect(payload.isThirdParty).toBeUndefined();
});

test("resolveBrowserModelContext prefers document.modelContext and degrades cleanly when absent", () => {
  expect(resolveBrowserModelContext()).toBe(fakeContext);
  removeFakeModelContext();
  expect(resolveBrowserModelContext()).toBeNull();
});

test("WebMcpRootTools registers spec-compliant public tools, executes them, and aborts on unmount", async () => {
  const { router, view } = createTestHarness(<WebMcpRootTools />);
  await waitFor(() => expect(registered.size).toBe(3));

  for (const { tool } of registered.values()) {
    expect(tool.name.length).toBeLessThanOrEqual(30);
    expect(tool.description.length).toBeLessThanOrEqual(500);
    if (tool.annotations) {
      for (const value of Object.values(tool.annotations)) {
        expect(value).toBe(true);
      }
    }
  }

  expect(registered.get("get_workspace_status")?.tool.annotations).toEqual({
    readOnlyHint: true,
  });
  expect(
    registered.get("open_workspace_page")?.tool.annotations,
  ).toBeUndefined();

  const prefResult = await registered
    .get("set_display_preferences")!
    .tool.execute({ language: "bm", theme: "dark" });
  expect(prefResult).toEqual({ language: "bm", theme: "dark" });

  const navResult = await registered
    .get("open_workspace_page")!
    .tool.execute({ section: "boardroom" });
  expect(navResult).toEqual({ opened: "boardroom", path: "/boardroom" });
  expect(router.state.location.pathname).toBe("/boardroom");

  const invalidNav = await registered
    .get("open_workspace_page")!
    .tool.execute({ section: "does_not_exist" });
  expect(invalidNav).toEqual({ error: "Unknown workspace section." });

  const statusResult = (await registered
    .get("get_workspace_status")!
    .tool.execute({})) as Record<string, unknown>;
  expect(statusResult.path).toBe("/boardroom");
  expect(statusResult.language).toBe("bm");

  view.unmount();
  expect(registered.size).toBe(0);
});

test("WebMcpAuthedTools exposes bounded, untrusted-annotated workspace tools only inside authed scope", async () => {
  const { router, view } = createTestHarness(<WebMcpAuthedTools />);
  await waitFor(() => expect(registered.size).toBe(4));

  for (const name of ["list_bots", "list_boardroom_mandates", "list_skills"]) {
    const entry = registered.get(name);
    expect(entry).toBeDefined();
    expect(entry?.tool.annotations).toEqual({
      readOnlyHint: true,
      untrustedContentHint: true,
    });
  }

  const bots = (await registered
    .get("list_bots")!
    .tool.execute({ query: "CEO", limit: 5 })) as {
    total: number;
    shown: number;
    items: Array<{ id: string }>;
  };
  expect(bots.total).toBe(1);
  expect(bots.shown).toBe(1);
  expect(JSON.stringify(bots).length).toBeLessThanOrEqual(1500);

  const mandates = (await registered
    .get("list_boardroom_mandates")!
    .tool.execute({ status: "active" })) as {
    total: number;
    items: Array<{ mandateId: string; budgetCap: string }>;
  };
  expect(mandates.total).toBe(1);
  expect(mandates.items[0]?.mandateId).toBe("mandate-1");
  expect(JSON.stringify(mandates).length).toBeLessThanOrEqual(1500);

  const skills = (await registered
    .get("list_skills")!
    .tool.execute({ query: "weekly", source: "saved" })) as {
    total: number;
    items: Array<{ slug: string }>;
  };
  expect(skills.total).toBe(1);
  expect(skills.items[0]?.slug).toBe("weekly-sales-check");
  expect(JSON.stringify(skills).length).toBeLessThanOrEqual(1500);

  const initMandate = await registered
    .get("initiate_ceo_mandate")!
    .tool.execute({});
  expect(router.state.location.pathname).toBe("/boardroom");
  expect((initMandate as { opened: string }).opened).toBe("boardroom");

  view.unmount();
  expect(registered.size).toBe(0);
});
