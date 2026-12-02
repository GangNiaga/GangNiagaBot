import { describe, expect, test } from "bun:test";
import { createAutomationExecutor } from "../src/automation/executor";
import { classifyEffect, reconcileIntent } from "../src/automation/receipts";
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

function makeRun(runId: string, status: RunStatus = "pending"): RunRecord {
  return {
    runId,
    workflowId: "wf-1",
    versionId: 1,
    status,
    input: {},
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
  setRunStatus(runId: string, status: RunStatus): void;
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
      runs.set(runId, makeRun(runId));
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
    async getGraph() {
      const g = graphs.get("wf-1:1");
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
    setRunStatus(runId: string, status: RunStatus) {
      const run = runs.get(runId);
      if (run) runs.set(runId, { ...run, status });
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

describe("classifyEffect", () => {
  test("condition and delay are read_only", () => {
    expect(classifyEffect({ kind: "condition" })).toBe("read_only");
    expect(classifyEffect({ kind: "delay" })).toBe("read_only");
  });

  test("approval is read_only", () => {
    expect(classifyEffect({ kind: "approval" })).toBe("read_only");
  });

  test("tool with no declared effect is unknown_mutation", () => {
    expect(classifyEffect({ kind: "tool" })).toBe("unknown_mutation");
  });

  test("tool declares its own effect", () => {
    expect(
      classifyEffect({ kind: "tool", config: { effect: "read_only" } }),
    ).toBe("read_only");
    expect(
      classifyEffect({ kind: "tool", config: { effect: "idempotent" } }),
    ).toBe("idempotent");
  });
});

describe("reconcileIntent", () => {
  test("read_only intent is safe without a receipt", () => {
    expect(
      reconcileIntent(
        {
          stepId: "s",
          runId: "r",
          attempt: 1,
          idempotencyKey: "k",
          effect: "read_only",
        },
        undefined,
      ),
    ).toBe("safe");
  });

  test("unknown_mutation with no receipt needs review", () => {
    expect(
      reconcileIntent(
        {
          stepId: "s",
          runId: "r",
          attempt: 1,
          idempotencyKey: "k",
          effect: "unknown_mutation",
        },
        undefined,
      ),
    ).toBe("needs_review");
  });

  test("idempotent receipt with matching key is safe", () => {
    expect(
      reconcileIntent(
        {
          stepId: "s",
          runId: "r",
          attempt: 1,
          idempotencyKey: "k",
          effect: "idempotent",
        },
        {
          stepId: "s",
          runId: "r",
          attempt: 1,
          idempotencyKey: "k",
          status: "succeeded",
        },
      ),
    ).toBe("safe");
  });

  test("unknown_mutation receipt succeeded is a conflict", () => {
    expect(
      reconcileIntent(
        {
          stepId: "s",
          runId: "r",
          attempt: 1,
          idempotencyKey: "k",
          effect: "unknown_mutation",
        },
        {
          stepId: "s",
          runId: "r",
          attempt: 1,
          idempotencyKey: "k",
          status: "succeeded",
        },
      ),
    ).toBe("conflict");
  });

  test("failed receipt needs review", () => {
    expect(
      reconcileIntent(
        {
          stepId: "s",
          runId: "r",
          attempt: 1,
          idempotencyKey: "k",
          effect: "idempotent",
        },
        {
          stepId: "s",
          runId: "r",
          attempt: 1,
          idempotencyKey: "k",
          status: "failed",
        },
      ),
    ).toBe("needs_review");
  });
});

async function startedRun(
  store: AutomationStore & {
    setGraph(nodes: unknown[], edges: unknown[]): void;
    setRunStatus(runId: string, status: RunStatus): void;
  },
  queue: AutomationQueue & { offeredKeys(): string[] },
  receipts: ReceiptStore,
  graphNodes: Array<{ id: string; kind: string; effect: StepEffect }>,
  edges: Array<{ from: string; to: string }>,
  idempotencyKey: string,
) {
  store.setGraph(
    graphNodes.map((n) => ({
      id: n.id,
      kind: n.kind,
      config: { effect: n.effect },
    })),
    edges,
  );
  const { startWorkflow } = createAutomationExecutor({
    store,
    queue,
    receipts,
    now: () => NOW,
  });
  const { runId } = await startWorkflow({
    workflowId: "wf-1",
    versionId: 1,
    input: {},
    idempotencyKey,
  });
  return runId;
}

describe("controlWorkflow - cancel", () => {
  test("cancelling a run cancels its pending and running steps", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const runId = await startedRun(
      store,
      queue,
      receipts,
      [
        { id: "a", kind: "tool", effect: "read_only" },
        { id: "b", kind: "tool", effect: "read_only" },
      ],
      [{ from: "a", to: "b" }],
      "k-cancel-run",
    );
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({ runId, action: "cancel" });
    expect(result.accepted).toBe(true);

    const run = await store.getRun(runId);
    expect(run?.status).toBe("cancelled");
    const steps = await store.listSteps(runId);
    for (const step of steps) {
      expect(step.status).toBe("cancelled");
    }
  });

  test("cancelling a single step marks only that step", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const runId = await startedRun(
      store,
      queue,
      receipts,
      [
        { id: "a", kind: "tool", effect: "read_only" },
        { id: "b", kind: "tool", effect: "read_only" },
      ],
      [],
      "k-cancel-step",
    );
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId,
      stepId: "a",
      action: "cancel",
    });
    expect(result.accepted).toBe(true);
    expect((await store.getStep(runId, "a"))?.status).toBe("cancelled");
    expect((await store.getStep(runId, "b"))?.status).toBe("pending");
  });

  test("cancelling an already-terminal step is denied", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const runId = await startedRun(
      store,
      queue,
      receipts,
      [{ id: "a", kind: "tool", effect: "read_only" }],
      [],
      "k-cancel-terminal",
    );
    store.setRunStatus(runId, "completed");
    await store.updateStep(runId, "a", { status: "completed" });
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId,
      stepId: "a",
      action: "cancel",
    });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/already completed/);
  });

  test("cancelling a step that does not exist is denied", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const runId = await startedRun(
      store,
      queue,
      receipts,
      [{ id: "a", kind: "tool", effect: "read_only" }],
      [],
      "k-cancel-missing",
    );
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId,
      stepId: "nope",
      action: "cancel",
    });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/step not found/);
  });

  test("controlling a run that does not exist is denied", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId: "no-such-run",
      action: "cancel",
    });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/run not found/);
  });

  test("controlling an already-terminal run is denied unless reconciling", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const runId = await startedRun(
      store,
      queue,
      receipts,
      [{ id: "a", kind: "tool", effect: "read_only" }],
      [],
      "k-terminal-run",
    );
    store.setRunStatus(runId, "completed");
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({ runId, action: "cancel" });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/already completed/);
  });
});

describe("controlWorkflow - retry", () => {
  test("retrying a failed read_only step re-queues it", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const runId = await startedRun(
      store,
      queue,
      receipts,
      [{ id: "a", kind: "tool", effect: "read_only" }],
      [],
      "k-retry-read-only",
    );
    await store.updateStep(runId, "a", { status: "failed", lastError: "boom" });
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId,
      stepId: "a",
      action: "retry",
    });
    expect(result.accepted).toBe(true);
    const step = await store.getStep(runId, "a");
    expect(step).not.toBeNull();
    if (!step) throw new Error("missing step a");
    expect(step.status).toBe("pending");
    expect(step.lastError).toBeUndefined();
    expect(queue.offeredKeys()).toContain(`${runId}:a`);
  });

  test("retrying a failed idempotent step is accepted", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const runId = await startedRun(
      store,
      queue,
      receipts,
      [{ id: "a", kind: "tool", effect: "idempotent" }],
      [],
      "k-retry-idempotent",
    );
    await store.updateStep(runId, "a", { status: "failed" });
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId,
      stepId: "a",
      action: "retry",
    });
    expect(result.accepted).toBe(true);
  });

  test("retrying a failed unknown_mutation step is denied until reconciled", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const runId = await startedRun(
      store,
      queue,
      receipts,
      [{ id: "a", kind: "tool", effect: "unknown_mutation" }],
      [],
      "k-retry-unknown",
    );
    await store.updateStep(runId, "a", { status: "failed" });
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId,
      stepId: "a",
      action: "retry",
    });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/reconciliation/);
  });

  test("retrying a step that is not failed is denied", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const runId = await startedRun(
      store,
      queue,
      receipts,
      [{ id: "a", kind: "tool", effect: "read_only" }],
      [],
      "k-retry-not-failed",
    );
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId,
      stepId: "a",
      action: "retry",
    });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/not failed/);
  });

  test("retry without a step id is denied", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const runId = await startedRun(
      store,
      queue,
      receipts,
      [{ id: "a", kind: "tool", effect: "read_only" }],
      [],
      "k-retry-no-step",
    );
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({ runId, action: "retry" });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/requires a step id/);
  });
});

describe("controlWorkflow - reconcile", () => {
  test("reconciling an unknown_mutation step with no receipt is denied", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const runId = await startedRun(
      store,
      queue,
      receipts,
      [{ id: "a", kind: "tool", effect: "unknown_mutation" }],
      [],
      "k-reconcile-none",
    );
    await store.updateStep(runId, "a", { status: "failed" });
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId,
      stepId: "a",
      action: "reconcile",
    });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/review/);
  });

  test("reconciling a confirmed succeeded receipt marks the step completed", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const runId = await startedRun(
      store,
      queue,
      receipts,
      [{ id: "a", kind: "tool", effect: "unknown_mutation" }],
      [],
      "k-reconcile-conflict",
    );
    await store.updateStep(runId, "a", { status: "failed" });
    await receipts.recordIntent({
      stepId: "a",
      runId,
      attempt: 1,
      idempotencyKey: "k-1",
      effect: "unknown_mutation",
    });
    await receipts.recordReceipt({
      stepId: "a",
      runId,
      attempt: 1,
      idempotencyKey: "k-1",
      status: "succeeded",
    });
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId,
      stepId: "a",
      action: "reconcile",
    });
    expect(result.accepted).toBe(true);
    expect((await store.getStep(runId, "a"))?.status).toBe("completed");
  });

  test("reconciling a safe intent resets and re-queues the step", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const runId = await startedRun(
      store,
      queue,
      receipts,
      [{ id: "a", kind: "tool", effect: "read_only" }],
      [],
      "k-reconcile-safe",
    );
    await store.updateStep(runId, "a", { status: "failed" });
    await receipts.recordIntent({
      stepId: "a",
      runId,
      attempt: 1,
      idempotencyKey: "k-1",
      effect: "read_only",
    });
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId,
      stepId: "a",
      action: "reconcile",
    });
    expect(result.accepted).toBe(true);
    expect((await store.getStep(runId, "a"))?.status).toBe("pending");
    expect(queue.offeredKeys()).toContain(`${runId}:a`);
  });

  test("reconcile on a step that is not failed is denied", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const receipts = fakeReceipts();
    const runId = await startedRun(
      store,
      queue,
      receipts,
      [{ id: "a", kind: "tool", effect: "read_only" }],
      [],
      "k-reconcile-not-failed",
    );
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts,
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId,
      stepId: "a",
      action: "reconcile",
    });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/nothing to reconcile/);
  });
});
