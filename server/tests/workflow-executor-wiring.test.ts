import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { AppVariables } from "../src/auth/guards";
import {
  AUTOMATION_WORK_KIND,
  createAutomationRuntime,
} from "../src/automation";
import { createAutomationRoutes } from "../src/automation/routes";
import type {
  AutomationStore,
  DispatchIntent,
  ExternalReceipt,
  ReceiptStore,
  RunRecord,
  RunStatus,
  StepRecord,
} from "../src/automation/types";
import type { Database } from "../src/db/client";
import type { WorkItem, WorkQueue } from "../src/work/queue";

interface BackingState {
  workflows: Map<
    string,
    {
      id: string;
      ownerUserId: string;
      name: string;
      description: string | null;
      currentRevision: number;
      status: "active" | "paused" | "completed";
      createdAt: Date;
      updatedAt: Date;
    }
  >;
  revisions: Map<
    string,
    {
      nodes: Array<{
        id: string;
        kind: string;
        config?: Record<string, unknown>;
      }>;
      edges: Array<{ from: string; to: string; branch?: string }>;
    }
  >;
  runs: Map<string, RunRecord>;
  idempotencyToRun: Map<string, string>;
  steps: Map<string, StepRecord>;
  intents: DispatchIntent[];
  receipts: ExternalReceipt[];
  queueItems: Map<
    string,
    {
      kind: string;
      key: string;
      payload: Record<string, unknown>;
      attempts: number;
      done: boolean;
      owner: string | null;
    }
  >;
}

function createBackingState(): BackingState {
  return {
    workflows: new Map(),
    revisions: new Map(),
    runs: new Map(),
    idempotencyToRun: new Map(),
    steps: new Map(),
    intents: [],
    receipts: [],
    queueItems: new Map(),
  };
}

function createInMemoryWorkQueue(
  state: BackingState,
): Pick<WorkQueue, "offer" | "claim" | "finish" | "release"> {
  return {
    async offer({ kind, key, payload }) {
      const composite = `${kind}::${key}`;
      if (state.queueItems.has(composite)) return "already";
      state.queueItems.set(composite, {
        kind,
        key,
        payload: { ...(payload ?? {}) },
        attempts: 0,
        done: false,
        owner: null,
      });
      return "queued";
    },
    async claim({ kind, owner, limit = 1 }) {
      const claimed: WorkItem[] = [];
      for (const entry of state.queueItems.values()) {
        if (claimed.length >= limit) break;
        if (entry.kind === kind && !entry.done && entry.owner === null) {
          entry.owner = owner;
          entry.attempts += 1;
          claimed.push({
            kind: entry.kind,
            key: entry.key,
            payload: entry.payload,
            attempts: entry.attempts,
          });
        }
      }
      return claimed;
    },
    async finish({ kind, key, owner }) {
      const entry = state.queueItems.get(`${kind}::${key}`);
      if (!entry || entry.owner !== owner) return false;
      entry.done = true;
      entry.owner = null;
      return true;
    },
    async release({ kind, key, owner }) {
      const entry = state.queueItems.get(`${kind}::${key}`);
      if (!entry || entry.owner !== owner) return false;
      entry.owner = null;
      return true;
    },
  };
}

function createBackingStore(state: BackingState): {
  store: AutomationStore;
  receipts: ReceiptStore;
  setRunOutput: (
    runId: string,
    output: Record<string, unknown>,
  ) => Promise<void>;
} {
  const now = () => new Date("2026-12-10T05:45:00Z");
  const store: AutomationStore = {
    async createRun(input) {
      const existing = state.idempotencyToRun.get(input.idempotencyKey);
      if (existing) return { runId: existing, exists: true };
      const runId = `run-${state.runs.size + 1}`;
      state.runs.set(runId, {
        runId,
        workflowId: input.workflowId,
        versionId: input.versionId,
        status: "pending",
        input: input.input,
        idempotencyKey: input.idempotencyKey,
      });
      state.idempotencyToRun.set(input.idempotencyKey, runId);
      return { runId, exists: false };
    },
    async getRun(runId) {
      return state.runs.get(runId) ?? null;
    },
    async createSteps(input) {
      for (const step of input.steps) {
        const key = `${input.runId}:${step.stepId}`;
        if (state.steps.has(key)) continue;
        state.steps.set(key, {
          stepId: step.stepId,
          runId: input.runId,
          kind: step.kind,
          effect: step.effect,
          status: "pending",
          attempts: 0,
          createdAt: now(),
          updatedAt: now(),
        });
      }
    },
    async getGraph(input) {
      return (
        state.revisions.get(`${input.workflowId}:${input.versionId}`) ?? null
      );
    },
    async getStep(runId, stepId) {
      return state.steps.get(`${runId}:${stepId}`) ?? null;
    },
    async listSteps(runId) {
      const out: StepRecord[] = [];
      for (const [key, step] of state.steps) {
        if (key.startsWith(`${runId}:`)) out.push(step);
      }
      return out;
    },
    async updateStep(runId, stepId, patch) {
      const key = `${runId}:${stepId}`;
      const current = state.steps.get(key);
      if (!current) return;
      state.steps.set(key, { ...current, ...patch, updatedAt: now() });
    },
    async updateRunStatus(runId, status: RunStatus) {
      const run = state.runs.get(runId);
      if (!run) return;
      state.runs.set(runId, {
        ...run,
        status,
        startedAt:
          status === "running" && !run.startedAt ? now() : run.startedAt,
        finishedAt:
          status === "completed" ||
          status === "failed" ||
          status === "cancelled"
            ? now()
            : run.finishedAt,
      });
    },
  };

  const receipts: ReceiptStore = {
    async recordIntent(intent) {
      state.intents.push(intent);
    },
    async recordReceipt(receipt) {
      state.receipts.push(receipt);
    },
    async listIntents(runId) {
      return state.intents.filter((item) => item.runId === runId);
    },
    async listReceipts(runId) {
      return state.receipts.filter((item) => item.runId === runId);
    },
    async unreconciled() {
      return [];
    },
  };

  async function setRunOutput(runId: string, output: Record<string, unknown>) {
    const run = state.runs.get(runId);
    if (!run) return;
    state.runs.set(runId, { ...run, output });
  }

  return { store, receipts, setRunOutput };
}

function collectStrings(
  value: unknown,
  seen = new WeakSet<object>(),
): string[] {
  if (typeof value === "string") return [value];
  if (!value || typeof value !== "object") return [];
  if (seen.has(value)) return [];
  seen.add(value);
  if (Array.isArray(value)) {
    return value.flatMap((entry) => collectStrings(entry, seen));
  }
  return Object.values(value).flatMap((entry) => collectStrings(entry, seen));
}

/** Minimal Drizzle-shaped query fake only for `getWorkflow(database, workflowId, actor.id)` in routes. */
function createWorkflowLookupDb(state: BackingState): Database {
  const fake = {
    select() {
      return {
        from() {
          return {
            where(predicate: unknown) {
              return {
                async limit() {
                  const values = new Set(collectStrings(predicate));
                  for (const row of state.workflows.values()) {
                    if (values.has(row.id) && values.has(row.ownerUserId)) {
                      return [row];
                    }
                  }
                  return [];
                },
              };
            },
          };
        },
      };
    },
  };
  return fake as unknown as Database;
}

describe("S10R workflow executor wiring & routes", () => {
  test("idempotent start (2x -> 1 runId), worker executes pinned v1 DAG, v2 save + restart preserves v1 output, and cross-user isolation holds", async () => {
    const state = createBackingState();
    const workflowId = "wf-sales-rm0";
    const ownerId = "owner-user-1";
    const otherUserId = "other-user-2";

    state.workflows.set(workflowId, {
      id: workflowId,
      ownerUserId: ownerId,
      name: "Weekly Sales Report RM0",
      description: "Pinned v1/v2 proof",
      currentRevision: 1,
      status: "active",
      createdAt: new Date("2026-12-10T05:00:00Z"),
      updatedAt: new Date("2026-12-10T05:00:00Z"),
    });
    state.revisions.set(`${workflowId}:1`, {
      nodes: [
        {
          id: "step-fetch",
          kind: "tool",
          config: { effect: "read_only", label: "v1-fetch" },
        },
        {
          id: "step-summarize",
          kind: "tool",
          config: { effect: "read_only", label: "v1-summary" },
        },
      ],
      edges: [{ from: "step-fetch", to: "step-summarize" }],
    });

    const workQueue = createInMemoryWorkQueue(state);
    const backing = createBackingStore(state);
    const executedSteps: string[] = [];

    const runtime1 = createAutomationRuntime({
      store: backing.store,
      receipts: backing.receipts,
      setRunOutput: backing.setRunOutput,
      workQueue,
      runStep: async (ctx) => {
        executedSteps.push(`${ctx.stepId}@v${ctx.versionId}`);
        if (ctx.stepId === "step-fetch") {
          return {
            kind: "completed",
            output: { totalRm: 500, highestDay: "Wednesday", highestRm: 250 },
          };
        }
        return {
          kind: "completed",
          output: {
            report: "v1-weekly-sales",
            fromFetch: ctx.stepOutputs["step-fetch"],
          },
        };
      },
    });

    function buildApp(runtime: ReturnType<typeof createAutomationRuntime>) {
      const app = new Hono<{ Variables: AppVariables }>();
      app.route(
        "/api/automation",
        createAutomationRoutes({
          database: createWorkflowLookupDb(state),
          runtime,
          requireUser: async (context, next) => {
            const actorId = context.req.header("x-actor") ?? ownerId;
            context.set("actor", {
              id: actorId,
              email: `${actorId}@gangniaga.my`,
              name: actorId,
              image: null,
              role: "user",
            });
            await next();
          },
        }),
      );
      return app;
    }

    const app1 = buildApp(runtime1);

    // 1. Start twice with the same idempotencyKey -> identical runId and only 1 queued entry step.
    const startReq = () =>
      app1.request(`/api/automation/workflows/${workflowId}/run`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: "sales-week-50",
          input: { budgetRm: 0 },
        }),
      });

    const firstStart = await startReq();
    expect(firstStart.status).toBe(202);
    const firstBody = (await firstStart.json()) as {
      runId: string;
      versionId: number;
    };

    const secondStart = await startReq();
    expect(secondStart.status).toBe(202);
    const secondBody = (await secondStart.json()) as {
      runId: string;
      versionId: number;
    };

    expect(secondBody.runId).toBe(firstBody.runId);
    expect(firstBody.versionId).toBe(1);
    expect(state.queueItems.size).toBe(1);
    expect(
      state.queueItems.has(
        `${AUTOMATION_WORK_KIND}::${firstBody.runId}:step-fetch`,
      ),
    ).toBe(true);

    // 2. Real worker executes both steps of pinned v1 (never self-marked completed).
    const beforeWorker = await runtime1.store.getRun(firstBody.runId);
    expect(beforeWorker?.status).toBe("running");

    const tick1 = await runtime1.processNextStep("worker-1");
    expect(tick1).toEqual({
      processed: true,
      runId: firstBody.runId,
      stepId: "step-fetch",
      status: "completed",
    });

    const tick2 = await runtime1.processNextStep("worker-1");
    expect(tick2).toEqual({
      processed: true,
      runId: firstBody.runId,
      stepId: "step-summarize",
      status: "completed",
    });

    const tick3 = await runtime1.processNextStep("worker-1");
    expect(tick3.processed).toBe(false);
    expect(executedSteps).toEqual(["step-fetch@v1", "step-summarize@v1"]);

    // 3. Save v2 revision AND construct a brand-new runtime/app (simulating restart).
    const wf = state.workflows.get(workflowId);
    if (wf) wf.currentRevision = 2;
    state.revisions.set(`${workflowId}:2`, {
      nodes: [
        {
          id: "step-v2-only",
          kind: "tool",
          config: { effect: "read_only", label: "v2-changed" },
        },
      ],
      edges: [],
    });

    const restartedBacking = createBackingStore(state);
    const runtimeAfterRestart = createAutomationRuntime({
      store: restartedBacking.store,
      receipts: restartedBacking.receipts,
      setRunOutput: restartedBacking.setRunOutput,
      workQueue: createInMemoryWorkQueue(state),
    });
    const appAfterRestart = buildApp(runtimeAfterRestart);

    const readAfterRestart = await appAfterRestart.request(
      `/api/automation/workflows/${workflowId}/runs/${firstBody.runId}`,
    );
    expect(readAfterRestart.status).toBe(200);
    const runPayload = (await readAfterRestart.json()) as {
      run: {
        runId: string;
        versionId: number;
        status: string;
        output?: {
          versionId: number;
          steps: Record<string, Record<string, unknown>>;
        };
      };
    };
    expect(runPayload.run.runId).toBe(firstBody.runId);
    expect(runPayload.run.versionId).toBe(1);
    expect(runPayload.run.status).toBe("completed");
    expect(runPayload.run.output?.versionId).toBe(1);
    expect(runPayload.run.output?.steps["step-fetch"]).toEqual({
      totalRm: 500,
      highestDay: "Wednesday",
      highestRm: 250,
    });
    expect(runPayload.run.output?.steps["step-summarize"]).toEqual({
      report: "v1-weekly-sales",
      fromFetch: { totalRm: 500, highestDay: "Wednesday", highestRm: 250 },
    });

    // 4. Non-owner user gets 404 on both start and read.
    const foreignRead = await appAfterRestart.request(
      `/api/automation/workflows/${workflowId}/runs/${firstBody.runId}`,
      { headers: { "x-actor": otherUserId } },
    );
    expect(foreignRead.status).toBe(404);

    const foreignStart = await appAfterRestart.request(
      `/api/automation/workflows/${workflowId}/run`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-actor": otherUserId,
        },
        body: JSON.stringify({ idempotencyKey: "foreign-key" }),
      },
    );
    expect(foreignStart.status).toBe(404);
  });
});
