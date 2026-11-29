import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import { cutAtCodeUnits } from "../channels/text";
import type { Database } from "../db/client";
import {
  type PaymentEvent,
  type PaymentTransaction,
  paymentEvents,
  paymentTransactions,
} from "../db/schema/payment";
import { type ListedTool, MAX_RESULT_CHARS, type McpCallResult } from "./mcp";

/**
 * First-party in-process transport for Malaysian & B2B finance tools:
 * DuitNow EMVCo QR generation, payment ledger auditing, Stripe invoice lookup,
 * and idempotent payment intent recording.
 *
 * Follows the exact same VendorTransport contract as `builtin-routines.ts` and
 * `builtin-commerce.ts`: no external MCP server is dialled, actor & Bot
 * attribution (`connection.actorId` & `connection.botId`) is required on every
 * call, and the Drizzle database handle is bound once via {@link useFinanceTools}.
 */

export const listNeedsCredential = false;
export const listIsThisCode = true;

let installedDb: Database | null = null;

/**
 * Bind the Drizzle database instance for ledger queries and writes.
 * Pass `null` in tests to reset module state cleanly between suites.
 */
export function useFinanceTools(db: Database | null): void {
  installedDb = db;
}

type Connection = {
  url: string;
  token?: string;
  actorId?: string;
  botId?: string;
  threadId?: string;
};

const VALID_GATEWAYS = new Set(["duitnow_qr", "fpx", "stripe", "manual"]);
const VALID_STATUSES = new Set([
  "pending",
  "processing",
  "paid",
  "failed",
  "expired",
  "refunded",
]);
const VALID_AMOUNT_UNITS = new Set(["minor", "major"]);
const VALID_CURRENCIES = new Set(["MYR", "USD", "SGD", "EUR", "GBP"]);

const STRIPE_API_BASE = "https://api.stripe.com/v1";
const STRIPE_TIMEOUT_MS = 15_000;
const STALE_PENDING_MS = 24 * 60 * 60 * 1000;

export const FINANCE_READ_TOOL_NAMES = Object.freeze([
  "finance_generate_duitnow_qr",
  "finance_audit_transactions",
  "finance_stripe_invoice_status",
] as const);

export const FINANCE_WRITE_TOOL_NAMES = Object.freeze([
  "finance_record_payment_intent",
] as const);

const TOOLS = Object.freeze([
  {
    name: "finance_generate_duitnow_qr",
    description:
      "Generate a deterministic EMVCo-compliant DuitNow QR TLV payload with CRC16-CCITT checksum for Malaysian MYR payments.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        merchantId: {
          type: "string",
          description: "DuitNow merchant identifier (alias: accountNo).",
        },
        accountNo: {
          type: "string",
          description:
            "Merchant account or DuitNow proxy identifier (used if merchantId is omitted).",
        },
        merchantName: {
          type: "string",
          description: "Merchant display name.",
        },
        amount: {
          type: "number",
          description:
            "Optional transaction amount in MYR (positive finite number; omit for static QR).",
        },
        reference: {
          type: "string",
          description: "Optional invoice or bill reference label.",
        },
        merchantCity: {
          type: "string",
          description: 'Merchant city (default "Kuala Lumpur").',
        },
      },
      required: ["merchantName"],
    },
  },
  {
    name: "finance_audit_transactions",
    description:
      "Audit payment_transactions and payment_events in the ledger with status/gateway summaries and anomaly checks.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        companyId: {
          type: "string",
          description: "Optional company ID filter.",
        },
        gateway: {
          type: "string",
          enum: ["duitnow_qr", "fpx", "stripe", "manual"],
          description: "Optional gateway filter.",
        },
        status: {
          type: "string",
          enum: [
            "pending",
            "processing",
            "paid",
            "failed",
            "expired",
            "refunded",
          ],
          description: "Optional status filter.",
        },
        limit: {
          type: "number",
          description: "Maximum transactions to inspect (default 20, max 50).",
        },
      },
    },
  },
  {
    name: "finance_stripe_invoice_status",
    description:
      "Look up a Stripe invoice or payment intent (or list recent Stripe invoices), falling back to local Stripe ledger rows when STRIPE_SECRET_KEY is absent.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        invoiceId: {
          type: "string",
          description: "Optional Stripe invoice ID (e.g. in_...).",
        },
        paymentIntentId: {
          type: "string",
          description: "Optional Stripe payment intent ID (e.g. pi_...).",
        },
        companyId: {
          type: "string",
          description:
            "Optional company ID filter when falling back to local ledger.",
        },
        limit: {
          type: "number",
          description:
            "Maximum recent invoices to list when no ID is given (default 10, max 10).",
        },
      },
    },
  },
  {
    name: "finance_record_payment_intent",
    description:
      "Idempotently record a pending payment intent in payment_transactions and append an audit row in payment_events.",
    effect: "write",
    declaredRead: false,
    destructive: false,
    inputSchema: {
      type: "object",
      properties: {
        companyId: { type: "string", description: "Company identifier." },
        gateway: {
          type: "string",
          enum: ["duitnow_qr", "fpx", "stripe", "manual"],
          description: "Payment gateway identifier.",
        },
        amount: {
          type: "number",
          description:
            "Positive safe integer amount in the unit specified by amountUnit.",
        },
        amountUnit: {
          type: "string",
          enum: ["minor", "major"],
          description:
            'Unit of amount ("minor" for sen/cents, "major" for whole currency; default "minor").',
        },
        currency: {
          type: "string",
          enum: ["MYR", "USD", "SGD", "EUR", "GBP"],
          description: 'ISO currency code (default "MYR").',
        },
        idempotencyKey: {
          type: "string",
          description: "Unique idempotency key for safe retries.",
        },
        qrCodeData: {
          type: "string",
          description: "Optional EMVCo QR payload.",
        },
        customerEmail: {
          type: "string",
          description: "Optional customer email.",
        },
        customerName: {
          type: "string",
          description: "Optional customer name.",
        },
      },
      required: ["companyId", "gateway", "amount", "idempotencyKey"],
    },
  },
] satisfies readonly ListedTool[]);

export async function listTools(): Promise<ListedTool[]> {
  return TOOLS.map((tool) => ({ ...tool }));
}

function asResult(text: string): McpCallResult {
  if (text.length <= MAX_RESULT_CHARS) {
    return { text, isError: false, truncated: false };
  }
  return {
    text: `${cutAtCodeUnits(text, MAX_RESULT_CHARS)}\n\n[truncated: the tool returned ${text.length} characters]`,
    isError: false,
    truncated: true,
  };
}

function failure(message: string): McpCallResult {
  return { text: message, isError: true, truncated: false };
}

function structuredFailure(code: string, message: string): McpCallResult {
  return failure(JSON.stringify({ error: code, message }, null, 2));
}

function nonEmptyString(
  args: Record<string, unknown>,
  key: string,
): string | undefined {
  const raw = args[key];
  return typeof raw === "string" && raw.trim() !== "" ? raw.trim() : undefined;
}

function finiteNumber(
  args: Record<string, unknown>,
  key: string,
): number | undefined {
  const raw = args[key];
  if (raw === undefined || raw === null) return undefined;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : undefined;
}

/**
 * Compute CRC-16/CCITT-FALSE (polynomial 0x1021, initial value 0xFFFF)
 * over the UTF-8 byte representation of `input`.
 */
export function crc16Ccitt(input: string): string {
  let crc = 0xffff;
  const bytes = new TextEncoder().encode(input);
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc =
        (crc & 0x8000) !== 0
          ? ((crc << 1) ^ 0x1021) & 0xffff
          : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function formatTlv(tag: string, value: string): string {
  const byteLen = Buffer.byteLength(value, "utf8");
  if (byteLen > 99) {
    throw new Error(`EMVCo tag ${tag} value exceeds 99 bytes (${byteLen}).`);
  }
  return `${tag}${String(byteLen).padStart(2, "0")}${value}`;
}

export type DuitNowQrInput = {
  merchantId: string;
  merchantName: string;
  amount?: number;
  reference?: string;
  merchantCity?: string;
};

export type DuitNowQrOutput = {
  payload: string;
  crc16: string;
  formattedAmount: string | null;
  currency: "MYR";
  reference: string | null;
  merchantId: string;
  merchantName: string;
  merchantCity: string;
  dynamic: boolean;
};

/**
 * Build a deterministic EMVCo Merchant-Presented DuitNow QR payload + CRC16 checksum.
 */
export function generateDuitNowQrPayload(
  input: DuitNowQrInput,
): DuitNowQrOutput {
  const merchantId = input.merchantId.trim();
  const merchantName = input.merchantName.trim();
  const merchantCity = (input.merchantCity?.trim() || "Kuala Lumpur").trim();
  const reference = input.reference?.trim() || undefined;

  if (!merchantId) {
    throw new Error("merchantId or accountNo is required.");
  }
  if (!merchantName) {
    throw new Error("merchantName is required.");
  }

  let formattedAmount: string | null = null;
  if (input.amount !== undefined) {
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new Error("amount must be a positive finite number.");
    }
    formattedAmount = input.amount.toFixed(2);
  }

  const merchantAccountInfo =
    formatTlv("00", "my.duitnow.qr") + formatTlv("01", merchantId);

  const segments = [
    formatTlv("00", "01"),
    formatTlv("01", formattedAmount !== null ? "12" : "11"),
    formatTlv("26", merchantAccountInfo),
    formatTlv("52", "5999"),
    formatTlv("53", "458"),
    ...(formattedAmount !== null ? [formatTlv("54", formattedAmount)] : []),
    formatTlv("58", "MY"),
    formatTlv("59", merchantName),
    formatTlv("60", merchantCity),
    ...(reference ? [formatTlv("62", formatTlv("05", reference))] : []),
  ];

  const unsigned = `${segments.join("")}6304`;
  const checksum = crc16Ccitt(unsigned);

  return {
    payload: `${unsigned}${checksum}`,
    crc16: checksum,
    formattedAmount,
    currency: "MYR",
    reference: reference ?? null,
    merchantId,
    merchantName,
    merchantCity,
    dynamic: formattedAmount !== null,
  };
}

type BucketSummary = {
  count: number;
  totalsByCurrencyAndUnit: Record<string, number>;
};

export type TransactionAnomaly = {
  transactionId: string;
  companyId: string;
  gateway: string;
  status: string;
  type:
    | "paid_missing_paid_at"
    | "stale_pending_over_24h"
    | "paid_missing_gateway_txn_id";
  detail: string;
};

export function summarizeAndDetectAnomalies(
  transactions: readonly PaymentTransaction[],
  nowMs: number = Date.now(),
): {
  summaryByStatus: Record<string, BucketSummary>;
  summaryByGateway: Record<string, BucketSummary>;
  anomalies: TransactionAnomaly[];
} {
  const summaryByStatus: Record<string, BucketSummary> = {};
  const summaryByGateway: Record<string, BucketSummary> = {};
  const anomalies: TransactionAnomaly[] = [];

  const accumulate = (
    target: Record<string, BucketSummary>,
    key: string,
    tx: PaymentTransaction,
  ) => {
    target[key] ??= { count: 0, totalsByCurrencyAndUnit: {} };
    const bucket = target[key];
    bucket.count += 1;
    const unitKey = `${tx.currency}_${tx.amountUnit}`;
    bucket.totalsByCurrencyAndUnit[unitKey] =
      (bucket.totalsByCurrencyAndUnit[unitKey] ?? 0) + Number(tx.amount);
  };

  for (const tx of transactions) {
    accumulate(summaryByStatus, tx.status, tx);
    accumulate(summaryByGateway, tx.gateway, tx);

    if (tx.status === "paid" && !tx.paidAt) {
      anomalies.push({
        transactionId: tx.id,
        companyId: tx.companyId,
        gateway: tx.gateway,
        status: tx.status,
        type: "paid_missing_paid_at",
        detail: "Transaction is marked paid without a paidAt timestamp.",
      });
    }

    if (tx.status === "pending" && tx.createdAt) {
      const createdMs =
        tx.createdAt instanceof Date
          ? tx.createdAt.getTime()
          : new Date(tx.createdAt).getTime();
      if (Number.isFinite(createdMs) && nowMs - createdMs > STALE_PENDING_MS) {
        anomalies.push({
          transactionId: tx.id,
          companyId: tx.companyId,
          gateway: tx.gateway,
          status: tx.status,
          type: "stale_pending_over_24h",
          detail: "Pending transaction is older than 24 hours.",
        });
      }
    }

    if (
      tx.status === "paid" &&
      tx.gateway !== "manual" &&
      (!tx.gatewayTxnId || tx.gatewayTxnId.trim() === "")
    ) {
      anomalies.push({
        transactionId: tx.id,
        companyId: tx.companyId,
        gateway: tx.gateway,
        status: tx.status,
        type: "paid_missing_gateway_txn_id",
        detail: `Paid ${tx.gateway} transaction is missing gatewayTxnId.`,
      });
    }
  }

  return { summaryByStatus, summaryByGateway, anomalies };
}

function projectTransaction(tx: PaymentTransaction) {
  return {
    id: tx.id,
    companyId: tx.companyId,
    gateway: tx.gateway,
    gatewayTxnId: tx.gatewayTxnId,
    idempotencyKey: tx.idempotencyKey,
    amount: tx.amount,
    amountUnit: tx.amountUnit,
    currency: tx.currency,
    status: tx.status,
    customerEmail: tx.customerEmail,
    customerName: tx.customerName,
    paidAt: tx.paidAt ? new Date(tx.paidAt).toISOString() : null,
    createdAt: tx.createdAt ? new Date(tx.createdAt).toISOString() : null,
  };
}

function projectStripeObject(item: Record<string, unknown>) {
  return {
    id: typeof item.id === "string" ? item.id : null,
    object: typeof item.object === "string" ? item.object : null,
    status: typeof item.status === "string" ? item.status : null,
    currency:
      typeof item.currency === "string" ? item.currency.toUpperCase() : null,
    amount: typeof item.amount === "number" ? item.amount : undefined,
    amountReceived:
      typeof item.amount_received === "number"
        ? item.amount_received
        : undefined,
    amountDue:
      typeof item.amount_due === "number" ? item.amount_due : undefined,
    amountPaid:
      typeof item.amount_paid === "number" ? item.amount_paid : undefined,
    amountRemaining:
      typeof item.amount_remaining === "number"
        ? item.amount_remaining
        : undefined,
    paid: typeof item.paid === "boolean" ? item.paid : undefined,
    customerEmail:
      typeof item.customer_email === "string" ? item.customer_email : undefined,
    hostedInvoiceUrl:
      typeof item.hosted_invoice_url === "string"
        ? item.hosted_invoice_url
        : undefined,
    created:
      typeof item.created === "number"
        ? new Date(item.created * 1000).toISOString()
        : undefined,
  };
}

function sanitizeStripeErrorMessage(raw: string, stripeKey: string): string {
  return stripeKey ? raw.split(stripeKey).join("[redacted]") : raw;
}

export async function callTool(
  connection: Connection,
  toolName: string,
  args: Record<string, unknown>,
): Promise<McpCallResult> {
  const actorId = connection.actorId?.trim();
  if (!actorId) {
    return failure(
      "GangNiaga Finance actions require an authenticated actor attribution.",
    );
  }
  const botId = connection.botId?.trim();
  if (!botId) {
    return failure("GangNiaga Finance actions require a Bot attribution.");
  }

  if (toolName === "finance_generate_duitnow_qr") {
    const merchantId =
      nonEmptyString(args, "merchantId") ?? nonEmptyString(args, "accountNo");
    const merchantName = nonEmptyString(args, "merchantName");
    const merchantCity = nonEmptyString(args, "merchantCity") ?? "Kuala Lumpur";
    const reference = nonEmptyString(args, "reference");
    const hasAmount = args.amount !== undefined && args.amount !== null;
    const amount = hasAmount ? finiteNumber(args, "amount") : undefined;

    if (!merchantId) {
      return failure("Either merchantId or accountNo is required.");
    }
    if (!merchantName) {
      return failure("merchantName is required.");
    }
    if (hasAmount && (amount === undefined || amount <= 0)) {
      return failure("amount must be a positive finite number.");
    }

    try {
      const qr = generateDuitNowQrPayload({
        merchantId,
        merchantName,
        amount,
        reference,
        merchantCity,
      });
      return asResult(JSON.stringify(qr, null, 2));
    } catch (error) {
      return failure(
        error instanceof Error
          ? error.message
          : "Failed to generate DuitNow QR.",
      );
    }
  }

  if (toolName === "finance_audit_transactions") {
    const db = installedDb;
    if (!db) {
      return structuredFailure(
        "FINANCE_DB_NOT_BOUND",
        "Finance ledger database is not bound in this environment.",
      );
    }

    const companyId = nonEmptyString(args, "companyId");
    const gateway = nonEmptyString(args, "gateway");
    const status = nonEmptyString(args, "status");
    const rawLimit = args.limit;
    let limit = 20;
    if (rawLimit !== undefined && rawLimit !== null) {
      if (
        typeof rawLimit !== "number" ||
        !Number.isFinite(rawLimit) ||
        rawLimit < 1
      ) {
        return failure("limit must be a positive number between 1 and 50.");
      }
      limit = Math.min(50, Math.floor(rawLimit));
    }

    if (gateway && !VALID_GATEWAYS.has(gateway)) {
      return failure(
        "gateway must be one of: duitnow_qr, fpx, stripe, manual.",
      );
    }
    if (status && !VALID_STATUSES.has(status)) {
      return failure(
        "status must be one of: pending, processing, paid, failed, expired, refunded.",
      );
    }

    const conditions: SQL[] = [];
    if (companyId)
      conditions.push(eq(paymentTransactions.companyId, companyId));
    if (gateway) conditions.push(eq(paymentTransactions.gateway, gateway));
    if (status) conditions.push(eq(paymentTransactions.status, status));

    try {
      const baseQuery = db.select().from(paymentTransactions);
      const filteredQuery =
        conditions.length > 0 ? baseQuery.where(and(...conditions)) : baseQuery;
      const rows = await filteredQuery
        .orderBy(desc(paymentTransactions.createdAt))
        .limit(limit);

      let events: PaymentEvent[] = [];
      if (rows.length > 0) {
        const txIds = rows.map((row) => row.id);
        events = await db
          .select()
          .from(paymentEvents)
          .where(inArray(paymentEvents.transactionId, txIds))
          .orderBy(desc(paymentEvents.receivedAt))
          .limit(limit * 5);
      }

      const { summaryByStatus, summaryByGateway, anomalies } =
        summarizeAndDetectAnomalies(rows);

      return asResult(
        JSON.stringify(
          {
            filters: {
              companyId: companyId ?? null,
              gateway: gateway ?? null,
              status: status ?? null,
              limit,
            },
            transactionCount: rows.length,
            eventCount: events.length,
            summaryByStatus,
            summaryByGateway,
            anomalyCount: anomalies.length,
            anomalies,
            transactions: rows.map(projectTransaction),
          },
          null,
          2,
        ),
      );
    } catch (error) {
      return structuredFailure(
        "FINANCE_AUDIT_QUERY_FAILED",
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  if (toolName === "finance_stripe_invoice_status") {
    const invoiceId = nonEmptyString(args, "invoiceId");
    const paymentIntentId = nonEmptyString(args, "paymentIntentId");
    const companyId = nonEmptyString(args, "companyId");

    if (invoiceId && paymentIntentId) {
      return failure("Provide either invoiceId or paymentIntentId, not both.");
    }
    if (invoiceId && !/^[a-zA-Z0-9_-]+$/.test(invoiceId)) {
      return failure("invoiceId contains invalid characters.");
    }
    if (paymentIntentId && !/^[a-zA-Z0-9_-]+$/.test(paymentIntentId)) {
      return failure("paymentIntentId contains invalid characters.");
    }

    let limit = 10;
    if (args.limit !== undefined && args.limit !== null) {
      if (
        typeof args.limit !== "number" ||
        !Number.isFinite(args.limit) ||
        args.limit < 1
      ) {
        return failure("limit must be a positive number between 1 and 10.");
      }
      limit = Math.min(10, Math.floor(args.limit));
    }

    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!stripeKey) {
      const db = installedDb;
      if (!db) {
        return structuredFailure(
          "STRIPE_NOT_CONFIGURED",
          "STRIPE_SECRET_KEY is not configured and the finance ledger database is not bound.",
        );
      }

      const conditions: SQL[] = [eq(paymentTransactions.gateway, "stripe")];
      if (companyId) {
        conditions.push(eq(paymentTransactions.companyId, companyId));
      }
      const targetTxnId = invoiceId ?? paymentIntentId;
      if (targetTxnId) {
        conditions.push(eq(paymentTransactions.gatewayTxnId, targetTxnId));
      }

      try {
        const rows = await db
          .select()
          .from(paymentTransactions)
          .where(and(...conditions))
          .orderBy(desc(paymentTransactions.createdAt))
          .limit(limit);

        return asResult(
          JSON.stringify(
            {
              source: "local_ledger_fallback",
              note: "STRIPE_SECRET_KEY is not configured; returning Stripe rows from payment_transactions.",
              count: rows.length,
              transactions: rows.map(projectTransaction),
            },
            null,
            2,
          ),
        );
      } catch (error) {
        return structuredFailure(
          "STRIPE_LEDGER_FALLBACK_FAILED",
          error instanceof Error ? error.message : String(error),
        );
      }
    }

    const endpoint = invoiceId
      ? `${STRIPE_API_BASE}/invoices/${encodeURIComponent(invoiceId)}`
      : paymentIntentId
        ? `${STRIPE_API_BASE}/payment_intents/${encodeURIComponent(paymentIntentId)}`
        : `${STRIPE_API_BASE}/invoices?limit=${limit}`;

    try {
      const response = await fetch(endpoint, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${stripeKey}`,
        },
        signal: AbortSignal.timeout(STRIPE_TIMEOUT_MS),
      });

      const bodyText = await response.text();
      let parsed: Record<string, unknown> | null = null;
      try {
        const json = JSON.parse(bodyText) as unknown;
        if (json && typeof json === "object" && !Array.isArray(json)) {
          parsed = json as Record<string, unknown>;
        }
      } catch {
        parsed = null;
      }

      if (!response.ok) {
        const stripeError =
          parsed?.error && typeof parsed.error === "object"
            ? (parsed.error as Record<string, unknown>).message
            : undefined;
        const message =
          typeof stripeError === "string" && stripeError
            ? stripeError
            : `Stripe API responded with status ${response.status}.`;
        return structuredFailure(
          "STRIPE_API_ERROR",
          sanitizeStripeErrorMessage(message, stripeKey),
        );
      }

      if (!parsed) {
        return structuredFailure(
          "STRIPE_INVALID_RESPONSE",
          "Stripe API returned a non-JSON response.",
        );
      }

      if (Array.isArray(parsed.data)) {
        const items = parsed.data
          .filter(
            (entry): entry is Record<string, unknown> =>
              Boolean(entry) && typeof entry === "object",
          )
          .map(projectStripeObject);
        return asResult(
          JSON.stringify(
            {
              source: "stripe_api",
              mode: "list_invoices",
              count: items.length,
              hasMore: parsed.has_more === true,
              invoices: items,
            },
            null,
            2,
          ),
        );
      }

      return asResult(
        JSON.stringify(
          {
            source: "stripe_api",
            mode: invoiceId ? "invoice" : "payment_intent",
            record: projectStripeObject(parsed),
          },
          null,
          2,
        ),
      );
    } catch (error) {
      const rawMsg = error instanceof Error ? error.message : String(error);
      return structuredFailure(
        "STRIPE_REQUEST_FAILED",
        sanitizeStripeErrorMessage(rawMsg, stripeKey),
      );
    }
  }

  if (toolName === "finance_record_payment_intent") {
    const db = installedDb;
    if (!db) {
      return structuredFailure(
        "FINANCE_DB_NOT_BOUND",
        "Finance ledger database is not bound in this environment.",
      );
    }

    const companyId = nonEmptyString(args, "companyId");
    const gateway = nonEmptyString(args, "gateway");
    const amount = finiteNumber(args, "amount");
    const amountUnit = nonEmptyString(args, "amountUnit") ?? "minor";
    const currency = (nonEmptyString(args, "currency") ?? "MYR").toUpperCase();
    const idempotencyKey = nonEmptyString(args, "idempotencyKey");
    const qrCodeData = nonEmptyString(args, "qrCodeData");
    const customerEmail = nonEmptyString(args, "customerEmail");
    const customerName = nonEmptyString(args, "customerName");

    if (!companyId) return failure("companyId is required.");
    if (!gateway || !VALID_GATEWAYS.has(gateway)) {
      return failure(
        "gateway must be one of: duitnow_qr, fpx, stripe, manual.",
      );
    }
    if (amount === undefined || !Number.isSafeInteger(amount) || amount <= 0) {
      return failure("amount must be a positive safe integer.");
    }
    if (!VALID_AMOUNT_UNITS.has(amountUnit)) {
      return failure('amountUnit must be "minor" or "major".');
    }
    if (!VALID_CURRENCIES.has(currency)) {
      return failure("currency must be one of: MYR, USD, SGD, EUR, GBP.");
    }
    if (!idempotencyKey) {
      return failure("idempotencyKey is required.");
    }

    try {
      const existing = await db
        .select()
        .from(paymentTransactions)
        .where(eq(paymentTransactions.idempotencyKey, idempotencyKey))
        .limit(1);

      if (existing.length > 0) {
        return asResult(
          JSON.stringify(
            {
              status: "existing",
              idempotentReplay: true,
              transaction: projectTransaction(existing[0]!),
            },
            null,
            2,
          ),
        );
      }

      const inserted = await db
        .insert(paymentTransactions)
        .values({
          companyId,
          gateway,
          idempotencyKey,
          amount,
          amountUnit,
          currency,
          status: "pending",
          qrCodeData: qrCodeData ?? null,
          customerEmail: customerEmail ?? null,
          customerName: customerName ?? null,
          metadata: { actorId, botId },
        })
        .onConflictDoNothing({ target: paymentTransactions.idempotencyKey })
        .returning();

      if (inserted.length === 0) {
        const replay = await db
          .select()
          .from(paymentTransactions)
          .where(eq(paymentTransactions.idempotencyKey, idempotencyKey))
          .limit(1);
        if (replay.length === 0) {
          return structuredFailure(
            "PAYMENT_INTENT_CONFLICT",
            "Idempotency conflict occurred, but existing transaction could not be read.",
          );
        }
        return asResult(
          JSON.stringify(
            {
              status: "existing",
              idempotentReplay: true,
              transaction: projectTransaction(replay[0]!),
            },
            null,
            2,
          ),
        );
      }

      const created = inserted[0]!;
      await db
        .insert(paymentEvents)
        .values({
          transactionId: created.id,
          gateway,
          gatewayEventId: `intent:${idempotencyKey}`,
          eventType: "payment_intent.recorded",
          payload: {
            actorId,
            botId,
            companyId,
            amount,
            amountUnit,
            currency,
          },
        })
        .onConflictDoNothing();

      return asResult(
        JSON.stringify(
          {
            status: "created",
            idempotentReplay: false,
            transaction: projectTransaction(created),
          },
          null,
          2,
        ),
      );
    } catch (error) {
      return structuredFailure(
        "PAYMENT_INTENT_WRITE_FAILED",
        error instanceof Error ? error.message : String(error),
      );
    }
  }

  return failure(
    `${toolName} is not a GangNiaga Finance tool. Refresh the stored tool list.`,
  );
}
