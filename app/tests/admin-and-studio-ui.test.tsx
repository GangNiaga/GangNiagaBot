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
import { act, cleanup, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { FeatureReadinessPanel } from "@/components/admin/feature-readiness";
import { PluginsListPage } from "@/components/manage/plugins-list-page";
import { classifyLauncherInput } from "@/components/studio/studio-launcher";
import { StudioStage } from "@/components/studio/studio-stage";
import { type PluginsPage, pluginKeys } from "@/lib/plugins/queries";
import { setUiLanguage } from "@/lib/ui-language";

const originalFetch = globalThis.fetch;

beforeAll(() => {
  GlobalRegistrator.register({ url: "http://localhost:3010/" });
});

beforeEach(() => {
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/admin/status")) {
        return Response.json({ status: "ok" });
      }
      if (url.includes("/api/computers/fleet")) {
        return Response.json({
          isolation: "shared",
          computers: [{ computer: "bot-1", running: true }],
        });
      }
      if (url.includes("/api/computers/policy")) {
        return Response.json({ mode: "enforce", deny: [], allow: [] });
      }
      if (url.includes("/api/admin/credentials")) {
        return Response.json({ credentials: [{ id: "cred-1" }] });
      }
      if (url.includes("/api/approvals")) {
        return Response.json({ enabled: true, requests: [] });
      }
      if (url.includes("/api/components")) {
        return Response.json([{ name: "summary", published: true }]);
      }
      if (url.includes("/api/admin/people")) {
        return Response.json({ people: [{ id: "u1" }] });
      }
      if (url.includes("/api/admin/audit-events")) {
        return Response.json({ events: [] });
      }
      if (url.includes("/api/setup")) {
        return Response.json({
          checklist: {
            rows: [
              {
                id: "intelligence",
                status: "ready",
                ready: true,
                detail: "Ready",
              },
              { id: "model", status: "ready", ready: true, detail: "Ready" },
              {
                id: "computer",
                status: "ready",
                ready: true,
                detail: "Ready",
              },
              {
                id: "apps",
                status: "needs_setup",
                ready: false,
                detail: "Needs Composio key",
              },
            ],
          },
        });
      }
      if (url.includes("/api/plugins/connections")) {
        return Response.json({ connections: [] });
      }
      if (url.includes("/api/plugins/requests")) {
        return Response.json({ requests: [] });
      }
      if (url.includes("/api/plugins")) {
        return Response.json({
          catalogue: [],
          servers: [],
          skills: [],
          botsMayCallBack: true,
          redirectUri: null,
          composioConfigured: false,
          authorizesPerAction: false,
        });
      }
      if (url.includes("/api/admin/learning/overview")) {
        return Response.json({
          overview: {
            configuration: "configured",
            pendingThreadCount: 0,
            latestRunStatus: "succeeded",
          },
        });
      }
      if (url.includes("/api/proactive/settings")) {
        return Response.json({ allowed: true, settings: [] });
      }
      if (url.includes("/api/admin/identity-providers")) {
        return Response.json({ providers: [] });
      }
      if (url.includes("/api/admin/organization-templates")) {
        return Response.json({
          templates: [{ id: "gangniaga-internal" }],
          roles: [],
          departments: [],
        });
      }
      if (url.includes("/api/computers/bot-offline/status")) {
        return Response.json({ botId: "bot-offline", state: "absent" });
      }
      if (url.includes("/api/computers/bot-broken/status")) {
        return Response.json({
          botId: "bot-broken",
          state: "unreachable",
        });
      }
      return Response.json({ error: "unmocked" }, { status: 404 });
    },
    { preconnect: originalFetch.preconnect },
  );
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  setUiLanguage("en");
});

afterAll(() => {
  GlobalRegistrator.unregister();
});

function renderWithRouter(element: React.ReactElement, client?: QueryClient) {
  const queryClient =
    client ??
    new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
      },
    });
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => element,
    }),
    history: createMemoryHistory({ initialEntries: ["/admin"] }),
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

test("FeatureReadinessPanel renders live telemetry progress and filters Needs Action items", async () => {
  const view = renderWithRouter(<FeatureReadinessPanel />);

  expect(await view.findByText("Feature Readiness Panel")).toBeTruthy();
  await waitFor(() => {
    expect(view.getByText(/\d+\/15 \(\d+%\)/)).toBeTruthy();
  });

  const user = userEvent.setup({ document });
  await user.click(view.getByRole("button", { name: "Needs Action" }));
  expect(
    view.queryByText("No features in this category require attention."),
  ).toBeNull();
  expect(view.container.textContent).toContain("Needs Setup");
});

test("readiness labels, summaries and filters follow the display language", async () => {
  const view = renderWithRouter(<FeatureReadinessPanel />);
  expect(
    await view.findByText("1 organization templates ready for deployment."),
  ).toBeTruthy();
  act(() => setUiLanguage("bm"));
  expect(
    view.getByRole("heading", { name: "Panel kesediaan fungsi" }),
  ).toBeTruthy();
  expect(view.getByText("1 templat organisasi sedia digunakan.")).toBeTruthy();
  expect(view.getByRole("button", { name: "Perlu tindakan" })).toBeTruthy();
  expect(
    view.queryByText("1 organization templates ready for deployment."),
  ).toBeNull();
});

test("PluginsListPage shows capability telemetry strip and filters connected servers", async () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
    },
  });
  const page: PluginsPage = {
    catalogue: [
      {
        key: "exa",
        title: "Exa",
        vendor: "Exa",
        summary: "Web search",
        docsUrl: "https://example.com/exa",
        auth: "none",
        perInstance: false,
      },
      {
        key: "notion",
        title: "Notion",
        vendor: "Notion",
        summary: "Docs & wikis",
        docsUrl: "https://example.com/notion",
        auth: "user-oauth",
        perInstance: false,
      },
    ],
    servers: [
      {
        id: "gangniaga-finance",
        title: "GangNiaga Finance",
        vendor: "GangNiaga",
        url: "builtin://gangniaga-finance",
        summary: "DuitNow QR & B2B invoicing",
        docsUrl: "",
        provenance: "first-party",
        hasCredential: false,
        toolsRefreshedAt: null,
        lastError: null,
        addedBy: null,
        dynamicClient: false,
        authScheme: null,
        withdrawn: [],
        accountMode: null,
        sharedVendorConnected: false,
        ownerGrants: "admin",
        ownerGrantsChosen: null,
        tools: [
          {
            serverId: "gangniaga-finance",
            name: "finance_generate_duitnow_qr",
            description: "Generate DuitNow QR",
            inputSchema: {},
            ref: "gangniaga-finance/finance_generate_duitnow_qr",
            effect: "read",
            destructive: false,
            grantedTo: ["finance-specialist"],
          },
        ],
      },
      {
        id: "exa",
        title: "Exa",
        vendor: "Exa",
        url: "https://mcp.exa.ai/mcp",
        summary: "Web research",
        docsUrl: "https://example.com/exa",
        provenance: "first-party",
        hasCredential: false,
        toolsRefreshedAt: null,
        lastError: null,
        addedBy: null,
        dynamicClient: false,
        authScheme: null,
        withdrawn: [],
        accountMode: null,
        sharedVendorConnected: false,
        ownerGrants: "admin",
        ownerGrantsChosen: null,
        tools: [],
      },
    ],
    skills: [],
    botsMayCallBack: true,
    redirectUri: null,
    composioConfigured: false,
    authorizesPerAction: false,
  };
  queryClient.setQueryData(pluginKeys.page(), page);

  const view = renderWithRouter(<PluginsListPage />, queryClient);
  expect(await view.findByText("2 Connected")).toBeTruthy();
  expect(view.getByText("1 tool loaded")).toBeTruthy();
  expect(view.getByText("2 auto-loaded")).toBeTruthy();

  const user = userEvent.setup({ document });
  const filterInput = view.getByRole("searchbox", { name: "Filter plugins" });
  await user.type(filterInput, "DuitNow");

  expect(view.queryByTestId("plugin-gangniaga-finance")).not.toBeNull();
  expect(view.queryByTestId("plugin-exa")).toBeNull();
});

test("StudioStage supports ARIA tablist switching, blocks recursive /studio preview, and shows honest disconnected states", async () => {
  const user = userEvent.setup({ document });
  const view = render(<StudioStage initialPreviewUrl="about:blank" />);

  const tablist = view.getByRole("tablist", { name: "Studio Stage views" });
  const tabs = view.getAllByRole("tab");
  expect(tablist).toBeTruthy();
  expect(tabs.length).toBeGreaterThanOrEqual(1);
  expect(tabs[0].getAttribute("aria-selected")).toBe("true");
  expect(view.queryByText("Studio Active")).toBeNull();
  expect(view.getByText("No Bot selected")).toBeTruthy();

  const urlInput = view.getByRole("textbox", { name: "Preview URL" });
  await user.clear(urlInput);
  await user.type(urlInput, "http://localhost:3010/studio{enter}");

  expect(await view.findByText("Studio recursion guard active")).toBeTruthy();
  await user.click(
    view.getByRole("button", { name: "Load Home Command Deck (/)" }),
  );
  expect(view.queryByText("Studio recursion guard active")).toBeNull();

  tabs[0].focus();
  await user.click(view.getByRole("button", { name: "New tab" }));
  await user.click(view.getByRole("button", { name: "Bot Terminal" }));
  expect(
    view.getByRole("tab", { name: "Bot Terminal", selected: true }),
  ).toBeTruthy();
  expect(view.getByText("No Bot computer selected")).toBeTruthy();
  expect(view.queryByText("Dark OLED Engine Connected")).toBeNull();

  await user.click(view.getByRole("button", { name: "New tab" }));
  await user.click(view.getByRole("button", { name: "Example Diff" }));
  expect(
    view.getByRole("tab", { name: "Example Diff", selected: true }),
  ).toBeTruthy();
  expect(view.getByText("Example diff")).toBeTruthy();
  expect(view.getByText("Sample Preview")).toBeTruthy();
  expect(view.getByText("Example Diff (Sample Preview)")).toBeTruthy();
  expect(
    view.getByRole("combobox", { name: "Select example diff file" }),
  ).toBeTruthy();

  await user.click(view.getByRole("button", { name: "New tab" }));
  await user.click(view.getByRole("button", { name: "Computer Screen" }));
  expect(
    view.getByRole("tab", { name: "Computer Screen", selected: true }),
  ).toBeTruthy();
  expect(view.getByText("No Bot computer selected")).toBeTruthy();
  expect(view.queryByText(/FLEET RUNNER VISION/)).toBeNull();
});

test("StudioStage reports unreachable and offline computers without terminal success or green dot", async () => {
  const user = userEvent.setup({ document });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const unreachableView = renderWithRouter(
    <StudioStage agentId="bot-broken" initialPreviewUrl="about:blank" />,
    queryClient,
  );

  expect(await unreachableView.findByText("Computer unreachable")).toBeTruthy();
  await user.click(unreachableView.getByRole("button", { name: "New tab" }));
  await user.click(
    unreachableView.getByRole("button", { name: "Bot Terminal" }),
  );
  expect(
    unreachableView.getAllByText("Computer unreachable").length,
  ).toBeGreaterThanOrEqual(1);
  expect(unreachableView.queryByText("Studio Active")).toBeNull();
  expect(unreachableView.queryByText("Connected")).toBeNull();

  cleanup();
  const offlineClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const offlineView = renderWithRouter(
    <StudioStage agentId="bot-offline" initialPreviewUrl="about:blank" />,
    offlineClient,
  );
  expect(await offlineView.findByText("Computer offline")).toBeTruthy();
  await user.click(offlineView.getByRole("button", { name: "New tab" }));
  await user.click(
    offlineView.getByRole("button", { name: "Computer Screen" }),
  );
  expect(
    offlineView.getAllByText("Computer offline").length,
  ).toBeGreaterThanOrEqual(1);
  expect(offlineView.queryByText("Studio Active")).toBeNull();
});

test("New tab opens the Bot browser, side chat and existing views without changing the main route", async () => {
  const user = userEvent.setup({ document });
  const view = render(<StudioStage />);
  expect(
    view.getByRole("tab", { name: "New tab", selected: true }),
  ).toBeTruthy();
  const address = view.getByRole("textbox", { name: "Browser address" });
  await user.type(address, "javascript:alert(1){enter}");
  expect(view.getByRole("alert")).toBeTruthy();
  await user.clear(address);
  await user.type(address, "example.com{enter}");
  expect(
    view.getByRole("tab", { name: "Browser", selected: true }),
  ).toBeTruthy();
  await user.click(view.getByRole("button", { name: "New tab" }));
  await user.click(view.getByRole("button", { name: "Side chat" }));
  expect(
    view.getByRole("tab", { name: "Side chat", selected: true }),
  ).toBeTruthy();
  await user.click(view.getByRole("button", { name: "Close Side chat" }));
  expect(
    view.getByRole("tab", { name: "Browser", selected: true }),
  ).toBeTruthy();
  await user.click(view.getByRole("button", { name: "Close Browser" }));
  expect(
    view.getByRole("tab", { name: "New tab", selected: true }),
  ).toBeTruthy();
});

test("StudioLauncher routes local HTTP addresses and source/config filenames accurately", async () => {
  expect(classifyLauncherInput("localhost:3000")).toEqual({
    kind: "url",
    url: "http://localhost:3000/",
  });
  expect(classifyLauncherInput("127.0.0.1:8081/api")).toEqual({
    kind: "url",
    url: "http://127.0.0.1:8081/api",
  });
  expect(classifyLauncherInput("schema.sql")).toEqual({
    kind: "files",
    query: "schema.sql",
  });
  expect(classifyLauncherInput(".env")).toEqual({
    kind: "files",
    query: ".env",
  });
  expect(classifyLauncherInput("Cargo.toml")).toEqual({
    kind: "files",
    query: "Cargo.toml",
  });
  expect(classifyLauncherInput("https://user:pass@example.com").kind).toBe(
    "error",
  );

  const user = userEvent.setup({ document });
  const view = render(<StudioStage />);
  const address = view.getByRole("textbox", { name: "Browser address" });
  await user.type(address, "schema.sql{enter}");
  expect(view.getByRole("tab", { name: "Files", selected: true })).toBeTruthy();
});

test("StudioStage preserves open workspace tabs when parentChannelId changes for the same Bot", async () => {
  const user = userEvent.setup({ document });
  const view = render(<StudioStage agentId="bot-1" />);
  const address = view.getByRole("textbox", { name: "Browser address" });
  await user.type(address, "localhost:3000{enter}");
  expect(
    view.getByRole("tab", { name: "Browser", selected: true }),
  ).toBeTruthy();

  view.rerender(<StudioStage agentId="bot-1" parentChannelId="channel-new" />);
  expect(
    view.getByRole("tab", { name: "Browser", selected: true }),
  ).toBeTruthy();
  expect(view.getByText("http://localhost:3000/")).toBeTruthy();
});
