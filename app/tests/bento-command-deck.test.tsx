import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import {
  cleanup,
  fireEvent,
  render,
  within,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import {
  BentoCommandDeck,
  buildEmvCoDuitNowPayload,
  LiveSystemTelemetryPill,
  type FeatureMode,
  FEATURE_MODES,
  FEATURE_CARDS,
} from "@/components/dashboard/bento-command-deck";
import { StudioCanvas } from "@/components/studio/studio-canvas";

const realFetch = globalThis.fetch;

beforeAll(() => {
  GlobalRegistrator.register({ url: "http://localhost/" });
});

afterEach(() => {
  cleanup();
  globalThis.fetch = realFetch;
});

afterAll(async () => {
  GlobalRegistrator.unregister();
});

function installMockFetch(options: { failStudio?: boolean } = {}) {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    if (options.failStudio) {
      return new Response("Unavailable", { status: 503 });
    }
    if (url.includes("/api/plugins")) {
      return Response.json({
        servers: [
          { id: "gangniaga-finance", tools: [{}, {}, {}, {}] },
          { id: "commerce-marketing", tools: [{}, {}, {}, {}, {}, {}, {}] },
        ],
        skills: [{ slug: "duitnow-qr-generator" }],
      });
    }
    if (url.includes("/api/setup")) {
      return Response.json({
        checklist: {
          rows: [
            {
              id: "model",
              title: "Model provider",
              status: "ready",
              ready: true,
              detail: "Model ready",
            },
          ],
        },
      });
    }
    if (url.includes("/api/computers/fleet")) {
      return Response.json({
        isolation: "shared",
        computers: [{ computer: "bot-1", running: false }],
      });
    }
    if (url.includes("/api/agents")) {
      return Response.json({
        agents: [
          {
            id: "finance-specialist",
            name: "Finance Specialist",
            title: "Finance",
            roleDescription: "Handles DuitNow QR and invoicing",
            avatarSeed: "finance",
            visibility: "public",
            endpoint: null,
            builtIn: true,
            hasAuth: false,
            hasCallbackToken: false,
            hidden: false,
            pinned: false,
            systemOwned: true,
            canManage: true,
            mine: true,
            isolated: false,
            isolationActive: false,
            isolationOffReason: null,
          },
        ],
      });
    }
    if (url.includes("/api/channels")) {
      return Response.json({ channels: [], nextCursor: null });
    }
    if (url.includes("/api/suggestions")) {
      return Response.json({ suggestions: [] });
    }
    return new Response("Not found", { status: 404 });
  }) as typeof fetch;
}

function renderWithProviders(element: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => element,
    }),
    history: createMemoryHistory({ initialEntries: ["/studio"] }),
  });
  return render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

test("BentoCommandDeck renders mode selector + unified cards for ringkas mode", () => {
  installMockFetch();
  const calls: Array<{ text: string; agentId?: string }> = [];
  const view = render(
    <BentoCommandDeck
      onRunPrompt={(text, agentId) => calls.push({ text, agentId })}
    />,
  );

  // Mode selector renders with all three mode options
  FEATURE_MODES.forEach((m) => {
    expect(view.getByText(m.label)).toBeTruthy();
  });

  // Ringkas mode shows cards whose mode includes "ringkas"
  const ringkasCards = FEATURE_CARDS.filter((c) =>
    Array.isArray(c.mode) ? c.mode.includes("ringkas") : c.mode === "ringkas",
  );
  expect(ringkasCards.length).toBeGreaterThan(0);
  ringkasCards.forEach((card) => {
    expect(view.getByText(card.title)).toBeTruthy();
  });

  // Cards not in ringkas mode are hidden
  const nonRingkasCards = FEATURE_CARDS.filter(
    (c) =>
      !(Array.isArray(c.mode)
        ? c.mode.includes("ringkas")
        : c.mode === "ringkas"),
  );
  nonRingkasCards.forEach((card) => {
    expect(view.queryByText(card.title)).toBeNull();
  });
});

test("BentoCommandDeck switches modes and filters cards accordingly", () => {
  installMockFetch();
  const view = render(<BentoCommandDeck />);

  // Default is ringkas
  expect(view.getByText("DuitNow QR & B2B Invois Studio")).toBeTruthy();
  expect(view.queryByText("Dual-Pane Studio Canvas")).toBeNull();

  // Switch to pakar mode
  fireEvent.click(view.getByText("Pakar"));
  expect(view.getByText("Dual-Pane Studio Canvas")).toBeTruthy();
  expect(view.queryByText("Cipta Kemahiran & Ejen AI")).toBeTruthy();
});

test("Interactive DuitNow QR Drawer updates deterministic EMVCo payload and CRC-16", async () => {
  installMockFetch();
  const user = userEvent.setup({ document });
  const view = render(<BentoCommandDeck />);
  await user.click(view.getByText("DuitNow QR & B2B Invois Studio"));

  const amountInput = view.getByLabelText("Amount (MYR)") as HTMLInputElement;
  const refInput = view.getByLabelText("Invoice Reference") as HTMLInputElement;
  await user.clear(amountInput);
  await user.type(amountInput, "299.00");
  await user.clear(refInput);
  await user.type(refInput, "INV-RM299");

  const expected = buildEmvCoDuitNowPayload({
    merchantName: "GANGNIAGA SDN BHD",
    merchantAccount: "MY-DUITNOW-88990011",
    amountMyr: "299.00",
    reference: "INV-RM299",
  });
  await waitFor(() => {
    expect(view.getByTestId("emvco-payload").textContent).toBe(expected);
  });
  expect(expected).toContain("com.paynet.duitnow");
  expect(expected).toContain("5802MY");
  expect(expected).toContain("5303458");
  expect(expected).toContain("INV-RM299");
});

test("Ctrl+K Omni-Spotlight filters derived GangNiaga cards and runs selection", async () => {
  installMockFetch();
  const calls: Array<{ text: string; agentId?: string }> = [];
  const view = render(
    <BentoCommandDeck
      onRunPrompt={(text, agentId) => calls.push({ text, agentId })}
    />,
  );

  fireEvent.keyDown(window, { key: "k", ctrlKey: true });
  const search = view.getByLabelText(
    "Search skills, coworkers, or studio actions",
  ) as HTMLInputElement;
  fireEvent.change(search, { target: { value: "@finance-specialist" } });

  await waitFor(() => {
    expect(view.getByText("@finance-specialist")).toBeTruthy();
  });
  const dialog = view.getByRole("dialog", { name: "GangNiaga Omni-Spotlight" });
  const btn = within(dialog).getByRole("button", {
    name: /^@finance-specialist/,
  });
  fireEvent.click(btn);
  expect(calls).toHaveLength(1);
  expect(calls[0]?.agentId).toBe("finance-specialist");
  expect(calls[0]?.text).toContain("/b2b-transaction-audit");
});

test("LiveSystemTelemetryPill loads real MCP/setup counts and shows unavailable when probes fail", async () => {
  installMockFetch();
  const view = render(<LiveSystemTelemetryPill onOpenSpotlight={() => {}} />);
  expect(view.container.textContent).toContain("Checking telemetry…");

  await waitFor(() => {
    expect(view.container.textContent).toContain("2 MCP • 11 Tools • 1 Skills");
  });
  fireEvent.click(view.getByLabelText("Live System Telemetry"));
  expect(
    view.getByRole("dialog", { name: "Runtime & MCP Fabric Status" }),
  ).toBeTruthy();
  expect(view.container.textContent).toContain("Deployment Checklist");
  expect(view.container.textContent).toContain("gangniaga-finance");
  expect(view.container.textContent).not.toContain("Port 4100 Ready");

  cleanup();
  installMockFetch({ failStudio: true });
  const offlineView = render(
    <LiveSystemTelemetryPill onOpenSpotlight={() => {}} />,
  );
  await waitFor(() => {
    expect(offlineView.container.textContent).toContain(
      "Telemetry unavailable",
    );
  });
  expect(offlineView.container.textContent).not.toContain("8 MCP");
});

test("StudioCanvas wires live Bot/plugin queries, removes canned replies, and reports errors honestly", async () => {
  installMockFetch();
  const view = renderWithProviders(<StudioCanvas />);
  await waitFor(() => {
    expect(view.container.textContent).toContain("2 MCP • 11 Tools • 1 Bots");
  });
  expect(view.getByRole("img", { name: "GANGNIAGA" })).toBeTruthy();
  expect(
    view.getByRole("separator", { name: "Resize Studio Split Pane" }),
  ).toBeTruthy();
  expect(view.queryByText("Verification Specialist")).toBeNull();
  expect(view.queryByText("Governed Coordinator")).toBeNull();

  fireEvent.click(view.getByLabelText("Layout 50:50"));
  expect(
    view.getByRole("combobox", { name: "Select Studio Bot" }),
  ).toBeTruthy();
  expect(
    view.getByRole("combobox", { name: "Select Studio Conversation" }),
  ).toBeTruthy();

  cleanup();
  installMockFetch({ failStudio: true });
  const failedView = renderWithProviders(<StudioCanvas />);
  await waitFor(() => {
    expect(failedView.container.textContent).toContain("Unavailable");
  });
  expect(failedView.container.textContent).not.toContain("8 MCP");
});
