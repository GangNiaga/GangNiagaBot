import { describe, expect, test } from "bun:test";
import type { Database } from "../src/db/client";
import type { AgentModelPolicy } from "../src/routing/model-policy";
import {
  CredentialKeyPool,
  ResilientModelRouter,
} from "../src/routing/resilient-router";

/**
 * SEC-01: a run whose cost never became known must stay open for reconciliation.
 *
 * A reserved run that never reports a cost is not a free run, and it is not a spent run either.
 * The reservation is left in `reserved` with no amount, so the money that was set aside is still
 * accounted for and the amount can be filled in once it is known.
 */

type Reservation = {
  runId: string;
  maximumMinor: number;
  currency: string;
  actualMinor: number | null;
  status: string;
};

function mockDatabase() {
  const inserts: Reservation[] = [];
  const updates: { status: string; actualMinor: number | null }[] = [];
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
      set: (values: { status?: string; actualMinor?: number | null }) => {
        updates.push({
          status: String(values.status ?? ""),
          actualMinor: values.actualMinor ?? null,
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
  test("a successful run reserves the maximum and leaves the cost open", async () => {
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
    expect(updates[0]).toEqual({ status: "reserved", actualMinor: null });
  });

  test("a run that exhausted every model leaves the reservation open for reconciliation", async () => {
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
    expect(updates[0]).toEqual({ status: "reserved", actualMinor: null });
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
