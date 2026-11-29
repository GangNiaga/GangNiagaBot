/**
 * Receipts: dispatch intents written before an external call, and external receipts written when it
 * returns. Reconciliation compares them after a restart so an unknown mutation is never retried
 * blindly.
 */

import type {
  DispatchIntent,
  ExternalReceipt,
  ReceiptStore,
  ReconciliationVerdict,
  StepEffect,
} from "./types";

/**
 * The kind of a step effect, narrowed from a node. Tools default to `unknown_mutation` because the
 * executor cannot tell, from the graph alone, whether a tool call is safe to repeat.
 */
export function classifyEffect(node: {
  kind: string;
  config?: Record<string, unknown>;
}): StepEffect {
  if (node.kind === "condition" || node.kind === "delay") return "read_only";
  if (node.kind === "approval") return "read_only";
  const declared = node.config?.effect as StepEffect | undefined;
  if (
    declared === "read_only" ||
    declared === "idempotent" ||
    declared === "unknown_mutation"
  )
    return declared;
  return "unknown_mutation";
}

/**
 * Compare one dispatch intent with its receipt (if any) and decide whether retrying is safe.
 *
 * - `safe`: the effect either never left this deployment, or was externally keyed and the receipt
 *   confirms it completed under the same idempotency key. Repeating is harmless.
 * - `needs_review`: there is no receipt, or the receipt says failed/rejected, so whether the effect
 *   took place is unknown. A person must reconcile.
 * - `conflict`: the receipt confirms the effect succeeded under the same key. The work is done;
 *   retrying would duplicate it.
 */
export function reconcileIntent(
  intent: DispatchIntent,
  receipt?: ExternalReceipt,
): ReconciliationVerdict {
  if (intent.effect === "read_only") return "safe";

  if (receipt === undefined) return "needs_review";

  if (receipt.status === "failed" || receipt.status === "rejected")
    return "needs_review";

  if (receipt.status === "succeeded") {
    if (
      intent.effect === "idempotent" &&
      receipt.idempotencyKey === intent.idempotencyKey
    )
      return "safe";
    if (intent.effect === "unknown_mutation") return "conflict";
    return "safe";
  }

  return "needs_review";
}

/**
 * The result of reconciling every outstanding intent for a run.
 */
export interface ReconciliationReport {
  runId: string;
  total: number;
  reconciled: number;
  needsReview: Array<{
    stepId: string;
    attempt: number;
    effect: StepEffect;
    providerId?: string;
    idempotencyKey: string;
    verdict: ReconciliationVerdict;
    receipt?: ExternalReceipt;
  }>;
}

/**
 * Reconcile every intent for a run against its receipts. Returns which steps still need a person's
 * review and which verdicts were reached.
 */
export async function reconcileRun(
  store: ReceiptStore,
  runId: string,
): Promise<ReconciliationReport> {
  const intents = await store.listIntents(runId);
  const receipts = await store.listReceipts(runId);

  const receiptByKey = new Map<string, ExternalReceipt>();
  for (const receipt of receipts) {
    const existing = receiptByKey.get(receipt.idempotencyKey);
    if (existing === undefined || receipt.status === "succeeded") {
      receiptByKey.set(receipt.idempotencyKey, receipt);
    }
  }

  const needsReview: ReconciliationReport["needsReview"] = [];
  let reconciled = 0;

  for (const intent of intents) {
    const receipt = receiptByKey.get(intent.idempotencyKey);
    const verdict = reconcileIntent(intent, receipt);
    if (verdict === "safe") {
      reconciled += 1;
    } else {
      needsReview.push({
        stepId: intent.stepId,
        attempt: intent.attempt,
        effect: intent.effect,
        providerId: intent.providerId,
        idempotencyKey: intent.idempotencyKey,
        verdict,
        ...(receipt ? { receipt } : {}),
      });
    }
  }

  return {
    runId,
    total: intents.length,
    reconciled,
    needsReview,
  };
}

export type { ReceiptStore };
