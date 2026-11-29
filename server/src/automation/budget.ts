/**
 * Hard budget caps for one workflow run, enforced with atomic reservations.
 *
 * A run declares caps on calls, tokens, concurrency and cost when it starts. Before any step
 * consumes budget the runner reserves it atomically: every cap is checked at once and either the
 * whole reservation is granted or none of it is, so a step can never slip past a cap by racing
 * itself. Raising a cap (expansion) is a separate, approval-gated operation — a run that wants
 * more than its caps never expands silently.
 *
 * Nothing here owns a database or a clock source: it is a pure tracker over the numbers the runner
 * reports, so it can be unit-tested deterministically and backed by a store later without changing
 * its shape.
 */

import type {
  BudgetCaps,
  BudgetConsumption,
  BudgetReservation,
  ExpansionApproval,
  ExpansionVerdict,
} from "./types";

/** A reservation could not be granted because it would breach one or more hard caps. */
export class BudgetCapExceededError extends Error {
  readonly breached: Array<"calls" | "tokens" | "concurrency" | "cost">;
  constructor(
    breached: Array<"calls" | "tokens" | "concurrency" | "cost">,
    message: string,
  ) {
    super(message);
    this.name = "BudgetCapExceededError";
    this.breached = breached;
  }
}

/** A live reservation: what was reserved, keyed so it can be settled or released. */
interface LiveReservation {
  readonly reservationId: string;
  readonly calls: number;
  readonly tokens: number;
  readonly cost: number;
  readonly concurrency: number;
}

function nonNegative(value: number): number {
  return Math.max(0, value);
}

export function createRunBudget(caps: BudgetCaps = {}) {
  const reservations = new Map<string, LiveReservation>();
  let usedCalls = 0;
  let usedTokens = 0;
  let usedCost = 0;
  let inFlight = 0;

  let maxCalls: number | undefined =
    caps.maxCalls === undefined || caps.maxCalls < 0
      ? undefined
      : caps.maxCalls;
  let maxTokens: number | undefined =
    caps.maxTokens === undefined || caps.maxTokens < 0
      ? undefined
      : caps.maxTokens;
  let maxCost: number | undefined =
    caps.maxCost === undefined || caps.maxCost < 0 ? undefined : caps.maxCost;
  let maxConcurrency: number | undefined =
    caps.maxConcurrency === undefined || caps.maxConcurrency < 0
      ? undefined
      : caps.maxConcurrency;

  function breachedFor(
    calls: number,
    tokens: number,
    cost: number,
    concurrency: number,
  ): Array<"calls" | "tokens" | "concurrency" | "cost"> {
    const breached: Array<"calls" | "tokens" | "concurrency" | "cost"> = [];
    if (maxCalls !== undefined && usedCalls + calls > maxCalls)
      breached.push("calls");
    if (maxTokens !== undefined && usedTokens + tokens > maxTokens)
      breached.push("tokens");
    if (maxCost !== undefined && usedCost + cost > maxCost)
      breached.push("cost");
    if (maxConcurrency !== undefined && inFlight + concurrency > maxConcurrency)
      breached.push("concurrency");
    return breached;
  }

  async function reserve(input: {
    calls?: number;
    tokens?: number;
    cost?: number;
    concurrency?: number;
  }): Promise<BudgetReservation> {
    const calls = nonNegative(input.calls ?? 0);
    const tokens = nonNegative(input.tokens ?? 0);
    const cost = nonNegative(input.cost ?? 0);
    const concurrency = nonNegative(input.concurrency ?? 0);

    const breached = breachedFor(calls, tokens, cost, concurrency);
    if (breached.length > 0) {
      throw new BudgetCapExceededError(
        breached,
        `Reservation would exceed hard caps: ${breached.join(", ")}.`,
      );
    }

    const reservationId = `budget-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 10)}`;
    const reservation: LiveReservation = {
      reservationId,
      calls,
      tokens,
      cost,
      concurrency,
    };
    reservations.set(reservationId, reservation);
    usedCalls += calls;
    usedTokens += tokens;
    usedCost += cost;
    inFlight += concurrency;
    return {
      reservationId,
      calls,
      tokens,
      cost,
      concurrency,
    };
  }

  async function settle(
    reservationId: string,
    actual: BudgetConsumption,
  ): Promise<void> {
    const reservation = reservations.get(reservationId);
    if (!reservation) {
      throw new Error(`No reservation found for ${reservationId}.`);
    }
    const actualCalls = nonNegative(actual.calls ?? 0);
    const actualTokens = nonNegative(actual.tokens ?? 0);
    const actualCost = nonNegative(actual.cost ?? 0);

    reservations.delete(reservationId);
    usedCalls -= reservation.calls;
    usedTokens -= reservation.tokens;
    usedCost -= reservation.cost;
    inFlight -= reservation.concurrency;

    usedCalls += actualCalls;
    usedTokens += actualTokens;
    usedCost += actualCost;
  }

  async function releaseConcurrency(reservationId: string): Promise<void> {
    const reservation = reservations.get(reservationId);
    if (!reservation) return;
    reservations.delete(reservationId);
    usedCalls -= reservation.calls;
    usedTokens -= reservation.tokens;
    usedCost -= reservation.cost;
    inFlight -= reservation.concurrency;
  }

  function requestExpansion(input: {
    calls?: number;
    tokens?: number;
    cost?: number;
    concurrency?: number;
  }): ExpansionVerdict {
    const calls = nonNegative(input.calls ?? 0);
    const tokens = nonNegative(input.tokens ?? 0);
    const cost = nonNegative(input.cost ?? 0);
    const concurrency = nonNegative(input.concurrency ?? 0);

    const breached = breachedFor(calls, tokens, cost, concurrency);
    return {
      allowed: breached.length === 0,
      requiresApproval: breached.length > 0,
      breached,
    };
  }

  async function approveExpansion(approval: ExpansionApproval): Promise<void> {
    if (!approval.approver || !approval.approver.trim()) {
      throw new Error("Expansion requires a non-empty approver.");
    }
    const requested = approval.caps;
    let anythingChanged = false;
    if (requested.maxCalls !== undefined) anythingChanged = true;
    if (requested.maxTokens !== undefined) anythingChanged = true;
    if (requested.maxCost !== undefined) anythingChanged = true;
    if (requested.maxConcurrency !== undefined) anythingChanged = true;
    if (!anythingChanged) {
      throw new Error("Expansion names no cap to raise.");
    }
    if (requested.maxCalls !== undefined && requested.maxCalls < 0)
      throw new Error("maxCalls must be zero or greater.");
    if (requested.maxTokens !== undefined && requested.maxTokens < 0)
      throw new Error("maxTokens must be zero or greater.");
    if (requested.maxCost !== undefined && requested.maxCost < 0)
      throw new Error("maxCost must be zero or greater.");
    if (requested.maxConcurrency !== undefined && requested.maxConcurrency < 0)
      throw new Error("maxConcurrency must be zero or greater.");

    /*
     * Atomic: every named cap is raised or none is. The reads happen first, then the writes, all in
     * this function so a caller cannot observe a partially expanded budget.
     */
    if (requested.maxCalls !== undefined) maxCalls = requested.maxCalls;
    if (requested.maxTokens !== undefined) maxTokens = requested.maxTokens;
    if (requested.maxCost !== undefined) maxCost = requested.maxCost;
    if (requested.maxConcurrency !== undefined)
      maxConcurrency = requested.maxConcurrency;
  }

  function snapshot() {
    return {
      calls: usedCalls,
      tokens: usedTokens,
      cost: usedCost,
      concurrency: inFlight,
      caps: {
        maxCalls,
        maxTokens,
        maxConcurrency,
        maxCost,
      },
    };
  }

  return {
    reserve,
    settle,
    releaseConcurrency,
    requestExpansion,
    approveExpansion,
    snapshot,
  };
}
