export const CEO_AGENT_ID = "general-assistant";

export type PlanningDraft = {
  objective: string;
  budgetMyr: string;
};

export function buildPlanningBrief(draft: PlanningDraft): string {
  const objective = draft.objective.trim();
  const budget = draft.budgetMyr.trim();
  if (!objective || objective.length > 4000)
    throw new Error("Enter an objective (up to 4,000 characters).");
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(budget))
    throw new Error(
      "Enter a non-negative MYR amount with up to two decimal places.",
    );
  const [ringgit, cents = ""] = budget.split(".");
  const amount = Number(ringgit) * 100 + Number(cents.padEnd(2, "0"));
  return [
    "CEO planning brief — proposal only",
    `Objective: ${objective}`,
    "Maximum additional cash for the proposed plan: MYR " +
      (amount / 100).toFixed(2),
    "This is a planning request, not permission to spend, publish, change grants, or perform external actions.",
    "Choose the strategy yourself; compare alternatives and cite evidence. Label assumptions and uncertainty.",
    "Use only already-authorized, available coworkers when useful. Ask them for scoped research or review, and distinguish actual responses from proposed assignments. Do not register Bots or change access.",
    "Return a recommendation, alternatives, risks, costs, milestones, and the decision needed from the Owner. If blocked, describe the actual blocker. Do not claim work or approvals that have not occurred.",
  ].join("\n");
}

export function visibleReachableWorkers<
  T extends { id: string; hidden: boolean },
>(roster: readonly T[], reachable: readonly string[], enabled: boolean): T[] {
  if (!enabled) return [];
  const allowed = new Set(reachable);
  return roster.filter(
    (bot) => bot.id !== CEO_AGENT_ID && !bot.hidden && allowed.has(bot.id),
  );
}
