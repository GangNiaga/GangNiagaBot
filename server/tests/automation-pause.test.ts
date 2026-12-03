import { describe, expect, test } from "bun:test";
import { createAutomationExecutor } from "../src/automation/executor";
import type {
  AutomationQueue,
  AutomationStore,
  RunRecord,
  RunStatus,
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
): StepRecord {
  return {
    stepId,
    runId,
    kind: "tool",
    effect: "unknown_mutation",
    status,
    attempts: 0,
    createdAt: NOW,
    updatedAt: NOW,
  };
}

function fakeStore(): AutomationStore & {
  setGraph(nodes: unknown[], edges: unknown[]): void;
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
          ...makeStep(input.runId, step.stepId),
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
  };
}

function fakeQueue(): AutomationQueue & {
  offeredKeys(): string[];
} {
  const offered: string[] = [];
  return {
    async offerStep(input) {
      offered.push(`${input.runId}:${input.stepId}`);
      return "queued";
    },
    offeredKeys() {
      return [...offered];
    },
  };
}

async function startedRun(
  store: AutomationStore & {
    setGraph(nodes: unknown[], edges: unknown[]): void;
  },
  queue: AutomationQueue,
  ids: string[],
) {
  store.setGraph(
    ids.map((id) => ({ id, kind: "tool", config: {} })),
    [],
  );
  const { startWorkflow } = createAutomationExecutor({
    store,
    queue,
    receipts: {
      async recordIntent() {},
      async recordReceipt() {},
      async listIntents() {
        return [];
      },
      async listReceipts() {
        return [];
      },
      async unreconciled() {
        return [];
      },
    },
    now: () => NOW,
  });
  const { runId } = await startWorkflow({
    workflowId: "wf-1",
    versionId: 1,
    input: {},
    idempotencyKey: "start-pause",
  });
  return runId;
}

describe("controlWorkflow - pause", () => {
  test("pausing a running run pauses the run and every live step", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const runId = await startedRun(store, queue, ["a", "b", "c"]);
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts: {
        async recordIntent() {},
        async recordReceipt() {},
        async listIntents() {
          return [];
        },
        async listReceipts() {
          return [];
        },
        async unreconciled() {
          return [];
        },
      },
      now: () => NOW,
    });

    const result = await controlWorkflow({ runId, action: "pause" });
    expect(result.accepted).toBe(true);
    expect((await store.getRun(runId))?.status).toBe("paused");
    const steps = await store.listSteps(runId);
    for (const step of steps) {
      expect(step.status).toBe("paused");
    }
  });

  test("pausing an individual step pauses only that step", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const runId = await startedRun(store, queue, ["a", "b"]);
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts: {
        async recordIntent() {},
        async recordReceipt() {},
        async listIntents() {
          return [];
        },
        async listReceipts() {
          return [];
        },
        async unreconciled() {
          return [];
        },
      },
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId,
      stepId: "a",
      action: "pause",
    });
    expect(result.accepted).toBe(true);
    expect((await store.getStep(runId, "a"))?.status).toBe("paused");
    expect((await store.getStep(runId, "b"))?.status).toBe("pending");
  });

  test("pausing an already-paused run is denied", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const runId = await startedRun(store, queue, ["a"]);
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts: {
        async recordIntent() {},
        async recordReceipt() {},
        async listIntents() {
          return [];
        },
        async listReceipts() {
          return [];
        },
        async unreconciled() {
          return [];
        },
      },
      now: () => NOW,
    });

    await controlWorkflow({ runId, action: "pause" });
    const result = await controlWorkflow({ runId, action: "pause" });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/nothing to pause/);
  });

  test("pausing a terminal run is denied", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const runId = await startedRun(store, queue, ["a"]);
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts: {
        async recordIntent() {},
        async recordReceipt() {},
        async listIntents() {
          return [];
        },
        async listReceipts() {
          return [];
        },
        async unreconciled() {
          return [];
        },
      },
      now: () => NOW,
    });
    await store.updateRunStatus(runId, "completed");
    await store.updateStep(runId, "a", { status: "completed" });

    const result = await controlWorkflow({ runId, action: "pause" });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/nothing to pause/);
  });

  test("pausing a step that is not live is denied", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const runId = await startedRun(store, queue, ["a"]);
    await store.updateStep(runId, "a", { status: "completed" });
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts: {
        async recordIntent() {},
        async recordReceipt() {},
        async listIntents() {
          return [];
        },
        async listReceipts() {
          return [];
        },
        async unreconciled() {
          return [];
        },
      },
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId,
      stepId: "a",
      action: "pause",
    });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/nothing to pause/);
  });

  test("pausing a run that does not exist is denied", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts: {
        async recordIntent() {},
        async recordReceipt() {},
        async listIntents() {
          return [];
        },
        async listReceipts() {
          return [];
        },
        async unreconciled() {
          return [];
        },
      },
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId: "no-such-run",
      action: "pause",
    });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/run not found/);
  });
});

describe("controlWorkflow - continue", () => {
  test("continuing a paused run resets paused steps to pending and re-queues them", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const runId = await startedRun(store, queue, ["a", "b"]);
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts: {
        async recordIntent() {},
        async recordReceipt() {},
        async listIntents() {
          return [];
        },
        async listReceipts() {
          return [];
        },
        async unreconciled() {
          return [];
        },
      },
      now: () => NOW,
    });

    await controlWorkflow({ runId, action: "pause" });
    const before = [...queue.offeredKeys()];

    const result = await controlWorkflow({ runId, action: "continue" });
    expect(result.accepted).toBe(true);
    expect((await store.getRun(runId))?.status).toBe("running");
    const steps = await store.listSteps(runId);
    for (const step of steps) {
      expect(step.status).toBe("pending");
      expect(step.attempts).toBe(0);
      expect(step.lastError).toBeUndefined();
    }
    // Re-queued: new offered keys beyond what was offered at start.
    expect(queue.offeredKeys()).toHaveLength(before.length + 2);
  });

  test("continuing an individual paused step resets and re-queues only it", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const runId = await startedRun(store, queue, ["a", "b"]);
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts: {
        async recordIntent() {},
        async recordReceipt() {},
        async listIntents() {
          return [];
        },
        async listReceipts() {
          return [];
        },
        async unreconciled() {
          return [];
        },
      },
      now: () => NOW,
    });

    await controlWorkflow({ runId, stepId: "a", action: "pause" });
    const before = [...queue.offeredKeys()];

    const result = await controlWorkflow({
      runId,
      stepId: "a",
      action: "continue",
    });
    expect(result.accepted).toBe(true);
    expect((await store.getStep(runId, "a"))?.status).toBe("pending");
    expect((await store.getStep(runId, "b"))?.status).toBe("pending");
    expect(queue.offeredKeys()).toHaveLength(before.length + 1);
  });

  test("continuing a run that is not paused is denied", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const runId = await startedRun(store, queue, ["a"]);
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts: {
        async recordIntent() {},
        async recordReceipt() {},
        async listIntents() {
          return [];
        },
        async listReceipts() {
          return [];
        },
        async unreconciled() {
          return [];
        },
      },
      now: () => NOW,
    });

    const result = await controlWorkflow({ runId, action: "continue" });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/not paused/);
  });

  test("continuing a step that is not paused is denied", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const runId = await startedRun(store, queue, ["a"]);
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts: {
        async recordIntent() {},
        async recordReceipt() {},
        async listIntents() {
          return [];
        },
        async listReceipts() {
          return [];
        },
        async unreconciled() {
          return [];
        },
      },
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId,
      stepId: "a",
      action: "continue",
    });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/not paused/);
  });

  test("continuing a run that does not exist is denied", async () => {
    const store = fakeStore();
    const queue = fakeQueue();
    const { controlWorkflow } = createAutomationExecutor({
      store,
      queue,
      receipts: {
        async recordIntent() {},
        async recordReceipt() {},
        async listIntents() {
          return [];
        },
        async listReceipts() {
          return [];
        },
        async unreconciled() {
          return [];
        },
      },
      now: () => NOW,
    });

    const result = await controlWorkflow({
      runId: "no-such-run",
      action: "continue",
    });
    expect(result.accepted).toBe(false);
    expect(result.reason).toMatch(/run not found/);
  });
});
