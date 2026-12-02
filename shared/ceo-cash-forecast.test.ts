import { describe, test, expect } from "bun:test";
import {
  calculateForecast,
  CASH_FORECAST_EXAMPLE,
  CashForecastProps,
} from "./ceo-cash-forecast";
describe("CEO planning cash forecast", () => {
  test("eligibility and collection lag are separate", () => {
    const r = calculateForecast(CASH_FORECAST_EXAMPLE, "base");
    expect(r.requiredViews).toBe(1000000);
    expect(r.rows[2]?.revenueSen).toBe(0);
    expect(r.rows[3]?.revenueSen).toBe(500000);
    expect(r.rows[3]?.collectedSen).toBe(0);
    expect(r.rows[4]?.collectedSen).toBe(500000);
    expect(r.totalCollectedSen).toBe(4000000);
  });
  test("low and high sensitivity", () => {
    expect(calculateForecast(CASH_FORECAST_EXAMPLE, "low").requiredViews).toBe(
      2500000,
    );
    expect(calculateForecast(CASH_FORECAST_EXAMPLE, "high").requiredViews).toBe(
      500000,
    );
  });
  test("RM1 additional expense breaches zero budget even if profitable", () => {
    const p = structuredClone(CASH_FORECAST_EXAMPLE);
    p.scenarios.base.monthlyAdditionalCashSen = 100;
    expect(calculateForecast(p, "base").budgetBreached).toBe(true);
  });
  test("unknown rate propagates to collections and balance only once due", () => {
    const p = structuredClone(CASH_FORECAST_EXAMPLE);
    p.scenarios.base.rateSenPerThousand = null;
    const r = calculateForecast(p, "base");
    expect(r.requiredViews).toBeNull();
    expect(r.rows[3]?.revenueSen).toBeNull();
    expect(r.rows[3]?.closingCashSen).toBe(0);
    expect(r.rows[4]?.closingCashSen).toBeNull();
  });
  test("never eligible has zero ad receipts", () => {
    const p = structuredClone(CASH_FORECAST_EXAMPLE);
    p.scenarios.base.eligibleFromMonth = 13;
    p.scenarios.base.rateSenPerThousand = null;
    expect(calculateForecast(p, "base").totalCollectedSen).toBe(0);
  });
  test("rejects zero rate and invalid month", () => {
    const p = structuredClone(CASH_FORECAST_EXAMPLE);
    p.scenarios.base.rateSenPerThousand = 0;
    expect(CashForecastProps.safeParse(p).success).toBe(false);
    p.scenarios.base.rateSenPerThousand = 500;
    p.scenarios.base.eligibleFromMonth = 14;
    expect(CashForecastProps.safeParse(p).success).toBe(false);
  });
});
