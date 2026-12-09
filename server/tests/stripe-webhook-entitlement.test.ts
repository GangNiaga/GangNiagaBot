import { describe, expect, test } from "bun:test";
import { createApp } from "../src/app";
import {
  type BillingEntitlementStatus,
  type BillingTransactionRecord,
  evaluateCompanyBillingEntitlement,
  getCompanyBillingEntitlement,
  isCompanyEntitled,
} from "../src/billing/entitlement";
import { loadConfig } from "../src/config";
import {
  createInMemoryStripeWebhookStore,
  createStripeWebhookRoutes,
  signStripeWebhookPayload,
  verifyStripeWebhookSignature,
} from "../src/routes/stripe-webhook";

const TEST_SECRET = "whsec_test_gangniaga_b2b_secret_1234567890";
const FIXED_NOW_MS = Date.parse("2026-12-08T12:00:00.000Z");
const FIXED_NOW_SECONDS = Math.floor(FIXED_NOW_MS / 1000);

const BASE_ENV = {
  DATABASE_URL: "postgres://openbot:openbot@localhost:5432/openbot",
  KEY_ENCRYPTION_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
  GOOGLE_OAUTH_CLIENT_ID: "google-client-id",
  GOOGLE_OAUTH_CLIENT_SECRET: "google-client-secret",
  BETTER_AUTH_SECRET: "a-long-enough-local-development-auth-secret",
  BETTER_AUTH_URL: "http://localhost:3001",
  INITIAL_ADMIN_EMAILS: "admin@openbot.test",
  INTELLIGENCE_API_URL: "http://localhost:7100",
  INTELLIGENCE_GATEWAY_WS_URL: "ws://localhost:7103",
  INTELLIGENCE_API_KEY: "tenant-api-key",
  COPILOTKIT_LICENSE_TOKEN: "license-token",
  MANAGED_AGENT_AG_UI_URL: "http://localhost:4200/ag-ui",
  MANAGED_AGENT_TOKEN: "managed-agent-token",
};

function makeInvoicePaidPayload(
  overrides: {
    eventId?: string;
    invoiceId?: string;
    companyId?: string;
    amountPaid?: number;
    currency?: string;
    periodEndSeconds?: number;
    planId?: string;
  } = {},
): string {
  return JSON.stringify({
    id: overrides.eventId ?? "evt_invoice_paid_1",
    object: "event",
    api_version: "2025-02-24.acacia",
    created: FIXED_NOW_SECONDS,
    livemode: false,
    type: "invoice.paid",
    data: {
      object: {
        id: overrides.invoiceId ?? "in_b2b_001",
        status: "paid",
        amount_paid: overrides.amountPaid ?? 29900,
        currency: overrides.currency ?? "myr",
        customer_email: "finance@acme.my",
        customer_name: "Acme Sdn Bhd",
        subscription: "sub_b2b_001",
        billing_reason: "subscription_cycle",
        status_transitions: { paid_at: FIXED_NOW_SECONDS },
        period_end:
          overrides.periodEndSeconds ?? FIXED_NOW_SECONDS + 30 * 24 * 60 * 60,
        metadata: {
          company_id: overrides.companyId ?? "comp_acme_01",
          plan_id: overrides.planId ?? "gangniaga_pro_monthly",
        },
      },
    },
  });
}

function makeInvoiceFailedPayload(
  overrides: {
    eventId?: string;
    invoiceId?: string;
    companyId?: string;
    amountDue?: number;
    currency?: string;
  } = {},
): string {
  return JSON.stringify({
    id: overrides.eventId ?? "evt_invoice_failed_1",
    object: "event",
    created: FIXED_NOW_SECONDS + 10,
    livemode: false,
    type: "invoice.payment_failed",
    data: {
      object: {
        id: overrides.invoiceId ?? "in_b2b_001",
        status: "open",
        amount_due: overrides.amountDue ?? 15000,
        currency: overrides.currency ?? "myr",
        customer_email: "finance@acme.my",
        subscription: "sub_b2b_001",
        last_finalization_error: { message: "Card declined" },
        metadata: {
          company_id: overrides.companyId ?? "comp_acme_01",
        },
      },
    },
  });
}

function makeChargeRefundedPayload(
  overrides: {
    eventId?: string;
    chargeId?: string;
    invoiceId?: string;
    paymentIntentId?: string;
    companyId?: string;
    amount?: number;
    amountRefunded?: number;
    currency?: string;
  } = {},
): string {
  return JSON.stringify({
    id: overrides.eventId ?? "evt_charge_refunded_1",
    object: "event",
    created: FIXED_NOW_SECONDS + 20,
    livemode: false,
    type: "charge.refunded",
    data: {
      object: {
        id: overrides.chargeId ?? "ch_b2b_001",
        invoice: overrides.invoiceId ?? "in_b2b_001",
        payment_intent: overrides.paymentIntentId ?? "pi_b2b_001",
        amount: overrides.amount ?? 29900,
        amount_refunded: overrides.amountRefunded ?? 29900,
        currency: overrides.currency ?? "myr",
        created: FIXED_NOW_SECONDS,
        metadata: {
          company_id: overrides.companyId ?? "comp_acme_01",
        },
      },
    },
  });
}

describe("verifyStripeWebhookSignature", () => {
  test("accepts valid HMAC-SHA256 signature within 300s tolerance", () => {
    const rawBody = makeInvoicePaidPayload();
    const header = signStripeWebhookPayload(
      rawBody,
      TEST_SECRET,
      FIXED_NOW_SECONDS - 120,
    );
    const result = verifyStripeWebhookSignature(rawBody, header, TEST_SECRET, {
      nowMs: FIXED_NOW_MS,
    });
    expect(result).toEqual({ ok: true, timestamp: FIXED_NOW_SECONDS - 120 });
  });

  test("rejects missing, tampered, and expired signatures", () => {
    const rawBody = makeInvoicePaidPayload();
    expect(
      verifyStripeWebhookSignature(rawBody, null, TEST_SECRET, {
        nowMs: FIXED_NOW_MS,
      }),
    ).toMatchObject({ ok: false, code: "missing_signature" });

    const validHeader = signStripeWebhookPayload(
      rawBody,
      TEST_SECRET,
      FIXED_NOW_SECONDS,
    );
    expect(
      verifyStripeWebhookSignature(`${rawBody} `, validHeader, TEST_SECRET, {
        nowMs: FIXED_NOW_MS,
      }),
    ).toMatchObject({ ok: false, code: "invalid_signature" });

    const expiredHeader = signStripeWebhookPayload(
      rawBody,
      TEST_SECRET,
      FIXED_NOW_SECONDS - 301,
    );
    expect(
      verifyStripeWebhookSignature(rawBody, expiredHeader, TEST_SECRET, {
        nowMs: FIXED_NOW_MS,
      }),
    ).toMatchObject({ ok: false, code: "expired_timestamp" });
  });
});

describe("POST /api/stripe/webhook route contract", () => {
  test("fails closed with 503 when STRIPE_WEBHOOK_SECRET is absent", async () => {
    const store = createInMemoryStripeWebhookStore();
    const route = createStripeWebhookRoutes({
      webhookSecret: () => undefined,
      store,
      nowMs: () => FIXED_NOW_MS,
    });

    const rawBody = makeInvoicePaidPayload();
    const response = await route.request("/", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "stripe-signature": signStripeWebhookPayload(
          rawBody,
          TEST_SECRET,
          FIXED_NOW_SECONDS,
        ),
      },
      body: rawBody,
    });

    expect(response.status).toBe(503);
    expect(store.events.size).toBe(0);
    expect(store.transactions.size).toBe(0);
  });

  test("rejects forged or expired signatures with 401 and does not write ledger", async () => {
    const store = createInMemoryStripeWebhookStore();
    const route = createStripeWebhookRoutes({
      webhookSecret: TEST_SECRET,
      store,
      nowMs: () => FIXED_NOW_MS,
    });

    const rawBody = makeInvoicePaidPayload();
    const forgedResponse = await route.request("/", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "stripe-signature": `t=${FIXED_NOW_SECONDS},v1=${"0".repeat(64)}`,
      },
      body: rawBody,
    });
    expect(forgedResponse.status).toBe(401);
    expect(await forgedResponse.json()).toMatchObject({
      code: "invalid_signature",
    });

    const expiredResponse = await route.request("/", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "stripe-signature": signStripeWebhookPayload(
          rawBody,
          TEST_SECRET,
          FIXED_NOW_SECONDS - 305,
        ),
      },
      body: rawBody,
    });
    expect(expiredResponse.status).toBe(401);
    expect(await expiredResponse.json()).toMatchObject({
      code: "expired_timestamp",
    });

    expect(store.events.size).toBe(0);
    expect(store.transactions.size).toBe(0);
  });

  test("persists verified invoice.paid and deduplicates replay deliveries", async () => {
    const store = createInMemoryStripeWebhookStore();
    const route = createStripeWebhookRoutes({
      webhookSecret: TEST_SECRET,
      store,
      nowMs: () => FIXED_NOW_MS,
    });

    const rawBody = makeInvoicePaidPayload();
    const sig = signStripeWebhookPayload(
      rawBody,
      TEST_SECRET,
      FIXED_NOW_SECONDS,
    );

    const first = await route.request("/", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "stripe-signature": sig,
      },
      body: rawBody,
    });
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as Record<string, unknown>;
    expect(firstBody.received).toBe(true);
    expect(firstBody.duplicate).toBe(false);
    expect(firstBody.transactionStatus).toBe("paid");
    expect(store.events.size).toBe(1);
    expect(store.transactions.size).toBe(1);

    // Raw customer PII must not be persisted in payment_events.payload
    const savedEvent = [...store.events.values()][0]!;
    expect(JSON.stringify(savedEvent.payload)).not.toContain("finance@acme.my");

    // Replay of the exact same Stripe event is a 200 idempotent no-op
    const replay = await route.request("/", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "stripe-signature": sig,
      },
      body: rawBody,
    });
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({
      received: true,
      duplicate: true,
      eventId: "evt_invoice_paid_1",
    });
    expect(store.events.size).toBe(1);
    expect(store.transactions.size).toBe(1);
  });

  test("late failure cannot downgrade paid transaction, amount, or paidAt", async () => {
    const store = createInMemoryStripeWebhookStore();
    const route = createStripeWebhookRoutes({
      webhookSecret: TEST_SECRET,
      store,
      nowMs: () => FIXED_NOW_MS,
    });

    const paidRaw = makeInvoicePaidPayload({
      eventId: "evt_paid_first",
      invoiceId: "in_race_001",
      amountPaid: 29900,
    });
    const paidRes = await route.request("/", {
      method: "POST",
      headers: {
        "stripe-signature": signStripeWebhookPayload(
          paidRaw,
          TEST_SECRET,
          FIXED_NOW_SECONDS,
        ),
      },
      body: paidRaw,
    });
    expect(paidRes.status).toBe(200);

    const originalTxn = store.transactions.get("stripe:in_race_001")!;
    expect(originalTxn.status).toBe("paid");
    expect(originalTxn.amount).toBe(29900);
    expect(originalTxn.paidAt).toBeInstanceOf(Date);

    // Late invoice.payment_failed arrives for the same invoice with a different amount
    const lateFailedRaw = makeInvoiceFailedPayload({
      eventId: "evt_failed_late",
      invoiceId: "in_race_001",
      amountDue: 11100,
    });
    const failedRes = await route.request("/", {
      method: "POST",
      headers: {
        "stripe-signature": signStripeWebhookPayload(
          lateFailedRaw,
          TEST_SECRET,
          FIXED_NOW_SECONDS,
        ),
      },
      body: lateFailedRaw,
    });
    expect(failedRes.status).toBe(200);
    expect(await failedRes.json()).toMatchObject({
      duplicate: false,
      transactionStatus: "paid",
    });

    const afterTxn = store.transactions.get("stripe:in_race_001")!;
    expect(afterTxn.status).toBe("paid");
    expect(afterTxn.amount).toBe(29900);
    expect(afterTxn.paidAt).toEqual(originalTxn.paidAt);

    // Entitlement remains active despite late failure
    const entitlement = await getCompanyBillingEntitlement(
      store,
      "comp_acme_01",
      new Date(FIXED_NOW_MS),
    );
    expect(entitlement.entitled).toBe(true);
    expect(entitlement.status).toBe("active");
  });

  test("refund is terminal and revokes company entitlement even if a late paid event arrives", async () => {
    const store = createInMemoryStripeWebhookStore();
    const route = createStripeWebhookRoutes({
      webhookSecret: TEST_SECRET,
      store,
      nowMs: () => FIXED_NOW_MS,
    });

    const postSigned = (rawBody: string) =>
      route.request("/", {
        method: "POST",
        headers: {
          "stripe-signature": signStripeWebhookPayload(
            rawBody,
            TEST_SECRET,
            FIXED_NOW_SECONDS,
          ),
        },
        body: rawBody,
      });

    expect(
      (await postSigned(makeInvoicePaidPayload({ invoiceId: "in_ref_001" })))
        .status,
    ).toBe(200);
    expect(
      await isCompanyEntitled(store, "comp_acme_01", new Date(FIXED_NOW_MS)),
    ).toBe(true);

    const refundRes = await postSigned(
      makeChargeRefundedPayload({
        eventId: "evt_ref_001",
        invoiceId: "in_ref_001",
      }),
    );
    expect(refundRes.status).toBe(200);
    expect(await refundRes.json()).toMatchObject({
      transactionStatus: "refunded",
    });

    // Late paid event for the same refunded invoice must NOT un-refund it
    const latePaidRes = await postSigned(
      makeInvoicePaidPayload({
        eventId: "evt_paid_after_refund",
        invoiceId: "in_ref_001",
      }),
    );
    expect(latePaidRes.status).toBe(200);
    expect(await latePaidRes.json()).toMatchObject({
      transactionStatus: "refunded",
    });

    const entitlement = await getCompanyBillingEntitlement(
      store,
      "comp_acme_01",
      new Date(FIXED_NOW_MS),
    );
    expect(entitlement.entitled).toBe(false);
    expect(entitlement.status).toBe("refunded");
  });

  test("rejects tenant or currency conflict on the same gateway transaction with 409", async () => {
    const store = createInMemoryStripeWebhookStore();
    const route = createStripeWebhookRoutes({
      webhookSecret: TEST_SECRET,
      store,
      nowMs: () => FIXED_NOW_MS,
    });

    const postSigned = (rawBody: string) =>
      route.request("/", {
        method: "POST",
        headers: {
          "stripe-signature": signStripeWebhookPayload(
            rawBody,
            TEST_SECRET,
            FIXED_NOW_SECONDS,
          ),
        },
        body: rawBody,
      });

    expect(
      (
        await postSigned(
          makeInvoicePaidPayload({
            eventId: "evt_tenant_a",
            invoiceId: "in_shared_001",
            companyId: "comp_a",
          }),
        )
      ).status,
    ).toBe(200);

    const conflictRes = await postSigned(
      makeInvoicePaidPayload({
        eventId: "evt_tenant_b",
        invoiceId: "in_shared_001",
        companyId: "comp_b",
      }),
    );
    expect(conflictRes.status).toBe(409);
    // Conflicting event must not be recorded as processed
    expect(store.events.has("stripe:evt_tenant_b")).toBe(false);
  });

  test("subscription checkout.session.completed records audit event without duplicating transaction row", async () => {
    const store = createInMemoryStripeWebhookStore();
    const route = createStripeWebhookRoutes({
      webhookSecret: TEST_SECRET,
      store,
      nowMs: () => FIXED_NOW_MS,
    });

    const rawBody = JSON.stringify({
      id: "evt_checkout_sub_1",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_sub_001",
          mode: "subscription",
          invoice: "in_sub_001",
          payment_status: "paid",
          amount_total: 29900,
          currency: "myr",
          metadata: { company_id: "comp_acme_01" },
        },
      },
    });

    const res = await route.request("/", {
      method: "POST",
      headers: {
        "stripe-signature": signStripeWebhookPayload(
          rawBody,
          TEST_SECRET,
          FIXED_NOW_SECONDS,
        ),
      },
      body: rawBody,
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      received: true,
      duplicate: false,
      transactionRowId: null,
      transactionStatus: null,
    });
    expect(store.events.size).toBe(1);
    expect(store.transactions.size).toBe(0);
  });
});

describe("createApp wiring for /api/stripe/webhook", () => {
  test("mounts /api/stripe/webhook ahead of browser CSRF origin guard without relaxing other /api routes", async () => {
    const store = createInMemoryStripeWebhookStore();
    const config = loadConfig(BASE_ENV);
    const app = createApp(
      config,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      {
        stripeWebhook: {
          webhookSecret: TEST_SECRET,
          store,
          nowMs: () => FIXED_NOW_MS,
        },
      },
    );

    const rawBody = makeInvoicePaidPayload({
      eventId: "evt_app_mount_1",
      invoiceId: "in_app_mount_1",
    });

    // Even if cross-site browser headers are present, signed Stripe webhook is validated by HMAC, not CSRF cookies
    const webhookRes = await app.request("/api/stripe/webhook", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://external.example",
        "sec-fetch-site": "cross-site",
        "stripe-signature": signStripeWebhookPayload(
          rawBody,
          TEST_SECRET,
          FIXED_NOW_SECONDS,
        ),
      },
      body: rawBody,
    });
    expect(webhookRes.status).toBe(200);
    expect(await webhookRes.json()).toMatchObject({
      received: true,
      transactionStatus: "paid",
    });

    // Other /api mutations remain protected by createOriginGuard (403)
    const otherApiRes = await app.request("/api/me/onboarding", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://external.example",
        "sec-fetch-site": "cross-site",
      },
      body: "{}",
    });
    expect(otherApiRes.status).toBe(403);
  });
});

describe("evaluateCompanyBillingEntitlement", () => {
  const now = new Date("2026-12-08T12:00:00.000Z");

  function makeRecord(
    overrides: Partial<BillingTransactionRecord> = {},
  ): BillingTransactionRecord {
    return {
      id: "txn_1",
      companyId: "comp_acme_01",
      gateway: "stripe",
      gatewayTxnId: "in_001",
      status: "paid",
      amount: 29900,
      amountUnit: "minor",
      currency: "MYR",
      paidAt: new Date("2026-12-01T00:00:00.000Z"),
      expiredAt: new Date("2027-01-01T00:00:00.000Z"),
      createdAt: new Date("2026-12-01T00:00:00.000Z"),
      metadata: { plan_id: "gangniaga_pro_monthly" },
      ...overrides,
    };
  }

  test("returns inactive when no billing records exist", () => {
    const result = evaluateCompanyBillingEntitlement([], now);
    expect(result.entitled).toBe(false);
    expect(result.status).toBe("inactive");
    expect(result.reason).toBe("no_billing_records");
  });

  test("returns active only for valid paid transaction inside subscription period", () => {
    const result = evaluateCompanyBillingEntitlement([makeRecord()], now);
    expect(result.entitled).toBe(true);
    expect(result.status).toBe("active");
    expect(result.activeTransactionId).toBe("txn_1");
    expect(result.planId).toBe("gangniaga_pro_monthly");
  });

  test("denies access when paid subscription period has ended", () => {
    const result = evaluateCompanyBillingEntitlement(
      [
        makeRecord({
          expiredAt: new Date("2026-12-08T12:00:00.000Z"),
        }),
      ],
      now,
    );
    expect(result.entitled).toBe(false);
    expect(result.status).toBe("expired");
    expect(result.reason).toBe("subscription_period_ended");
  });

  test("denies access for pending, processing, failed, expired, and refunded rows", () => {
    const cases: Array<{
      status: BillingTransactionRecord["status"];
      expectedStatus: BillingEntitlementStatus;
    }> = [
      { status: "pending", expectedStatus: "pending" },
      { status: "processing", expectedStatus: "pending" },
      { status: "failed", expectedStatus: "failed" },
      { status: "expired", expectedStatus: "expired" },
      { status: "refunded", expectedStatus: "refunded" },
    ];

    for (const c of cases) {
      const result = evaluateCompanyBillingEntitlement(
        [
          makeRecord({
            status: c.status,
            paidAt:
              c.status === "refunded"
                ? new Date("2026-12-01T00:00:00.000Z")
                : null,
          }),
        ],
        now,
      );
      expect(result.entitled).toBe(false);
      expect(result.status).toBe(c.expectedStatus);
    }
  });

  test("isolates tenant entitlement strictly by companyId", async () => {
    const store = createInMemoryStripeWebhookStore();
    const route = createStripeWebhookRoutes({
      webhookSecret: TEST_SECRET,
      store,
      nowMs: () => FIXED_NOW_MS,
    });

    const rawBody = makeInvoicePaidPayload({
      companyId: "comp_paid_only",
      invoiceId: "in_iso_001",
    });
    const res = await route.request("/", {
      method: "POST",
      headers: {
        "stripe-signature": signStripeWebhookPayload(
          rawBody,
          TEST_SECRET,
          FIXED_NOW_SECONDS,
        ),
      },
      body: rawBody,
    });
    expect(res.status).toBe(200);

    expect(
      await isCompanyEntitled(store, "comp_paid_only", new Date(FIXED_NOW_MS)),
    ).toBe(true);
    const otherCompany = await getCompanyBillingEntitlement(
      store,
      "comp_unpaid_other",
      new Date(FIXED_NOW_MS),
    );
    expect(otherCompany.entitled).toBe(false);
    expect(otherCompany.status).toBe("inactive");
  });
});
