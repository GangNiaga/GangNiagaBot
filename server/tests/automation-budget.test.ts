import { describe, expect, test } from "bun:test";
import {
  BudgetCapExceededError,
  createRunBudget,
} from "../src/automation/budget";
import type { BudgetCaps } from "../src/automation/types";

function budget(caps: BudgetCaps = {}) {
  return createRunBudget(caps);
}

describe("createRunBudget - hard caps", () => {
  test("no caps means anything within reason can be reserved", async () => {
    const b = budget({});
    const reservation = await b.reserve({
      calls: 100,
      tokens: 10_000,
      cost: 50_000,
    });
    expect(reservation.calls).toBe(100);
    expect(reservation.tokens).toBe(10_000);
    expect(reservation.cost).toBe(50_000);
    expect(b.snapshot().calls).toBe(100);
  });

  test("a reservation within every cap is granted", async () => {
    const b = budget({
      maxCalls: 10,
      maxTokens: 100,
      maxCost: 1_000,
      maxConcurrency: 3,
    });
    const reservation = await b.reserve({
      calls: 4,
      tokens: 40,
      cost: 400,
      concurrency: 2,
    });
    expect(reservation.reservationId).toBeDefined();
    expect(b.snapshot().concurrency).toBe(2);
  });

  test("reservations accumulate until a cap, then the next is refused", async () => {
    const b = budget({ maxCalls: 5 });
    await b.reserve({ calls: 2 });
    await b.reserve({ calls: 3 });
    await expect(b.reserve({ calls: 1 })).rejects.toBeInstanceOf(
      BudgetCapExceededError,
    );
  });

  test("exceeding maxCalls names calls as breached and reserves nothing", async () => {
    const b = budget({ maxCalls: 3 });
    await b.reserve({ calls: 2 });
    try {
      await b.reserve({ calls: 2 });
    } catch (error) {
      expect(error).toBeInstanceOf(BudgetCapExceededError);
      const refused = error as BudgetCapExceededError;
      expect(refused.breached).toEqual(["calls"]);
      // Nothing was consumed by the refused reservation.
      expect(b.snapshot().calls).toBe(2);
      return;
    }
    throw new Error("expected BudgetCapExceededError");
  });

  test("exceeding maxTokens names tokens as breached", async () => {
    const b = budget({ maxTokens: 100 });
    await b.reserve({ tokens: 60 });
    try {
      await b.reserve({ tokens: 60 });
    } catch (error) {
      const refused = error as BudgetCapExceededError;
      expect(refused.breached).toEqual(["tokens"]);
      expect(b.snapshot().tokens).toBe(60);
      return;
    }
    throw new Error("expected BudgetCapExceededError");
  });

  test("exceeding maxCost names cost as breached", async () => {
    const b = budget({ maxCost: 500 });
    await b.reserve({ cost: 300 });
    try {
      await b.reserve({ cost: 300 });
    } catch (error) {
      const refused = error as BudgetCapExceededError;
      expect(refused.breached).toEqual(["cost"]);
      expect(b.snapshot().cost).toBe(300);
      return;
    }
    throw new Error("expected BudgetCapExceededError");
  });

  test("exceeding maxConcurrency names concurrency as breached", async () => {
    const b = budget({ maxConcurrency: 2 });
    await b.reserve({ concurrency: 2 });
    try {
      await b.reserve({ concurrency: 1 });
    } catch (error) {
      const refused = error as BudgetCapExceededError;
      expect(refused.breached).toEqual(["concurrency"]);
      expect(b.snapshot().concurrency).toBe(2);
      return;
    }
    throw new Error("expected BudgetCapExceededError");
  });

  test("a single reservation can breach several caps at once", async () => {
    const b = budget({ maxCalls: 1, maxTokens: 10 });
    try {
      await b.reserve({ calls: 5, tokens: 50 });
    } catch (error) {
      const refused = error as BudgetCapExceededError;
      expect(refused.breached.sort()).toEqual(["calls", "tokens"]);
      return;
    }
    throw new Error("expected BudgetCapExceededError");
  });

  test("zero-amount reservation is granted and consumes nothing", async () => {
    const b = budget({ maxCalls: 1 });
    const reservation = await b.reserve({});
    expect(reservation.calls).toBe(0);
    expect(b.snapshot().calls).toBe(0);
  });
});

describe("createRunBudget - settle and release", () => {
  test("settle true-ups reserved usage to actual consumption", async () => {
    const b = budget({ maxCalls: 10 });
    const reservation = await b.reserve({ calls: 5 });
    expect(b.snapshot().calls).toBe(5);
    await b.settle(reservation.reservationId, {
      calls: 2,
      tokens: 0,
      cost: 0,
    });
    expect(b.snapshot().calls).toBe(2);
    expect(b.snapshot().concurrency).toBe(0);
  });

  test("settle releases concurrency even when actual is larger than reserved", async () => {
    const b = budget({ maxConcurrency: 3, maxCalls: 10 });
    const reservation = await b.reserve({ calls: 1, concurrency: 3 });
    expect(b.snapshot().concurrency).toBe(3);
    await b.settle(reservation.reservationId, {
      calls: 1,
      tokens: 0,
      cost: 0,
    });
    expect(b.snapshot().concurrency).toBe(0);
  });

  test("settling an unknown reservation is refused", async () => {
    const b = budget({});
    await expect(
      b.settle("no-such-reservation", { calls: 0, tokens: 0, cost: 0 }),
    ).rejects.toThrow(/No reservation found/);
  });

  test("releaseConcurrency frees in-flight without settling actuals", async () => {
    const b = budget({ maxConcurrency: 2 });
    const reservation = await b.reserve({ concurrency: 2 });
    expect(b.snapshot().concurrency).toBe(2);
    await b.releaseConcurrency(reservation.reservationId);
    expect(b.snapshot().concurrency).toBe(0);
    // A released reservation cannot be settled again.
    await expect(
      b.settle(reservation.reservationId, { calls: 0, tokens: 0, cost: 0 }),
    ).rejects.toThrow(/No reservation found/);
  });
});

describe("createRunBudget - approval before expansion", () => {
  test("requestExpansion within caps is allowed and needs no approval", () => {
    const b = budget({ maxCalls: 10 });
    const verdict = b.requestExpansion({ calls: 4 });
    expect(verdict.allowed).toBe(true);
    expect(verdict.requiresApproval).toBe(false);
    expect(verdict.breached).toEqual([]);
  });

  test("requestExpansion beyond a cap needs approval and names the cap", () => {
    const b = budget({ maxCalls: 10 });
    const verdict = b.requestExpansion({ calls: 12 });
    expect(verdict.allowed).toBe(false);
    expect(verdict.requiresApproval).toBe(true);
    expect(verdict.breached).toEqual(["calls"]);
  });

  test("requestExpansion names every breached cap at once", () => {
    const b = budget({ maxCalls: 5, maxTokens: 100 });
    const verdict = b.requestExpansion({ calls: 9, tokens: 200 });
    expect(verdict.breached.sort()).toEqual(["calls", "tokens"]);
    expect(verdict.requiresApproval).toBe(true);
  });

  test("approveExpansion raises caps atomically, then the previously refused reservation succeeds", async () => {
    const b = budget({ maxCalls: 3 });
    await b.reserve({ calls: 3 });
    await expect(b.reserve({ calls: 1 })).rejects.toBeInstanceOf(
      BudgetCapExceededError,
    );

    await b.approveExpansion({
      approver: "admin-1",
      caps: { maxCalls: 10 },
    });
    // The raise is atomic: every named cap is up at once.
    expect(b.snapshot().caps.maxCalls).toBe(10);
    const reservation = await b.reserve({ calls: 5 });
    expect(reservation.calls).toBe(5);
  });

  test("approveExpansion refuses an empty approver", async () => {
    const b = budget({ maxCalls: 3 });
    await expect(
      b.approveExpansion({ approver: "", caps: { maxCalls: 10 } }),
    ).rejects.toThrow(/non-empty approver/);
  });

  test("approveExpansion refuses a request that names no cap", async () => {
    const b = budget({ maxCalls: 3 });
    await expect(
      b.approveExpansion({ approver: "admin-1", caps: {} }),
    ).rejects.toThrow(/names no cap/);
  });

  test("approveExpansion refuses a negative cap", async () => {
    const b = budget({ maxCalls: 3 });
    await expect(
      b.approveExpansion({ approver: "admin-1", caps: { maxCalls: -1 } }),
    ).rejects.toThrow(/zero or greater/);
  });

  test("expansion does not change already-consumed usage", async () => {
    const b = budget({ maxCalls: 5 });
    await b.reserve({ calls: 4 });
    await b.approveExpansion({ approver: "admin-1", caps: { maxCalls: 100 } });
    expect(b.snapshot().calls).toBe(4);
  });
});
