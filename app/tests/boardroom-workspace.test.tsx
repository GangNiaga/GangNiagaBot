import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import {
  CASH_FORECAST_EXAMPLE,
  calculateForecast,
} from "@openbot/shared/ceo-cash-forecast";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { BoardroomWorkspace } from "@/components/ceo/boardroom-workspace";
import { type CeoMandateView, parseMyrToSen } from "@/lib/ceo/queries";

const originalFetch = globalThis.fetch;

beforeAll(() => GlobalRegistrator.register({ url: "http://localhost/" }));
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});
afterAll(async () => GlobalRegistrator.unregister());

function sampleMandateView(): CeoMandateView {
  return {
    mandate: {
      kind: "ceo_mandate",
      mandateId: "m-yt-001",
      projectId: "m-yt-001",
      taskId: "t-yt-001",
      ownerUserId: "dev-local-user",
      objective: "RM5,000/month from YouTube ads with RM0 cash",
      budgetCapSen: 0,
      scope: "plan",
      status: "active",
      createdAt: "2026-12-02T10:00:00.000Z",
    },
    proposals: [
      {
        kind: "ceo_proposal",
        proposalId: "p-001",
        mandateId: "m-yt-001",
        version: 1,
        digest:
          "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2",
        summary: "RM0 organic digital work tutorials (BM)",
        recommendation: "Publish 8 native demos per month at RM0 spend",
        alternatives: ["Defer"],
        assumptions: ["RM5 effective RPM sensitivity"],
        sources: [],
        cashForecast: CASH_FORECAST_EXAMPLE,
        forecastComputed: {
          low: calculateForecast(CASH_FORECAST_EXAMPLE, "low"),
          base: calculateForecast(CASH_FORECAST_EXAMPLE, "base"),
          high: calculateForecast(CASH_FORECAST_EXAMPLE, "high"),
          mandateBudgetBreached: false,
        },
        createdAt: "2026-12-02T10:05:00.000Z",
      },
    ],
    challenges: [
      {
        proposalVersion: 1,
        challenge: {
          challengeId: "ch-1",
          reviewerRole: "risk",
          reviewerBotId: "risk-analyst",
          summary: "RPM is sensitivity-only until monetization is proven.",
          assumptionChallenged: "RM5 effective RPM sensitivity",
          formulaVerified: true,
          createdAt: "2026-12-02T10:06:00.000Z",
        },
      },
    ],
    decisions: [],
    unlocks: [],
  };
}

describe("BoardroomWorkspace (CEO-01 P1–P4 & LIVE-03)", () => {
  test("renders authorized mandates, tasks, forecast table, challenges, and submits version-bound approval", async () => {
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    const viewData = sampleMandateView();

    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        const method = init?.method ?? "GET";
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        calls.push({ url, method, body });

        if (url === "/api/ceo/mandates" && method === "GET") {
          return Response.json({ mandates: [viewData] });
        }
        if (url === "/api/projects" && method === "GET") {
          return Response.json({
            projects: [
              {
                id: "m-yt-001",
                ownerUserId: "dev-local-user",
                title: "CEO Mandate: YouTube RM0",
                description: null,
                status: "open",
                createdAt: "2026-12-02T10:00:00.000Z",
                updatedAt: "2026-12-02T10:00:00.000Z",
              },
            ],
          });
        }
        if (url === "/api/projects/m-yt-001/tasks" && method === "GET") {
          return Response.json({
            tasks: [
              {
                id: "t-yt-001",
                projectId: "m-yt-001",
                ownerUserId: "dev-local-user",
                title: "Mandate Room Task: YouTube RM0",
                description: null,
                status: "open",
                createdAt: "2026-12-02T10:00:00.000Z",
                updatedAt: "2026-12-02T10:00:00.000Z",
              },
            ],
          });
        }
        if (
          url === "/api/ceo/mandates/m-yt-001/decisions" &&
          method === "POST"
        ) {
          return Response.json(
            {
              decision: {
                kind: "ceo_boardroom_decision",
                decisionId: "dec-1",
                mandateId: "m-yt-001",
                proposalVersion: body.proposalVersion,
                proposalDigest: body.proposalDigest,
                decision: body.decision,
                decidedBy: "dev-local-user",
                note: body.note ?? null,
                expiresAt: body.expiresAt ?? null,
                createdAt: "2026-12-02T10:10:00.000Z",
              },
            },
            { status: 201 },
          );
        }
        if (url === "/api/agents" || url === "/api/bots/attention") {
          return Response.json(
            url === "/api/agents" ? { agents: [] } : { bots: [] },
          );
        }
        return new Response("Not found", { status: 404 });
      },
      { preconnect: originalFetch.preconnect },
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const rendered = render(
      <QueryClientProvider client={client}>
        <BoardroomWorkspace />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(rendered.container.textContent).toContain(
        "RM5,000/month from YouTube ads with RM0 cash",
      );
    });
    expect(rendered.container.textContent).toContain("WITHIN MANDATE CAP");
    expect(rendered.container.textContent).toContain("1,000,000");
    expect(rendered.container.textContent).toContain("risk-analyst");
    expect(rendered.container.textContent).toContain(
      "Mandate Room Task: YouTube RM0",
    );

    fireEvent.click(rendered.getByRole("button", { name: "Approve v1" }));

    await waitFor(() => {
      expect(rendered.container.textContent).toContain(
        "Boardroom decision 'approve' recorded for v1.",
      );
    });

    const decisionCall = calls.find(
      (c) => c.url === "/api/ceo/mandates/m-yt-001/decisions",
    );
    expect(decisionCall).toBeTruthy();
    const decisionBody = (decisionCall?.body ?? {}) as Record<string, unknown>;
    expect(decisionBody.proposalVersion).toBe(1);
    expect(decisionBody.proposalDigest).toBe(viewData.proposals[0].digest);
  });

  test("shows loading state while project room tasks fetch is pending", async () => {
    let resolveTasks: ((value: Response) => void) | null = null;
    const tasksPromise = new Promise<Response>((resolve) => {
      resolveTasks = resolve;
    });

    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        const method = init?.method ?? "GET";

        if (url === "/api/ceo/mandates" && method === "GET") {
          return Response.json({ mandates: [sampleMandateView()] });
        }
        if (url === "/api/projects" && method === "GET") {
          return Response.json({
            projects: [
              {
                id: "m-yt-001",
                ownerUserId: "dev-local-user",
                title: "CEO Mandate: YouTube RM0",
                description: null,
                status: "open",
                createdAt: "2026-12-02T10:00:00.000Z",
                updatedAt: "2026-12-02T10:00:00.000Z",
              },
            ],
          });
        }
        if (url === "/api/projects/m-yt-001/tasks" && method === "GET") {
          return tasksPromise;
        }
        if (url === "/api/agents" || url === "/api/bots/attention") {
          return Response.json(
            url === "/api/agents" ? { agents: [] } : { bots: [] },
          );
        }
        return new Response("Not found", { status: 404 });
      },
      { preconnect: originalFetch.preconnect },
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const rendered = render(
      <QueryClientProvider client={client}>
        <BoardroomWorkspace />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(rendered.container.textContent).toContain(
        "RM5,000/month from YouTube ads with RM0 cash",
      );
    });

    expect(rendered.container.textContent).toContain("Project Room Tasks (…)");
    expect(rendered.container.textContent).toContain("Loading tasks…");
    expect(rendered.container.textContent).not.toContain("Project Room Tasks (0)");

    resolveTasks!(
      Response.json({
        tasks: [
          {
            id: "t-yt-001",
            projectId: "m-yt-001",
            ownerUserId: "dev-local-user",
            title: "Mandate Room Task: YouTube RM0",
            description: null,
            status: "open",
            createdAt: "2026-12-02T10:00:00.000Z",
            updatedAt: "2026-12-02T10:00:00.000Z",
          },
        ],
      }),
    );

    await waitFor(() => {
      expect(rendered.container.textContent).toContain("Project Room Tasks (1)");
    });
    expect(rendered.container.textContent).toContain(
      "Mandate Room Task: YouTube RM0",
    );
  });

  test("fails closed on unauthorized/error responses without fabricating mandates or rooms", async () => {
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url === "/api/ceo/mandates") {
          return Response.json(
            { error: "Authentication required." },
            { status: 401 },
          );
        }
        if (url === "/api/projects") {
          return Response.json({ error: "Forbidden" }, { status: 403 });
        }
        return Response.json({ error: "Unavailable" }, { status: 503 });
      },
      { preconnect: originalFetch.preconnect },
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const rendered = render(
      <QueryClientProvider client={client}>
        <BoardroomWorkspace />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(rendered.container.textContent).toContain(
        "Authentication required.",
      );
    });
    expect(rendered.container.textContent).toContain(
      "Project Rooms unavailable",
    );
    expect(rendered.container.textContent).not.toContain("WITHIN MANDATE CAP");
  });

  test("rejects negative MYR cash cap and blank objective before posting", async () => {
    for (const invalid of ["-50", "-0.01", "abc", "1.234", ""]) {
      expect(() => parseMyrToSen(invalid)).toThrow(/non-negative MYR/i);
    }
    expect(parseMyrToSen("0")).toBe(0);
    expect(parseMyrToSen("125.5")).toBe(12550);

    let postCount = 0;
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (init?.method === "POST") postCount++;
        const url = typeof input === "string" ? input : input.toString();
        if (url === "/api/ceo/mandates") return Response.json({ mandates: [] });
        if (url === "/api/projects") return Response.json({ projects: [] });
        return Response.json({ agents: [], bots: [] });
      },
      { preconnect: originalFetch.preconnect },
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const rendered = render(
      <QueryClientProvider client={client}>
        <BoardroomWorkspace />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(rendered.getByLabelText("Business objective")).toBeTruthy();
    });

    const form = rendered.getByLabelText("Business objective").closest("form");
    expect(form).toBeTruthy();
    fireEvent.submit(form!);

    await waitFor(() => {
      expect(rendered.getByRole("alert").textContent).toContain(
        "Enter a business objective.",
      );
    });
    expect(postCount).toBe(0);
  });
});
