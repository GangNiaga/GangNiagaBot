import { afterEach, describe, expect, spyOn, test } from "bun:test";
import type { Database } from "../src/db/client";
import {
  type PaymentEvent,
  type PaymentTransaction,
  paymentEvents,
  paymentTransactions,
} from "../src/db/schema/payment";
import {
  callTool,
  crc16Ccitt,
  FINANCE_READ_TOOL_NAMES,
  FINANCE_WRITE_TOOL_NAMES,
  generateDuitNowQrPayload,
  listIsThisCode,
  listNeedsCredential,
  listTools,
  summarizeAndDetectAnomalies,
  useFinanceTools,
} from "../src/plugins/builtin-finance";
import { transportFor } from "../src/plugins/transport";

const CONN = {
  url: "builtin://gangniaga-finance",
  actorId: "user_finance_1",
  botId: "bot_finance_1",
};

type StubLedgerState = {
  transactions: PaymentTransaction[];
  events: PaymentEvent[];
};

function extractStringParams(node: unknown, out: string[] = []): string[] {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const item of node) extractStringParams(item, out);
    return out;
  }
  const obj = node as Record<string, unknown>;
  if (
    "value" in obj &&
    typeof obj.value === "string" &&
    obj.constructor?.name === "Param"
  ) {
    out.push(obj.value);
  }
  if ("queryChunks" in obj && Array.isArray(obj.queryChunks)) {
    extractStringParams(obj.queryChunks, out);
  }
  return out;
}

function createStubFinanceDb(initial?: Partial<StubLedgerState>): {
  db: Database;
  state: StubLedgerState;
} {
  const state: StubLedgerState = {
    transactions: [...(initial?.transactions ?? [])],
    events: [...(initial?.events ?? [])],
  };

  const db = {
    select() {
      return {
        from(table: unknown) {
          let filtered: unknown[] =
            table === paymentTransactions
              ? [...state.transactions]
              : table === paymentEvents
                ? [...state.events]
                : [];
          let limitCount = Infinity;

          const queryObj = {
            where(cond: unknown) {
              const params = extractStringParams(cond);
              if (table === paymentTransactions) {
                filtered = state.transactions.filter((tx) => {
                  for (const p of params) {
                    const matchesAny =
                      tx.companyId === p ||
                      tx.gateway === p ||
                      tx.status === p ||
                      tx.idempotencyKey === p ||
                      tx.gatewayTxnId === p;
                    if (!matchesAny) return false;
                  }
                  return true;
                });
              } else if (table === paymentEvents) {
                filtered = state.events.filter((ev) =>
                  params.length === 0
                    ? true
                    : ev.transactionId !== null &&
                      params.includes(ev.transactionId),
                );
              }
              return queryObj;
            },
            orderBy() {
              return queryObj;
            },
            limit(n: number) {
              limitCount = n;
              return Promise.resolve(filtered.slice(0, limitCount));
            },
          };
          return queryObj;
        },
      };
    },
    insert(table: unknown) {
      return {
        values(rawRow: Record<string, unknown>) {
          let didConflict = false;
          let insertedRow: Record<string, unknown> | null = null;

          const applyInsert = () => {
            if (insertedRow !== null || didConflict) return;
            if (table === paymentTransactions) {
              const exists = state.transactions.some(
                (t) => t.idempotencyKey === rawRow.idempotencyKey,
              );
              if (exists) {
                didConflict = true;
                return;
              }
              const row: PaymentTransaction = {
                id: crypto.randomUUID(),
                companyId: String(rawRow.companyId),
                gateway: String(rawRow.gateway),
                gatewayTxnId: (rawRow.gatewayTxnId as string | null) ?? null,
                idempotencyKey: String(rawRow.idempotencyKey),
                amount: Number(rawRow.amount),
                amountUnit: String(rawRow.amountUnit ?? "minor"),
                currency: String(rawRow.currency ?? "MYR"),
                status: String(rawRow.status ?? "pending"),
                qrCodeUrl: (rawRow.qrCodeUrl as string | null) ?? null,
                qrCodeData: (rawRow.qrCodeData as string | null) ?? null,
                customerEmail: (rawRow.customerEmail as string | null) ?? null,
                customerName: (rawRow.customerName as string | null) ?? null,
                metadata: (rawRow.metadata as Record<string, unknown>) ?? {},
                expiredAt: null,
                paidAt: null,
                createdAt: new Date(),
                updatedAt: new Date(),
              };
              state.transactions.push(row);
              insertedRow = row as unknown as Record<string, unknown>;
            } else if (table === paymentEvents) {
              const exists = state.events.some(
                (e) =>
                  e.gateway === rawRow.gateway &&
                  e.gatewayEventId === rawRow.gatewayEventId,
              );
              if (exists) {
                didConflict = true;
                return;
              }
              const ev: PaymentEvent = {
                id: crypto.randomUUID(),
                transactionId: (rawRow.transactionId as string | null) ?? null,
                gateway: String(rawRow.gateway),
                gatewayEventId: String(rawRow.gatewayEventId),
                eventType: String(rawRow.eventType),
                payload: (rawRow.payload as Record<string, unknown>) ?? {},
                receivedAt: new Date(),
              };
              state.events.push(ev);
              insertedRow = ev as unknown as Record<string, unknown>;
            }
          };

          const insertChain = {
            onConflictDoNothing() {
              applyInsert();
              return insertChain;
            },
            returning() {
              applyInsert();
              return Promise.resolve(insertedRow ? [insertedRow] : []);
            },
          };

          return insertChain;
        },
      };
    },
  };

  return { db: db as unknown as Database, state };
}

const originalStripeKey = process.env.STRIPE_SECRET_KEY;

afterEach(() => {
  useFinanceTools(null);
  if (originalStripeKey === undefined) {
    delete process.env.STRIPE_SECRET_KEY;
  } else {
    process.env.STRIPE_SECRET_KEY = originalStripeKey;
  }
});

describe("builtin-finance transport contract", () => {
  test("exports VendorTransport metadata and wires into transportFor", async () => {
    expect(listNeedsCredential).toBe(false);
    expect(listIsThisCode).toBe(true);
    const transport = transportFor("builtin-finance");
    expect(transport.listNeedsCredential).toBe(false);
    expect(transport.listIsThisCode).toBe(true);

    const listed = await listTools();
    expect(listed.length).toBe(4);
    expect(
      listed.filter((t) => t.effect === "read").map((t) => t.name),
    ).toEqual([...FINANCE_READ_TOOL_NAMES]);
    expect(
      listed.filter((t) => t.effect === "write").map((t) => t.name),
    ).toEqual([...FINANCE_WRITE_TOOL_NAMES]);

    for (const tool of listed) {
      if (tool.effect === "read") {
        expect(tool.declaredRead).toBe(true);
      } else {
        expect(tool.declaredRead).toBe(false);
        expect(tool.destructive).toBe(false);
      }
    }
  });

  test("requires actorId and botId attribution and rejects unknown tool names", async () => {
    const missingActor = await callTool(
      { url: CONN.url, botId: CONN.botId },
      "finance_generate_duitnow_qr",
      { merchantId: "M001", merchantName: "GangNiaga" },
    );
    expect(missingActor.isError).toBe(true);

    const missingBot = await callTool(
      { url: CONN.url, actorId: CONN.actorId },
      "finance_generate_duitnow_qr",
      { merchantId: "M001", merchantName: "GangNiaga" },
    );
    expect(missingBot.isError).toBe(true);

    const unknown = await callTool(CONN, "finance_unknown_tool", {});
    expect(unknown.isError).toBe(true);
  });
});

describe("finance_generate_duitnow_qr", () => {
  test("computes standard CRC-16/CCITT-FALSE check vector", () => {
    expect(crc16Ccitt("123456789")).toBe("29B1");
  });

  test("builds deterministic static and dynamic EMVCo DuitNow QR payloads", async () => {
    const staticQr = generateDuitNowQrPayload({
      merchantId: "936000000000000002",
      merchantName: "GangNiaga Sdn Bhd",
    });
    expect(staticQr.dynamic).toBe(false);
    expect(staticQr.formattedAmount).toBeNull();
    expect(staticQr.merchantCity).toBe("Kuala Lumpur");
    expect(staticQr.payload.startsWith("000201010211")).toBe(true);
    expect(staticQr.payload).toContain("5303458");
    expect(staticQr.payload).toContain("5802MY");
    expect(staticQr.payload).not.toContain("54");
    expect(staticQr.payload.endsWith(`6304${staticQr.crc16}`)).toBe(true);
    expect(crc16Ccitt(staticQr.payload.slice(0, -4))).toBe(staticQr.crc16);

    const res = await callTool(CONN, "finance_generate_duitnow_qr", {
      accountNo: "936000000000000002",
      merchantName: "GangNiaga Sdn Bhd",
      amount: 299,
      reference: "INV-2026-01",
      merchantCity: "Puchong",
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.dynamic).toBe(true);
    expect(parsed.formattedAmount).toBe("299.00");
    expect(parsed.currency).toBe("MYR");
    expect(parsed.reference).toBe("INV-2026-01");
    expect(parsed.payload.startsWith("000201010212")).toBe(true);
    expect(parsed.payload).toContain("5406299.00");
    expect(parsed.payload).toContain("62150511INV-2026-01");
    expect(crc16Ccitt(parsed.payload.slice(0, -4))).toBe(parsed.crc16);
  });

  test("rejects missing merchantId/accountNo, missing merchantName, or non-positive amount", async () => {
    const noMerchant = await callTool(CONN, "finance_generate_duitnow_qr", {
      merchantName: "Test",
    });
    expect(noMerchant.isError).toBe(true);

    const noName = await callTool(CONN, "finance_generate_duitnow_qr", {
      merchantId: "M123",
    });
    expect(noName.isError).toBe(true);

    const badAmount = await callTool(CONN, "finance_generate_duitnow_qr", {
      merchantId: "M123",
      merchantName: "Test",
      amount: -5,
    });
    expect(badAmount.isError).toBe(true);
  });
});

describe("finance_audit_transactions", () => {
  test("returns structured error when database is not bound", async () => {
    useFinanceTools(null);
    const res = await callTool(CONN, "finance_audit_transactions", {});
    expect(res.isError).toBe(true);
    expect(JSON.parse(res.text).error).toBe("FINANCE_DB_NOT_BOUND");
  });

  test("summarizes totals and detects payment anomalies", async () => {
    const now = Date.now();
    const oldPending = new Date(now - 26 * 60 * 60 * 1000);
    const recent = new Date(now - 60 * 1000);

    const txs: PaymentTransaction[] = [
      {
        id: "tx-1",
        companyId: "comp_1",
        gateway: "duitnow_qr",
        gatewayTxnId: null,
        idempotencyKey: "k-1",
        amount: 29900,
        amountUnit: "minor",
        currency: "MYR",
        status: "paid",
        qrCodeUrl: null,
        qrCodeData: null,
        customerEmail: null,
        customerName: null,
        metadata: {},
        expiredAt: null,
        paidAt: null,
        createdAt: recent,
        updatedAt: recent,
      },
      {
        id: "tx-2",
        companyId: "comp_1",
        gateway: "stripe",
        gatewayTxnId: null,
        idempotencyKey: "k-2",
        amount: 5000,
        amountUnit: "minor",
        currency: "USD",
        status: "pending",
        qrCodeUrl: null,
        qrCodeData: null,
        customerEmail: null,
        customerName: null,
        metadata: {},
        expiredAt: null,
        paidAt: null,
        createdAt: oldPending,
        updatedAt: oldPending,
      },
      {
        id: "tx-3",
        companyId: "comp_1",
        gateway: "manual",
        gatewayTxnId: null,
        idempotencyKey: "k-3",
        amount: 100,
        amountUnit: "major",
        currency: "MYR",
        status: "paid",
        qrCodeUrl: null,
        qrCodeData: null,
        customerEmail: null,
        customerName: null,
        metadata: {},
        expiredAt: null,
        paidAt: recent,
        createdAt: recent,
        updatedAt: recent,
      },
    ];

    const summary = summarizeAndDetectAnomalies(txs, now);
    expect(summary.anomalies.map((a) => a.type)).toEqual([
      "paid_missing_paid_at",
      "paid_missing_gateway_txn_id",
      "stale_pending_over_24h",
    ]);

    const { db } = createStubFinanceDb({
      transactions: txs,
      events: [
        {
          id: "ev-1",
          transactionId: "tx-1",
          gateway: "duitnow_qr",
          gatewayEventId: "evt_1",
          eventType: "payment.paid",
          payload: {},
          receivedAt: recent,
        },
      ],
    });
    useFinanceTools(db);

    const res = await callTool(CONN, "finance_audit_transactions", {
      companyId: "comp_1",
      limit: 10,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.transactionCount).toBe(3);
    expect(parsed.eventCount).toBe(1);
    expect(parsed.anomalyCount).toBe(3);
    expect(parsed.summaryByStatus.paid.count).toBe(2);
    expect(
      parsed.summaryByGateway.duitnow_qr.totalsByCurrencyAndUnit.MYR_minor,
    ).toBe(29900);
  });
});

describe("finance_stripe_invoice_status", () => {
  test("falls back to local stripe ledger when STRIPE_SECRET_KEY is missing", async () => {
    delete process.env.STRIPE_SECRET_KEY;

    const noDb = await callTool(CONN, "finance_stripe_invoice_status", {});
    expect(noDb.isError).toBe(true);
    expect(JSON.parse(noDb.text).error).toBe("STRIPE_NOT_CONFIGURED");

    const { db } = createStubFinanceDb({
      transactions: [
        {
          id: "tx-stripe-1",
          companyId: "comp_1",
          gateway: "stripe",
          gatewayTxnId: "in_abc123",
          idempotencyKey: "k-s-1",
          amount: 29900,
          amountUnit: "minor",
          currency: "MYR",
          status: "paid",
          qrCodeUrl: null,
          qrCodeData: null,
          customerEmail: "b2b@example.com",
          customerName: "Acme",
          metadata: {},
          expiredAt: null,
          paidAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: "tx-duitnow-1",
          companyId: "comp_1",
          gateway: "duitnow_qr",
          gatewayTxnId: "dn_1",
          idempotencyKey: "k-d-1",
          amount: 1000,
          amountUnit: "minor",
          currency: "MYR",
          status: "pending",
          qrCodeUrl: null,
          qrCodeData: null,
          customerEmail: null,
          customerName: null,
          metadata: {},
          expiredAt: null,
          paidAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
    });
    useFinanceTools(db);

    const res = await callTool(CONN, "finance_stripe_invoice_status", {
      companyId: "comp_1",
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.source).toBe("local_ledger_fallback");
    expect(parsed.count).toBe(1);
    expect(parsed.transactions[0].gatewayTxnId).toBe("in_abc123");
  });

  test("queries Stripe REST API without leaking STRIPE_SECRET_KEY", async () => {
    const secret = "sk_test_super_secret_never_leak";
    process.env.STRIPE_SECRET_KEY = secret;

    const realFetch = globalThis.fetch;
    const fetchSpy = spyOn(globalThis, "fetch").mockImplementation(
      Object.assign(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input);
          const auth = (init?.headers as Record<string, string>)?.Authorization;
          expect(auth).toBe(`Bearer ${secret}`);

          if (url.endsWith("/invoices/in_123")) {
            return new Response(
              JSON.stringify({
                id: "in_123",
                object: "invoice",
                status: "paid",
                amount_due: 29900,
                amount_paid: 29900,
                amount_remaining: 0,
                currency: "myr",
                paid: true,
                customer_email: "finance@gangniaga.my",
                created: 1760000000,
              }),
              { status: 200 },
            );
          }
          if (url.endsWith("/invoices?limit=5")) {
            return new Response(
              JSON.stringify({
                object: "list",
                has_more: false,
                data: [
                  {
                    id: "in_123",
                    object: "invoice",
                    status: "open",
                    currency: "myr",
                  },
                ],
              }),
              { status: 200 },
            );
          }
          return new Response(
            JSON.stringify({
              error: { message: `Unauthorized using ${secret}` },
            }),
            { status: 401 },
          );
        },
        { preconnect: realFetch.preconnect },
      ),
    );

    try {
      const inv = await callTool(CONN, "finance_stripe_invoice_status", {
        invoiceId: "in_123",
      });
      expect(inv.isError).toBe(false);
      expect(inv.text).not.toContain(secret);
      const invParsed = JSON.parse(inv.text);
      expect(invParsed.source).toBe("stripe_api");
      expect(invParsed.record.id).toBe("in_123");
      expect(invParsed.record.currency).toBe("MYR");

      const list = await callTool(CONN, "finance_stripe_invoice_status", {
        limit: 5,
      });
      expect(list.isError).toBe(false);
      const listParsed = JSON.parse(list.text);
      expect(listParsed.mode).toBe("list_invoices");
      expect(listParsed.count).toBe(1);

      const apiErr = await callTool(CONN, "finance_stripe_invoice_status", {
        paymentIntentId: "pi_bad",
      });
      expect(apiErr.isError).toBe(true);
      expect(apiErr.text).not.toContain(secret);
      expect(apiErr.text).toContain("[redacted]");

      const traversal = await callTool(CONN, "finance_stripe_invoice_status", {
        invoiceId: "../customers",
      });
      expect(traversal.isError).toBe(true);
    } finally {
      fetchSpy.mockRestore();
    }
  });
});

describe("finance_record_payment_intent", () => {
  test("inserts idempotent pending transaction and audit event", async () => {
    const { db, state } = createStubFinanceDb();
    useFinanceTools(db);

    const first = await callTool(CONN, "finance_record_payment_intent", {
      companyId: "comp_gn",
      gateway: "duitnow_qr",
      amount: 29900,
      amountUnit: "minor",
      currency: "MYR",
      idempotencyKey: "idem_order_1001",
      qrCodeData: "000201...",
      customerEmail: "buyer@example.my",
      customerName: "Ali",
    });
    expect(first.isError).toBe(false);
    const firstJson = JSON.parse(first.text);
    expect(firstJson.status).toBe("created");
    expect(firstJson.idempotentReplay).toBe(false);
    expect(firstJson.transaction.status).toBe("pending");
    expect(state.transactions.length).toBe(1);
    expect(state.events.length).toBe(1);
    expect(state.events[0]!.gatewayEventId).toBe("intent:idem_order_1001");

    // Replaying the exact same idempotencyKey returns existing row without duplicating.
    const replay = await callTool(CONN, "finance_record_payment_intent", {
      companyId: "comp_gn",
      gateway: "duitnow_qr",
      amount: 29900,
      idempotencyKey: "idem_order_1001",
    });
    expect(replay.isError).toBe(false);
    const replayJson = JSON.parse(replay.text);
    expect(replayJson.status).toBe("existing");
    expect(replayJson.idempotentReplay).toBe(true);
    expect(replayJson.transaction.id).toBe(firstJson.transaction.id);
    expect(state.transactions.length).toBe(1);
    expect(state.events.length).toBe(1);
  });

  test("validates constraints and handles unbound DB", async () => {
    useFinanceTools(null);
    const noDb = await callTool(CONN, "finance_record_payment_intent", {
      companyId: "c1",
      gateway: "stripe",
      amount: 1000,
      idempotencyKey: "k1",
    });
    expect(noDb.isError).toBe(true);

    const { db } = createStubFinanceDb();
    useFinanceTools(db);

    const badAmount = await callTool(CONN, "finance_record_payment_intent", {
      companyId: "c1",
      gateway: "stripe",
      amount: 12.5,
      idempotencyKey: "k1",
    });
    expect(badAmount.isError).toBe(true);

    const badGateway = await callTool(CONN, "finance_record_payment_intent", {
      companyId: "c1",
      gateway: "cash_on_delivery",
      amount: 1000,
      idempotencyKey: "k1",
    });
    expect(badGateway.isError).toBe(true);
  });
});
