import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import type { MarketplaceAgent } from "@/components/manage/agent-marketplace-page";
import {
  AgentMarketplacePage,
  type AgentProfile,
} from "@/components/manage/agent-marketplace-page";
import { settleReactWork } from "./settle-react-work";

beforeAll(() => GlobalRegistrator.register());
afterEach(cleanup);
afterAll(async () => {
  await settleReactWork();
  GlobalRegistrator.unregister();
});

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

const AGENTS: readonly MarketplaceAgent[] = [
  {
    id: "agent-expenses",
    name: "Expenses",
    title: "Finance Operations",
    roleDescription: "Review receipts and prepare reimbursement reports.",
    version: "1.2.0",
    installable: true,
    visibility: "private",
  },
  {
    id: "agent-knowledge",
    name: "Knowledge",
    title: "Company knowledge",
    roleDescription: "Answers questions from the knowledge base.",
    version: "2.0.0",
    installable: false,
    visibility: "public",
  },
];

const INSTALLED: AgentProfile = {
  id: "agent_1",
  name: "Expenses",
  title: "Finance Operations",
  roleDescription: "Review receipts and prepare reimbursement reports.",
  avatarSeed: "expenses",
  visibility: "private",
  ownerUserId: "user-1",
  systemOwned: false,
  hidden: false,
  pinned: false,
  deletedAt: null,
  endpoint: null,
  hasAuth: false,
  hasCallbackToken: false,
  isolated: false,
};

function serving() {
  global.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/api/agents/marketplace")) {
      return Response.json({ agents: AGENTS });
    }
    if (url.endsWith("/install")) {
      let bodyText = "";
      if (init?.body) {
        if (typeof init.body === "string") {
          bodyText = init.body;
        } else if (init.body instanceof Blob) {
          bodyText = await init.body.text();
        }
      }
      const parsed = JSON.parse(bodyText || "{}") as { version?: string };
      const version = parsed.version;
      if (version === "1.2.0") return Response.json({ agent: INSTALLED });
      return Response.json(
        { error: "That version is no longer available." },
        { status: 409 },
      );
    }
    return new Response(null, { status: 404 });
  }) as unknown as typeof fetch;
}

function draw() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <AgentMarketplacePage />
    </QueryClientProvider>,
  );
}

test("discovers the catalogue and previews each agent with its version", async () => {
  serving();
  const view = draw();
  await waitFor(() => expect(view.getByText("Expenses")).toBeTruthy());
  await waitFor(() => expect(view.getByText("1.2.0")).toBeTruthy());
  await waitFor(() => expect(view.getByText("Knowledge")).toBeTruthy());
  await waitFor(() => expect(view.getByText("2.0.0")).toBeTruthy());
});

test("offers Install only for installable agents", async () => {
  serving();
  const view = draw();
  await waitFor(() => expect(view.getByText("Expenses")).toBeTruthy());
  expect(view.getByRole("button", { name: /Install/ })).toBeTruthy();
  expect(
    view.queryByRole("button", { name: /Install.*Knowledge/i }),
  ).toBeNull();
  expect(view.getByText("Not installable")).toBeTruthy();
});

test("install sends the previewed version and reports success", async () => {
  serving();
  const view = draw();
  await waitFor(() =>
    expect(view.getByRole("button", { name: /Install/ })).toBeTruthy(),
  );
  fireEvent.click(view.getByRole("button", { name: /Install/ }));
  await act(async () => {});
  await waitFor(() =>
    expect(view.getByRole("heading", { name: "Installed" })).toBeTruthy(),
  );
});

test("a version mismatch install is refused and nothing is installed", async () => {
  global.fetch = (async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/api/agents/marketplace")) {
      return Response.json({ agents: AGENTS });
    }
    return Response.json(
      { error: "That version is no longer available." },
      { status: 409 },
    );
  }) as unknown as typeof fetch;
  const view = draw();
  await waitFor(() =>
    expect(view.getByRole("button", { name: /Install/ })).toBeTruthy(),
  );
  fireEvent.click(view.getByRole("button", { name: /Install/ }));
  await act(async () => {});
  await waitFor(() =>
    expect(view.getByText(/That version is no longer available/)).toBeTruthy(),
  );
  expect(view.queryByText("Installed")).toBeNull();
  global.fetch = originalFetch;
});
