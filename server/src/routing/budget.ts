import { eq } from "drizzle-orm";
import type { Context } from "hono";
import type { Database } from "../db/client";
import { modelBudgetReservations } from "../db/schema/model-policy";

export type PolicyDbInput = Context | { database?: Database } | Database;

export function resolvePolicyDatabase(
  input: PolicyDbInput | undefined,
): Database | null {
  if (!input || typeof input !== "object") return null;
  if ("select" in input && typeof (input as Database).select === "function") {
    return input as Database;
  }
  if (
    "database" in input &&
    input.database &&
    typeof input.database === "object"
  ) {
    return input.database;
  }
  if ("get" in input && typeof (input as Context).get === "function") {
    const candidate = (input as { get(key: string): unknown }).get("database");
    if (candidate && typeof (candidate as Database).select === "function") {
      return candidate as Database;
    }
  }
  return null;
}

function requirePolicyDatabase(input: PolicyDbInput | undefined): Database {
  const database = resolvePolicyDatabase(input);
  if (!database) {
    throw new Error("Database is required for model budget operations.");
  }
  return database;
}

export async function reserveRunBudget(
  ctx: PolicyDbInput,
  {
    runId,
    maximumMinor,
    currency,
  }: { runId: string; maximumMinor: number; currency: string },
): Promise<{ reservationId: string }> {
  if (typeof runId !== "string" || !runId.trim()) {
    throw new Error(
      "reserveRunBudget: runId is required and must be non-empty",
    );
  }
  if (typeof currency !== "string" || !currency.trim()) {
    throw new Error(
      "reserveRunBudget: currency is required and must be non-empty",
    );
  }
  if (!Number.isSafeInteger(maximumMinor) || maximumMinor <= 0) {
    throw new Error(
      "reserveRunBudget: maximumMinor must be a safe integer greater than zero",
    );
  }
  const database = requirePolicyDatabase(ctx);
  const [reservation] = await database
    .insert(modelBudgetReservations)
    .values({
      runId,
      maximumMinor,
      currency,
      status: "reserved",
    })
    .returning();

  if (!reservation) {
    throw new Error("Failed to create budget reservation");
  }

  return { reservationId: reservation.id };
}

export async function settleRunBudget(
  ctx: PolicyDbInput,
  {
    reservationId,
    actualMinor,
  }: { reservationId: string; actualMinor: number | null },
): Promise<void> {
  if (typeof reservationId !== "string" || !reservationId.trim()) {
    throw new Error(
      "settleRunBudget: reservationId is required and must be non-empty",
    );
  }
  if (
    !(
      actualMinor === null ||
      (Number.isSafeInteger(actualMinor) && actualMinor >= 0)
    )
  ) {
    throw new Error(
      "settleRunBudget: actualMinor must be null or a safe non-negative integer",
    );
  }
  const database = requirePolicyDatabase(ctx);
  await database
    .update(modelBudgetReservations)
    .set({
      actualMinor,
      status: actualMinor !== null ? "settled" : "reserved",
      settledAt: actualMinor !== null ? new Date() : null,
    })
    .where(eq(modelBudgetReservations.id, reservationId));
}

export async function getReservation(
  ctx: PolicyDbInput,
  reservationId: string,
): Promise<{
  runId: string;
  maximumMinor: number;
  currency: string;
  actualMinor: number | null;
  status: string;
} | null> {
  const database = requirePolicyDatabase(ctx);
  const [res] = await database
    .select({
      runId: modelBudgetReservations.runId,
      maximumMinor: modelBudgetReservations.maximumMinor,
      currency: modelBudgetReservations.currency,
      actualMinor: modelBudgetReservations.actualMinor,
      status: modelBudgetReservations.status,
    })
    .from(modelBudgetReservations)
    .where(eq(modelBudgetReservations.id, reservationId));

  return res ?? null;
}

export async function releaseReservation(
  ctx: PolicyDbInput,
  reservationId: string,
): Promise<void> {
  const database = requirePolicyDatabase(ctx);
  await database
    .update(modelBudgetReservations)
    .set({ status: "released" })
    .where(eq(modelBudgetReservations.id, reservationId));
}
