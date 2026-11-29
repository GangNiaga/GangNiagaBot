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
import { cleanup, render, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { GameTweakPanel } from "@/components/studio/game-tweak-panel";

let originalFetch: typeof fetch;
const requests: { method: string; path: string; body?: unknown }[] = [];
const usedNonces = new Set<string>();

function installFetchMock() {
  usedNonces.clear();
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), "http://openbot.test").pathname;
    requests.push({ method: init?.method ?? "GET", path, body: init?.body });
    if (path.endsWith("/tuning/nonce")) {
      return Response.json({ nonce: "test-nonce-123" });
    }
    if (path.endsWith("/tuning/connect")) {
      let nonce: unknown;
      try {
        nonce =
          typeof init?.body === "string"
            ? JSON.parse(init.body).nonce
            : undefined;
      } catch {
        nonce = undefined;
      }
      if (typeof nonce === "string" && usedNonces.has(nonce)) {
        return Response.json(
          { error: "The nonce is unknown or has already been used." },
          { status: 200 },
        );
      }
      if (typeof nonce === "string") usedNonces.add(nonce);
      return Response.json({ ok: true, sessionId: "session-1" });
    }
    if (path.endsWith("/tuning/describe")) {
      return Response.json({
        tweaks: [
          {
            id: "game_speed",
            name: "Game speed",
            description: "How fast the game runs.",
            kind: "number",
            min: 0.5,
            max: 3,
            step: 0.5,
            defaultValue: 1,
          },
          {
            id: "fullscreen",
            name: "Fullscreen",
            description: "Whether the preview fills the screen.",
            kind: "boolean",
            defaultValue: false,
          },
        ],
      });
    }
    if (path.endsWith("/tuning/read")) {
      return Response.json({ tweaks: {} });
    }
    if (path.endsWith("/tuning/apply")) {
      return Response.json({
        capture: {
          tweakId: "game_speed",
          value: 2,
          appliedAt: "2026-11-28T00:00:00.000Z",
          diagnostics: [],
        },
      });
    }
    if (path.endsWith("/tuning/disconnect")) {
      return Response.json({ ok: true });
    }
    return Response.json({ error: "unmocked" }, { status: 404 });
  }) as typeof fetch;
}

beforeAll(() => {
  GlobalRegistrator.register({ url: "http://localhost/" });
  originalFetch = globalThis.fetch;
});

beforeEach(() => {
  installFetchMock();
  requests.length = 0;
});

afterEach(() => {
  cleanup();
  requests.length = 0;
});

afterAll(() => {
  globalThis.fetch = originalFetch;
  GlobalRegistrator.unregister();
});

function renderWithQueries(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

function requestPath(method: string, path: string): boolean {
  return requests.some((r) => r.method === method && r.path === path);
}

test("shows a disconnected state and connects to the preview tuning bridge", async () => {
  const view = renderWithQueries(<GameTweakPanel agentId="bot-1" />);
  await waitFor(() =>
    expect(view.getByText("Connect to preview")).toBeTruthy(),
  );
  await waitFor(() =>
    expect(
      view.getByText("The preview tuning bridge is not connected."),
    ).toBeTruthy(),
  );

  const user = await import("@testing-library/user-event").then((m) =>
    m.default.setup({ document }),
  );
  await user.click(view.getByRole("button", { name: "Connect to preview" }));

  await waitFor(() =>
    expect(view.getByText("Connected to preview")).toBeTruthy(),
  );
  expect(requestPath("GET", "/api/computers/bot-1/tuning/nonce")).toBe(true);
  expect(requestPath("POST", "/api/computers/bot-1/tuning/connect")).toBe(true);
});

test("applies a tweak and shows captured diagnostics", async () => {
  const view = renderWithQueries(<GameTweakPanel agentId="bot-1" />);
  const user = await import("@testing-library/user-event").then((m) =>
    m.default.setup({ document }),
  );
  await user.click(view.getByRole("button", { name: "Connect to preview" }));
  await waitFor(() =>
    expect(view.getByText("Connected to preview")).toBeTruthy(),
  );

  // Fullscreen defaults to off, so the button toggles it on.
  await user.click(view.getByRole("button", { name: "Off" }));

  await waitFor(() =>
    expect(view.getByText("Applied Fullscreen.")).toBeTruthy(),
  );
  expect(requestPath("POST", "/api/computers/bot-1/tuning/apply")).toBe(true);
});

test("refuses to apply when not connected", async () => {
  const view = renderWithQueries(<GameTweakPanel agentId="bot-1" />);
  expect(view.queryByRole("button", { name: "Disconnect" })).toBeNull();
  const applyInputs = view.queryAllByRole("button", { name: /^(On|Off)$/ });
  expect(applyInputs).toHaveLength(0);
});

test("shows an error when a nonce is reused to connect", async () => {
  const view = renderWithQueries(<GameTweakPanel agentId="bot-1" />);
  const user = await import("@testing-library/user-event").then((m) =>
    m.default.setup({ document }),
  );
  // The mock hands out the same nonce every time, so the first connect
  // consumes it and a second connect is refused.
  await user.click(view.getByRole("button", { name: "Connect to preview" }));
  await waitFor(() =>
    expect(view.getByText("Connected to preview")).toBeTruthy(),
  );
  await user.click(view.getByRole("button", { name: "Disconnect" }));
  await waitFor(() =>
    expect(view.getByText("Connect to preview")).toBeTruthy(),
  );
  await user.click(view.getByRole("button", { name: "Connect to preview" }));
  await waitFor(() =>
    expect(view.container.textContent).toContain("already been used"),
  );
});
