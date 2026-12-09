import { desc, eq } from "drizzle-orm";
import type { Database } from "../db/client";
import {
  type PaymentTransaction,
  paymentTransactions,
} from "../db/schema/payment";

export const PAYMENT_STATUSES = [
  "pending",
  "processing",
  "paid",
  "failed",
  "expired",
  "refunded",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export type BillingEntitlementStatus =
  | "active"
  | "inactive"
  | "pending"
  | "failed"
  | "expired"
  | "refunded";

export interface BillingTransactionRecord {
  id: string;
  companyId: string;
  gateway: string;
  gatewayTxnId: string | null;
  status: string;
  amount: number;
  amountUnit?: string | null;
  currency: string;
  paidAt: Date | string | null;
  expiredAt?: Date | string | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
  metadata?: unknown;
}

export interface CompanyBillingEntitlement {
  companyId: string | null;
  entitled: boolean;
  status: BillingEntitlementStatus;
  reason: string;
  activeTransactionId: string | null;
  gatewayTxnId: string | null;
  planId: string | null;
  periodStart: Date | null;
  periodEnd: Date | null;
  evaluatedAt: Date;
}

export interface BillingEntitlementStore {
  listTransactionsByCompany(
    companyId: string,
  ): Promise<readonly BillingTransactionRecord[]>;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function parseDateValue(value: unknown): Date | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    // Treat Unix seconds (< 1e12) vs milliseconds (>= 1e12) explicitly.
    const ms = Math.abs(value) < 1_000_000_000_000 ? value * 1000 : value;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
      return parseDateValue(Number(trimmed));
    }
    const date = new Date(trimmed);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

function readPlanId(metadata: Record<string, unknown>): string | null {
  const candidate =
    metadata.plan_id ??
    metadata.planId ??
    metadata.price_id ??
    metadata.lookup_key;
  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function resolvePeriodBounds(record: BillingTransactionRecord): {
  periodStart: Date | null;
  periodEnd: Date | null;
} {
  const metadata = asRecord(record.metadata);
  const periodStart =
    parseDateValue(metadata.period_start ?? metadata.current_period_start) ??
    parseDateValue(record.paidAt);
  const periodEnd =
    parseDateValue(record.expiredAt) ??
    parseDateValue(
      metadata.period_end ??
        metadata.current_period_end ??
        metadata.subscription_period_end,
    );
  return { periodStart, periodEnd };
}

function recordSortTimestamp(record: BillingTransactionRecord): number {
  return (
    parseDateValue(record.paidAt)?.getTime() ??
    parseDateValue(record.updatedAt)?.getTime() ??
    parseDateValue(record.createdAt)?.getTime() ??
    0
  );
}

/**
 * Pure B2B billing entitlement evaluation.
 *
 * A payment row alone does not grant access: entitlement is `active` only when
 * there is a valid `paid` transaction (positive amount, valid `paidAt`) whose
 * subscription period covers `now`. `pending`, `processing`, `failed`,
 * `expired`, and `refunded` rows never grant access; empty records evaluate to
 * `inactive`.
 */
export function evaluateCompanyBillingEntitlement(
  records: readonly BillingTransactionRecord[],
  now: Date = new Date(),
): CompanyBillingEntitlement {
  const evaluatedAt = new Date(now.getTime());
  const nowMs = evaluatedAt.getTime();

  if (records.length === 0) {
    return {
      companyId: null,
      entitled: false,
      status: "inactive",
      reason: "no_billing_records",
      activeTransactionId: null,
      gatewayTxnId: null,
      planId: null,
      periodStart: null,
      periodEnd: null,
      evaluatedAt,
    };
  }

  const companyId = records[0]?.companyId ?? null;
  const activePaidCandidates: Array<{
    record: BillingTransactionRecord;
    paidAt: Date;
    periodStart: Date | null;
    periodEnd: Date | null;
    planId: string | null;
  }> = [];
  const expiredPaidCandidates: Array<{
    record: BillingTransactionRecord;
    periodStart: Date | null;
    periodEnd: Date;
    planId: string | null;
  }> = [];

  for (const record of records) {
    if (record.status !== "paid") continue;
    if (!Number.isSafeInteger(record.amount) || record.amount <= 0) continue;
    const paidAt = parseDateValue(record.paidAt);
    if (!paidAt) continue;

    const { periodStart, periodEnd } = resolvePeriodBounds(record);
    const planId = readPlanId(asRecord(record.metadata));

    if (periodStart && periodStart.getTime() > nowMs) {
      continue;
    }
    if (periodEnd && periodEnd.getTime() <= nowMs) {
      expiredPaidCandidates.push({ record, periodStart, periodEnd, planId });
      continue;
    }

    activePaidCandidates.push({
      record,
      paidAt,
      periodStart,
      periodEnd,
      planId,
    });
  }

  if (activePaidCandidates.length > 0) {
    activePaidCandidates.sort((a, b) => {
      const aEnd = a.periodEnd?.getTime() ?? Number.POSITIVE_INFINITY;
      const bEnd = b.periodEnd?.getTime() ?? Number.POSITIVE_INFINITY;
      if (aEnd !== bEnd) return bEnd - aEnd;
      return b.paidAt.getTime() - a.paidAt.getTime();
    });

    const winner = activePaidCandidates[0]!;
    return {
      companyId: winner.record.companyId,
      entitled: true,
      status: "active",
      reason: "active_paid_subscription",
      activeTransactionId: winner.record.id,
      gatewayTxnId: winner.record.gatewayTxnId,
      planId: winner.planId,
      periodStart: winner.periodStart,
      periodEnd: winner.periodEnd,
      evaluatedAt,
    };
  }

  if (expiredPaidCandidates.length > 0) {
    expiredPaidCandidates.sort(
      (a, b) => b.periodEnd.getTime() - a.periodEnd.getTime(),
    );
    const latestExpired = expiredPaidCandidates[0]!;
    return {
      companyId: latestExpired.record.companyId,
      entitled: false,
      status: "expired",
      reason: "subscription_period_ended",
      activeTransactionId: null,
      gatewayTxnId: latestExpired.record.gatewayTxnId,
      planId: latestExpired.planId,
      periodStart: latestExpired.periodStart,
      periodEnd: latestExpired.periodEnd,
      evaluatedAt,
    };
  }

  const ordered = [...records].sort(
    (a, b) => recordSortTimestamp(b) - recordSortTimestamp(a),
  );
  const latest = ordered[0]!;
  const latestPlanId = readPlanId(asRecord(latest.metadata));
  const { periodStart, periodEnd } = resolvePeriodBounds(latest);

  switch (latest.status) {
    case "refunded":
      return {
        companyId: latest.companyId,
        entitled: false,
        status: "refunded",
        reason: "payment_refunded",
        activeTransactionId: null,
        gatewayTxnId: latest.gatewayTxnId,
        planId: latestPlanId,
        periodStart,
        periodEnd,
        evaluatedAt,
      };
    case "expired":
      return {
        companyId: latest.companyId,
        entitled: false,
        status: "expired",
        reason: "payment_expired",
        activeTransactionId: null,
        gatewayTxnId: latest.gatewayTxnId,
        planId: latestPlanId,
        periodStart,
        periodEnd,
        evaluatedAt,
      };
    case "failed":
      return {
        companyId: latest.companyId,
        entitled: false,
        status: "failed",
        reason: "payment_failed",
        activeTransactionId: null,
        gatewayTxnId: latest.gatewayTxnId,
        planId: latestPlanId,
        periodStart,
        periodEnd,
        evaluatedAt,
      };
    case "pending":
    case "processing":
      return {
        companyId: latest.companyId,
        entitled: false,
        status: "pending",
        reason: "payment_pending",
        activeTransactionId: null,
        gatewayTxnId: latest.gatewayTxnId,
        planId: latestPlanId,
        periodStart,
        periodEnd,
        evaluatedAt,
      };
    default:
      return {
        companyId,
        entitled: false,
        status: "inactive",
        reason: "no_active_paid_transaction",
        activeTransactionId: null,
        gatewayTxnId: latest.gatewayTxnId,
        planId: latestPlanId,
        periodStart,
        periodEnd,
        evaluatedAt,
      };
  }
}

export function createDrizzleBillingEntitlementStore(
  db: Database,
): BillingEntitlementStore {
  return {
    async listTransactionsByCompany(
      companyId: string,
    ): Promise<readonly PaymentTransaction[]> {
      return db
        .select()
        .from(paymentTransactions)
        .where(eq(paymentTransactions.companyId, companyId))
        .orderBy(desc(paymentTransactions.createdAt));
    },
  };
}

export async function getCompanyBillingEntitlement(
  store: BillingEntitlementStore,
  companyId: string,
  now: Date = new Date(),
): Promise<CompanyBillingEntitlement> {
  const normalizedCompanyId = companyId.trim();
  if (!normalizedCompanyId) {
    return {
      companyId: null,
      entitled: false,
      status: "inactive",
      reason: "invalid_company_id",
      activeTransactionId: null,
      gatewayTxnId: null,
      planId: null,
      periodStart: null,
      periodEnd: null,
      evaluatedAt: new Date(now.getTime()),
    };
  }

  const rows = await store.listTransactionsByCompany(normalizedCompanyId);
  const scopedRows = rows.filter(
    (row) => row.companyId === normalizedCompanyId,
  );
  const evaluation = evaluateCompanyBillingEntitlement(scopedRows, now);
  return {
    ...evaluation,
    companyId: normalizedCompanyId,
  };
}

export async function isCompanyEntitled(
  store: BillingEntitlementStore,
  companyId: string,
  now: Date = new Date(),
): Promise<boolean> {
  const entitlement = await getCompanyBillingEntitlement(store, companyId, now);
  return entitlement.entitled;
}
