/**
 * Queue-backed execution and per-step recovery for A02.
 *
 * `startWorkflow` begins a run idempotently and queues its entry steps. `controlWorkflow` applies
 * cancel / retry / reconcile to a run or a single step. Retry is only accepted for safe effects
 * (`read_only` or `idempotent` with a reused key); `unknown_mutation` steps require reconciliation
 * first. Nothing here owns a database or a queue: persistence and dispatch are injected, mirroring
 * the existing `ApprovalService` and `work/queue` patterns.
 */

import { reconcileIntent } from "./receipts";
import type {
  AutomationExecutorDeps,
  ControlWorkflowInput,
  ControlWorkflowResult,
  ExternalReceipt,
  ExecutionMode,
  RunStatus,
  RunExecutionConfig,
  StepCompletedResult,
  StepEffect,
  StepOutcome,
  StepStatus,
  StartWorkflowInput,
} from "./types";

function isTerminal(status: RunStatus | StepStatus): boolean {
  return (
    status === "completed" || status === "failed" || status === "cancelled"
  );
}

function isRetryableEffect(effect: StepEffect): boolean {
  return effect === "read_only" || effect === "idempotent";
}

function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** A step status that still represents work not yet finished. */
function isLive(status: StepStatus): boolean {
  return status === "pending" || status === "running" || status === "waiting";
}

/** The outgoing edges of a node within a graph. */
function outgoingEdgesOf(
  graph: { edges: Array<{ from: string; to: string; branch?: string }> },
  from: string,
) {
  return graph.edges.filter((edge) => edge.from === from);
}

/** The incoming edges of a node within a graph. */
function incomingEdgesOf(
  graph: { edges: Array<{ from: string; to: string; branch?: string }> },
  to: string,
) {
  return graph.edges.filter((edge) => edge.to === to);
}

/** The config fixed for this run, with safe defaults. */
function runConfigOf(run: {
  config?: RunExecutionConfig | null | undefined;
}): Required<RunExecutionConfig> {
  return {
    concurrency: run.config?.concurrency ?? 0,
    mode: run.config?.mode ?? "collect",
    isolated: run.config?.isolated ?? true,
    budget: run.config?.budget ?? {},
  };
}

/** A schema violation turns a step's outcome into a failure, reported in plain words. */
function schemaFailure(reason: string): StepOutcome {
  return { kind: "failed", error: `schema validation: ${reason}` };
}

export class WorkflowNotFoundError extends Error {
  constructor(runId: string) {
    super(`Workflow run "${runId}" was not found.`);
    this.name = "WorkflowNotFoundError";
  }
}

export function createAutomationExecutor(deps: AutomationExecutorDeps) {
  const store = deps.store;
  const queue = deps.queue;
  const receipts = deps.receipts;
  const classifyEffect =
    deps.classifyEffect ??
    ((node) => {
      if (node.kind === "condition" || node.kind === "delay")
        return "read_only";
      if (node.kind === "approval") return "read_only";
      const declared = node.config?.effect as StepEffect | undefined;
      if (
        declared === "read_only" ||
        declared === "idempotent" ||
        declared === "unknown_mutation"
      )
        return declared;
      return "unknown_mutation";
    });
  const now = deps.now ?? (() => new Date());

  /**
   * Begin a run. Idempotent on `idempotencyKey`: a duplicate start returns the existing run instead
   * of opening a second one. Entry steps (no incoming edges) are created pending and queued once.
   */
  async function startWorkflow(input: StartWorkflowInput): Promise<{
    runId: string;
  }> {
    const existing = await store.createRun({
      idempotencyKey: input.idempotencyKey,
      workflowId: input.workflowId,
      versionId: input.versionId,
      input: input.input,
    });
    const runId = existing.runId;

    /*
     * A duplicate start (idempotency key already present) returns the run that already exists.
     * Nothing is re-queued, so calling start twice is exactly one run.
     */
    if (existing.exists) return { runId };

    const run = await store.getRun(runId);
    if (!run) throw new WorkflowNotFoundError(runId);

    const version = await store.getGraph({
      workflowId: input.workflowId,
      versionId: input.versionId,
    });
    if (!version) throw new WorkflowNotFoundError(input.workflowId);

    const targets = new Set(version.edges.map((edge) => edge.to));
    const entrySteps = version.nodes.filter((node) => !targets.has(node.id));

    await store.createSteps({
      runId,
      steps: entrySteps.map((node) => ({
        stepId: node.id,
        kind: node.kind,
        effect: classifyEffect(node),
        config: node.config,
      })),
    });

    for (const step of entrySteps) {
      await queue.offerStep({
        runId,
        stepId: step.id,
        payload: { input: input.input },
      });
    }

    await store.updateRunStatus(runId, "running");
    return { runId };
  }

  /**
   * Apply a control action to a run or one of its steps.
   *
   * `cancel` stops a run or step and blocks new children; late results are reconciled and visible,
   * never silently discarded.
   * `retry` resets a failed `read_only` or `idempotent` step and re-queues it; `unknown_mutation`
   * steps are rejected until reconciliation runs.
   * `reconcile` compares a step's dispatch intents with its receipts: safe effects are retried or
   * marked complete, conflicts are marked complete, and anything still unknown is refused.
   */
  async function controlWorkflow(
    input: ControlWorkflowInput,
  ): Promise<ControlWorkflowResult> {
    const run = await store.getRun(input.runId);
    if (!run) {
      return { accepted: false, reason: "run not found" };
    }

    if (
      isTerminal(run.status) &&
      input.action !== "reconcile" &&
      input.action !== "pause"
    ) {
      return {
        accepted: false,
        reason: `run is already ${run.status}`,
      };
    }

    switch (input.action) {
      case "cancel": {
        if (input.stepId === undefined) {
          await store.updateRunStatus(input.runId, "cancelled");
          const steps = await store.listSteps(input.runId);
          for (const step of steps) {
            if (step.status === "pending" || step.status === "running") {
              await store.updateStep(input.runId, step.stepId, {
                status: "cancelled",
              });
            }
          }
          return { accepted: true };
        }
        const step = await store.getStep(input.runId, input.stepId);
        if (!step) {
          return { accepted: false, reason: "step not found" };
        }
        if (isTerminal(step.status)) {
          return {
            accepted: false,
            reason: `step is already ${step.status}`,
          };
        }
        await store.updateStep(input.runId, input.stepId, {
          status: "cancelled",
        });
        return { accepted: true };
      }

      case "retry": {
        if (input.stepId === undefined) {
          return { accepted: false, reason: "retry requires a step id" };
        }
        const step = await store.getStep(input.runId, input.stepId);
        if (!step) {
          return { accepted: false, reason: "step not found" };
        }
        if (step.status !== "failed") {
          return {
            accepted: false,
            reason: `step is ${step.status}, not failed`,
          };
        }
        if (!isRetryableEffect(step.effect)) {
          return {
            accepted: false,
            reason: `step effect is ${step.effect}, which requires reconciliation before retry`,
          };
        }
        await store.updateStep(input.runId, input.stepId, {
          status: "pending",
          attempts: 0,
          lastError: undefined,
        });
        await queue.offerStep({
          runId: input.runId,
          stepId: input.stepId,
          payload: { retried: true, at: now().toISOString() },
        });
        return { accepted: true };
      }

      case "reconcile": {
        if (input.stepId === undefined) {
          return { accepted: false, reason: "reconcile requires a step id" };
        }
        const step = await store.getStep(input.runId, input.stepId);
        if (!step) {
          return { accepted: false, reason: "step not found" };
        }
        if (step.status !== "failed") {
          return {
            accepted: false,
            reason: `step is ${step.status}, nothing to reconcile`,
          };
        }

        const intents = (await receipts.listIntents(input.runId)).filter(
          (intent) => intent.stepId === input.stepId,
        );
        const allReceipts = await receipts.listReceipts(input.runId);
        const receiptByKey = new Map<string, ExternalReceipt>();
        for (const receipt of allReceipts) {
          receiptByKey.set(receipt.idempotencyKey, receipt);
        }

        let needsReview = intents.length === 0;
        let conflict = false;

        for (const intent of intents) {
          const receipt = receiptByKey.get(intent.idempotencyKey);
          const verdict = reconcileIntent(intent, receipt);
          if (verdict === "conflict") conflict = true;
          else if (verdict === "needs_review") needsReview = true;
        }

        if (needsReview) {
          return {
            accepted: false,
            reason:
              "unknown effect requires review before the step can be retried",
          };
        }

        if (conflict) {
          /*
           * The receipt confirms the effect already succeeded under its key. The step is complete;
           * retrying would duplicate it.
           */
          await store.updateStep(input.runId, input.stepId, {
            status: "completed",
          });
          return { accepted: true };
        }

        /*
         * Every intent reconciles as safe and nothing conflicts: repeating is harmless, so reset
         * the step and re-queue it.
         */
        await store.updateStep(input.runId, input.stepId, {
          status: "pending",
          attempts: 0,
          lastError: undefined,
        });
        await queue.offerStep({
          runId: input.runId,
          stepId: input.stepId,
          payload: { reconciled: true, at: now().toISOString() },
        });
        return { accepted: true };
      }

      case "resume": {
        if (
          isTerminal(run.status) &&
          run.status !== "failed" &&
          run.status !== "cancelled"
        ) {
          return {
            accepted: false,
            reason: `run is ${run.status}, nothing to resume`,
          };
        }
        const steps = await store.listSteps(input.runId);
        const toResume = steps.filter(
          (step) => step.status === "failed" || step.status === "pending",
        );
        for (const step of toResume) {
          await store.updateStep(input.runId, step.stepId, {
            status: "pending",
            attempts: 0,
            lastError: undefined,
          });
          await queue.offerStep({
            runId: input.runId,
            stepId: step.stepId,
            payload: { resumed: true, at: now().toISOString() },
          });
        }
        await store.updateRunStatus(input.runId, "running");
        return { accepted: true };
      }

      case "pause": {
        if (input.stepId === undefined) {
          if (
            run.status === "paused" ||
            run.status === "completed" ||
            run.status === "failed" ||
            run.status === "cancelled"
          ) {
            return {
              accepted: false,
              reason: `run is ${run.status}, nothing to pause`,
            };
          }
          await store.updateRunStatus(input.runId, "paused");
          const steps = await store.listSteps(input.runId);
          for (const step of steps) {
            if (
              step.status === "pending" ||
              step.status === "running" ||
              step.status === "waiting"
            ) {
              await store.updateStep(input.runId, step.stepId, {
                status: "paused",
              });
            }
          }
          return { accepted: true };
        }
        const step = await store.getStep(input.runId, input.stepId);
        if (!step) {
          return { accepted: false, reason: "step not found" };
        }
        if (
          step.status !== "pending" &&
          step.status !== "running" &&
          step.status !== "waiting"
        ) {
          return {
            accepted: false,
            reason: `step is ${step.status}, nothing to pause`,
          };
        }
        await store.updateStep(input.runId, input.stepId, {
          status: "paused",
        });
        return { accepted: true };
      }

      case "continue": {
        if (input.stepId === undefined) {
          if (run.status !== "paused") {
            return {
              accepted: false,
              reason: `run is ${run.status}, not paused`,
            };
          }
          const steps = await store.listSteps(input.runId);
          const toContinue = steps.filter((step) => step.status === "paused");
          for (const step of toContinue) {
            await store.updateStep(input.runId, step.stepId, {
              status: "pending",
              attempts: 0,
              lastError: undefined,
            });
            await queue.offerStep({
              runId: input.runId,
              stepId: step.stepId,
              payload: { continued: true, at: now().toISOString() },
            });
          }
          await store.updateRunStatus(input.runId, "running");
          return { accepted: true };
        }
        const step = await store.getStep(input.runId, input.stepId);
        if (!step) {
          return { accepted: false, reason: "step not found" };
        }
        if (step.status !== "paused") {
          return {
            accepted: false,
            reason: `step is ${step.status}, not paused`,
          };
        }
        await store.updateStep(input.runId, input.stepId, {
          status: "pending",
          attempts: 0,
          lastError: undefined,
        });
        await queue.offerStep({
          runId: input.runId,
          stepId: input.stepId,
          payload: { continued: true, at: now().toISOString() },
        });
        return { accepted: true };
      }
    }
  }

  return {
    startWorkflow,
    controlWorkflow,
    WorkflowNotFoundError,
  };
}
