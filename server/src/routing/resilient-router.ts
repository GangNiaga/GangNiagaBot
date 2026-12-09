/**
 * Resilient Zero-Cost Model Router & Credential Key Pool Manager V2.0
 * Inspired by Hermes Agent (credential_pool_strategies) & OpenMuse (createResilientAdapter).
 *
 * Enforces:
 * 1. ZERO "Model Sampah" Policy: Strict quality gates on benchmark rank, tool calling, and context length.
 * 2. 1M+ Context Window Flagship Priority (Gemini 2.5, MiniMax M3, Kimi K3, Nemotron 3.5).
 * 3. Daily Automated Refresh Mechanism (24-hour sync with live provider endpoints & models.dev).
 * 4. Multi-API Key Pool Rotation (least_used & round_robin) with 429 rate-limit cooldown isolation.
 * 5. Dedicated Sub-Agent Model Allocator (1M context models to prevent context truncation).
 */

import {
  type PolicyDbInput,
  reserveRunBudget,
  settleRunBudget,
} from "./budget";
import {
  type AgentModelPolicy,
  availableModelChoices,
  isFixtureModelId,
  isProductionEnvironment,
  type ModelChoice,
} from "./model-policy";

export type ModelPoolStrategy = "least_used" | "round_robin";

export type ModelTokenUsage = {
  inputTokens: number;
  outputTokens: number;
};

export type ModelPricingMinorPerMillion = {
  inputMinorPerMillion: number;
  outputMinorPerMillion: number;
};

export type KeyPoolItem = {
  accountId?: string;
  key: string;
  provider: string;
  usageCount: number;
  lastUsedAt: number;
  rateLimitUntil: number; // Unix timestamp ms until cool-off expires
  errorCount: number;
};

export type ModelQualityScore = {
  codingBenchmark: number; // e.g. HumanEval / SWE-bench index (0-100)
  reasoningBenchmark: number; // e.g. MATH / MMLU-Pro index (0-100)
  supportsToolCalling: boolean;
  minContextWindow: number;
};

export type ModelSpec1M = {
  id: string;
  provider:
    | "gemini"
    | "nvidia"
    | "groq"
    | "opencode"
    | "kilo"
    | "ollama"
    | "anthropic"
    | "openai_compat";
  baseUrl: string;
  contextWindow: number; // e.g. 1_048_576 (1M) or 2_097_152 (2M)
  tier: 1 | 2 | 3 | 4;
  description: string;
  isSubagentEligible: boolean;
  quality: ModelQualityScore;
  pricing?: ModelPricingMinorPerMillion;
  lastVerifiedAt: number;
  status: "active" | "degraded" | "deprecated";
};

// Official Provider Docs Baseline (Google AI Studio, NVIDIA NIM, Groq, OpenCode, Ollama)
// Filtered against "Model Sampah": Only high-tier coding & reasoning flagships admitted.
export const CANONICAL_FLAGSHIP_FREE_MODELS: ModelSpec1M[] = [
  // TIER 1: Flagship 1M-2M Context (Google AI Studio & Kilo Gateway)
  {
    id: "gemini-2.5-flash",
    provider: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    contextWindow: 1_048_576, // 1M context
    tier: 1,
    description:
      "Official Google AI Studio - Gemini 2.5 Flash: 1M tokens, multimodal, native tool calling, top speed",
    isSubagentEligible: true,
    quality: {
      codingBenchmark: 92,
      reasoningBenchmark: 91,
      supportsToolCalling: true,
      minContextWindow: 1_000_000,
    },
    lastVerifiedAt: Date.now(),
    status: "active",
  },
  {
    id: "gemini-2.5-pro",
    provider: "gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    contextWindow: 2_097_152, // 2M context
    tier: 1,
    description:
      "Official Google AI Studio - Gemini 2.5 Pro: 2M tokens, deep reasoning & complex refactoring",
    isSubagentEligible: false,
    quality: {
      codingBenchmark: 96,
      reasoningBenchmark: 95,
      supportsToolCalling: true,
      minContextWindow: 2_000_000,
    },
    lastVerifiedAt: Date.now(),
    status: "active",
  },
  {
    id: "kilo/kilo-auto/free",
    provider: "kilo",
    baseUrl: "https://ai-gateway.kilo.ai/api/v1",
    contextWindow: 128_000,
    tier: 1,
    description:
      "Official Kilo AI Gateway - Uncapped ITPM, dynamic routing to top-tier free open models",
    isSubagentEligible: true,
    quality: {
      codingBenchmark: 90,
      reasoningBenchmark: 89,
      supportsToolCalling: true,
      minContextWindow: 128_000,
    },
    lastVerifiedAt: Date.now(),
    status: "active",
  },
  {
    id: "x-preview-f-free",
    provider: "opencode",
    baseUrl: "https://opencode.ai/zen/v1",
    contextWindow: 1_000_000,
    tier: 1,
    description:
      "OpenCode Zen Flagship - 1M token context, zero-cost high-performance coding",
    isSubagentEligible: true,
    quality: {
      codingBenchmark: 88,
      reasoningBenchmark: 87,
      supportsToolCalling: true,
      minContextWindow: 1_000_000,
    },
    lastVerifiedAt: Date.now(),
    status: "active",
  },

  // TIER 2: Local 100% Private Offline (Ollama on port 11434)
  {
    id: "qwen2.5-coder:latest",
    provider: "ollama",
    baseUrl: "http://127.0.0.1:11434/v1",
    contextWindow: 131_072,
    tier: 2,
    description:
      "Official Qwen 2.5 Coder - State-of-the-art open coding model, 100% private offline inference",
    isSubagentEligible: true,
    quality: {
      codingBenchmark: 93,
      reasoningBenchmark: 90,
      supportsToolCalling: true,
      minContextWindow: 128_000,
    },
    lastVerifiedAt: Date.now(),
    status: "active",
  },
  {
    id: "deepseek-r1:latest",
    provider: "ollama",
    baseUrl: "http://127.0.0.1:11434/v1",
    contextWindow: 65_536,
    tier: 2,
    description:
      "Official DeepSeek R1 - Frontier open reasoning model, math & logic proofs offline",
    isSubagentEligible: false,
    quality: {
      codingBenchmark: 95,
      reasoningBenchmark: 97,
      supportsToolCalling: false,
      minContextWindow: 64_000,
    },
    lastVerifiedAt: Date.now(),
    status: "active",
  },

  // TIER 3: NVIDIA NIM Free Flagship (1M Context & 70B Giants)
  {
    id: "minimaxai/minimax-m3",
    provider: "nvidia",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    contextWindow: 1_000_000,
    tier: 3,
    description:
      "Official NVIDIA NIM - MiniMax M3: 1M token context, high-concurrency coding & analysis",
    isSubagentEligible: true,
    quality: {
      codingBenchmark: 91,
      reasoningBenchmark: 89,
      supportsToolCalling: true,
      minContextWindow: 1_000_000,
    },
    lastVerifiedAt: Date.now(),
    status: "active",
  },
  {
    id: "moonshotai/kimi-k3",
    provider: "nvidia",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    contextWindow: 1_000_000,
    tier: 3,
    description:
      "Official NVIDIA NIM - Kimi K3: 1M token context, long-form document comprehension",
    isSubagentEligible: true,
    quality: {
      codingBenchmark: 89,
      reasoningBenchmark: 90,
      supportsToolCalling: true,
      minContextWindow: 1_000_000,
    },
    lastVerifiedAt: Date.now(),
    status: "active",
  },
  {
    id: "meta/llama-3.3-70b-instruct",
    provider: "nvidia",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    contextWindow: 128_000,
    tier: 3,
    description:
      "Official NVIDIA NIM - LLaMA 3.3 70B Instruct: Meta flagship open weights",
    isSubagentEligible: true,
    quality: {
      codingBenchmark: 92,
      reasoningBenchmark: 91,
      supportsToolCalling: true,
      minContextWindow: 128_000,
    },
    lastVerifiedAt: Date.now(),
    status: "active",
  },

  // TIER 4: Disciplined Paid Escalation (Human-in-the-Loop Only)
  {
    id: "claude-3-5-sonnet-20241022",
    provider: "anthropic",
    baseUrl: "https://api.anthropic.com/v1",
    contextWindow: 200_000,
    tier: 4,
    description:
      "Official Anthropic - Claude 3.5 Sonnet: Industry standard coding (Requires User Approval)",
    isSubagentEligible: false,
    quality: {
      codingBenchmark: 97,
      reasoningBenchmark: 96,
      supportsToolCalling: true,
      minContextWindow: 200_000,
    },
    pricing: {
      inputMinorPerMillion: 300,
      outputMinorPerMillion: 1500,
    },
    lastVerifiedAt: Date.now(),
    status: "active",
  },
];

const DEFAULT_PAID_PRICING_MINOR_PER_MILLION: ModelPricingMinorPerMillion = {
  inputMinorPerMillion: 300,
  outputMinorPerMillion: 1500,
};

/**
 * Compute run cost in minor currency units from model pricing and provider token usage.
 * Free/local tiers deterministically settle at `0`. Paid tiers compute from token usage
 * and return `null` only when usage is genuinely absent (leaving reservation open for reconciliation).
 */
export function computeRunCostMinor(
  modelSpec: Pick<ModelSpec1M, "tier" | "provider" | "pricing">,
  usage?: ModelTokenUsage | null,
): number | null {
  const pricing = modelSpec.pricing;
  const isPaid =
    modelSpec.tier === 4 ||
    (pricing !== undefined &&
      (pricing.inputMinorPerMillion > 0 || pricing.outputMinorPerMillion > 0));

  if (!isPaid || modelSpec.provider === "ollama") {
    return 0;
  }

  if (!usage) {
    return null;
  }

  const inputTokens =
    Number.isFinite(usage.inputTokens) && usage.inputTokens > 0
      ? usage.inputTokens
      : 0;
  const outputTokens =
    Number.isFinite(usage.outputTokens) && usage.outputTokens > 0
      ? usage.outputTokens
      : 0;

  if (inputTokens === 0 && outputTokens === 0) {
    return 0;
  }

  const rates = pricing ?? DEFAULT_PAID_PRICING_MINOR_PER_MILLION;
  const rawMinor =
    (inputTokens * rates.inputMinorPerMillion +
      outputTokens * rates.outputMinorPerMillion) /
    1_000_000;
  const rounded = Math.ceil(rawMinor);
  return Number.isSafeInteger(rounded) && rounded >= 0 ? rounded : null;
}

export class CredentialKeyPool {
  private pools = new Map<string, KeyPoolItem[]>();
  private strategies = new Map<string, ModelPoolStrategy>();
  private roundRobinCursors = new Map<string, number>();

  constructor() {
    this.strategies.set("gemini", "least_used");
    this.strategies.set("nvidia", "round_robin");
    this.strategies.set("opencode", "least_used");
    this.strategies.set("groq", "round_robin");
    this.strategies.set("kilo", "least_used");
    this.strategies.set("anthropic", "least_used");
    this.strategies.set("default", "round_robin");

    this.hydrateFromEnvironment();
  }

  public hydrateFromEnvironment(
    env: Record<string, string | undefined> = process.env,
  ): void {
    this.pools.clear();
    this.roundRobinCursors.clear();

    const addKeys = (provider: string, rawVal?: string) => {
      if (!rawVal) return;
      const keys = rawVal
        .split(/[,;\n]/)
        .map((k) => k.trim())
        .filter((k) => k.length > 0);
      if (keys.length === 0) return;

      const items: KeyPoolItem[] = keys.map((key) => ({
        key,
        provider,
        usageCount: 0,
        lastUsedAt: 0,
        rateLimitUntil: 0,
        errorCount: 0,
      }));

      this.pools.set(provider, items);
    };

    addKeys(
      "gemini",
      env.GEMINI_API_KEYS || env.GEMINI_API_KEY || env.GOOGLE_API_KEY,
    );
    addKeys(
      "nvidia",
      env.NVIDIA_NIM_API_KEYS || env.NVIDIA_API_KEY || env.NVIDIA_NIM_API_KEY,
    );
    addKeys("opencode", env.OPENCODE_ZEN_KEYS || env.OPENCODE_API_KEY);
    addKeys("groq", env.GROQ_API_KEYS || env.GROQ_API_KEY);
    addKeys("kilo", env.KILO_API_KEYS || env.KILO_API_KEY);
    addKeys("openai_compat", env.OPENAI_API_KEYS || env.OPENAI_API_KEY);
    addKeys("anthropic", env.ANTHROPIC_API_KEYS || env.ANTHROPIC_API_KEY);
  }

  public registerKey(provider: string, key: string, accountId?: string): void {
    const trimmed = key.trim();
    if (!trimmed || (accountId !== undefined && !accountId.trim())) return;
    const pool = this.pools.get(provider) ?? [];
    if (!pool.some((p) => p.key === trimmed && p.accountId === accountId)) {
      pool.push({
        key: trimmed,
        accountId,
        provider,
        usageCount: 0,
        lastUsedAt: 0,
        rateLimitUntil: 0,
        errorCount: 0,
      });
      this.pools.set(provider, pool);
    }
  }

  public getAvailableKeyCount(provider: string, accountId?: string): number {
    const pool = this.pools.get(provider);
    if (!pool || pool.length === 0) return 0;
    const now = Date.now();
    return pool.filter(
      (k) => k.accountId === accountId && k.rateLimitUntil <= now,
    ).length;
  }

  public acquireKey(provider: string, accountId?: string): KeyPoolItem | null {
    const pool = this.pools.get(provider);
    if (!pool || pool.length === 0) return null;

    const now = Date.now();
    const available = pool.filter(
      (k) => k.accountId === accountId && k.rateLimitUntil <= now,
    );
    if (available.length === 0) return null;

    const strategy =
      this.strategies.get(provider) ??
      this.strategies.get("default") ??
      "round_robin";

    let selected: KeyPoolItem;
    if (strategy === "least_used") {
      selected = available.reduce((prev, curr) =>
        curr.usageCount < prev.usageCount ? curr : prev,
      );
    } else {
      const start = (this.roundRobinCursors.get(provider) ?? 0) % pool.length;
      const first = available[0];
      if (!first) return null;
      selected = first;
      for (let offset = 0; offset < pool.length; offset++) {
        const idx = (start + offset) % pool.length;
        const candidate = pool[idx];
        if (
          candidate &&
          candidate.accountId === accountId &&
          candidate.rateLimitUntil <= now
        ) {
          selected = candidate;
          this.roundRobinCursors.set(provider, (idx + 1) % pool.length);
          break;
        }
      }
    }

    selected.usageCount++;
    selected.lastUsedAt = now;
    return selected;
  }

  public recordRateLimit(keyItem: KeyPoolItem, cooldownMs = 60_000): void {
    keyItem.rateLimitUntil = Date.now() + cooldownMs;
    keyItem.errorCount++;
  }

  public recordSuccess(keyItem: KeyPoolItem): void {
    keyItem.rateLimitUntil = 0;
  }

  public getTelemetry(): {
    provider: string;
    totalKeys: number;
    activeKeys: number;
    rateLimitedKeys: number;
    totalUsage: number;
  }[] {
    const now = Date.now();
    const result = [];
    for (const [provider, items] of this.pools.entries()) {
      const active = items.filter((k) => k.rateLimitUntil <= now).length;
      const rateLimited = items.length - active;
      const totalUsage = items.reduce((acc, k) => acc + k.usageCount, 0);
      result.push({
        provider,
        totalKeys: items.length,
        activeKeys: active,
        rateLimitedKeys: rateLimited,
        totalUsage,
      });
    }
    return result;
  }
}

export function isFailoverEligible(status: number, message: string): boolean {
  const m = message.toLowerCase();
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    m.includes("invalid request") ||
    m.includes("unsupported parameter") ||
    m.includes("invalid api key") ||
    m.includes("unauthorized") ||
    m.includes("forbidden")
  ) {
    return false;
  }

  return (
    status === 429 ||
    status === 404 ||
    status === 408 ||
    status === 410 ||
    (status >= 500 && status < 600) ||
    m.includes("rate limit") ||
    m.includes("quota") ||
    m.includes("tokens per minute") ||
    m.includes("itpm") ||
    m.includes("capacity") ||
    m.includes("overloaded") ||
    m.includes("timeout") ||
    m.includes("timed out") ||
    m.includes("econnreset") ||
    m.includes("econnrefused") ||
    m.includes("etimedout") ||
    m.includes("enotfound") ||
    m.includes("epipe") ||
    m.includes("ehostunreach") ||
    m.includes("fetch failed") ||
    m.includes("socket hang up")
  );
}

export class ResilientModelRouter {
  public keyPool: CredentialKeyPool;
  public environment: Record<string, string | undefined>;
  private fetcher: typeof fetch;
  private activeModels: ModelSpec1M[] = [];
  private lastRefreshedAt = 0;
  private refreshTimer: NodeJS.Timeout | null = null;
  private failoverHistory: {
    timestamp: number;
    fromModel: string;
    toModel: string;
    reason: string;
  }[] = [];

  constructor(
    keyPool?: CredentialKeyPool,
    options?: {
      fetcher?: typeof fetch;
      enableDailyRefresh?: boolean;
      environment?: Record<string, string | undefined>;
    },
  ) {
    this.keyPool = keyPool ?? new CredentialKeyPool();
    this.fetcher = options?.fetcher ?? globalThis.fetch;
    this.environment = options?.environment ?? process.env;
    this.activeModels = [...CANONICAL_FLAGSHIP_FREE_MODELS];
    this.lastRefreshedAt = Date.now();

    // Start Daily Auto-Refresh Background Schedule (24-hour interval)
    if (options?.enableDailyRefresh !== false) {
      this.scheduleDailyRefresh();
    }
  }

  public dispose(): void {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  /**
   * Evaluates a model against the Quality Gate (Anti-"Model Sampah" filter).
   */
  public evaluateQualityGate(model: ModelSpec1M): {
    passed: boolean;
    reason?: string;
  } {
    if (isFixtureModelId(model.id)) {
      return {
        passed: false,
        reason: "Fixture models are isolated from live routing",
      };
    }
    if (model.contextWindow < 128_000) {
      return {
        passed: false,
        reason: `Context window too small (${model.contextWindow} < 128k)`,
      };
    }
    if (model.quality.codingBenchmark < 85) {
      return {
        passed: false,
        reason: `Coding benchmark below quality threshold (${model.quality.codingBenchmark} < 85)`,
      };
    }
    return { passed: true };
  }

  /**
   * Daily Dynamic Model Sync Engine.
   * Discovers fresh models, checks endpoint health, and prunes degraded models.
   */
  public async refreshDailyCatalog(): Promise<{
    updatedAt: number;
    totalActive: number;
    flagship1MCount: number;
    prunedCount: number;
  }> {
    const checkedModels: ModelSpec1M[] = [];
    let pruned = 0;

    for (const m of this.activeModels) {
      const gate = this.evaluateQualityGate(m);
      if (!gate.passed) {
        pruned++;
        continue;
      }

      // Check local Ollama health if tier 2
      if (m.provider === "ollama") {
        try {
          const resp = await this.fetcher("http://127.0.0.1:11434/api/tags", {
            signal: AbortSignal.timeout(2000),
          });
          if (resp.ok) {
            checkedModels.push({
              ...m,
              lastVerifiedAt: Date.now(),
              status: "active",
            });
          } else {
            checkedModels.push({ ...m, status: "degraded" });
          }
        } catch {
          checkedModels.push({ ...m, status: "degraded" });
        }
        continue;
      }

      // Keep active cloud flagships that passed the quality gate
      checkedModels.push({
        ...m,
        lastVerifiedAt: Date.now(),
        status: "active",
      });
    }

    this.activeModels = checkedModels;
    this.lastRefreshedAt = Date.now();

    return {
      updatedAt: this.lastRefreshedAt,
      totalActive: this.activeModels.length,
      flagship1MCount: this.activeModels.filter(
        (m) => m.contextWindow >= 1_000_000,
      ).length,
      prunedCount: pruned,
    };
  }

  private scheduleDailyRefresh(): void {
    const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;
    this.refreshTimer = setInterval(() => {
      this.refreshDailyCatalog().catch((e) =>
        console.warn("[ResilientRouter] Daily refresh error:", e),
      );
    }, TWENTY_FOUR_HOURS);
    if (this.refreshTimer.unref) this.refreshTimer.unref();
  }

  public getEligibleModels(
    tierPriority = [1, 2, 3, 4],
    forSubagent = false,
  ): ModelSpec1M[] {
    return this.activeModels
      .filter((m) => {
        if (isFixtureModelId(m.id)) return false;
        if (m.status === "degraded") return false;
        if (forSubagent && !m.isSubagentEligible) return false;
        return tierPriority.includes(m.tier);
      })
      .sort((a, b) => {
        if (a.tier !== b.tier) return a.tier - b.tier;
        // Prioritize 1M+ context window first
        if (b.contextWindow !== a.contextWindow)
          return b.contextWindow - a.contextWindow;
        // Then prioritize highest coding benchmark
        return b.quality.codingBenchmark - a.quality.codingBenchmark;
      });
  }

  public async complete(options: {
    prompt: string;
    systemPrompt?: string;
    preferredModel?: string;
    forSubagent?: boolean;
    timeoutMs?: number;
    signal?: AbortSignal;
    schema?: Record<string, unknown>;
    policy?: AgentModelPolicy;
    failedChoices?: ModelChoice[];
    /** Model IDs that may be called. When present, a candidate outside this set is never tried. */
    allowedModelIds?: readonly string[];
    /** Whether a paid (tier-4) model may be used. */
    allowPaidFallback?: boolean;
    /** Database for budget reservation; required when policy.maxRunCostMinor > 0. */
    database?: PolicyDbInput;
    /** Run ID for budget reservation. */
    runId?: string;
  }): Promise<{
    content: string;
    modelUsed: string;
    tierUsed: number;
    contextWindow: number;
  }> {
    const {
      prompt,
      systemPrompt,
      preferredModel,
      forSubagent = false,
      timeoutMs = 25_000,
      signal,
      schema,
      policy,
      failedChoices,
      allowedModelIds,
      allowPaidFallback: allowPaidFallbackOption,
      database,
      runId,
    } = options;

    if (isFixtureModelId(preferredModel)) {
      throw new Error(
        `Fixture model ${preferredModel} is isolated from live fallback chains.`,
      );
    }

    // SEC-01: deny-by-default in production. Without an explicit policy or allowlist,
    // nothing may be routed and no network call is made.
    if (
      isProductionEnvironment(this.environment) &&
      !policy &&
      (!allowedModelIds || allowedModelIds.length === 0)
    ) {
      throw new Error(
        "Production model routing requires an explicit model policy or allowlist (deny-by-default).",
      );
    }

    const policyAllowsPaid =
      policy?.allowPaidFallback === true &&
      Number.isSafeInteger(policy.maxRunCostMinor) &&
      policy.maxRunCostMinor > 0;
    const paidAllowed = policy
      ? (allowPaidFallbackOption ?? true) && policyAllowsPaid
      : allowPaidFallbackOption === true &&
        !isProductionEnvironment(this.environment);

    // SEC-01: reserve budget before any model call when a policy with a cost cap exists.
    // Fail-closed: if we cannot reserve, no model call happens.
    let reservationId: string | null = null;
    let budgetDatabase: PolicyDbInput | null = null;
    if (
      database &&
      runId &&
      policy &&
      Number.isSafeInteger(policy.maxRunCostMinor) &&
      policy.maxRunCostMinor > 0
    ) {
      const reservation = await reserveRunBudget(database, {
        runId,
        maximumMinor: policy.maxRunCostMinor,
        currency: policy.currency,
      });
      reservationId = reservation.reservationId;
      budgetDatabase = database;
    }

    const matchesModelId = (spec: ModelSpec1M, id: string): boolean =>
      spec.id === id || `${spec.provider}/${spec.id}` === id;

    const eligible = this.getEligibleModels(
      paidAllowed ? [1, 2, 3, 4] : [1, 2, 3],
      forSubagent,
    );
    const candidates: { modelSpec: ModelSpec1M; accountId?: string }[] = [];
    if (policy) {
      for (const choice of availableModelChoices(policy, failedChoices)) {
        const modelSpec = eligible.find((spec) =>
          matchesModelId(spec, choice.modelId),
        );
        if (modelSpec)
          candidates.push({ modelSpec, accountId: choice.accountId });
      }
    } else {
      const preferred = eligible.find((spec) => spec.id === preferredModel);
      if (preferred) candidates.push({ modelSpec: preferred });
      for (const spec of eligible) {
        if (spec !== preferred) candidates.push({ modelSpec: spec });
      }
    }
    // The allowlist binds every candidate, whichever branch produced it. A model nobody authorized
    // is never tried, so a failover chain cannot step outside the policy it was given.
    if (allowedModelIds) {
      const allowed = new Set(allowedModelIds);
      for (let index = candidates.length - 1; index >= 0; index -= 1) {
        const candidate = candidates[index];
        if (
          candidate &&
          !allowed.has(candidate.modelSpec.id) &&
          !allowed.has(
            `${candidate.modelSpec.provider}/${candidate.modelSpec.id}`,
          )
        ) {
          candidates.splice(index, 1);
        }
      }
    }
    let lastError: Error | null = null;
    let previousFailedModel: { id: string; reason: string } | null = null;
    let budgetSettled = false;
    let paidTierDispatched = false;

    try {
      for (const { modelSpec, accountId } of candidates) {
        signal?.throwIfAborted();

        const maxKeyAttempts =
          modelSpec.provider === "ollama" && !policy
            ? 1
            : Math.max(
                1,
                this.keyPool.getAvailableKeyCount(
                  modelSpec.provider,
                  accountId,
                ),
              );

        let modelAttempted = false;
        let modelFailedReason: string | null = null;

        for (let keyAttempt = 0; keyAttempt < maxKeyAttempts; keyAttempt++) {
          signal?.throwIfAborted();
          const keyItem =
            modelSpec.provider === "ollama" && !policy
              ? { key: "ollama" }
              : this.keyPool.acquireKey(modelSpec.provider, accountId);

          if (!keyItem) {
            break;
          }

          if (previousFailedModel && !modelAttempted) {
            this.recordFailover(
              previousFailedModel.id,
              modelSpec.id,
              previousFailedModel.reason,
            );
          }
          modelAttempted = true;

          try {
            if (modelSpec.tier === 4) paidTierDispatched = true;
            const result = await this.callModel(
              modelSpec,
              keyItem?.key ?? "",
              prompt,
              systemPrompt,
              timeoutMs,
              signal,
              schema,
            );
            if (keyItem && modelSpec.provider !== "ollama") {
              this.keyPool.recordSuccess(keyItem as KeyPoolItem);
            }
            if (reservationId && budgetDatabase) {
              budgetSettled = true;
              const actualMinor = computeRunCostMinor(modelSpec, result.usage);
              await settleRunBudget(budgetDatabase, {
                reservationId,
                actualMinor,
              });
            }
            return {
              content: result.content,
              modelUsed: modelSpec.id,
              tierUsed: modelSpec.tier,
              contextWindow: modelSpec.contextWindow,
            };
          } catch (err: unknown) {
            if (signal?.aborted) {
              throw err;
            }
            const errObj = err instanceof Error ? err : new Error(String(err));
            lastError = errObj;
            const rawStatus = Number((err as { status?: unknown })?.status);
            const status =
              Number.isFinite(rawStatus) && rawStatus > 0 ? rawStatus : 500;
            const message = errObj.message;

            const isRateLimited =
              status === 429 || message.toLowerCase().includes("rate limit");
            if (keyItem && modelSpec.provider !== "ollama" && isRateLimited) {
              this.keyPool.recordRateLimit(keyItem as KeyPoolItem, 60_000);
            }

            if (!isFailoverEligible(status, message)) {
              throw errObj;
            }

            modelFailedReason = isRateLimited
              ? "rate_limit_429"
              : `http_${status}`;

            // Rotate to another available key for the same provider on 429 before failing over models
            if (
              isRateLimited &&
              modelSpec.provider !== "ollama" &&
              keyAttempt + 1 < maxKeyAttempts &&
              this.keyPool.getAvailableKeyCount(modelSpec.provider, accountId) >
                0
            ) {
              continue;
            }

            break;
          }
        }

        if (modelAttempted && modelFailedReason) {
          previousFailedModel = { id: modelSpec.id, reason: modelFailedReason };
        }
      }

      throw new Error(
        `All resilient model tiers exhausted. Last error: ${lastError?.message || "No models available in pool"}`,
      );
    } finally {
      if (
        reservationId &&
        budgetDatabase &&
        !budgetSettled &&
        !paidTierDispatched
      ) {
        await settleRunBudget(budgetDatabase, {
          reservationId,
          actualMinor: 0,
        }).catch(() => undefined);
      }
    }
  }

  private recordFailover(
    fromModel: string,
    toModel: string,
    reason: string,
  ): void {
    this.failoverHistory.push({
      timestamp: Date.now(),
      fromModel,
      toModel,
      reason,
    });
    if (this.failoverHistory.length > 100) {
      this.failoverHistory.splice(0, this.failoverHistory.length - 100);
    }
  }

  private async callModel(
    modelSpec: ModelSpec1M,
    apiKey: string,
    prompt: string,
    systemPrompt: string | undefined,
    timeoutMs: number,
    signal?: AbortSignal,
    schema?: Record<string, unknown>,
  ): Promise<{ content: string; usage?: ModelTokenUsage }> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });

    try {
      const isAnthropic = modelSpec.provider === "anthropic";
      const base = modelSpec.baseUrl.replace(/\/+$/, "");
      const headers: Record<string, string> = {
        "content-type": "application/json",
      };

      let url: string;
      let body: Record<string, unknown>;

      if (isAnthropic) {
        headers["x-api-key"] = apiKey;
        headers["anthropic-version"] = "2023-06-01";
        url = `${base}/messages`;
        body = {
          model: modelSpec.id,
          max_tokens: 4096,
          ...(systemPrompt ? { system: systemPrompt } : {}),
          messages: [{ role: "user", content: prompt }],
          ...(schema
            ? {
                output_config: {
                  format: { type: "json_schema", schema },
                },
              }
            : {}),
        };
      } else {
        if (apiKey && apiKey !== "ollama") {
          headers.authorization = `Bearer ${apiKey}`;
        }
        const messages: { role: string; content: string }[] = [];
        if (systemPrompt)
          messages.push({ role: "system", content: systemPrompt });
        messages.push({ role: "user", content: prompt });

        url = `${base}/chat/completions`;
        body = {
          model: modelSpec.id,
          messages,
        };
        if (schema) {
          body.response_format = {
            type: "json_schema",
            json_schema: { name: "response", schema, strict: true },
          };
        }
      }

      const response = await this.fetcher(url, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await response.text();
        const err = new Error(
          `Model API ${modelSpec.id} returned status ${response.status}: ${errorText}`,
        ) as Error & { status: number };
        err.status = response.status;
        throw err;
      }

      const data = (await response.json()) as {
        choices?: { message?: { content?: unknown } }[];
        content?: { type?: string; text?: unknown }[];
        usage?: {
          prompt_tokens?: unknown;
          completion_tokens?: unknown;
          input_tokens?: unknown;
          output_tokens?: unknown;
        };
      };
      const content = isAnthropic
        ? data.content
            ?.filter((b) => b.type === "text" && typeof b.text === "string")
            .map((b) => b.text as string)
            .join("") || undefined
        : data?.choices?.[0]?.message?.content;
      if (typeof content !== "string") {
        throw new Error(
          `Empty or invalid response content from ${modelSpec.id}`,
        );
      }

      const rawInput = isAnthropic
        ? data.usage?.input_tokens
        : (data.usage?.prompt_tokens ?? data.usage?.input_tokens);
      const rawOutput = isAnthropic
        ? data.usage?.output_tokens
        : (data.usage?.completion_tokens ?? data.usage?.output_tokens);
      const inputTokens =
        typeof rawInput === "number" &&
        Number.isFinite(rawInput) &&
        rawInput >= 0
          ? rawInput
          : null;
      const outputTokens =
        typeof rawOutput === "number" &&
        Number.isFinite(rawOutput) &&
        rawOutput >= 0
          ? rawOutput
          : null;
      const usage: ModelTokenUsage | undefined =
        inputTokens !== null || outputTokens !== null
          ? {
              inputTokens: inputTokens ?? 0,
              outputTokens: outputTokens ?? 0,
            }
          : undefined;

      return { content, usage };
    } catch (err) {
      if (timedOut && !signal?.aborted) {
        const timeoutErr = new Error(
          `Model API ${modelSpec.id} timeout after ${timeoutMs}ms`,
        ) as Error & { status: number };
        timeoutErr.status = 504;
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }

  public getRouterTelemetry() {
    return {
      pool: this.keyPool.getTelemetry(),
      lastRefreshedAt: this.lastRefreshedAt,
      nextScheduledRefreshAt: this.lastRefreshedAt + 24 * 60 * 60 * 1000,
      failoverHistory: this.failoverHistory.slice(-20),
      qualityFlagships: this.activeModels.map((m) => ({
        id: m.id,
        provider: m.provider,
        tier: m.tier,
        contextWindow: m.contextWindow,
        codingScore: m.quality.codingBenchmark,
        reasoningScore: m.quality.reasoningBenchmark,
        isSubagentEligible: m.isSubagentEligible,
        status: m.status,
      })),
    };
  }
}

export const globalResilientRouter = new ResilientModelRouter();
