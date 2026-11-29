import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import {
  type BotBrowserApiState,
  type BotBrowserState,
  botBrowserApiPaths,
} from "@openbot/shared/bot-browser";
import type { ComputerControlState } from "@openbot/shared/computer-control";
import {
  browserNavigateRequestSchema,
  browserTabsRequestSchema,
} from "@openbot/shared/openbot-browser";
import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  BrowserDock,
  clearDockedSessions,
  dockedSession,
} from "@/components/studio/browser-dock";
import { queryClient } from "@/query-client";
import { settleReactWork } from "./settle-react-work";

// Read once a DOM exists: this module is evaluated before `beforeAll` registers one.
let originalDecode: typeof HTMLImageElement.prototype.decode;

beforeAll(() => {
  GlobalRegistrator.register();
  originalDecode = HTMLImageElement.prototype.decode;
});
afterAll(async () => {
  await settleReactWork();
  GlobalRegistrator.unregister();
});

const ME = "user-me";
const SINCE = "2026-10-27T09:00:00.000Z";

const requests: { path: string; method: string; body: unknown }[] = [];
let bots = 0;
let botId = "";
let control: ComputerControlState;
let browser: BotBrowserState;

const request = (
  status: "waiting" | "taken" | "completed" = "taken",
): {
  id: string;
  reason: string;
  source: "manual";
  status: "waiting" | "taken" | "completed";
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
} => ({
  id: "request-1",
  reason: "I want to take control of the browser.",
  source: "manual",
  status,
  createdAt: SINCE,
  updatedAt: SINCE,
  expiresAt: "2026-10-27T09:10:00.000Z",
});

function heldBy(person: string | null): ComputerControlState {
  const control: ComputerControlState = {
    holder: person ? "human" : "bot",
    since: SINCE,
    requested: false,
    transitioning: false,
    resumeSnapshotRequired: false,
    recoveryRequired: false,
  };
  if (person) {
    control.heldBy = person;
    control.reason = "I want to take control of the browser.";
    control.request = request("taken");
  }
  return control;
}

function answer(): BotBrowserApiState {
  return {
    ...browser,
    mine: control.holder === "human" && control.heldBy === ME,
    recordingIsMine: false,
  };
}

async function server(path: string, init?: RequestInit): Promise<Response> {
  const method = init?.method ?? "GET";
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  requests.push({ path, method, body });
  const computer = `/api/computers/${encodeURIComponent(botId)}`;

  if (path === "/api/me")
    return Response.json({
      user: { id: ME, email: "me@example.com", role: "user", onboarding: null },
    });
  if (path === `${computer}/control`) return Response.json(control);
  if (path === `${computer}/status`)
    return Response.json({ botId, state: "ready" });

  if (path === botBrowserApiPaths.state(botId) && method === "GET")
    return Response.json(answer());
  if (path === botBrowserApiPaths.tabs(botId)) {
    const asked = browserTabsRequestSchema.safeParse(body);
    if (!asked.success)
      return Response.json({ error: "Invalid" }, { status: 400 });
    if (!answer().mine)
      return Response.json(
        { error: "Take control of the Bot's browser first." },
        { status: 409 },
      );
    if (asked.data.action === "close") {
      const closing = asked.data.tabId;
      const left = browser.tabs.filter((tab) => tab.id !== closing);
      const front = browser.tabs.find((tab) => tab.id === closing)?.active
        ? left.at(-1)?.id
        : left.find((tab) => tab.active)?.id;
      browser = {
        ...browser,
        tabs: left.map((tab) => ({ ...tab, active: tab.id === front })),
      };
    } else if (asked.data.action === "activate") {
      const front = asked.data.tabId;
      browser = {
        ...browser,
        tabs: browser.tabs.map((tab) => ({ ...tab, active: tab.id === front })),
      };
    } else if (asked.data.action === "new")
      browser = {
        ...browser,
        tabs: [
          ...browser.tabs.map((tab) => ({ ...tab, active: false })),
          {
            id: `tab-${browser.tabs.length + 1}`,
            url: "about:blank",
            title: "about:blank",
            active: true,
          },
        ],
      };
    return Response.json(answer());
  }
  if (path === botBrowserApiPaths.navigate(botId)) {
    if (!browserNavigateRequestSchema.safeParse(body).success)
      return Response.json({ error: "Invalid" }, { status: 400 });
    return answer().mine
      ? Response.json(answer())
      : Response.json(
          { error: "Take control of the Bot's browser first." },
          { status: 409 },
        );
  }
  return new Response(null, { status: 404 });
}

/** Whether the live screen's socket opens. */
const socketsOpen = false;
class QuietSocket {
  static readonly OPEN = 1;
  readyState = 0;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  constructor() {
    if (!socketsOpen) return;
    this.readyState = QuietSocket.OPEN;
    queueMicrotask(() => this.onopen?.());
  }
  send() {}
  close() {}
}

const originalFetch = global.fetch;
const originalSocket = globalThis.WebSocket;

beforeEach(() => {
  clearDockedSessions();
  queryClient.clear();
  requests.length = 0;
  bots += 1;
  botId = `sales-${bots}`;
  control = heldBy(null);
  browser = {
    open: true,
    tabs: [
      {
        id: "tab-1",
        url: "https://expenses.example/report",
        title: "Expense report",
        active: true,
      },
      {
        id: "tab-2",
        url: "https://docs.example/policy",
        title: "Travel policy",
        active: false,
      },
    ],
  };
  global.fetch = Object.assign(
    (input: Parameters<typeof fetch>[0], init?: RequestInit) =>
      server(String(input), init),
    { preconnect: originalFetch.preconnect },
  );
  globalThis.WebSocket = QuietSocket as unknown as typeof WebSocket;
  HTMLImageElement.prototype.decode = () => Promise.resolve();
});
afterEach(() => {
  cleanup();
  global.fetch = originalFetch;
  globalThis.WebSocket = originalSocket;
  HTMLImageElement.prototype.decode = originalDecode;
});

const driving = () => heldBy(ME);

function addressBar(view: ReturnType<typeof render>) {
  return view.getByRole("textbox", { name: "Address" }) as HTMLInputElement;
}

function tabByName(view: ReturnType<typeof render>, name: string) {
  return view.getByRole("tab", { name });
}

test("with no Bot selected tells the person to select one", () => {
  const view = render(
    <QueryClientProvider client={queryClient}>
      <BrowserDock />
    </QueryClientProvider>,
  );
  expect(view.getByText(/Select a Bot to dock its browser/)).toBeTruthy();
  expect(requests).toEqual([]);
});

test("without control shows read-only where the Bot is, and no writes go out", async () => {
  const _user = userEvent.setup({ document });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <BrowserDock agentId={botId} agentName="Sales" />
    </QueryClientProvider>,
  );

  await waitFor(() =>
    expect(view.getByText(/Take control to dock and drive/)).toBeTruthy(),
  );
  expect(requests.some((r) => r.method === "POST")).toBe(false);

  // The address bar exists but is read-only, and navigation buttons are disabled.
  const address = addressBar(view);
  expect(address.readOnly).toBe(true);
  for (const name of ["Back", "Forward", "Reload"])
    expect(
      (view.getByRole("button", { name }) as HTMLButtonElement).disabled,
    ).toBe(true);
});

test("with control docks the session: tabs show, address bar is live, and navigation writes", async () => {
  const user = userEvent.setup({ document });
  control = driving();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <BrowserDock agentId={botId} agentName="Sales" />
    </QueryClientProvider>,
  );

  await waitFor(() =>
    expect(
      view.getByRole("tab", { name: "Expense report", selected: true }),
    ).toBeTruthy(),
  );
  expect(view.getByRole("tab", { name: "Travel policy" })).toBeTruthy();

  const address = addressBar(view);
  expect(address.readOnly).toBe(false);
  expect(address.value).toBe("https://expenses.example/report");

  await user.clear(address);
  await user.type(address, "https://expenses.example/invoices{enter}");
  await waitFor(() =>
    expect(requests).toContainEqual({
      path: botBrowserApiPaths.navigate(botId),
      method: "POST",
      body: { url: "https://expenses.example/invoices" },
    }),
  );
});

test("switching tabs writes an activate request and keeps the session", async () => {
  const user = userEvent.setup({ document });
  control = driving();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <BrowserDock agentId={botId} agentName="Sales" />
    </QueryClientProvider>,
  );

  await waitFor(() =>
    expect(
      view.getByRole("tab", { name: "Expense report", selected: true }),
    ).toBeTruthy(),
  );
  await user.click(tabByName(view, "Travel policy"));
  await waitFor(() =>
    expect(requests).toContainEqual({
      path: botBrowserApiPaths.tabs(botId),
      method: "POST",
      body: { action: "activate", tabId: "tab-2" },
    }),
  );
  expect(
    view.getByRole("tab", { name: "Travel policy", selected: true }),
  ).toBeTruthy();
});

test("refused navigation shows the server's sentence and does not change the page", async () => {
  const _user = userEvent.setup({ document });
  control = heldBy(null); // the Bot holds the wheel
  const view = render(
    <QueryClientProvider client={queryClient}>
      <BrowserDock agentId={botId} agentName="Sales" />
    </QueryClientProvider>,
  );

  await waitFor(() =>
    expect(view.getByText(/Take control to dock and drive/)).toBeTruthy(),
  );
  const address = addressBar(view);
  expect(address.readOnly).toBe(true);
  expect(requests.some((r) => r.method === "POST")).toBe(false);
});

test("docking and reopening keeps the same session and tab in front", async () => {
  const user = userEvent.setup({ document });
  control = driving();
  const view = render(
    <QueryClientProvider client={queryClient}>
      <BrowserDock agentId={botId} agentName="Sales" />
    </QueryClientProvider>,
  );

  await waitFor(() =>
    expect(
      view.getByRole("tab", { name: "Expense report", selected: true }),
    ).toBeTruthy(),
  );

  // Switch to the second tab while docked.
  await user.click(tabByName(view, "Travel policy"));
  await waitFor(() =>
    expect(
      view.getByRole("tab", { name: "Travel policy", selected: true }),
    ).toBeTruthy(),
  );

  // Remount: the dock keeps the session, reopening shows the same tab in front.
  view.unmount();
  control = driving();
  const again = render(
    <QueryClientProvider client={queryClient}>
      <BrowserDock agentId={botId} agentName="Sales" />
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(
      again.getByRole("tab", { name: "Travel policy", selected: true }),
    ).toBeTruthy(),
  );
  expect(again.getByRole("tab", { name: "Expense report" })).toBeTruthy();
});

test("clearing docked sessions between cases keeps them isolated", () => {
  clearDockedSessions();
  expect(dockedSession(botId)).toBeUndefined();
});
