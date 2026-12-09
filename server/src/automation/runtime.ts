/**
 * Queue-backed runtime wiring for A02 workflows (S10R).
 *
 * Bridges `createAutomationExecutor` and `createWorkflowProjector` onto either the PostgreSQL
 * Drizzle stores (`createPgAutomationStore` / `createPgReceiptStore`) or injected stores, and
 * provides `processNextStep` so a real worker claims queued steps, executes the pinned revision's
 * DAG, advances downstream edges when predecessors complete, and transitions the run to terminal
 * status only after execution actually completes.
 */

import type { Database } from "../db/client";
import type { WorkQueue } from "../work/queue";
import { createAutomationExecutor } from "./executor";
import {
  createPgAutomationStore,
  createPgReceiptStore,
  updateRunOutput,
} from "./pg-store";
import { createWorkflowProjector } from "./projector";
import type {
  AutomationQueue,
  AutomationStore,
  ReceiptStore,
  StepEffect,
  StepOutcome,
  StepStatus,
} from "./types";

export const AUTOMATION_WORK_KIND = "automation.workflow.step";

export type WorkflowStepRunner = (ctx: {
  runId: string;
  workflowId: string;
  versionId: number;
  stepId: string;
  kind: string;
  config?: Record<string, unknown>;
  input: Record<string, unknown>;
  stepOutputs: Record<string, Record<string, unknown>>;
}) => Promise<StepOutcome>;

export interface AutomationRuntimeDeps {
  database?: Database;
  store?: AutomationStore;
  receipts?: ReceiptStore;
  setRunOutput?: (
    runId: string,
    output: Record<string, unknown>,
  ) => Promise<void>;
  workQueue: Pick<WorkQueue, "offer" | "claim" | "finish" | "release">;
  runStep?: WorkflowStepRunner;
  now?: () => Date;
}

function classifyNodeEffect(node: {
  kind: string;
  config?: Record<string, unknown>;
}): StepEffect {
  if (
    node.kind === "condition" ||
    node.kind === "delay" ||
    node.kind === "approval"
  ) {
    return "read_only";
  }
  const declared = node.config?.effect;
  if (
    declared === "read_only" ||
    declared === "idempotent" ||
    declared === "unknown_mutation"
  ) {
    return declared;
  }
  return "unknown_mutation";
}

const defaultRunStep: WorkflowStepRunner = async (ctx) => ({
  kind: "completed",
  output: {
    nodeId: ctx.stepId,
    kind: ctx.kind,
    versionId: ctx.versionId,
    config: ctx.config ?? {},
    input: ctx.input,
  },
});

export function createAutomationRuntime(deps: AutomationRuntimeDeps) {
  const store =
    deps.store ??
    (deps.database ? createPgAutomationStore(deps.database) : undefined);
  const receipts =
    deps.receipts ??
    (deps.database ? createPgReceiptStore(deps.database) : undefined);

  if (!store || !receipts) {
    throw new Error(
      "createAutomationRuntime requires either `database` or injected `store` and `receipts`.",
    );
  }
  const resolvedStore: AutomationStore = store;
  const resolvedReceipts: ReceiptStore = receipts;

  const persistRunOutput =
    deps.setRunOutput ??
    (deps.database
      ? (runId: string, output: Record<string, unknown>) =>
          updateRunOutput(deps.database as Database, runId, output)
      : async () => {});

  const queue: AutomationQueue = {
    async offerStep(input) {
      const key = `${input.runId}:${input.stepId}`;
      const result = await deps.workQueue.offer({
        kind: AUTOMATION_WORK_KIND,
        key,
        payload: {
          runId: input.runId,
          stepId: input.stepId,
          ...(input.payload ?? {}),
        },
      });
      return result === "queued" ? "queued" : "already";
    },
  };

  const executor = createAutomationExecutor({
    store: resolvedStore,
    queue,
    receipts: resolvedReceipts,
    now: deps.now,
  });
  const projector = createWorkflowProjector({
    store: resolvedStore,
    receipts: resolvedReceipts,
  });
  const runStep = deps.runStep ?? defaultRunStep;

  async function processNextStep(ownerId: string): Promise<{
    processed: boolean;
    runId?: string;
    stepId?: string;
    status?: StepStatus;
  }> {
    const [item] = await deps.workQueue.claim({
      kind: AUTOMATION_WORK_KIND,
      owner: ownerId,
      leaseMs: 60_000,
      limit: 1,
    });
    if (!item) return { processed: false };

    const sep = item.key.indexOf(":");
    const runId =
      typeof item.payload.runId === "string"
        ? item.payload.runId
        : sep >= 0
          ? item.key.slice(0, sep)
          : "";
    const stepId =
      typeof item.payload.stepId === "string"
        ? item.payload.stepId
        : sep >= 0
          ? item.key.slice(sep + 1)
          : "";

    try {
      const run = await resolvedStore.getRun(runId);
      const step = run ? await resolvedStore.getStep(runId, stepId) : null;
      if (
        !run ||
        !step ||
        run.status === "completed" ||
        run.status === "failed" ||
        run.status === "cancelled" ||
        run.status === "paused" ||
        step.status === "completed" ||
        step.status === "failed" ||
        step.status === "cancelled"
      ) {
        await deps.workQueue.finish({
          kind: AUTOMATION_WORK_KIND,
          key: item.key,
          owner: ownerId,
        });
        return { processed: true, runId, stepId, status: step?.status };
      }

      const graph = await resolvedStore.getGraph({
        workflowId: run.workflowId,
        versionId: run.versionId,
      });
      if (!graph) {
        await resolvedStore.updateStep(runId, stepId, {
          status: "failed",
          lastError: `Pinned revision ${run.versionId} not found.`,
        });
        await resolvedStore.updateRunStatus(runId, "failed");
        await deps.workQueue.finish({
          kind: AUTOMATION_WORK_KIND,
          key: item.key,
          owner: ownerId,
        });
        return { processed: true, runId, stepId, status: "failed" };
      }

      const node = graph.nodes.find((candidate) => candidate.id === stepId);
      await resolvedStore.updateStep(runId, stepId, {
        status: "running",
        attempts: step.attempts + 1,
      });

      const currentSteps = await resolvedStore.listSteps(runId);
      const stepOutputs: Record<string, Record<string, unknown>> = {};
      for (const existing of currentSteps) {
        if (existing.status === "completed" && existing.output) {
          stepOutputs[existing.stepId] = existing.output;
        }
      }

      let outcome: StepOutcome;
      try {
        outcome = await runStep({
          runId,
          workflowId: run.workflowId,
          versionId: run.versionId,
          stepId,
          kind: step.kind,
          config: node?.config,
          input: run.input,
          stepOutputs,
        });
      } catch (error) {
        outcome = {
          kind: "failed",
          error: error instanceof Error ? error.message : String(error),
        };
      }

      if (outcome.kind === "failed") {
        await resolvedStore.updateStep(runId, stepId, {
          status: "failed",
          lastError: outcome.error,
        });
        await resolvedStore.updateRunStatus(runId, "failed");
        await deps.workQueue.finish({
          kind: AUTOMATION_WORK_KIND,
          key: item.key,
          owner: ownerId,
        });
        return { processed: true, runId, stepId, status: "failed" };
      }

      await resolvedStore.updateStep(runId, stepId, {
        status: "completed",
        output: outcome.output ?? {},
      });

      const updatedSteps = await resolvedStore.listSteps(runId);
      const statusByStep = new Map(
        updatedSteps.map((record) => [record.stepId, record]),
      );

      // Advance downstream nodes whose incoming predecessors have all completed.
      const outgoing = graph.edges.filter((edge) => edge.from === stepId);
      for (const edge of outgoing) {
        if (statusByStep.has(edge.to)) continue;
        const incoming = graph.edges.filter((cand) => cand.to === edge.to);
        const ready = incoming.every(
          (cand) => statusByStep.get(cand.from)?.status === "completed",
        );
        if (!ready) continue;
        const targetNode = graph.nodes.find((cand) => cand.id === edge.to);
        if (!targetNode) continue;
        await resolvedStore.createSteps({
          runId,
          steps: [
            {
              stepId: targetNode.id,
              kind: targetNode.kind,
              effect: classifyNodeEffect(targetNode),
              config: targetNode.config,
            },
          ],
        });
        await queue.offerStep({
          runId,
          stepId: targetNode.id,
          payload: { input: run.input },
        });
      }

      const finalSteps = await resolvedStore.listSteps(runId);
      const completedByStep = new Map(
        finalSteps
          .filter((record) => record.status === "completed")
          .map((record) => [record.stepId, record.output ?? {}]),
      );

      if (
        graph.nodes.length > 0 &&
        graph.nodes.every((candidate) => completedByStep.has(candidate.id))
      ) {
        const aggregated: Record<string, Record<string, unknown>> = {};
        for (const [id, output] of completedByStep) {
          aggregated[id] = output;
        }
        await persistRunOutput(runId, {
          versionId: run.versionId,
          steps: aggregated,
        });
        await resolvedStore.updateRunStatus(runId, "completed");
      }

      await deps.workQueue.finish({
        kind: AUTOMATION_WORK_KIND,
        key: item.key,
        owner: ownerId,
      });
      return { processed: true, runId, stepId, status: "completed" };
    } catch (error) {
      await deps.workQueue.release({
        kind: AUTOMATION_WORK_KIND,
        key: item.key,
        owner: ownerId,
        delayMs: 5_000,
        reason: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  return {
    store: resolvedStore,
    receipts: resolvedReceipts,
    queue,
    executor,
    projector,
    processNextStep,
  };
}

export type AutomationRuntime = ReturnType<typeof createAutomationRuntime>;
