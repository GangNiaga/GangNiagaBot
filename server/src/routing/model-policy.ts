import { eq } from "drizzle-orm";
import type { Context } from "hono";
import {
  type AgentModelPolicy,
  type ModelChoice,
  modelPolicies,
} from "../db/schema/model-policy";
import {
  type PolicyDbInput,
  reserveRunBudget,
  resolvePolicyDatabase,
  settleRunBudget,
} from "./budget";

export type { AgentModelPolicy, ModelChoice };
export { reserveRunBudget, settleRunBudget };

export async function getModelPolicy(
  ctx: PolicyDbInput,
  agentId: string,
): Promise<AgentModelPolicy | null> {
  const database = resolvePolicyDatabase(ctx);
  if (!database) return null;
  const [policy] = await database
    .select()
    .from(modelPolicies)
    .where(eq(modelPolicies.agentId, agentId))
    .limit(1);

  if (!policy) return null;

  return {
    primary: {
      accountId: policy.primaryAccountId,
      modelId: policy.primaryModelId,
    },
    fallbacks: policy.fallbacks || [],
    allowPaidFallback: policy.allowPaidFallback,
    maxRunCostMinor: policy.maxRunCostMinor,
    currency: policy.currency,
  };
}

export async function updateModelPolicy(
  ctx: PolicyDbInput,
  agentId: string,
  policy: Partial<AgentModelPolicy>,
): Promise<AgentModelPolicy> {
  const database = resolvePolicyDatabase(ctx);
  if (!database) {
    throw new Error("Database is required to update model policy.");
  }
  const existing = await getModelPolicy(database, agentId);

  const data = {
    primaryAccountId:
      policy.primary?.accountId ?? existing?.primary?.accountId ?? "",
    primaryModelId: policy.primary?.modelId ?? existing?.primary?.modelId ?? "",
    fallbacks: policy.fallbacks ?? existing?.fallbacks ?? [],
    allowPaidFallback:
      policy.allowPaidFallback ?? existing?.allowPaidFallback ?? false,
    maxRunCostMinor: policy.maxRunCostMinor ?? existing?.maxRunCostMinor ?? 0,
    currency: policy.currency ?? existing?.currency ?? "USD",
    updatedAt: new Date(),
  };

  const [updated] = await database
    .update(modelPolicies)
    .set(data)
    .where(eq(modelPolicies.agentId, agentId))
    .returning();

  if (!updated) {
    const [created] = await database
      .insert(modelPolicies)
      .values({
        agentId,
        primaryAccountId: policy.primary?.accountId ?? "",
        primaryModelId: policy.primary?.modelId ?? "",
        fallbacks: policy.fallbacks ?? [],
        allowPaidFallback: policy.allowPaidFallback ?? false,
        maxRunCostMinor: policy.maxRunCostMinor ?? 0,
        currency: policy.currency ?? "USD",
      })
      .returning();

    return {
      primary: {
        accountId: created.primaryAccountId,
        modelId: created.primaryModelId,
      },
      fallbacks: created.fallbacks ?? [],
      allowPaidFallback: created.allowPaidFallback,
      maxRunCostMinor: created.maxRunCostMinor,
      currency: created.currency,
    };
  }

  return {
    primary: {
      accountId: updated.primaryAccountId,
      modelId: updated.primaryModelId,
    },
    fallbacks: updated.fallbacks ?? [],
    allowPaidFallback: updated.allowPaidFallback,
    maxRunCostMinor: updated.maxRunCostMinor,
    currency: updated.currency,
  };
}

/** Ordered account/model pairs, preserving separate credentials for the same model. */
export function availableModelChoices(
  policy: AgentModelPolicy,
  failedChoices: readonly ModelChoice[] = [],
): ModelChoice[] {
  const choices: ModelChoice[] = [];
  const matches = (a: ModelChoice, b: ModelChoice) =>
    a.modelId === b.modelId && a.accountId === b.accountId;
  for (const choice of [policy.primary, ...policy.fallbacks]) {
    if (
      choice.accountId.trim() &&
      choice.modelId.trim() &&
      !failedChoices.some((failed) => matches(failed, choice)) &&
      !choices.some((existing) => matches(existing, choice))
    ) {
      choices.push(choice);
    }
  }
  return choices;
}

export function chooseAllowedModel(
  _ctx: Context | undefined,
  policy: AgentModelPolicy,
  failedChoices: readonly ModelChoice[],
): ModelChoice | null {
  return availableModelChoices(policy, failedChoices)[0] ?? null;
}

/** Fail-closed policy: nothing may be called, no paid fallback, no budget. */
export const DENY_ALL_MODEL_POLICY: AgentModelPolicy = {
  primary: { accountId: "default", modelId: "" },
  fallbacks: [],
  allowPaidFallback: false,
  maxRunCostMinor: 0,
  currency: "USD",
};

/** Production is where `NODE_ENV` says it is; anything else is not production. */
export function isProductionEnvironment(
  environment: Record<string, string | undefined> = process.env,
): boolean {
  return environment.NODE_ENV?.trim() === "production";
}

type PolicyAllowlist = {
  enabled: boolean;
  models: readonly string[];
};

type PolicyFromEnterpriseAllowlistInput = {
  controlsInstalled: boolean;
  snapshotLoaded: boolean;
  allowlist?: PolicyAllowlist | null;
  configuredModels?: readonly string[];
  singleUser?: boolean;
  environment?: Record<string, string | undefined>;
};

export function isFixtureModelId(modelId?: string): boolean {
  if (!modelId) return false;
  const normalized = modelId.trim().toLowerCase();
  return normalized === "openai/fixture" || normalized.endsWith("/fixture");
}

function modelChoices(models: readonly string[]): ModelChoice[] {
  return models
    .map((model) => model.trim())
    .filter((model) => model.length > 0)
    .map((modelId) => ({ accountId: "default", modelId }));
}

/**
 * Resolve the model policy from enterprise controls, fail-closed.
 *
 * Single-user deployments are not governed by an admin allowlist, so this returns null and leaves
 * the deployment unrestricted. Enterprise controls installed but the snapshot not yet loaded means
 * nothing is authorised yet: deny everything until the snapshot lands. An enabled allowlist with no
 * usable model is a misconfiguration, not an open door. In production without an enabled admin
 * allowlist, only the models the deployment itself configured may be called, and a paid tier-4
 * fallback is refused by default; an empty or fixture configured list denies everything so the
 * container still boots but never calls an unconfigured model.
 */
export function policyFromEnterpriseAllowlist(
  input: PolicyFromEnterpriseAllowlistInput,
): AgentModelPolicy | null {
  if (input.singleUser === true) return null;

  if (input.controlsInstalled && !input.snapshotLoaded) {
    return DENY_ALL_MODEL_POLICY;
  }

  if (input.allowlist?.enabled === true) {
    const choices = modelChoices(input.allowlist.models);
    if (choices.length === 0) return DENY_ALL_MODEL_POLICY;
    const [primary, ...fallbacks] = choices;
    if (!primary) return DENY_ALL_MODEL_POLICY;
    return {
      primary,
      fallbacks,
      allowPaidFallback: false,
      maxRunCostMinor: 0,
      currency: "USD",
    };
  }

  if (isProductionEnvironment(input.environment)) {
    const choices = modelChoices(
      (input.configuredModels ?? []).filter(
        (model) => model.trim().length > 0 && !isFixtureModelId(model),
      ),
    );
    if (choices.length === 0) return DENY_ALL_MODEL_POLICY;
    const [primary, ...fallbacks] = choices;
    if (!primary) return DENY_ALL_MODEL_POLICY;
    return {
      primary,
      fallbacks,
      allowPaidFallback: false,
      maxRunCostMinor: 0,
      currency: "USD",
    };
  }

  return null;
}
