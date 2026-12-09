import { describe, expect, test } from "bun:test";
import type { Database } from "../src/db/client";
import type { AgentModelPolicy } from "../src/routing/model-policy";
import {
  CredentialKeyPool,
  computeRunCostMinor,
  ResilientModelRouter,
} from "../src/routing/resilient-router";

/**
 * SEC-01: model budget reservations must settle deterministically on completion and failure.
 *
 * - Free/local tiers settle at `actualMinor: 0` with `status: "settled"` and `settledAt` populated.
 * - Paid tiers settle at the computed minor-unit cost from provider token usage; only a paid
 *   completion that omits usage remains `"reserved"` for reconciliation.
 * - Failure paths before completion (4xx, 5xx/exhausted, timeout, abort) settle at `actualMinor: 0`
 *   so reservations do not leak as permanently `"reserved"`.
 */

type Reservation = {
  runId: string;
  maximumMinor: number;
  currency: string;
  actualMinor: number | null;
  status: string;
};

type ReservationUpdate = {
  status: string;
  actualMinor: number | null;
  settledAt: Date | null;
};

function mockDatabase() {
  const inserts: Reservation[] = [];
  const updates: ReservationUpdate[] = [];
  const db = {
    insert: () => ({
      values: (values: {
        runId: string;
        maximumMinor: number;
        currency: string;
        status: string;
      }) => {
        inserts.push({ ...values, actualMinor: null });
        return {
          returning: () =>
            Promise.resolve([{ id: "res-1", ...values, actualMinor: null }]),
        };
      },
    }),
    update: () => ({
      set: (values: {
        status?: string;
        actualMinor?: number | null;
        settledAt?: Date | null;
      }) => {
        updates.push({
          status: String(values.status ?? ""),
          actualMinor: values.actualMinor ?? null,
          settledAt: values.settledAt ?? null,
        });
        return { where: () => Promise.resolve(undefined) };
      },
    }),
    select: () => ({
      from: () => ({
        where: () => Promise.resolve([]),
      }),
    }),
  } as unknown as Database;
  return { db, inserts, updates };
}

const policy: AgentModelPolicy = {
  primary: { accountId: "acc-001", modelId: "gemini-2.5-flash" },
  fallbacks: [],
  allowPaidFallback: false,
  maxRunCostMinor: 5000,
  currency: "USD",
};

function routerWith(fetcher: typeof fetch) {
  const pool = new CredentialKeyPool();
  pool.registerKey("gemini", "key-1", "acc-001");
  return new ResilientModelRouter(pool, {
    fetcher,
    enableDailyRefresh: false,
  });
}

describe("SEC-01: model budget is reserved before the call and settled after it", () => {
  test("a successful free-tier run settles at actualMinor 0 with settledAt populated", async () => {
    const { db, inserts, updates } = mockDatabase();
    const fetcher = (async () =>
      Response.json({
        choices: [{ message: { content: "answered" } }],
      })) as unknown as typeof fetch;
    const router = routerWith(fetcher);

    const result = await router.complete({
      prompt: "hello",
      policy,
      database: db,
      runId: "run-1",
    });

    expect(result.content).toBe("answered");
    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({
      runId: "run-1",
      maximumMinor: 5000,
      currency: "USD",
      status: "reserved",
    });
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({
      status: "settled",
      actualMinor: 0,
    });
    expect(updates[0]!.settledAt).toBeInstanceOf(Date);
  });

  test("a successful paid tier-4 run settles with computed token usage cost", async () => {
    const { db, inserts, updates } = mockDatabase();
    const fetcher = (async () =>
      Response.json({
        content: [{ type: "text", text: "paid answer" }],
        usage: { input_tokens: 10_000, output_tokens: 2_000 },
      })) as unknown as typeof fetch;
    const pool = new CredentialKeyPool();
    pool.registerKey("anthropic", "anth-key-1", "acc-paid");
    const router = new ResilientModelRouter(pool, {
      fetcher,
      enableDailyRefresh: false,
    });
    const paidPolicy: AgentModelPolicy = {
      primary: {
        accountId: "acc-paid",
        modelId: "claude-3-5-sonnet-20241022",
      },
      fallbacks: [],
      allowPaidFallback: true,
      maxRunCostMinor: 5000,
      currency: "USD",
    };

    const result = await router.complete({
      prompt: "analyze",
      policy: paidPolicy,
      database: db,
      runId: "run-paid-1",
    });

    expect(result.content).toBe("paid answer");
    expect(inserts).toHaveLength(1);
    expect(updates).toHaveLength(1);
    // (10_000 * 300 + 2_000 * 1500) / 1_000_000 = 6 minor units
    expect(updates[0]).toMatchObject({
      status: "settled",
      actualMinor: 6,
    });
    expect(updates[0]!.settledAt).toBeInstanceOf(Date);
  });

  test("a paid tier-4 run without usage stays reserved for reconciliation", async () => {
    const { db, updates } = mockDatabase();
    const fetcher = (async () =>
      Response.json({
        content: [{ type: "text", text: "no usage reported" }],
      })) as unknown as typeof fetch;
    const pool = new CredentialKeyPool();
    pool.registerKey("anthropic", "anth-key-1", "acc-paid");
    const router = new ResilientModelRouter(pool, {
      fetcher,
      enableDailyRefresh: false,
    });
    const paidPolicy: AgentModelPolicy = {
      primary: {
        accountId: "acc-paid",
        modelId: "claude-3-5-sonnet-20241022",
      },
      fallbacks: [],
      allowPaidFallback: true,
      maxRunCostMinor: 5000,
      currency: "USD",
    };

    await router.complete({
      prompt: "analyze",
      policy: paidPolicy,
      database: db,
      runId: "run-paid-no-usage",
    });

    expect(updates).toHaveLength(1);
    expect(updates[0]).toEqual({
      status: "reserved",
      actualMinor: null,
      settledAt: null,
    });
  });

  test("a run that exhausted every model settles at actualMinor 0 without leaking reserved status", async () => {
    const { db, inserts, updates } = mockDatabase();
    const fetcher = (async () =>
      new Response("service unavailable", {
        status: 503,
      })) as unknown as typeof fetch;
    const router = routerWith(fetcher);

    await expect(
      router.complete({
        prompt: "hello",
        policy,
        database: db,
        runId: "run-2",
      }),
    ).rejects.toThrow();

    expect(inserts).toHaveLength(1);
    expect(inserts[0]!.status).toBe("reserved");
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({
      status: "settled",
      actualMinor: 0,
    });
    expect(updates[0]!.settledAt).toBeInstanceOf(Date);
  });

  test("a timed-out run settles at actualMinor 0 without leaking reserved status", async () => {
    const { db, inserts, updates } = mockDatabase();
    const fetcher = (async (_url: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      })) as unknown as typeof fetch;
    const router = routerWith(fetcher);

    await expect(
      router.complete({
        prompt: "hello",
        policy,
        database: db,
        runId: "run-timeout",
        timeoutMs: 15,
      }),
    ).rejects.toThrow(/timeout|exhausted/i);

    expect(inserts).toHaveLength(1);
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({
      status: "settled",
      actualMinor: 0,
    });
    expect(updates[0]!.settledAt).toBeInstanceOf(Date);
  });

  test("a paid tier-4 post-dispatch failure stays reserved (no actualMinor 0 settlement)", async () => {
    const { db, inserts, updates } = mockDatabase();
    const fetcher = (async () =>
      new Response("service unavailable", {
        status: 503,
      })) as unknown as typeof fetch;
    const pool = new CredentialKeyPool();
    pool.registerKey("anthropic", "anth-key-1", "acc-paid");
    const router = new ResilientModelRouter(pool, {
      fetcher,
      enableDailyRefresh: false,
    });
    const paidPolicy: AgentModelPolicy = {
      primary: {
        accountId: "acc-paid",
        modelId: "claude-3-5-sonnet-20241022",
      },
      fallbacks: [],
      allowPaidFallback: true,
      maxRunCostMinor: 5000,
      currency: "USD",
    };

    await expect(
      router.complete({
        prompt: "analyze",
        policy: paidPolicy,
        database: db,
        runId: "run-paid-fail",
      }),
    ).rejects.toThrow();

    expect(inserts).toHaveLength(1);
    expect(inserts[0]!.status).toBe("reserved");
    // Paid tier-4 post-dispatch failure must NOT settle to actualMinor 0
    expect(updates).toHaveLength(0);
  });

  test("computeRunCostMinor handles free, local, paid, fractional, and missing usage cases", () => {
    expect(
      computeRunCostMinor(
        { tier: 1, provider: "gemini" },
        { inputTokens: 50_000, outputTokens: 10_000 },
      ),
    ).toBe(0);
    expect(
      computeRunCostMinor(
        { tier: 2, provider: "ollama" },
        { inputTokens: 100_000, outputTokens: 50_000 },
      ),
    ).toBe(0);
    expect(
      computeRunCostMinor(
        {
          tier: 4,
          provider: "anthropic",
          pricing: { inputMinorPerMillion: 300, outputMinorPerMillion: 1500 },
        },
        { inputTokens: 100, outputTokens: 50 },
      ),
    ).toBe(1);
    expect(
      computeRunCostMinor(
        { tier: 4, provider: "anthropic" },
        { inputTokens: 0, outputTokens: 0 },
      ),
    ).toBe(0);
    expect(
      computeRunCostMinor({ tier: 4, provider: "anthropic" }, null),
    ).toBeNull();
  });

  test("no budget is reserved when the policy carries no cost cap", async () => {
    const { db, inserts, updates } = mockDatabase();
    const fetcher = (async () =>
      Response.json({
        choices: [{ message: { content: "answered" } }],
      })) as unknown as typeof fetch;
    const router = routerWith(fetcher);

    await router.complete({
      prompt: "hello",
      policy: { ...policy, maxRunCostMinor: 0 },
      database: db,
      runId: "run-3",
    });

    expect(inserts).toHaveLength(0);
    expect(updates).toHaveLength(0);
  });

  test("a reservation that cannot be written stops the run before any model is called", async () => {
    let called = 0;
    const failing = {
      insert: () => ({
        values: () => ({
          returning: () =>
            Promise.reject(new Error("budget table unavailable")),
        }),
      }),
      update: () => ({
        set: () => ({ where: () => Promise.resolve(undefined) }),
      }),
      select: () => ({
        from: () => ({
          where: () => Promise.resolve([]),
        }),
      }),
    } as unknown as Database;
    const fetcher = (async () => {
      called += 1;
      return Response.json({ choices: [{ message: { content: "answered" } }] });
    }) as unknown as typeof fetch;
    const router = routerWith(fetcher);

    await expect(
      router.complete({
        prompt: "hello",
        policy,
        database: failing,
        runId: "run-4",
      }),
    ).rejects.toThrow("budget table unavailable");
    expect(called).toBe(0);
  });
});
