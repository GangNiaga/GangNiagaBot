import { describe, expect, test } from "bun:test";
import {
  createAutomationExecutor,
  createWorkflowProjector,
} from "../src/automation";
import { WorkflowNotFoundError } from "../src/automation/executor";
import type {
  AutomationQueue,
  AutomationStore,
  DispatchIntent,
  ExternalReceipt,
  ReceiptStore,
  RunRecord,
  RunStatus,
  StepEffect,
  StepRecord,
  StepStatus,
} from "../src/automation/types";

const NOW = new Date("2026-11-26T12:00:00Z");

function makeRun(
  runId: string,
  status: RunStatus = "pending",
  input: Record<string, unknown> = {},
): RunRecord {
  return {
    runId,
    workflowId: "wf-1",
    versionId: 1,
    status,
    input,
    idempotencyKey: `key-${runId}`,
    startedAt: status !== "pending" ? NOW : undefined,
  };
}

function makeStep(
  runId: string,
  stepId: string,
  status: StepStatus = "pending",
  effect: StepEffect = "unknown_mutation",
): StepRecord {
  return {
    stepId,
    runId,
    kind: "tool",
    effect,
    status,
    attempts: 0,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function fakeStore(): AutomationStore & {
  setGraph(nodes: unknown[], edges: unknown[]): void;
  setGraphFor(
    workflowId: string,
    versionId: number,
    nodes: unknown[],
    edges: unknown[],
  ): void;
  setRunStatus(runId: string, status: RunStatus): void;
  setRunStarted(runId: string): void;
} {
  const runs = new Map<string, RunRecord>();
  const steps = new Map<string, StepRecord>();
  const graphs = new Map<string, { nodes: unknown[]; edges: unknown[] }>();
  const idempotencyToRun = new Map<string, string>();

  return {
    async createRun(input) {
      const existing = idempotencyToRun.get(input.idempotencyKey);
      if (existing !== undefined) {
        return { runId: existing, exists: true };
      }
      const runId = `run-${Math.random().toString(36).slice(2, 8)}`;
      runs.set(runId, makeRun(runId, "pending", input.input));
      idempotencyToRun.set(input.idempotencyKey, runId);
      return { runId, exists: false };
    },
    async getRun(runId) {
      return runs.get(runId) ?? null;
    },
    async createSteps(input) {
      for (const step of input.steps) {
        steps.set(`${input.runId}:${step.stepId}`, {
          ...makeStep(input.runId, step.stepId, "pending", step.effect),
          kind: step.kind,
        });
      }
    },
    async getStep(runId, stepId) {
      return steps.get(`${runId}:${stepId}`) ?? null;
    },
    async listSteps(runId) {
      const out: StepRecord[] = [];
      const prefix = `${runId}:`;
      for (const [key, step] of steps) {
        if (key.startsWith(prefix)) out.push(step);
      }
      return out;
    },
    async updateStep(runId, stepId, patch) {
      const key = `${runId}:${stepId}`;
      const current = steps.get(key);
      if (!current) return;
      steps.set(key, { ...current, ...patch, updatedAt: NOW });
    },
    async updateRunStatus(runId, status) {
      const run = runs.get(runId);
      if (!run) return;
      runs.set(runId, { ...run, status });
    },
    async getGraph(input) {
      const g = graphs.get(`${input.workflowId}:${input.versionId}`);
      if (!g) return null;
      return {
        nodes: g.nodes as Array<{
          id: string;
          kind: string;
          config?: Record<string, unknown>;
        }>,
        edges: g.edges as Array<{ from: string; to: string; branch?: string }>,
      };
    },
    setGraph(nodes: unknown[], edges: unknown[]) {
      graphs.set("wf-1:1", { nodes, edges });
    },
    setGraphFor(
      workflowId: string,
      versionId: number,
      nodes: unknown[],
      edges: unknown[],
    ) {
      graphs.set(`${workflowId}:${versionId}`, { nodes, edges });
    },
    setRunStatus(runId: string, status: RunStatus) {
      const run = runs.get(runId);
      if (run) runs.set(runId, { ...run, status });
    },
    setRunStarted(runId: string) {
      const run = runs.get(runId);
      if (run) runs.set(runId, { ...run, startedAt: NOW });
    },
  };
}

function fakeQueue(): AutomationQueue & { offeredKeys(): string[] } {
  const offered = new Set<string>();
  return {
    async offerStep(input) {
      const key = `${input.runId}:${input.stepId}`;
      if (offered.has(key)) return "already";
      offered.add(key);
      return "queued";
    },
    offeredKeys() {
      return [...offered];
    },
  };
}

function fakeReceipts(): ReceiptStore {
  const intents: DispatchIntent[] = [];
  const receipts: ExternalReceipt[] = [];
  return {
    async recordIntent(intent) {
      intents.push(intent);
    },
    async recordReceipt(receipt) {
      receipts.push(receipt);
    },
    async listIntents(runId) {
      return intents.filter((i) => i.runId === runId);
    },
    async listReceipts(runId) {
      return receipts.filter((r) => r.runId === runId);
    },
    async unreconciled() {
      return [];
    },
  };
}

function build() {
  const store = fakeStore();
  const queue = fakeQueue();
  const receipts = fakeReceipts();
  const executor = createAutomationExecutor({
    store,
    queue,
    receipts,
    now: () => NOW,
  });
  const projector = createWorkflowProjector({ store, receipts });
  return { store, queue, receipts, executor, projector };
}

describe("startWorkflow", () => {
  test("creates a run, its entry steps, and queues them", async () => {
    const { store, queue, executor } = build();
    store.setGraph(
      [
        { id: "a", kind: "tool", config: { effect: "read_only" } },
        { id: "b", kind: "tool", config: { effect: "idempotent" } },
        { id: "c", kind: "tool", config: { effect: "unknown_mutation" } },
      ],
      [
        { from: "a", to: "b" },
        { from: "a", to: "c" },
      ],
    );
    const { runId } = await executor.startWorkflow({
      workflowId: "wf-1",
      versionId: 1,
      input: { x: 1 },
      idempotencyKey: "start-1",
    });

    const run = await store.getRun(runId);
    expect(run?.status).toBe("running");
    expect(run?.input).toEqual({ x: 1 });

    const steps = await store.listSteps(runId);
    expect(steps.map((s) => s.stepId).sort()).toEqual(["a"]);
    expect(steps[0].status).toBe("pending");
    expect(steps[0].effect).toBe("read_only");
    expect(queue.offeredKeys()).toContain(`${runId}:a`);
  });

  test("a duplicate start returns the same run and does not re-queue", async () => {
    const { store, queue, executor } = build();
    store.setGraph([{ id: "a", kind: "tool", config: {} }], []);
    const first = await executor.startWorkflow({
      workflowId: "wf-1",
      versionId: 1,
      input: {},
      idempotencyKey: "dup-1",
    });
    const before = [...queue.offeredKeys()];

    const second = await executor.startWorkflow({
      workflowId: "wf-1",
      versionId: 1,
      input: {},
      idempotencyKey: "dup-1",
    });

    expect(second.runId).toBe(first.runId);
    expect(queue.offeredKeys()).toEqual(before);
  });

  test("starting with a graph that does not exist throws WorkflowNotFoundError", async () => {
    const { executor } = build();
    await expect(
      executor.startWorkflow({
        workflowId: "wf-missing",
        versionId: 9,
        input: {},
        idempotencyKey: "missing-1",
      }),
    ).rejects.toBeInstanceOf(WorkflowNotFoundError);
  });
});

describe("projectWorkflowRun", () => {
  test("projects steps and derives running status", async () => {
    const { store, executor, projector } = build();
    store.setGraph([{ id: "a", kind: "tool", config: {} }], []);
    const { runId } = await executor.startWorkflow({
      workflowId: "wf-1",
      versionId: 1,
      input: {},
      idempotencyKey: "proj-1",
    });

    const view = await projector.projectWorkflowRun(runId);
    expect(view.runId).toBe(runId);
    expect(view.status).toBe("running");
    expect(view.steps).toHaveLength(1);
    expect(view.steps[0].stepId).toBe("a");
    expect(view.steps[0].status).toBe("pending");
  });

  test("derives completed when every step is completed", async () => {
    const { store, executor, projector } = build();
    store.setGraph([{ id: "a", kind: "tool", config: {} }], []);
    const { runId } = await executor.startWorkflow({
      workflowId: "wf-1",
      versionId: 1,
      input: {},
      idempotencyKey: "proj-2",
    });
    await store.updateStep(runId, "a", { status: "completed" });
    await store.updateRunStatus(runId, "completed");

    const view = await projector.projectWorkflowRun(runId);
    expect(view.status).toBe("completed");
    expect(view.steps[0].status).toBe("completed");
  });

  test("derives failed when a step failed and nothing is left to run", async () => {
    const { store, executor, projector } = build();
    store.setGraph([{ id: "a", kind: "tool", config: {} }], []);
    const { runId } = await executor.startWorkflow({
      workflowId: "wf-1",
      versionId: 1,
      input: {},
      idempotencyKey: "proj-3",
    });
    await store.updateStep(runId, "a", { status: "failed", lastError: "boom" });

    const view = await projector.projectWorkflowRun(runId);
    expect(view.status).toBe("failed");
    expect(view.steps[0].lastError).toBe("boom");
  });

  test("derives cancelled when the run is cancelled", async () => {
    const { store, executor, projector } = build();
    store.setGraph([{ id: "a", kind: "tool", config: {} }], []);
    const { runId } = await executor.startWorkflow({
      workflowId: "wf-1",
      versionId: 1,
      input: {},
      idempotencyKey: "proj-4",
    });
    await store.setRunStatus(runId, "cancelled");
    await store.updateStep(runId, "a", { status: "cancelled" });

    const view = await projector.projectWorkflowRun(runId);
    expect(view.status).toBe("cancelled");
    expect(view.steps[0].status).toBe("cancelled");
  });

  test("projecting a missing run throws WorkflowNotFoundError", async () => {
    const { projector } = build();
    await expect(
      projector.projectWorkflowRun("no-such-run"),
    ).rejects.toBeInstanceOf(WorkflowNotFoundError);
  });
});
