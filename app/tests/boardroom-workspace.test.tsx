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
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BoardroomWorkspace } from "@/components/ceo/boardroom-workspace";
import {
  type CeoMandateView,
  type CeoProposalRecord,
  parseMyrToSen,
} from "@/lib/ceo/queries";
import { setUiLanguage } from "@/lib/ui-language";

const originalFetch = globalThis.fetch;

beforeAll(() => GlobalRegistrator.register({ url: "http://localhost/" }));
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  setUiLanguage("en");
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
    viewData.specialistDraft = {
      kind: "ceo_specialist_draft",
      mandateId: viewData.mandate.mandateId,
      botId: "finance-specialist",
      text: "Jumlah jualan RM500. Hari tertinggi Rabu, RM250.",
      createdAt: "2026-12-02T10:08:00.000Z",
    };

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
    const draft = rendered.getByRole("region", { name: "Bot draft" });
    expect(draft.textContent).toContain("Jumlah jualan RM500");
    expect(draft.textContent).toContain("Not yet approved by the Boardroom.");
    expect(rendered.container.textContent).toContain("1,000,000");
    expect(rendered.container.textContent).toContain("risk-analyst");
    expect(rendered.container.textContent).toContain(
      "Mandate Room Task: YouTube RM0",
    );

    expect(rendered.getByRole("button", { name: "Amend" })).toBeTruthy();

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

  test.each([false, true])(
    "localizes pending and resolved room tasks (empty: %s)",
    async (empty) => {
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

      expect(rendered.container.textContent).toContain(
        "Project Room Tasks (…)",
      );
      expect(rendered.container.textContent).toContain("Loading tasks…");
      expect(rendered.container.textContent).not.toContain(
        "Project Room Tasks (0)",
      );

      act(() => setUiLanguage("bm"));
      expect(rendered.container.textContent).toContain("Memuatkan tugas…");
      expect(rendered.container.textContent).not.toContain("Loading tasks…");
      act(() => setUiLanguage("en"));
      expect(rendered.container.textContent).toContain("Loading tasks…");

      resolveTasks!(
        Response.json({
          tasks: empty
            ? []
            : [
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
        expect(rendered.container.textContent).toContain(
          `Project Room Tasks (${empty ? 0 : 1})`,
        );
      });
      if (empty) {
        expect(rendered.container.textContent).toContain(
          "No tasks in this room yet.",
        );
        act(() => setUiLanguage("bm"));
        expect(rendered.container.textContent).toContain(
          "Belum ada tugas dalam ruang ini.",
        );
        expect(rendered.container.textContent).not.toContain(
          "No tasks in this room yet.",
        );
        act(() => setUiLanguage("en"));
        expect(rendered.container.textContent).toContain(
          "No tasks in this room yet.",
        );
      } else {
        expect(rendered.container.textContent).toContain(
          "Mandate Room Task: YouTube RM0",
        );
      }
    },
  );

  test.each(["approve", "reject"] as const)(
    "records a report decision (%s) without offering amendment or execution",
    async (choice) => {
      const initial = sampleMandateView();
      const id = initial.mandate.mandateId;
      const text = "Jumlah jualan RM500. Hari tertinggi Rabu, RM250.";
      const report: CeoProposalRecord = {
        kind: "ceo_proposal",
        proposalType: "report",
        mandateId: id,
        proposalId: "report-1",
        version: 1,
        digest: "1".repeat(64),
        summary: "Laporan daripada Bot",
        recommendation: "Semak laporan.",
        sources: [],
        alternatives: [],
        assumptions: [],
        reportText: text,
        draftBotId: "finance-specialist",
        createdAt: "2026-12-02T10:09:00.000Z",
      };
      let view: CeoMandateView = {
        ...initial,
        proposals: [],
        challenges: [],
        specialistDraft: {
          kind: "ceo_specialist_draft",
          mandateId: id,
          botId: "finance-specialist",
          text,
          createdAt: "2026-12-02T10:08:00.000Z",
        },
      };
      const posts: Array<{ url: string; body: unknown }> = [];
      globalThis.fetch = Object.assign(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = typeof input === "string" ? input : input.toString();
          const body = init?.body ? JSON.parse(String(init.body)) : undefined;
          if (init?.method === "POST") posts.push({ url, body });
          if (url === `/api/ceo/mandates/${id}/report-proposal`) {
            view = { ...view, proposals: [report] };
            return Response.json({ proposal: report }, { status: 201 });
          }
          if (url === `/api/ceo/mandates/${id}/decisions`) {
            const decision = {
              kind: "ceo_boardroom_decision" as const,
              decisionId: "dec-report",
              mandateId: id,
              proposalVersion: body.proposalVersion,
              proposalDigest: body.proposalDigest,
              decision: choice,
              decidedBy: "dev-local-user",
              note: body.note ?? null,
              expiresAt: null,
              createdAt: "2026-12-02T10:10:00.000Z",
            };
            view = { ...view, decisions: [decision] };
            return Response.json({ decision }, { status: 201 });
          }
          if (url === "/api/ceo/mandates")
            return Response.json({ mandates: [view] });
          if (url === "/api/projects") return Response.json({ projects: [] });
          if (url === `/api/projects/${id}/tasks`)
            return Response.json({ tasks: [] });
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
      fireEvent.click(
        await rendered.findByRole("button", {
          name: "Submit report for review",
        }),
      );
      const shown = await rendered.findByRole("region", {
        name: "Report for review",
      });
      expect(shown.textContent).toContain(text);
      expect(rendered.queryByRole("table")).toBeNull();
      expect(posts).toHaveLength(1);
      expect(rendered.queryByRole("button", { name: "Amend" })).toBeNull();
      expect(rendered.getByText(/reject it and leave a reason/)).toBeTruthy();
      act(() => setUiLanguage("bm"));
      expect(
        rendered.getByRole("button", { name: "Terima laporan v1" }),
      ).toBeTruthy();
      expect(
        rendered.queryByRole("button", { name: "Minta pindaan" }),
      ).toBeNull();
      expect(
        rendered.getByText(/nyatakan sebab dalam nota keputusan/),
      ).toBeTruthy();
      act(() => setUiLanguage("en"));
      const decisionNote = "Jumlah perlu disemak semula.";
      if (choice === "reject") {
        await userEvent
          .setup({ document })
          .type(
            rendered.getByRole("textbox", { name: "Decision note for v1" }),
            decisionNote,
          );
      }
      fireEvent.click(
        rendered.getByRole("button", {
          name: choice === "approve" ? "Accept report v1" : "Reject",
        }),
      );
      await waitFor(() => {
        expect(rendered.container.textContent).toContain(`Decision: ${choice}`);
      });
      if (choice === "reject") {
        rendered.unmount();
        const reopened = render(
          <QueryClientProvider
            client={
              new QueryClient({ defaultOptions: { queries: { retry: false } } })
            }
          >
            <BoardroomWorkspace />
          </QueryClientProvider>,
        );
        expect(await reopened.findByText(decisionNote)).toBeTruthy();
        expect(reopened.container.textContent).toContain("Decision: reject");
        expect(reopened.container.textContent).toContain(text);
        expect(posts[1]?.body).toMatchObject({
          proposalVersion: 1,
          proposalDigest: report.digest,
          decision: "reject",
          note: decisionNote,
        });
        expect(reopened.queryByRole("button", { name: "Amend" })).toBeNull();
        expect(
          reopened.queryByRole("button", { name: "Unlock execution (once)" }),
        ).toBeNull();
        return;
      }
      act(() => setUiLanguage("bm"));
      const reportBm = rendered.getByRole("region", {
        name: "Laporan untuk semakan",
      });
      expect(reportBm.textContent).toContain(text);
      expect(reportBm.textContent).toContain(
        "tidak membenarkan pelaksanaan atau perbelanjaan",
      );
      expect(rendered.container.textContent).toContain("Keputusan: lulus");
      expect(
        rendered.queryByRole("region", { name: "Report for review" }),
      ).toBeNull();
      expect(posts).toHaveLength(2);
      expect(posts[1]?.body).toMatchObject({
        proposalVersion: 1,
        proposalDigest: report.digest,
        decision: "approve",
      });
      expect(
        rendered.queryByRole("button", { name: "Unlock execution (once)" }),
      ).toBeNull();
    },
  );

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

  test("retries a lost create response without creating a duplicate Project Room", async () => {
    const keys: Array<string | undefined> = [];
    const createdRooms = new Set<string>();
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url === "/api/ceo/mandates" && init?.method === "POST") {
          const body = JSON.parse(String(init.body));
          keys.push(body.idempotencyKey);
          createdRooms.add(body.idempotencyKey ?? `no-key-${keys.length}`);
          if (keys.length === 1) throw new Error("Response was lost");
          return Response.json(sampleMandateView(), { status: 201 });
        }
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
    const objective = rendered.getByLabelText("Business objective");
    const submit = rendered.getByRole("button", {
      name: "Create CEO Mandate & Room",
    });
    await userEvent
      .setup({ document })
      .type(objective, "Weekly RM0 sales report");
    fireEvent.click(submit);
    await waitFor(() =>
      expect(rendered.getByRole("alert").textContent).toContain(
        "Response was lost",
      ),
    );
    expect((objective as HTMLTextAreaElement).value).toBe(
      "Weekly RM0 sales report",
    );

    fireEvent.click(submit);
    await waitFor(() =>
      expect((objective as HTMLTextAreaElement).value).toBe(""),
    );
    expect(keys).toHaveLength(2);
    expect(keys[0]).toEqual(expect.any(String));
    expect(keys[1]).toBe(keys[0]);
    expect(createdRooms.size).toBe(1);

    await userEvent
      .setup({ document })
      .type(objective, "Weekly RM0 sales report");
    fireEvent.click(submit);
    await waitFor(() =>
      expect((objective as HTMLTextAreaElement).value).toBe(""),
    );
    expect(keys).toHaveLength(3);
    expect(keys[2]).not.toBe(keys[0]);
    expect(createdRooms.size).toBe(2);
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
