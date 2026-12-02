import { describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import {
  CASH_FORECAST_EXAMPLE,
  calculateForecast,
} from "@openbot/shared/ceo-cash-forecast";
import { Hono, type MiddlewareHandler } from "hono";
import type { AppVariables } from "../src/auth/guards";
import { createCeoMandateRoutes } from "../src/tasks/projects/ceo-mandate";
import {
  type Attachment,
  type CreateAttachmentInput,
  type CreateMessageInput,
  type CreateProjectInput,
  type CreateTaskInput,
  type Message,
  type Project,
  ProjectNotFoundError,
  type ProjectStore,
  type Task,
  type UpdateProjectInput,
  type UpdateTaskInput,
} from "../src/tasks/projects/contracts";

function createInMemoryProjectStore(): ProjectStore {
  const projects = new Map<string, Project & { idempotencyKey?: string }>();
  const tasks = new Map<string, Task & { idempotencyKey?: string }>();
  const messages: Message[] = [];
  const attachments: Attachment[] = [];

  return {
    async createProject(owner: string, input: CreateProjectInput) {
      if (input.idempotencyKey) {
        for (const p of projects.values()) {
          if (
            p.ownerUserId === owner &&
            p.idempotencyKey === input.idempotencyKey
          )
            return p;
        }
      }
      const now = new Date().toISOString();
      const row: Project & { idempotencyKey?: string } = {
        id: randomUUID(),
        ownerUserId: owner,
        title: input.title,
        description: input.description ?? null,
        status: "open",
        createdAt: now,
        updatedAt: now,
        idempotencyKey: input.idempotencyKey,
      };
      projects.set(row.id, row);
      return row;
    },
    async getProject(owner: string, id: string) {
      const p = projects.get(id);
      if (!p || p.ownerUserId !== owner) throw new ProjectNotFoundError();
      return p;
    },
    async listProjects(owner: string) {
      return [...projects.values()].filter((p) => p.ownerUserId === owner);
    },
    async updateProject(owner: string, id: string, input: UpdateProjectInput) {
      const p = projects.get(id);
      if (!p || p.ownerUserId !== owner) throw new ProjectNotFoundError();
      const next = { ...p, ...input, updatedAt: new Date().toISOString() };
      projects.set(id, next);
      return next;
    },
    async createTask(owner: string, projectId: string, input: CreateTaskInput) {
      const p = projects.get(projectId);
      if (!p || p.ownerUserId !== owner) throw new ProjectNotFoundError();
      if (input.idempotencyKey) {
        for (const t of tasks.values()) {
          if (
            t.ownerUserId === owner &&
            t.projectId === projectId &&
            t.idempotencyKey === input.idempotencyKey
          )
            return t;
        }
      }
      const now = new Date().toISOString();
      const row: Task & { idempotencyKey?: string } = {
        id: randomUUID(),
        projectId,
        ownerUserId: owner,
        title: input.title,
        description: input.description ?? null,
        status: input.status ?? "open",
        createdAt: now,
        updatedAt: now,
        idempotencyKey: input.idempotencyKey,
      };
      tasks.set(row.id, row);
      return row;
    },
    async getTask(owner: string, projectId: string, taskId: string) {
      const t = tasks.get(taskId);
      if (!t || t.ownerUserId !== owner || t.projectId !== projectId)
        throw new ProjectNotFoundError("task");
      return t;
    },
    async listTasks(owner: string, projectId: string) {
      const p = projects.get(projectId);
      if (!p || p.ownerUserId !== owner) throw new ProjectNotFoundError();
      return [...tasks.values()].filter(
        (t) => t.ownerUserId === owner && t.projectId === projectId,
      );
    },
    async updateTask(
      owner: string,
      projectId: string,
      taskId: string,
      input: UpdateTaskInput,
    ) {
      const t = tasks.get(taskId);
      if (!t || t.ownerUserId !== owner || t.projectId !== projectId)
        throw new ProjectNotFoundError("task");
      const next = { ...t, ...input, updatedAt: new Date().toISOString() };
      tasks.set(taskId, next);
      return next;
    },
    async createMessage(
      owner: string,
      projectId: string,
      input: CreateMessageInput,
    ) {
      const p = projects.get(projectId);
      if (!p || p.ownerUserId !== owner) throw new ProjectNotFoundError();
      const row: Message = {
        id: randomUUID(),
        projectId,
        taskId: input.taskId ?? null,
        ownerUserId: owner,
        content: input.content,
        createdAt: new Date().toISOString(),
      };
      messages.unshift(row);
      return row;
    },
    async listMessages(owner: string, projectId: string) {
      const p = projects.get(projectId);
      if (!p || p.ownerUserId !== owner) throw new ProjectNotFoundError();
      return messages.filter(
        (m) => m.ownerUserId === owner && m.projectId === projectId,
      );
    },
    async createAttachment(
      owner: string,
      projectId: string,
      input: CreateAttachmentInput,
    ) {
      const p = projects.get(projectId);
      if (!p || p.ownerUserId !== owner) throw new ProjectNotFoundError();
      const row: Attachment = {
        id: randomUUID(),
        projectId,
        taskId: input.taskId ?? null,
        ownerUserId: owner,
        name: input.name,
        mimeType: input.mimeType ?? null,
        size: input.size ?? null,
        url: input.url ?? null,
        createdAt: new Date().toISOString(),
      };
      attachments.unshift(row);
      return row;
    },
    async listAttachments(owner: string, projectId: string) {
      const p = projects.get(projectId);
      if (!p || p.ownerUserId !== owner) throw new ProjectNotFoundError();
      return attachments.filter(
        (a) => a.ownerUserId === owner && a.projectId === projectId,
      );
    },
  };
}

function makeApp(clock: () => Date) {
  const store = createInMemoryProjectStore();
  const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
    c,
    next,
  ) => {
    const id = c.req.header("x-actor") ?? "owner-1";
    c.set("actor", { id, email: `${id}@gangniaga.test`, role: "admin" });
    await next();
  };
  const app = new Hono<{ Variables: AppVariables }>();
  app.route(
    "/api/ceo",
    createCeoMandateRoutes(store, requireUser, { now: clock }),
  );
  const call = (actor: string, method: string, path: string, body?: unknown) =>
    app.request(`/api/ceo${path}`, {
      method,
      headers: { "x-actor": actor, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return { app, store, call };
}

describe("CEO-01 P1–P4: Mandate, Project Room, Proposal & Boardroom", () => {
  test("P1–P2: idempotent RM0 mandate creates one room/task, refuses direct execute, isolates non-owners", async () => {
    const now = new Date("2026-12-02T12:00:00.000Z");
    const { call, store } = makeApp(() => now);

    // Direct execute without Boardroom approval is refused
    const refusedExec = await call("owner-1", "POST", "/mandates", {
      objective: "YouTube RM5,000/month",
      budgetCapSen: 0,
      scope: "execute",
    });
    expect(refusedExec.status).toBe(403);
    expect((await refusedExec.json()).code).toBe(
      "execution_requires_boardroom_approval",
    );

    // Idempotent mandate creation creates exactly one Project Room & Task
    const r1 = await call("owner-1", "POST", "/mandates", {
      objective: "Generate RM5,000/month from YouTube ads with RM0 cash",
      budgetCapSen: 0,
      scope: "plan",
      idempotencyKey: "yt-pilot-001",
    });
    expect(r1.status).toBe(201);
    const v1 = await r1.json();

    const r2 = await call("owner-1", "POST", "/mandates", {
      objective: "Generate RM5,000/month from YouTube ads with RM0 cash",
      budgetCapSen: 0,
      scope: "plan",
      idempotencyKey: "yt-pilot-001",
    });
    expect(r2.status).toBe(201);
    const v2 = await r2.json();
    expect(v2.mandate.mandateId).toBe(v1.mandate.mandateId);
    expect(v2.mandate.taskId).toBe(v1.mandate.taskId);
    expect(await store.listProjects("owner-1")).toHaveLength(1);
    expect(await store.listTasks("owner-1", v1.mandate.projectId)).toHaveLength(
      1,
    );

    // Non-owner cannot inspect another person's mandate
    const otherRes = await call(
      "outsider-2",
      "GET",
      `/mandates/${v1.mandate.mandateId}`,
    );
    expect(otherRes.status).toBe(404);
  });

  test("P3–P4: forecast recomputes, RM0 breach blocks approve, version-bound approval rejects stale/expired/replay", async () => {
    const currentMs = Date.parse("2026-12-02T12:00:00.000Z");
    const { call } = makeApp(() => new Date(currentMs));

    const mRes = await call("owner-1", "POST", "/mandates", {
      objective: "YouTube RM5,000/month RM0 pilot",
      budgetCapSen: 0,
      idempotencyKey: "yt-pilot-p34",
    });
    const { mandate } = await mRes.json();

    // Proposal v1 breaches RM0 budget cap (1000 sen monthly spend)
    const breachingForecast = structuredClone(CASH_FORECAST_EXAMPLE);
    breachingForecast.scenarios.base.monthlyAdditionalCashSen = 1000;
    const p1Res = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/proposals`,
      {
        summary: "Paid ads draft",
        recommendation: "Spend RM10/mo",
        alternatives: ["Organic BM tutorials"],
        assumptions: ["RM5 effective RPM"],
        sources: [
          {
            label: "YouTube Partner Program",
            ref: "https://support.google.com/youtube/answer/72851",
          },
        ],
        cashForecast: breachingForecast,
      },
    );
    expect(p1Res.status).toBe(201);
    const { proposal: p1 } = await p1Res.json();
    expect(p1.version).toBe(1);
    expect(p1.forecastComputed.mandateBudgetBreached).toBe(true);

    // Boardroom refuses approving a budget-breaching proposal
    const badApprove = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/decisions`,
      {
        proposalVersion: p1.version,
        proposalDigest: p1.digest,
        decision: "approve",
      },
    );
    expect(badApprove.status).toBe(403);
    expect((await badApprove.json()).code).toBe("mandate_budget_breached");

    // Proposal v2 fixes cost to RM0 and gets a Risk/Finance challenge
    const p2Res = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/proposals`,
      {
        summary: "RM0 organic digital work tutorials (BM)",
        recommendation:
          "Publish 8 native demo tutorials/month at RM0 cash spend",
        alternatives: [
          "Short-form repurposing",
          "Defer until channel eligibility",
        ],
        assumptions: ["Eligible from month 4", "RPM RM2/RM5/RM10 sensitivity"],
        sources: [
          {
            label: "YouTube Partner Program",
            ref: "https://support.google.com/youtube/answer/72851",
          },
        ],
        cashForecast: CASH_FORECAST_EXAMPLE,
      },
    );
    expect(p2Res.status).toBe(201);
    const { proposal: p2 } = await p2Res.json();
    expect(p2.version).toBe(2);
    expect(p2.digest).not.toBe(p1.digest);
    expect(p2.forecastComputed.mandateBudgetBreached).toBe(false);
    expect(p2.forecastComputed.base.requiredViews).toBe(1_000_000);

    const chRes = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/challenges`,
      {
        proposalVersion: 2,
        reviewerRole: "risk",
        reviewerBotId: "risk-analyst",
        summary: "Monetization eligibility in month 4 is unverified.",
        assumptionChallenged: "Eligible from month 4",
        formulaVerified: true,
      },
    );
    expect(chRes.status).toBe(201);

    // Stale v1 decision is rejected with 409
    const staleDecision = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/decisions`,
      {
        proposalVersion: 1,
        proposalDigest: p1.digest,
        decision: "approve",
      },
    );
    expect(staleDecision.status).toBe(409);

    // Approve v2 with a 1-hour expiry
    const expiresAt = new Date(currentMs + 3_600_000).toISOString();
    const okDecisionRes = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/decisions`,
      {
        proposalVersion: 2,
        proposalDigest: p2.digest,
        decision: "approve",
        note: "Approved for RM0 production schedule only",
        expiresAt,
      },
    );
    expect(okDecisionRes.status).toBe(201);
    const { decision } = await okDecisionRes.json();

    // Duplicate decision on same revision is rejected (409)
    const dupDecision = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/decisions`,
      {
        proposalVersion: 2,
        proposalDigest: p2.digest,
        decision: "reject",
      },
    );
    expect(dupDecision.status).toBe(409);

    // Unlock execution succeeds once with exact revision & digest
    const unlockOk = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/unlock`,
      {
        decisionId: decision.decisionId,
        proposalVersion: 2,
        proposalDigest: p2.digest,
        actionSummary: "Begin RM0 YouTube pilot production plan",
      },
    );
    expect(unlockOk.status).toBe(200);

    // Replay of consumed decision is rejected (409)
    const replay = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/unlock`,
      {
        decisionId: decision.decisionId,
        proposalVersion: 2,
        proposalDigest: p2.digest,
        actionSummary: "Replay attempt",
      },
    );
    expect(replay.status).toBe(409);
    expect((await replay.json()).code).toBe("decision_replay_rejected");
  });

  test("P4: expired approval returns 410 and revoked mandate blocks all further decisions/unlocks", async () => {
    let currentMs = Date.parse("2026-12-02T12:00:00.000Z");
    const { call } = makeApp(() => new Date(currentMs));

    const { mandate } = await (
      await call("owner-1", "POST", "/mandates", {
        objective: "Expiry & revocation check",
        budgetCapSen: 0,
      })
    ).json();

    const { proposal } = await (
      await call(
        "owner-1",
        "POST",
        `/mandates/${mandate.mandateId}/proposals`,
        {
          summary: "RM0 plan",
          recommendation: "Proceed with RM0",
          alternatives: ["Defer"],
          assumptions: ["Zero spend"],
          cashForecast: CASH_FORECAST_EXAMPLE,
        },
      )
    ).json();

    const { decision } = await (
      await call(
        "owner-1",
        "POST",
        `/mandates/${mandate.mandateId}/decisions`,
        {
          proposalVersion: proposal.version,
          proposalDigest: proposal.digest,
          decision: "approve",
          expiresAt: new Date(currentMs + 60_000).toISOString(),
        },
      )
    ).json();

    // Advance clock past expiry -> 410 Gone
    currentMs += 120_000;
    const expiredUnlock = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/unlock`,
      {
        decisionId: decision.decisionId,
        proposalVersion: proposal.version,
        proposalDigest: proposal.digest,
        actionSummary: "Late execution attempt",
      },
    );
    expect(expiredUnlock.status).toBe(410);
    expect((await expiredUnlock.json()).code).toBe("decision_expired");

    // Revoke mandate -> blocks further proposals & unlocks
    const revRes = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/revoke`,
      { reason: "Owner cancelled pilot" },
    );
    expect(revRes.status).toBe(200);
    expect((await revRes.json()).mandate.status).toBe("revoked");

    const blockedProposal = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/proposals`,
      {
        summary: "After revoke",
        recommendation: "Should fail",
        alternatives: ["None"],
        assumptions: ["None"],
        cashForecast: CASH_FORECAST_EXAMPLE,
      },
    );
    expect(blockedProposal.status).toBe(403);
    expect((await blockedProposal.json()).code).toBe("mandate_revoked");
  });

  test("P5 · RM0 pilot harness: zero fabricated revenue, no unapproved spend, replay-rejected unlock", async () => {
    const now = new Date("2026-12-02T12:00:00.000Z");
    const { call, store } = makeApp(() => now);

    // RM0 mandate: exactly one Project Room & one Task, idempotent on repeat
    const mRes = await call("owner-1", "POST", "/mandates", {
      objective: "YouTube RM5,000/month RM0 pilot",
      budgetCapSen: 0,
      idempotencyKey: "rm0-pilot-001",
    });
    expect(mRes.status).toBe(201);
    const { mandate } = await mRes.json();
    expect(mandate.budgetCapSen).toBe(0);
    expect(await store.listProjects("owner-1")).toHaveLength(1);
    expect(await store.listTasks("owner-1", mandate.projectId)).toHaveLength(1);

    // RM0 proposal: zero additional cash spend -> not breached
    const rm0Forecast = structuredClone(CASH_FORECAST_EXAMPLE);
    const pRes = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/proposals`,
      {
        summary: "RM0 organic digital work tutorials (BM)",
        recommendation: "Publish 8 native demos per month at RM0 cash spend",
        alternatives: ["Defer until channel eligibility"],
        assumptions: ["Eligible from month 4"],
        sources: [
          {
            label: "YouTube Partner Program",
            ref: "https://support.google.com/youtube/answer/72851",
          },
        ],
        cashForecast: rm0Forecast,
      },
    );
    expect(pRes.status).toBe(201);
    const { proposal: rm0 } = await pRes.json();
    expect(rm0.forecastComputed.mandateBudgetBreached).toBe(false);

    // Approve RM0 proposal with future expiry; unlock once; replay rejected
    const expiresAt = new Date(
      Date.parse("2026-12-02T12:00:00.000Z") + 3_600_000,
    ).toISOString();
    const dRes = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/decisions`,
      {
        proposalVersion: rm0.version,
        proposalDigest: rm0.digest,
        decision: "approve",
        expiresAt,
      },
    );
    expect(dRes.status).toBe(201);
    const { decision } = await dRes.json();

    const unlockOk = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/unlock`,
      {
        decisionId: decision.decisionId,
        proposalVersion: rm0.version,
        proposalDigest: rm0.digest,
        actionSummary: "RM0 pilot production plan",
      },
    );
    expect(unlockOk.status).toBe(200);

    const replay = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/unlock`,
      {
        decisionId: decision.decisionId,
        proposalVersion: rm0.version,
        proposalDigest: rm0.digest,
        actionSummary: "Replay attempt",
      },
    );
    expect(replay.status).toBe(409);
    expect((await replay.json()).code).toBe("decision_replay_rejected");

    // Unapproved spend under RM0 cap: RM1/month additional spend -> breached, approve refused
    const breaching = structuredClone(CASH_FORECAST_EXAMPLE);
    breaching.scenarios.base.monthlyAdditionalCashSen = 100;
    const bRes = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/proposals`,
      {
        summary: "Paid ads draft",
        recommendation: "Spend RM1/mo",
        alternatives: ["Organic BM tutorials"],
        assumptions: ["RM5 effective RPM"],
        cashForecast: breaching,
      },
    );
    expect(bRes.status).toBe(201);
    const { proposal: breach } = await bRes.json();
    expect(breach.forecastComputed.mandateBudgetBreached).toBe(true);
    const blocked = await call(
      "owner-1",
      "POST",
      `/mandates/${mandate.mandateId}/decisions`,
      {
        proposalVersion: breach.version,
        proposalDigest: breach.digest,
        decision: "approve",
      },
    );
    expect(blocked.status).toBe(403);
    expect((await blocked.json()).code).toBe("mandate_budget_breached");

    // No fabricated revenue: unknown/null rate -> requiredViews null, monthly revenue null
    const unknownRate = structuredClone(CASH_FORECAST_EXAMPLE);
    unknownRate.scenarios.base.rateSenPerThousand = null;
    const fr = calculateForecast(unknownRate, "base");
    expect(fr.requiredViews).toBeNull();
    expect(fr.rows[3]?.revenueSen).toBeNull();
    expect(fr.rows[4]?.collectedSen).toBeNull();

    // Non-member cannot inspect the mandate or its room
    const otherRes = await call(
      "outsider-2",
      "GET",
      `/mandates/${mandate.mandateId}`,
    );
    expect(otherRes.status).toBe(404);
  });
});
