import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import type { AppVariables } from "../auth/guards";
import type {
  BillingEntitlementStore,
  BillingTransactionRecord,
  PaymentStatus,
} from "../billing/entitlement";
import type { Database } from "../db/client";
import { paymentEvents, paymentTransactions } from "../db/schema/payment";

export const DEFAULT_STRIPE_SIGNATURE_TOLERANCE_SECONDS = 300;

const ALLOWED_CURRENCIES = new Set(["MYR", "USD", "SGD", "EUR", "GBP"]);
const COMPANY_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export type StripeSignatureFailureCode =
  | "missing_signature"
  | "invalid_signature_format"
  | "expired_timestamp"
  | "invalid_signature";

export type StripeSignatureVerificationResult =
  | { ok: true; timestamp: number }
  | { ok: false; code: StripeSignatureFailureCode; message: string };

export interface StripeEventEnvelope {
  id: string;
  object?: string;
  api_version?: string | null;
  created?: number;
  livemode?: boolean;
  type: string;
  data: {
    object: Record<string, unknown>;
  };
}

export interface MappedStripePaymentEvent {
  gateway: "stripe";
  gatewayEventId: string;
  eventType: string;
  payload: Record<string, unknown>;
  receivedAt: Date;
}

export interface MappedStripePaymentTransaction {
  companyId: string;
  gateway: "stripe";
  gatewayTxnId: string;
  idempotencyKey: string;
  amount: number;
  amountUnit: "minor";
  currency: string;
  status: PaymentStatus;
  customerEmail: string | null;
  customerName: string | null;
  paidAt: Date | null;
  expiredAt: Date | null;
  metadata: Record<string, unknown>;
}

export interface MappedStripeWebhook {
  event: MappedStripePaymentEvent;
  transaction: MappedStripePaymentTransaction | null;
}

export interface StripeWebhookRecordResult {
  duplicate: boolean;
  eventRowId: string | null;
  transactionRowId: string | null;
  transactionStatus: PaymentStatus | null;
}

export interface StripeWebhookStore {
  recordVerifiedEvent(
    mapped: MappedStripeWebhook,
  ): Promise<StripeWebhookRecordResult>;
}

export interface StripeWebhookRouteDeps {
  /** Override webhook secret; defaults to `process.env.STRIPE_WEBHOOK_SECRET`. */
  webhookSecret?: string | (() => string | undefined);
  /** Persistence store for `payment_events` and `payment_transactions`. */
  store?: StripeWebhookStore;
  /** Optional authoritative resolver for companyId (e.g. customer lookup). */
  resolveCompanyId?: (
    event: StripeEventEnvelope,
  ) => Promise<string | undefined> | string | undefined;
  /** Signature replay tolerance in seconds (default 300). */
  toleranceSeconds?: number;
  /** Deterministic clock for tests (defaults to `Date.now`). */
  nowMs?: () => number;
}

export class StripeWebhookPayloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StripeWebhookPayloadError";
  }
}

export class StripeLedgerConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StripeLedgerConflictError";
  }
}

/**
 * Compute a Stripe-compatible `Stripe-Signature` header (`t=...,v1=...`) over `rawBody`.
 */
export function signStripeWebhookPayload(
  rawBody: string,
  secret: string,
  timestampSeconds = Math.floor(Date.now() / 1000),
): string {
  const digest = createHmac("sha256", secret)
    .update(`${timestampSeconds}.${rawBody}`, "utf8")
    .digest("hex");
  return `t=${timestampSeconds},v1=${digest}`;
}

/**
 * Verify Stripe's HMAC-SHA256 `Stripe-Signature` header against the exact raw body.
 * Uses constant-time comparison and enforces a bounded timestamp tolerance (default 300s).
 */
export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string,
  options: { toleranceSeconds?: number; nowMs?: number } = {},
): StripeSignatureVerificationResult {
  const header = signatureHeader?.trim();
  if (!header) {
    return {
      ok: false,
      code: "missing_signature",
      message: "Missing Stripe-Signature header",
    };
  }

  let timestamp: number | null = null;
  const signatures: string[] = [];

  for (const rawPart of header.split(",")) {
    const part = rawPart.trim();
    if (!part) continue;
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const value = part.slice(eqIndex + 1).trim();
    if (key === "t" && /^\d+$/.test(value)) {
      const parsed = Number.parseInt(value, 10);
      if (Number.isSafeInteger(parsed)) {
        timestamp = parsed;
      }
    } else if (key === "v1" && /^[0-9a-fA-F]{64}$/.test(value)) {
      signatures.push(value.toLowerCase());
    }
  }

  if (timestamp === null || signatures.length === 0) {
    return {
      ok: false,
      code: "invalid_signature_format",
      message: "Malformed Stripe-Signature header",
    };
  }

  const toleranceSeconds =
    options.toleranceSeconds ?? DEFAULT_STRIPE_SIGNATURE_TOLERANCE_SECONDS;
  const nowSeconds = Math.floor((options.nowMs ?? Date.now()) / 1000);
  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    return {
      ok: false,
      code: "expired_timestamp",
      message: "Stripe-Signature timestamp is outside the allowed tolerance",
    };
  }

  const expectedHex = createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  for (const candidateHex of signatures) {
    const candidateBuf = Buffer.from(candidateHex, "hex");
    if (
      candidateBuf.length === expectedBuf.length &&
      timingSafeEqual(candidateBuf, expectedBuf)
    ) {
      return { ok: true, timestamp };
    }
  }

  return {
    ok: false,
    code: "invalid_signature",
    message: "Invalid Stripe-Signature digest",
  };
}

/**
 * Pure status transition contract matching migration `0090_payment_hardening`:
 * - `refunded` is terminal.
 * - `paid` can only transition to `refunded` (late failures/expirations never downgrade `paid`).
 * - Other statuses may advance to the incoming status.
 */
export function resolveTransactionStatusTransition(
  current: PaymentStatus,
  incoming: PaymentStatus,
): PaymentStatus {
  if (current === "refunded") return "refunded";
  if (current === "paid" && incoming !== "refunded") return "paid";
  return incoming;
}

function asObject(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

function asObjectId(value: unknown): string | null {
  if (typeof value === "string") return asString(value);
  const obj = asObject(value);
  return asString(obj.id);
}

function asSafeInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value)
    ? value
    : null;
}

function unixSecondsToDate(value: unknown): Date | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  const date = new Date(value * 1000);
  return Number.isNaN(date.getTime()) ? null : date;
}

function requireCompanyId(
  metadata: Record<string, unknown>,
  trustedCompanyId?: string,
): string {
  const claimed = asString(metadata.company_id) ?? undefined;
  const authoritative = trustedCompanyId?.trim() || undefined;
  if (authoritative && claimed && authoritative !== claimed) {
    throw new StripeLedgerConflictError("Stripe company identity mismatch");
  }
  const companyId = authoritative ?? claimed;
  if (!companyId) {
    throw new StripeWebhookPayloadError(
      "Stripe money events require company_id",
    );
  }
  if (!COMPANY_ID_PATTERN.test(companyId)) {
    throw new StripeWebhookPayloadError(
      "Stripe money events require a valid company_id",
    );
  }
  return companyId;
}

function requireCurrency(value: unknown): string {
  const normalized = asString(value)?.toUpperCase();
  if (!normalized || !ALLOWED_CURRENCIES.has(normalized)) {
    throw new StripeWebhookPayloadError("Unsupported Stripe currency");
  }
  return normalized;
}

function extractInvoicePeriodEnd(
  invoice: Record<string, unknown>,
): Date | null {
  const direct = unixSecondsToDate(invoice.period_end);
  const lines = asObject(invoice.lines);
  if (Array.isArray(lines.data) && lines.data.length > 0) {
    const firstLine = asObject(lines.data[0]);
    const period = asObject(firstLine.period);
    const linePeriodEnd = unixSecondsToDate(period.end);
    if (linePeriodEnd) return linePeriodEnd;
  }
  return direct;
}

function parseStripeEventEnvelope(rawBody: string): StripeEventEnvelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw new StripeWebhookPayloadError("Invalid JSON payload");
  }
  const obj = asObject(parsed);
  const id = asString(obj.id);
  const type = asString(obj.type);
  const data = asObject(obj.data);
  const dataObject = asObject(data.object);
  if (!id || !type || Object.keys(dataObject).length === 0) {
    throw new StripeWebhookPayloadError(
      "Stripe event requires id, type, and data.object",
    );
  }
  return {
    id,
    object: asString(obj.object) ?? undefined,
    api_version: asString(obj.api_version),
    created: typeof obj.created === "number" ? obj.created : undefined,
    livemode: typeof obj.livemode === "boolean" ? obj.livemode : undefined,
    type,
    data: { object: dataObject },
  };
}

/**
 * Map a verified Stripe event to our ledger event + optional transaction row.
 * Excludes raw customer PII from `payment_events.payload`.
 */
export function mapStripeEventToLedger(
  event: StripeEventEnvelope,
  options: { trustedCompanyId?: string; now?: Date } = {},
): MappedStripeWebhook {
  const now = options.now ?? new Date();
  const dataObject = event.data.object;
  const metadata = asObject(dataObject.metadata);

  const payloadProjection: Record<string, unknown> = {
    id: event.id,
    object: event.object ?? "event",
    api_version: event.api_version ?? null,
    created: event.created ?? null,
    type: event.type,
    livemode: event.livemode ?? false,
    data: {
      id: asString(dataObject.id),
      status: asString(dataObject.status),
      amount:
        asSafeInteger(dataObject.amount) ??
        asSafeInteger(dataObject.amount_paid) ??
        asSafeInteger(dataObject.amount_due) ??
        asSafeInteger(dataObject.amount_total) ??
        null,
      currency: asString(dataObject.currency),
      metadata: {
        company_id: asString(metadata.company_id),
      },
    },
  };

  const mappedEvent: MappedStripePaymentEvent = {
    gateway: "stripe",
    gatewayEventId: event.id,
    eventType: event.type,
    payload: payloadProjection,
    receivedAt: now,
  };

  let transaction: MappedStripePaymentTransaction | null = null;

  switch (event.type) {
    case "invoice.paid": {
      const invoiceId = asString(dataObject.id);
      const amountPaid = asSafeInteger(dataObject.amount_paid);
      if (!invoiceId || amountPaid === null || amountPaid <= 0) {
        throw new StripeWebhookPayloadError(
          "invoice.paid requires id and positive integer amount_paid",
        );
      }
      const companyId = requireCompanyId(metadata, options.trustedCompanyId);
      const transitions = asObject(dataObject.status_transitions);
      const paidAt = unixSecondsToDate(transitions.paid_at) ?? now;
      const periodEnd = extractInvoicePeriodEnd(dataObject);
      const planId = asString(metadata.plan_id) ?? asString(metadata.price_id);

      transaction = {
        companyId,
        gateway: "stripe",
        gatewayTxnId: invoiceId,
        idempotencyKey: `stripe:${invoiceId}`,
        amount: amountPaid,
        amountUnit: "minor",
        currency: requireCurrency(dataObject.currency),
        status: "paid",
        customerEmail: asString(dataObject.customer_email),
        customerName: asString(dataObject.customer_name),
        paidAt,
        expiredAt: periodEnd,
        metadata: {
          invoice_id: invoiceId,
          subscription_id: asObjectId(dataObject.subscription),
          billing_reason: asString(dataObject.billing_reason),
          company_id: companyId,
          ...(planId ? { plan_id: planId } : {}),
          ...(periodEnd ? { period_end: periodEnd.toISOString() } : {}),
        },
      };
      break;
    }

    case "invoice.payment_failed": {
      const invoiceId = asString(dataObject.id);
      const amountDue = asSafeInteger(dataObject.amount_due);
      if (!invoiceId || amountDue === null || amountDue <= 0) {
        throw new StripeWebhookPayloadError(
          "invoice.payment_failed requires id and positive integer amount_due",
        );
      }
      const companyId = requireCompanyId(metadata, options.trustedCompanyId);
      const lastError = asObject(dataObject.last_finalization_error);

      transaction = {
        companyId,
        gateway: "stripe",
        gatewayTxnId: invoiceId,
        idempotencyKey: `stripe:${invoiceId}`,
        amount: amountDue,
        amountUnit: "minor",
        currency: requireCurrency(dataObject.currency),
        status: "failed",
        customerEmail: asString(dataObject.customer_email),
        customerName: asString(dataObject.customer_name),
        paidAt: null,
        expiredAt: null,
        metadata: {
          invoice_id: invoiceId,
          subscription_id: asObjectId(dataObject.subscription),
          failure_message:
            asString(lastError.message) ?? "Payment attempt failed",
          company_id: companyId,
        },
      };
      break;
    }

    case "checkout.session.completed": {
      const mode = asString(dataObject.mode);
      const invoiceId = asObjectId(dataObject.invoice);
      const paymentStatus = asString(dataObject.payment_status);
      // Subscription/invoice Checkout is owned by invoice.* events; never double-record.
      if (
        mode === "subscription" ||
        invoiceId !== null ||
        paymentStatus === "no_payment_required"
      ) {
        break;
      }
      const intentId = asObjectId(dataObject.payment_intent);
      if (!intentId) {
        throw new StripeWebhookPayloadError(
          "Standalone Checkout requires a PaymentIntent",
        );
      }
      let status: PaymentStatus | null = null;
      if (paymentStatus === "paid") status = "paid";
      else if (paymentStatus === "unpaid") status = "pending";
      if (!status) break;

      const amountTotal = asSafeInteger(dataObject.amount_total);
      if (amountTotal === null || amountTotal <= 0) {
        throw new StripeWebhookPayloadError(
          "Standalone Checkout requires a positive integer amount_total",
        );
      }
      const companyId = requireCompanyId(metadata, options.trustedCompanyId);
      const customerDetails = asObject(dataObject.customer_details);
      const periodEnd = unixSecondsToDate(metadata.period_end);

      transaction = {
        companyId,
        gateway: "stripe",
        gatewayTxnId: intentId,
        idempotencyKey: `stripe:${intentId}`,
        amount: amountTotal,
        amountUnit: "minor",
        currency: requireCurrency(dataObject.currency),
        status,
        customerEmail: asString(customerDetails.email),
        customerName: asString(customerDetails.name),
        paidAt: status === "paid" ? now : null,
        expiredAt: periodEnd,
        metadata: {
          checkout_session_id: asString(dataObject.id),
          mode,
          payment_status: paymentStatus,
          company_id: companyId,
        },
      };
      break;
    }

    case "checkout.session.expired": {
      const mode = asString(dataObject.mode);
      const invoiceId = asObjectId(dataObject.invoice);
      if (mode === "subscription" || invoiceId !== null) break;
      const intentId = asObjectId(dataObject.payment_intent);
      const amountTotal = asSafeInteger(dataObject.amount_total);
      if (!intentId || amountTotal === null || amountTotal <= 0) break;

      const companyId = requireCompanyId(metadata, options.trustedCompanyId);
      transaction = {
        companyId,
        gateway: "stripe",
        gatewayTxnId: intentId,
        idempotencyKey: `stripe:${intentId}`,
        amount: amountTotal,
        amountUnit: "minor",
        currency: requireCurrency(dataObject.currency),
        status: "expired",
        customerEmail: null,
        customerName: null,
        paidAt: null,
        expiredAt: now,
        metadata: {
          checkout_session_id: asString(dataObject.id),
          company_id: companyId,
        },
      };
      break;
    }

    case "payment_intent.succeeded":
    case "payment_intent.payment_failed": {
      // Invoice-backed intents are owned by invoice.* events.
      if (asObjectId(dataObject.invoice) !== null) break;
      const intentId = asString(dataObject.id);
      const isPaid = event.type === "payment_intent.succeeded";
      const amount = isPaid
        ? (asSafeInteger(dataObject.amount_received) ??
          asSafeInteger(dataObject.amount))
        : asSafeInteger(dataObject.amount);
      if (!intentId || amount === null || amount <= 0) {
        throw new StripeWebhookPayloadError(
          `${event.type} requires id and positive integer amount`,
        );
      }
      const companyId = requireCompanyId(metadata, options.trustedCompanyId);
      const periodEnd = unixSecondsToDate(metadata.period_end);

      transaction = {
        companyId,
        gateway: "stripe",
        gatewayTxnId: intentId,
        idempotencyKey: `stripe:${intentId}`,
        amount,
        amountUnit: "minor",
        currency: requireCurrency(dataObject.currency),
        status: isPaid ? "paid" : "failed",
        customerEmail: null,
        customerName: null,
        paidAt: isPaid ? now : null,
        expiredAt: periodEnd,
        metadata: {
          payment_intent_id: intentId,
          company_id: companyId,
        },
      };
      break;
    }

    case "charge.refunded": {
      const paymentIntentId = asObjectId(dataObject.payment_intent);
      const invoiceId = asObjectId(dataObject.invoice);
      const gatewayTxnId = invoiceId ?? paymentIntentId;
      if (!gatewayTxnId) {
        throw new StripeWebhookPayloadError(
          "charge.refunded requires invoice or payment_intent",
        );
      }
      const amount = asSafeInteger(dataObject.amount);
      if (amount === null || amount <= 0) {
        throw new StripeWebhookPayloadError(
          "charge.refunded requires positive integer amount",
        );
      }
      const companyId = requireCompanyId(metadata, options.trustedCompanyId);
      const amountRefunded =
        asSafeInteger(dataObject.amount_refunded) ?? amount;
      const paidAt = unixSecondsToDate(dataObject.created) ?? now;

      transaction = {
        companyId,
        gateway: "stripe",
        gatewayTxnId,
        idempotencyKey: `stripe:${gatewayTxnId}`,
        amount,
        amountUnit: "minor",
        currency: requireCurrency(dataObject.currency),
        status: "refunded",
        customerEmail: null,
        customerName: null,
        paidAt,
        expiredAt: null,
        metadata: {
          charge_id: asString(dataObject.id),
          ...(paymentIntentId ? { payment_intent_id: paymentIntentId } : {}),
          ...(invoiceId ? { invoice_id: invoiceId } : {}),
          amount_refunded: amountRefunded,
          company_id: companyId,
        },
      };
      break;
    }

    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    default:
      transaction = null;
      break;
  }

  return { event: mappedEvent, transaction };
}

/**
 * Drizzle/PostgreSQL implementation of `StripeWebhookStore`.
 * Runs event deduplication, transaction upsert, and event-to-transaction linking
 * inside a single database transaction.
 */
export function createDrizzleStripeWebhookStore(
  db: Database,
): StripeWebhookStore {
  return {
    async recordVerifiedEvent(
      mapped: MappedStripeWebhook,
    ): Promise<StripeWebhookRecordResult> {
      return db.transaction(async (tx) => {
        const insertedEvents = await tx
          .insert(paymentEvents)
          .values({
            gateway: mapped.event.gateway,
            gatewayEventId: mapped.event.gatewayEventId,
            eventType: mapped.event.eventType,
            payload: mapped.event.payload,
            receivedAt: mapped.event.receivedAt,
          })
          .onConflictDoNothing({
            target: [paymentEvents.gateway, paymentEvents.gatewayEventId],
          })
          .returning({ id: paymentEvents.id });

        if (insertedEvents.length === 0) {
          return {
            duplicate: true,
            eventRowId: null,
            transactionRowId: null,
            transactionStatus: null,
          };
        }

        const eventRowId = insertedEvents[0]!.id;
        const incoming = mapped.transaction;
        if (!incoming || incoming.amount <= 0) {
          return {
            duplicate: false,
            eventRowId,
            transactionRowId: null,
            transactionStatus: null,
          };
        }

        const upsertedTransactions = await tx
          .insert(paymentTransactions)
          .values({
            companyId: incoming.companyId,
            gateway: incoming.gateway,
            gatewayTxnId: incoming.gatewayTxnId,
            idempotencyKey: incoming.idempotencyKey,
            amount: incoming.amount,
            amountUnit: incoming.amountUnit,
            currency: incoming.currency,
            status: incoming.status,
            customerEmail: incoming.customerEmail,
            customerName: incoming.customerName,
            metadata: incoming.metadata,
            expiredAt: incoming.expiredAt,
            paidAt: incoming.paidAt,
          })
          .onConflictDoUpdate({
            target: [
              paymentTransactions.gateway,
              paymentTransactions.gatewayTxnId,
            ],
            set: {
              status: sql`CASE
                WHEN ${paymentTransactions.status} = 'refunded' THEN ${paymentTransactions.status}
                WHEN ${paymentTransactions.status} = 'paid' AND EXCLUDED.status <> 'refunded' THEN ${paymentTransactions.status}
                ELSE EXCLUDED.status
              END`,
              amount: sql`CASE
                WHEN ${paymentTransactions.status} IN ('paid', 'refunded') THEN ${paymentTransactions.amount}
                ELSE EXCLUDED.amount
              END`,
              paidAt: sql`COALESCE(${paymentTransactions.paidAt}, EXCLUDED.paid_at)`,
              expiredAt: sql`CASE
                WHEN ${paymentTransactions.status} IN ('paid', 'refunded') AND EXCLUDED.status <> 'refunded' THEN ${paymentTransactions.expiredAt}
                ELSE COALESCE(EXCLUDED.expired_at, ${paymentTransactions.expiredAt})
              END`,
              metadata: sql`CASE
                WHEN EXCLUDED.status = 'refunded' THEN
                  COALESCE(${paymentTransactions.metadata}, '{}'::jsonb) ||
                  COALESCE(EXCLUDED.metadata, '{}'::jsonb) ||
                  jsonb_build_object(
                    'amount_refunded',
                    GREATEST(
                      COALESCE((${paymentTransactions.metadata}->>'amount_refunded')::bigint, 0),
                      COALESCE((EXCLUDED.metadata->>'amount_refunded')::bigint, 0)
                    )
                  )
                WHEN ${paymentTransactions.status} = 'refunded'
                  OR (${paymentTransactions.status} = 'paid' AND EXCLUDED.status <> 'refunded')
                THEN ${paymentTransactions.metadata}
                ELSE EXCLUDED.metadata
              END`,
              updatedAt: sql`now()`,
            },
            setWhere: and(
              eq(paymentTransactions.companyId, incoming.companyId),
              eq(paymentTransactions.currency, incoming.currency),
            ),
          })
          .returning({
            id: paymentTransactions.id,
            status: paymentTransactions.status,
          });

        if (upsertedTransactions.length === 0) {
          throw new StripeLedgerConflictError(
            "Payment tenant or currency mismatch",
          );
        }

        const transactionRow = upsertedTransactions[0]!;
        await tx
          .update(paymentEvents)
          .set({ transactionId: transactionRow.id })
          .where(eq(paymentEvents.id, eventRowId));

        return {
          duplicate: false,
          eventRowId,
          transactionRowId: transactionRow.id,
          transactionStatus: transactionRow.status as PaymentStatus,
        };
      });
    },
  };
}

export interface InMemoryStripeWebhookStore
  extends StripeWebhookStore,
    BillingEntitlementStore {
  readonly events: Map<
    string,
    MappedStripePaymentEvent & { id: string; transactionId: string | null }
  >;
  readonly transactions: Map<string, BillingTransactionRecord>;
}

/**
 * Deterministic in-memory store for unit tests. Enforces the same dedup,
 * status transition, and tenant/currency conflict invariants as PostgreSQL.
 */
export function createInMemoryStripeWebhookStore(): InMemoryStripeWebhookStore {
  const events = new Map<
    string,
    MappedStripePaymentEvent & { id: string; transactionId: string | null }
  >();
  const transactions = new Map<string, BillingTransactionRecord>();

  return {
    events,
    transactions,
    async recordVerifiedEvent(
      mapped: MappedStripeWebhook,
    ): Promise<StripeWebhookRecordResult> {
      const eventKey = `${mapped.event.gateway}:${mapped.event.gatewayEventId}`;
      if (events.has(eventKey)) {
        return {
          duplicate: true,
          eventRowId: null,
          transactionRowId: null,
          transactionStatus: null,
        };
      }

      const eventRowId = randomUUID();
      const incoming = mapped.transaction;
      if (!incoming || incoming.amount <= 0) {
        events.set(eventKey, {
          ...mapped.event,
          id: eventRowId,
          transactionId: null,
        });
        return {
          duplicate: false,
          eventRowId,
          transactionRowId: null,
          transactionStatus: null,
        };
      }

      const txnKey = `${incoming.gateway}:${incoming.gatewayTxnId}`;
      const existing = transactions.get(txnKey);
      let nextRecord: BillingTransactionRecord;

      if (existing) {
        if (
          existing.companyId !== incoming.companyId ||
          existing.currency !== incoming.currency
        ) {
          throw new StripeLedgerConflictError(
            "Payment tenant or currency mismatch",
          );
        }
        const currentStatus = existing.status as PaymentStatus;
        const nextStatus = resolveTransactionStatusTransition(
          currentStatus,
          incoming.status,
        );
        const keepSettled =
          currentStatus === "paid" || currentStatus === "refunded";
        const existingMeta = asObject(existing.metadata);
        const incomingMeta = asObject(incoming.metadata);
        let mergedMeta: Record<string, unknown>;
        if (incoming.status === "refunded") {
          const prevRefunded = Number(existingMeta.amount_refunded ?? 0);
          const nextRefunded = Number(incomingMeta.amount_refunded ?? 0);
          mergedMeta = {
            ...existingMeta,
            ...incomingMeta,
            amount_refunded: Math.max(prevRefunded, nextRefunded),
          };
        } else if (currentStatus === "refunded" || currentStatus === "paid") {
          mergedMeta = existingMeta;
        } else {
          mergedMeta = incomingMeta;
        }

        nextRecord = {
          ...existing,
          status: nextStatus,
          amount: keepSettled ? existing.amount : incoming.amount,
          paidAt: existing.paidAt ?? incoming.paidAt,
          expiredAt:
            keepSettled && incoming.status !== "refunded"
              ? existing.expiredAt
              : (incoming.expiredAt ?? existing.expiredAt),
          metadata: mergedMeta,
          updatedAt: mapped.event.receivedAt,
        };
      } else {
        nextRecord = {
          id: randomUUID(),
          companyId: incoming.companyId,
          gateway: incoming.gateway,
          gatewayTxnId: incoming.gatewayTxnId,
          status: incoming.status,
          amount: incoming.amount,
          amountUnit: incoming.amountUnit,
          currency: incoming.currency,
          paidAt: incoming.paidAt,
          expiredAt: incoming.expiredAt,
          createdAt: mapped.event.receivedAt,
          updatedAt: mapped.event.receivedAt,
          metadata: incoming.metadata,
        };
      }

      // Commit both event and transaction together after conflict validation passes.
      transactions.set(txnKey, nextRecord);
      events.set(eventKey, {
        ...mapped.event,
        id: eventRowId,
        transactionId: nextRecord.id,
      });

      return {
        duplicate: false,
        eventRowId,
        transactionRowId: nextRecord.id,
        transactionStatus: nextRecord.status as PaymentStatus,
      };
    },

    async listTransactionsByCompany(
      companyId: string,
    ): Promise<readonly BillingTransactionRecord[]> {
      return [...transactions.values()].filter(
        (record) => record.companyId === companyId,
      );
    },
  };
}

function readWebhookSecret(deps: StripeWebhookRouteDeps): string | null {
  const raw =
    typeof deps.webhookSecret === "function"
      ? deps.webhookSecret()
      : (deps.webhookSecret ?? process.env.STRIPE_WEBHOOK_SECRET);
  const trimmed = raw?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

/**
 * Hono route for `POST /api/stripe/webhook`.
 *
 * Authenticates via HMAC-SHA256 `Stripe-Signature` over the exact raw request
 * body (not browser cookies/CSRF). Fails closed with 503 when
 * `STRIPE_WEBHOOK_SECRET` or the ledger store is absent.
 */
export function createStripeWebhookRoutes(
  deps: StripeWebhookRouteDeps = {},
): Hono<{ Variables: AppVariables }> {
  const app = new Hono<{ Variables: AppVariables }>();

  app.post("/", async (context) => {
    const secret = readWebhookSecret(deps);
    if (!secret) {
      return context.json(
        { error: "Stripe webhook secret is not configured" },
        503,
      );
    }

    if (!deps.store) {
      return context.json(
        { error: "Stripe billing ledger store is not configured" },
        503,
      );
    }

    const rawBody = await context.req.text();
    const nowMs = deps.nowMs ? deps.nowMs() : Date.now();
    const signatureCheck = verifyStripeWebhookSignature(
      rawBody,
      context.req.header("stripe-signature"),
      secret,
      {
        toleranceSeconds: deps.toleranceSeconds,
        nowMs,
      },
    );

    if (!signatureCheck.ok) {
      return context.json(
        {
          error: signatureCheck.message,
          code: signatureCheck.code,
        },
        401,
      );
    }

    try {
      const envelope = parseStripeEventEnvelope(rawBody);
      const trustedCompanyId = deps.resolveCompanyId
        ? await deps.resolveCompanyId(envelope)
        : undefined;
      const mapped = mapStripeEventToLedger(envelope, {
        trustedCompanyId,
        now: new Date(nowMs),
      });
      const result = await deps.store.recordVerifiedEvent(mapped);

      return context.json(
        {
          received: true,
          duplicate: result.duplicate,
          eventId: envelope.id,
          eventRowId: result.eventRowId,
          transactionRowId: result.transactionRowId,
          transactionStatus: result.transactionStatus,
        },
        200,
      );
    } catch (error) {
      if (error instanceof StripeWebhookPayloadError) {
        return context.json({ error: error.message }, 400);
      }
      if (error instanceof StripeLedgerConflictError) {
        return context.json({ error: error.message }, 409);
      }
      throw error;
    }
  });

  return app;
}
