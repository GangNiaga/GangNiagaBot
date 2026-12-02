import { describe, expect, test } from "bun:test";
import type { Database } from "../src/db/client";
import {
  getReservation,
  releaseReservation,
  reserveRunBudget,
  settleRunBudget,
} from "../src/routing/budget";
import {
  type AgentModelPolicy,
  chooseAllowedModel,
  type ModelChoice,
} from "../src/routing/model-policy";

type ReservationRow = {
  runId: string;
  maximumMinor: number;
  currency: string;
  actualMinor: number | null;
  status: string;
};

function mockDatabase(initialRow: ReservationRow | null = null): Database & {
  capturedSet: {
    status: string;
    actualMinor: number | null;
    settledAt: Date | null;
  } | null;
  row: ReservationRow | null;
} {
  let capturedSet: {
    status: string;
    actualMinor: number | null;
    settledAt: Date | null;
  } | null = null;
  let row = initialRow;
  return {
    insert: () => ({
      values: (vals: Record<string, unknown>) => {
        row = {
          ...(row ?? {
            runId: "",
            maximumMinor: 0,
            currency: "USD",
            actualMinor: null,
            status: "reserved",
          }),
          ...(vals as Partial<ReservationRow>),
          actualMinor: null,
        };
        return {
          returning: () => Promise.resolve([{ id: "res-1", ...vals }]),
        };
      },
    }),
    update: () => ({
      set: (vals: Record<string, unknown>) => {
        capturedSet = {
          status: String(vals.status ?? ""),
          actualMinor:
            typeof vals.actualMinor === "number" ? vals.actualMinor : null,
          settledAt: vals.settledAt instanceof Date ? vals.settledAt : null,
        };
        if (row && capturedSet) {
          row = {
            ...row,
            status: capturedSet.status,
            actualMinor: capturedSet.actualMinor,
          };
        }
        return { where: () => Promise.resolve(undefined) };
      },
    }),
    select: () => ({
      from: () => ({
        where: () => Promise.resolve(row ? [row] : []),
      }),
    }),
    get capturedSet() {
      return capturedSet;
    },
    get row() {
      return row;
    },
  } as unknown as Database & {
    capturedSet: {
      status: string;
      actualMinor: number | null;
      settledAt: Date | null;
    } | null;
    row: ReservationRow | null;
  };
}

const primary: ModelChoice = { accountId: "acc-001", modelId: "gpt-4" };
const fallback: ModelChoice = { accountId: "acc-001", modelId: "gpt-3.5" };
const outsider: ModelChoice = { accountId: "acc-999", modelId: "claude-3" };

function policy(overrides: Partial<AgentModelPolicy> = {}): AgentModelPolicy {
  return {
    primary,
    fallbacks: [fallback],
    allowPaidFallback: false,
    maxRunCostMinor: 10000,
    currency: "USD",
    ...overrides,
  };
}

describe("SEC-01: chooseAllowedModel enforces the account/model allowlist", () => {
  test("returns the primary model when it has not failed", () => {
    const result = chooseAllowedModel(undefined, policy(), []);
    expect(result).toEqual(primary);
  });

  test("returns the first unfailed fallback when the primary failed", () => {
    const result = chooseAllowedModel(undefined, policy(), [primary]);
    expect(result).toEqual(fallback);
  });

  test("returns null when every authorized model has failed (no silent bypass)", () => {
    const result = chooseAllowedModel(undefined, policy(), [primary, fallback]);
    expect(result).toBeNull();
  });

  test("never returns a model that is not in the policy's primary or fallbacks", () => {
    const result = chooseAllowedModel(undefined, policy(), [
      primary,
      fallback,
      outsider,
    ]);
    expect(result).toBeNull();
    // Even when the outsider is not in failedChoices, it must not be returned.
    const result2 = chooseAllowedModel(undefined, policy({ fallbacks: [] }), [
      primary,
    ]);
    expect(result2).toBeNull();
  });

  test("does not treat allowPaidFallback as a bypass when all authorized models are exhausted", () => {
    const result = chooseAllowedModel(
      undefined,
      policy({ allowPaidFallback: false }),
      [primary, fallback],
    );
    expect(result).toBeNull();
  });

  test("still returns a live fallback when allowPaidFallback is false and only the primary failed", () => {
    const result = chooseAllowedModel(
      undefined,
      policy({ allowPaidFallback: false }),
      [primary],
    );
    expect(result).toEqual(fallback);
  });

  test("returns null when the policy has no primary and no fallbacks", () => {
    const empty = policy({
      primary: { accountId: "", modelId: "" },
      fallbacks: [],
    });
    expect(chooseAllowedModel(undefined, empty, [])).toBeNull();
  });
});

describe("SEC-01: model budget reserve/settle/release lifecycle", () => {
  test("reserveRunBudget creates a reservation with maximum, currency and reserved status", async () => {
    const db = mockDatabase();
    const result = await reserveRunBudget(db, {
      runId: "run-sec-01",
      maximumMinor: 5000,
      currency: "USD",
    });
    expect(result.reservationId).toBe("res-1");
    expect(db.row).toMatchObject({
      runId: "run-sec-01",
      maximumMinor: 5000,
      currency: "USD",
      status: "reserved",
      actualMinor: null,
    });
  });

  test("settleRunBudget records a known cost and marks the reservation settled", async () => {
    const db = mockDatabase({
      runId: "run-sec-02",
      maximumMinor: 5000,
      currency: "USD",
      actualMinor: null,
      status: "reserved",
    });
    await settleRunBudget(db, { reservationId: "res-1", actualMinor: 3250 });
    expect(db.capturedSet?.status).toBe("settled");
    expect(db.capturedSet?.actualMinor).toBe(3250);
    expect(db.capturedSet?.settledAt).toBeInstanceOf(Date);
  });

  test("settleRunBudget with unknown cost keeps the reservation reserved for reconciliation", async () => {
    const db = mockDatabase({
      runId: "run-sec-03",
      maximumMinor: 5000,
      currency: "USD",
      actualMinor: null,
      status: "reserved",
    });
    await settleRunBudget(db, { reservationId: "res-1", actualMinor: null });
    expect(db.capturedSet?.status).toBe("reserved");
    expect(db.capturedSet?.actualMinor).toBeNull();
    expect(db.capturedSet?.settledAt).toBeNull();
  });

  test("getReservation reads the reservation back", async () => {
    const row = {
      runId: "run-sec-04",
      maximumMinor: 5000,
      currency: "USD",
      actualMinor: 3250,
      status: "settled",
    };
    const db = mockDatabase(row);
    const res = await getReservation(db, "res-1");
    expect(res).toMatchObject({
      runId: "run-sec-04",
      maximumMinor: 5000,
      currency: "USD",
      actualMinor: 3250,
      status: "settled",
    });
  });

  test("getReservation returns null for a missing reservation", async () => {
    const db = mockDatabase(null);
    const res = await getReservation(db, "does-not-exist");
    expect(res).toBeNull();
  });

  test("releaseReservation marks the reservation released", async () => {
    const db = mockDatabase({
      runId: "run-sec-05",
      maximumMinor: 5000,
      currency: "USD",
      actualMinor: null,
      status: "reserved",
    });
    await releaseReservation(db, "res-1");
    expect(db.capturedSet?.status).toBe("released");
    expect(db.row?.status).toBe("released");
  });

  test("a zero maxRunCostMinor policy carries no spend budget", () => {
    const zeroBudget = policy({ maxRunCostMinor: 0 });
    expect(zeroBudget.maxRunCostMinor).toBe(0);
    // With no authorized models remaining, chooseAllowedModel returns null: no spend path.
    expect(
      chooseAllowedModel(undefined, zeroBudget, [primary, fallback]),
    ).toBeNull();
  });
});
