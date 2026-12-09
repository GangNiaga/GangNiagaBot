/**
 * Read-only projection of a workflow run. Status is projected from the step ledger, receipts and
 * approval waits — never stored as a separate mutable task status.
 *
 * `projectWorkflowRun` returns an immutable `RunView` the UI can render: each step's status,
 * attempts, last error and what it is waiting on, plus the run's overall status.
 */

import { WorkflowNotFoundError } from "./executor";
import type {
  AutomationStore,
  ExternalReceipt,
  ReceiptStore,
  RunStatus,
  RunView,
  StepView,
} from "./types";

export function createWorkflowProjector(deps: {
  store: AutomationStore;
  receipts: ReceiptStore;
}) {
  const store = deps.store;
  const receipts = deps.receipts;

  /**
   * Project a run's immutable view. Reads the run and its steps, then enriches each step with what
   * the receipts and approval waits say about it. Throws `WorkflowNotFoundError` when the run does
   * not exist.
   */
  async function projectWorkflowRun(runId: string): Promise<RunView> {
    const run = await store.getRun(runId);
    if (!run) throw new WorkflowNotFoundError(runId);

    const steps = await store.listSteps(runId);

    const intents = await receipts.listIntents(runId);
    const receiptsByRun = await receipts.listReceipts(runId);

    const intentByStep = new Map<string, number>();
    for (const intent of intents) {
      intentByStep.set(intent.stepId, intent.attempt);
    }

    const lastReceiptByStep = new Map<string, ExternalReceipt>();
    for (const receipt of receiptsByRun) {
      const existing = lastReceiptByStep.get(receipt.stepId);
      if (existing === undefined)
        lastReceiptByStep.set(receipt.stepId, receipt);
    }

    const stepViews: StepView[] = steps.map((step) => {
      const waitingFor = waitingForOf(step, intentByStep.get(step.stepId));
      return {
        stepId: step.stepId,
        kind: step.kind,
        effect: step.effect,
        status: step.status,
        attempts: step.attempts,
        providerId: step.providerId,
        idempotencyKey: step.idempotencyKey,
        lastError: step.lastError,
        output: step.output,
        ...(waitingFor ? { waitingFor } : {}),
      };
    });

    return {
      runId: run.runId,
      workflowId: run.workflowId,
      versionId: run.versionId,
      status: derivedRunStatus(run.status, stepViews),
      steps: stepViews,
      ...(run.output !== undefined ? { output: run.output } : {}),
      ...(run.startedAt ? { startedAt: run.startedAt } : {}),
      ...(run.finishedAt ? { finishedAt: run.finishedAt } : {}),
    };
  }

  return { projectWorkflowRun };
}

/**
 * What a step is waiting on, derived from its status and effect. `pending`/`running` steps are not
 * waiting on anything visible yet; `failed` `unknown_mutation` steps wait on reconciliation;
 * `failed` other steps wait on retry; `waiting` steps wait on the person.
 */
function waitingForOf(
  step: { status: string; effect: string },
  attempts: number | undefined,
): string | undefined {
  if (step.status === "paused") return "paused, awaiting continue";
  if (step.status === "waiting") return "your approval or input";
  if (step.status === "failed") {
    if (step.effect === "unknown_mutation")
      return "reconciliation before retry";
    return attempts === undefined || attempts === 0 ? "retry" : "retry";
  }
  return undefined;
}

/**
 * Derive the run's overall status from its steps. A terminal run status wins; otherwise all
 * completed means completed, any failed with nothing left to run means failed, and anything else is
 * running.
 */
function derivedRunStatus(runStatus: RunStatus, steps: StepView[]): RunStatus {
  if (
    runStatus === "cancelled" ||
    runStatus === "failed" ||
    runStatus === "completed" ||
    runStatus === "paused"
  )
    return runStatus;

  if (steps.length === 0) return "pending";

  const allCompleted = steps.every((step) => step.status === "completed");
  if (allCompleted) return "completed";

  const hasFailed = steps.some((step) => step.status === "failed");
  const hasWorkLeft = steps.some(
    (step) =>
      step.status === "pending" ||
      step.status === "running" ||
      step.status === "waiting",
  );
  if (hasFailed && !hasWorkLeft) return "failed";
  return "running";
}
