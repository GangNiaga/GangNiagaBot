import { and, eq, sql } from "drizzle-orm";
import type { Database } from "../db/client";
import {
  workflowDispatchIntent,
  workflowExternalReceipt,
  workflowRevision,
  workflowRun,
  workflowStep,
} from "../db/schema/automation";
import { reconcileIntent } from "./receipts";
import type {
  AutomationStore,
  DispatchIntent,
  ExternalReceipt,
  ReceiptStore,
  RunRecord,
  RunStatus,
  StepEffect,
  StepRecord,
  StepStatus,
} from "./types";

export function createPgAutomationStore(database: Database): AutomationStore {
  async function createRun(input: {
    idempotencyKey: string;
    workflowId: string;
    versionId: number;
    input: Record<string, unknown>;
  }): Promise<{ runId: string; exists: boolean }> {
    const [existing] = await database
      .select({ id: workflowRun.id })
      .from(workflowRun)
      .where(eq(workflowRun.idempotencyKey, input.idempotencyKey));
    if (existing !== undefined) return { runId: existing.id, exists: true };
    const runId = crypto.randomUUID();
    await database.insert(workflowRun).values({
      id: runId,
      workflowId: input.workflowId,
      versionId: input.versionId,
      status: "pending",
      input: JSON.stringify(input.input),
      idempotencyKey: input.idempotencyKey,
    });
    return { runId, exists: false };
  }

  async function getRun(runId: string): Promise<RunRecord | null> {
    const [row] = await database
      .select()
      .from(workflowRun)
      .where(eq(workflowRun.id, runId));
    if (row === undefined) return null;
    return {
      runId: row.id,
      workflowId: row.workflowId,
      versionId: row.versionId,
      status: row.status as RunStatus,
      input: JSON.parse(row.input) as Record<string, unknown>,
      idempotencyKey: row.idempotencyKey,
      ...(row.output !== null
        ? { output: JSON.parse(row.output) as Record<string, unknown> }
        : {}),
      ...(row.startedAt !== null ? { startedAt: row.startedAt } : {}),
      ...(row.finishedAt !== null ? { finishedAt: row.finishedAt } : {}),
    };
  }

  async function createSteps(input: {
    runId: string;
    steps: Array<{
      stepId: string;
      kind: string;
      effect: StepEffect;
      config?: Record<string, unknown>;
    }>;
  }): Promise<void> {
    if (input.steps.length === 0) return;
    await database
      .insert(workflowStep)
      .values(
        input.steps.map((step) => ({
          id: `${input.runId}:${step.stepId}`,
          runId: input.runId,
          stepId: step.stepId,
          kind: step.kind,
          effect: step.effect,
          status: "pending",
          attempts: 0,
        })),
      )
      .onConflictDoNothing();
  }

  async function getGraph(input: {
    workflowId: string;
    versionId: number;
  }): Promise<{
    nodes: Array<{
      id: string;
      kind: string;
      config?: Record<string, unknown>;
    }>;
    edges: Array<{ from: string; to: string; branch?: string }>;
  } | null> {
    const [row] = await database
      .select({ graph: workflowRevision.graph })
      .from(workflowRevision)
      .where(
        and(
          eq(workflowRevision.workflowId, input.workflowId),
          eq(workflowRevision.version, input.versionId),
        ),
      );
    if (row === undefined) return null;
    const graph = JSON.parse(row.graph) as {
      nodes?: Array<{
        id: string;
        kind: string;
        config?: Record<string, unknown>;
      }>;
      edges?: Array<{ from: string; to: string; branch?: string }>;
    };
    return {
      nodes: graph.nodes ?? [],
      edges: graph.edges ?? [],
    };
  }

  function toStepRecord(row: typeof workflowStep.$inferSelect): StepRecord {
    return {
      stepId: row.stepId,
      runId: row.runId,
      kind: row.kind,
      effect: row.effect as StepEffect,
      status: row.status as StepStatus,
      attempts: row.attempts,
      ...(row.providerId !== null ? { providerId: row.providerId } : {}),
      ...(row.idempotencyKey !== null
        ? { idempotencyKey: row.idempotencyKey }
        : {}),
      ...(row.lastError !== null ? { lastError: row.lastError } : {}),
      ...(row.output !== null
        ? { output: JSON.parse(row.output) as Record<string, unknown> }
        : {}),
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  async function getStep(
    runId: string,
    stepId: string,
  ): Promise<StepRecord | null> {
    const [row] = await database
      .select()
      .from(workflowStep)
      .where(
        and(eq(workflowStep.runId, runId), eq(workflowStep.stepId, stepId)),
      );
    if (row === undefined) return null;
    return toStepRecord(row);
  }

  async function listSteps(runId: string): Promise<StepRecord[]> {
    const rows = await database
      .select()
      .from(workflowStep)
      .where(eq(workflowStep.runId, runId));
    return rows.map(toStepRecord);
  }

  async function updateStep(
    runId: string,
    stepId: string,
    patch: Partial<StepRecord>,
  ): Promise<void> {
    await database
      .update(workflowStep)
      .set({
        updatedAt: new Date(),
        ...(patch.kind !== undefined ? { kind: patch.kind } : {}),
        ...(patch.effect !== undefined ? { effect: patch.effect } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.attempts !== undefined ? { attempts: patch.attempts } : {}),
        ...(patch.providerId !== undefined
          ? { providerId: patch.providerId ?? null }
          : {}),
        ...(patch.idempotencyKey !== undefined
          ? { idempotencyKey: patch.idempotencyKey ?? null }
          : {}),
        ...(patch.lastError !== undefined
          ? { lastError: patch.lastError ?? null }
          : {}),
        ...(patch.output !== undefined
          ? {
              output:
                patch.output === undefined
                  ? null
                  : JSON.stringify(patch.output),
            }
          : {}),
      })
      .where(
        and(eq(workflowStep.runId, runId), eq(workflowStep.stepId, stepId)),
      );
  }

  async function updateRunStatus(
    runId: string,
    status: RunStatus,
  ): Promise<void> {
    const now = new Date();
    const terminal =
      status === "completed" || status === "failed" || status === "cancelled";
    if (status === "running") {
      await database
        .update(workflowRun)
        .set({
          status,
          updatedAt: now,
          startedAt: sql`coalesce(${workflowRun.startedAt}, now())`,
        })
        .where(eq(workflowRun.id, runId));
      return;
    }
    await database
      .update(workflowRun)
      .set({
        status,
        updatedAt: now,
        ...(terminal ? { finishedAt: now } : {}),
      })
      .where(eq(workflowRun.id, runId));
  }

  return {
    createRun,
    getRun,
    createSteps,
    getGraph,
    getStep,
    listSteps,
    updateStep,
    updateRunStatus,
  };
}

export async function updateRunOutput(
  database: Database,
  runId: string,
  output: Record<string, unknown>,
): Promise<void> {
  await database
    .update(workflowRun)
    .set({ output: JSON.stringify(output), updatedAt: new Date() })
    .where(eq(workflowRun.id, runId));
}

export function createPgReceiptStore(database: Database): ReceiptStore {
  async function recordIntent(intent: DispatchIntent): Promise<void> {
    await database.insert(workflowDispatchIntent).values({
      id: crypto.randomUUID(),
      runId: intent.runId,
      stepId: intent.stepId,
      attempt: intent.attempt,
      idempotencyKey: intent.idempotencyKey,
      effect: intent.effect,
      ...(intent.providerId !== undefined
        ? { providerId: intent.providerId }
        : {}),
      ...(intent.payload !== undefined
        ? { payload: JSON.stringify(intent.payload) }
        : {}),
    });
  }

  async function recordReceipt(receipt: ExternalReceipt): Promise<void> {
    await database.insert(workflowExternalReceipt).values({
      id: crypto.randomUUID(),
      runId: receipt.runId,
      stepId: receipt.stepId,
      attempt: receipt.attempt,
      idempotencyKey: receipt.idempotencyKey,
      ...(receipt.providerId !== undefined
        ? { providerId: receipt.providerId }
        : {}),
      status: receipt.status,
      ...(receipt.output !== undefined
        ? { output: JSON.stringify(receipt.output) }
        : {}),
      ...(receipt.error !== undefined ? { error: receipt.error } : {}),
    });
  }

  function toDispatchIntent(
    row: typeof workflowDispatchIntent.$inferSelect,
  ): DispatchIntent {
    return {
      runId: row.runId,
      stepId: row.stepId,
      attempt: row.attempt,
      idempotencyKey: row.idempotencyKey,
      effect: row.effect as StepEffect,
      ...(row.providerId !== null ? { providerId: row.providerId } : {}),
      ...(row.payload !== null
        ? { payload: JSON.parse(row.payload) as Record<string, unknown> }
        : {}),
    };
  }

  function toExternalReceipt(
    row: typeof workflowExternalReceipt.$inferSelect,
  ): ExternalReceipt {
    return {
      runId: row.runId,
      stepId: row.stepId,
      attempt: row.attempt,
      idempotencyKey: row.idempotencyKey,
      ...(row.providerId !== null ? { providerId: row.providerId } : {}),
      status: row.status as ExternalReceipt["status"],
      ...(row.output !== null
        ? { output: JSON.parse(row.output) as Record<string, unknown> }
        : {}),
      ...(row.error !== null ? { error: row.error } : {}),
    };
  }

  async function listIntents(runId: string): Promise<DispatchIntent[]> {
    const rows = await database
      .select()
      .from(workflowDispatchIntent)
      .where(eq(workflowDispatchIntent.runId, runId));
    return rows.map(toDispatchIntent);
  }

  async function listReceipts(runId: string): Promise<ExternalReceipt[]> {
    const rows = await database
      .select()
      .from(workflowExternalReceipt)
      .where(eq(workflowExternalReceipt.runId, runId));
    return rows.map(toExternalReceipt);
  }

  async function unreconciled(
    runId: string,
  ): Promise<Array<{ intent: DispatchIntent; receipt?: ExternalReceipt }>> {
    const intents = await listIntents(runId);
    const receipts = await listReceipts(runId);
    const receiptByKey = new Map<string, ExternalReceipt>();
    for (const receipt of receipts) {
      const existing = receiptByKey.get(receipt.idempotencyKey);
      if (existing === undefined || receipt.status === "succeeded") {
        receiptByKey.set(receipt.idempotencyKey, receipt);
      }
    }
    const result: Array<{ intent: DispatchIntent; receipt?: ExternalReceipt }> =
      [];
    for (const intent of intents) {
      const receipt = receiptByKey.get(intent.idempotencyKey);
      if (receipt === undefined) {
        result.push({ intent });
        continue;
      }
      if (reconcileIntent(intent, receipt) !== "safe") {
        result.push({ intent, receipt });
      }
    }
    return result;
  }

  return {
    recordIntent,
    recordReceipt,
    listIntents,
    listReceipts,
    unreconciled,
  };
}
