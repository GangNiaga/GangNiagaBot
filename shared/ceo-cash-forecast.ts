import { z } from "zod";

const cash = z.number().int().min(0).max(100_000_000_000);
export const ForecastScenario = z.object({
  monthlyViews: z.number().int().min(0).max(1_000_000_000),
  rateSenPerThousand: z.number().int().positive().max(1_000_000).nullable(),
  eligibleFromMonth: z.number().int().min(1).max(13),
  collectionLagMonths: z.number().int().min(0).max(12),
  monthlyAdditionalCashSen: cash,
  monthlyVideos: z.number().int().min(0).max(10000),
  minutesPerVideo: z.number().int().min(0).max(100000),
  otherMonthlyMinutes: z.number().int().min(0).max(1000000),
});
export const CashForecastProps = z.object({
  title: z.string().trim().min(1).max(120),
  startingCashSen: cash,
  totalBudgetSen: cash,
  monthlyTargetSen: cash,
  basis: z.string().trim().min(1).max(1000),
  scenarios: z.object({
    low: ForecastScenario,
    base: ForecastScenario,
    high: ForecastScenario,
  }),
});
export type CashForecastInput = z.infer<typeof CashForecastProps>;
export type ForecastScenarioInput = z.infer<typeof ForecastScenario>;
export const CASH_FORECAST_DESCRIPTION =
  "Show a 12-month low/base/high advertising cash forecast when requested. Use integer MYR sen, effective creator ad revenue per thousand views, eligibility month 13 for no eligibility in horizon, and collection lag. Unknown rate is null. State assumptions; separate estimated revenue from received cash. This is planning only, not financial verification, approval or spending.";
export function calculateForecast(
  input: CashForecastInput,
  key: keyof CashForecastInput["scenarios"],
) {
  const { startingCashSen, totalBudgetSen, monthlyTargetSen, scenarios } =
    CashForecastProps.parse(input);
  const s = scenarios[key];
  const estimated = Array.from({ length: 12 }, (_, i) =>
    i + 1 < s.eligibleFromMonth || s.monthlyViews === 0
      ? 0
      : s.rateSenPerThousand === null
        ? null
        : Math.floor((s.monthlyViews * s.rateSenPerThousand + 500) / 1000),
  );
  let balance: number | null = startingCashSen;
  let totalCollected: number | null = 0;
  const rows = estimated.map((revenueSen, i) => {
    const receiptIndex = i - s.collectionLagMonths;
    const collectedSen =
      receiptIndex < 0 ? 0 : (estimated[receiptIndex] ?? null);
    const openingCashSen = balance;
    balance =
      balance === null || collectedSen === null
        ? null
        : balance + collectedSen - s.monthlyAdditionalCashSen;
    totalCollected =
      totalCollected === null || collectedSen === null
        ? null
        : totalCollected + collectedSen;
    return {
      month: i + 1,
      revenueSen,
      collectedSen,
      openingCashSen,
      closingCashSen: balance,
      costSen: s.monthlyAdditionalCashSen,
      ownerMinutes: s.monthlyVideos * s.minutesPerVideo + s.otherMonthlyMinutes,
    };
  });
  const totalCostSen = 12 * s.monthlyAdditionalCashSen;
  return {
    rows,
    totalCostSen,
    totalCollectedSen: totalCollected,
    closingCashSen: balance,
    budgetBreached: totalCostSen > totalBudgetSen,
    requiredViews:
      s.rateSenPerThousand === null
        ? null
        : Math.ceil((monthlyTargetSen * 1000) / s.rateSenPerThousand),
    ownerMinutes: rows.reduce((sum, row) => sum + row.ownerMinutes, 0),
  };
}
export const CASH_FORECAST_EXAMPLE: CashForecastInput = {
  title: "12-month advertising forecast (example)",
  startingCashSen: 0,
  totalBudgetSen: 0,
  monthlyTargetSen: 500000,
  basis:
    "Illustrative assumptions only; no monetization, rate or cash receipts verified.",
  scenarios: Object.fromEntries(
    [
      ["low", 200],
      ["base", 500],
      ["high", 1000],
    ].map(([name, rate]) => [
      name,
      {
        monthlyViews: 1000000,
        rateSenPerThousand: rate,
        eligibleFromMonth: 4,
        collectionLagMonths: 1,
        monthlyAdditionalCashSen: 0,
        monthlyVideos: 8,
        minutesPerVideo: 120,
        otherMonthlyMinutes: 480,
      },
    ]),
  ) as CashForecastInput["scenarios"],
};
