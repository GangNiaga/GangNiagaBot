import { describe, expect, it } from "bun:test";
import type { AgentModelPolicy } from "../src/routing/model-policy";
import { isFixtureModelId } from "../src/routing/model-policy";
import type { ModelSpec1M } from "../src/routing/resilient-router";
import {
  CredentialKeyPool,
  isFailoverEligible,
  ResilientModelRouter,
} from "../src/routing/resilient-router";

describe("Resilient 1M Model Router V2 & Anti-Model Sampah Quality Gate", () => {
  it("prioritizes 1M+ context models and filters low quality models", () => {
    const router = new ResilientModelRouter(undefined, {
      enableDailyRefresh: false,
    });
    const eligible1M = router.getEligibleModels([1, 2, 3]);

    expect(eligible1M.length).toBeGreaterThan(0);
    const firstTier1 = eligible1M.find((m) => m.tier === 1);
    expect(firstTier1).toBeDefined();
    expect(firstTier1!.contextWindow).toBeGreaterThanOrEqual(1_000_000);
    // Quality check
    expect(firstTier1!.quality.codingBenchmark).toBeGreaterThanOrEqual(85);
  });

  it("filters eligible subagent models with large context", () => {
    const router = new ResilientModelRouter(undefined, {
      enableDailyRefresh: false,
    });
    const subagentModels = router.getEligibleModels([1, 2, 3], true);

    expect(subagentModels.length).toBeGreaterThan(0);
    expect(subagentModels.every((m) => m.isSubagentEligible)).toBe(true);

    const flash = subagentModels.find((m) => m.id === "gemini-2.5-flash");
    expect(flash).toBeDefined();
    expect(flash!.contextWindow).toBe(1_048_576);
  });

  it("enforces Quality Gate and rejects weak/truncated/fixture models", () => {
    const router = new ResilientModelRouter(undefined, {
      enableDailyRefresh: false,
    });
    const badModel: ModelSpec1M = {
      id: "tiny-weak-model",
      provider: "openai_compat",
      baseUrl: "https://example.invalid/v1",
      contextWindow: 4096,
      tier: 4,
      description: "Deliberately weak fixture model",
      isSubagentEligible: false,
      quality: {
        codingBenchmark: 40,
        reasoningBenchmark: 40,
        supportsToolCalling: false,
        minContextWindow: 32_000,
      },
      lastVerifiedAt: 0,
      status: "active",
    };
    const gate = router.evaluateQualityGate(badModel);
    expect(gate.passed).toBe(false);

    const fixtureGate = router.evaluateQualityGate({
      ...badModel,
      id: "openai/fixture",
      contextWindow: 1_000_000,
      quality: { ...badModel.quality, codingBenchmark: 99 },
    });
    expect(fixtureGate.passed).toBe(false);
    expect(isFixtureModelId("openai/fixture")).toBe(true);
    expect(isFixtureModelId("gemini-2.5-flash")).toBe(false);
  });

  it("executes daily catalog refresh without throwing", async () => {
    const router = new ResilientModelRouter(undefined, {
      enableDailyRefresh: false,
      fetcher: (async () =>
        new Response("{}", { status: 503 })) as unknown as typeof fetch,
    });
    const refresh = await router.refreshDailyCatalog();
    expect(refresh.updatedAt).toBeGreaterThan(0);
    expect(refresh.totalActive).toBeGreaterThan(0);
    expect(refresh.flagship1MCount).toBeGreaterThanOrEqual(3);
  });

  it("rotates keys based on least_used and round_robin without cross-provider leakage", () => {
    const pool = new CredentialKeyPool();
    pool.hydrateFromEnvironment({ OPENAI_API_KEY: "openai-only-key" });
    // Distinct providers must never receive openai_compat keys
    expect(pool.acquireKey("gemini")).toBeNull();
    expect(pool.acquireKey("openai_compat")?.key).toBe("openai-only-key");

    pool.registerKey("test-gemini", "key-alpha");
    pool.registerKey("test-gemini", "key-beta");
    pool.registerKey("test-gemini", "key-gamma");

    const k1 = pool.acquireKey("test-gemini");
    const k2 = pool.acquireKey("test-gemini");
    const k3 = pool.acquireKey("test-gemini");
    const k4 = pool.acquireKey("test-gemini");

    expect(k1?.key).toBe("key-alpha");
    expect(k2?.key).toBe("key-beta");
    expect(k3?.key).toBe("key-gamma");
    expect(k4?.key).toBe("key-alpha");
    expect(k4?.usageCount).toBe(2);
  });

  it("applies cool-off period when rate limited (429) and returns null when all keys are cooled down", () => {
    const pool = new CredentialKeyPool();
    pool.hydrateFromEnvironment({});
    pool.registerKey("test-nvidia", "nv-key-1");
    pool.registerKey("test-nvidia", "nv-key-2");

    const k1 = pool.acquireKey("test-nvidia")!;
    expect(k1.key).toBe("nv-key-1");

    pool.recordRateLimit(k1, 60_000);
    expect(k1.rateLimitUntil).toBeGreaterThan(Date.now());

    const k2 = pool.acquireKey("test-nvidia")!;
    expect(k2.key).toBe("nv-key-2");

    pool.recordRateLimit(k2, 60_000);
    expect(pool.acquireKey("test-nvidia")).toBeNull();
  });

  it("correctly identifies failover eligible errors vs client 400/401/403 errors", () => {
    expect(isFailoverEligible(429, "Rate limit reached on ITPM")).toBe(true);
    expect(isFailoverEligible(503, "Service Unavailable")).toBe(true);
    expect(isFailoverEligible(500, "Internal Server Error")).toBe(true);
    expect(isFailoverEligible(524, "Cloudflare timeout")).toBe(true);
    expect(isFailoverEligible(404, "Model not found")).toBe(true);
    expect(isFailoverEligible(410, "Gone")).toBe(true);
    expect(isFailoverEligible(0, "fetch failed: ECONNRESET")).toBe(true);

    expect(isFailoverEligible(400, "Bad Request: invalid schema")).toBe(false);
    expect(isFailoverEligible(401, "Unauthorized: invalid api key")).toBe(
      false,
    );
    expect(isFailoverEligible(403, "Forbidden")).toBe(false);
  });

  it("rotates pool keys on 429 and fails over to next tier on 5xx/429", async () => {
    const pool = new CredentialKeyPool();
    pool.hydrateFromEnvironment({
      GEMINI_API_KEYS: "gem-1,gem-2",
      KILO_API_KEY: "kilo-1",
    });

    const calls: { url: string; auth?: string; model?: string }[] = [];
    const fetcher = (async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      const u = String(url);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      calls.push({ url: u, auth: headers.authorization, model: body.model });

      if (headers.authorization === "Bearer gem-1") {
        return new Response("rate limited", { status: 429 });
      }
      if (headers.authorization === "Bearer gem-2") {
        return new Response("upstream error", { status: 503 });
      }
      if (u.includes("127.0.0.1:11434")) {
        return new Response("down", { status: 503 });
      }
      return Response.json({
        choices: [{ message: { content: "ok-from-kilo" } }],
      });
    }) as unknown as typeof fetch;

    const router = new ResilientModelRouter(pool, {
      fetcher,
      enableDailyRefresh: false,
    });
    const res = await router.complete({
      prompt: "hello",
      preferredModel: "gemini-2.5-flash",
    });

    expect(res.content).toBe("ok-from-kilo");
    expect(res.modelUsed).toBe("kilo/kilo-auto/free");
    // gem-1 got 429 -> rotated to gem-2 on gemini-2.5-flash -> 503 -> next gemini model skipped (gem-1 cooled, gem-2 used?) -> kilo succeeded
    expect(calls[0]?.auth).toBe("Bearer gem-1");
    expect(calls[1]?.auth).toBe("Bearer gem-2");
    expect(calls.some((c) => c.model === "kilo/kilo-auto/free")).toBe(true);
  });

  it("propagates 400/401/403 client errors immediately without failover", async () => {
    for (const status of [400, 401, 403]) {
      const pool = new CredentialKeyPool();
      pool.hydrateFromEnvironment({
        GEMINI_API_KEY: "gem-bad",
        KILO_API_KEY: "kilo-good",
      });
      const calls: string[] = [];
      const fetcher = (async (
        _url: string | URL | Request,
        init?: RequestInit,
      ) => {
        const body = JSON.parse(String(init?.body ?? "{}"));
        calls.push(body.model);
        return new Response(`client error ${status}`, { status });
      }) as unknown as typeof fetch;

      const router = new ResilientModelRouter(pool, {
        fetcher,
        enableDailyRefresh: false,
      });
      await expect(
        router.complete({
          prompt: "hello",
          preferredModel: "gemini-2.5-flash",
        }),
      ).rejects.toThrow(`status ${status}`);
      expect(calls).toEqual(["gemini-2.5-flash"]);
    }
  });

  it("isolates openai/fixture from live fallback chains", async () => {
    const pool = new CredentialKeyPool();
    pool.hydrateFromEnvironment({ KILO_API_KEY: "kilo-1" });
    let called = false;
    const router = new ResilientModelRouter(pool, {
      enableDailyRefresh: false,
      fetcher: (async () => {
        called = true;
        return Response.json({ choices: [{ message: { content: "live" } }] });
      }) as unknown as typeof fetch,
    });

    await expect(
      router.complete({ prompt: "hi", preferredModel: "openai/fixture" }),
    ).rejects.toThrow("isolated from live fallback chains");
    expect(called).toBe(false);
  });

  it("denies paid tier 4 by default when no model policy is configured", async () => {
    const pool = new CredentialKeyPool();
    pool.hydrateFromEnvironment({ KILO_API_KEY: "kilo-1" });
    const attempted: string[] = [];
    const fetcher = (async (
      _url: string | URL | Request,
      init?: RequestInit,
    ) => {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      attempted.push(String(body.model));
      return new Response("down", { status: 503 });
    }) as unknown as typeof fetch;
    const router = new ResilientModelRouter(pool, {
      fetcher,
      enableDailyRefresh: false,
    });
    await expect(router.complete({ prompt: "hi" })).rejects.toThrow(
      "exhausted",
    );
    // Without any policy, paid tier 4 must never enter the fallback chain.
    expect(attempted).not.toContain("claude-3-5-sonnet-20241022");
  });

  it("uses the authorized account even when another account has the same model", async () => {
    const pool = new CredentialKeyPool();
    pool.hydrateFromEnvironment({});
    pool.registerKey("kilo", "first-key", "first");
    pool.registerKey("kilo", "second-key", "second");
    const headers: string[] = [];
    const router = new ResilientModelRouter(pool, {
      fetcher: (async (_url, init) => {
        headers.push(new Headers(init?.headers).get("authorization") ?? "");
        return Response.json({ choices: [{ message: { content: "ok" } }] });
      }) as typeof fetch,
      enableDailyRefresh: false,
    });
    const primary = { accountId: "first", modelId: "kilo/kilo-auto/free" };
    const fallback = { ...primary, accountId: "second" };
    const policy = {
      primary,
      fallbacks: [fallback],
      allowPaidFallback: false,
      maxRunCostMinor: 0,
      currency: "USD",
    };
    const failedChoices = [primary];
    await router.complete({ prompt: "hi", policy, failedChoices });
    expect(headers).toEqual(["Bearer second-key"]);
    expect(failedChoices).toEqual([primary]);
    await expect(
      router.complete({
        prompt: "hi",
        policy,
        failedChoices: [primary, fallback],
      }),
    ).rejects.toThrow();
    expect(headers).toHaveLength(1);
  });

  describe("SEC-01: paid fallback tier enforcement", () => {
    it("getEligibleModels includes tier 4 paid models when all tiers are requested", () => {
      const router = new ResilientModelRouter(undefined, {
        enableDailyRefresh: false,
      });
      const allTiers = router.getEligibleModels([1, 2, 3, 4]);
      const paidTier4 = allTiers.find((m) => m.tier === 4);
      expect(paidTier4).toBeDefined();
      expect(paidTier4!.id).toBe("claude-3-5-sonnet-20241022");
    });

    it("getEligibleModels excludes tier 4 paid models when paid fallback is off", () => {
      const router = new ResilientModelRouter(undefined, {
        enableDailyRefresh: false,
      });
      const noPaid = router.getEligibleModels([1, 2, 3]);
      expect(noPaid.find((m) => m.tier === 4)).toBeUndefined();
      expect(noPaid.every((m) => m.tier !== 4)).toBe(true);
    });

    it("complete() can reach a paid tier-4 model when allowPaidFallback is true", async () => {
      const pool = new CredentialKeyPool();
      pool.hydrateFromEnvironment({
        GEMINI_API_KEYS: "gem-1",
        KILO_API_KEY: "kilo-1",
        OPENCODE_ZEN_KEYS: "oc-1",
        NVIDIA_NIM_API_KEYS: "nv-1",
        GROQ_API_KEYS: "gq-1",
        ANTHROPIC_API_KEY: "an-1",
      });
      const fetcher = (async (
        _url: string | URL | Request,
        init?: RequestInit,
      ) => {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        if (body.model === "claude-3-5-sonnet-20241022") {
          // Anthropic's Messages API answers with a content block list, not Chat Completions'
          // choices. A mock that answered in the other shape read as an empty answer.
          return Response.json({
            content: [{ type: "text", text: "paid-tier-4-result" }],
          });
        }
        return new Response("service unavailable", { status: 503 });
      }) as unknown as typeof fetch;
      const router = new ResilientModelRouter(pool, {
        fetcher,
        enableDailyRefresh: false,
      });
      const policy: AgentModelPolicy = {
        primary: { accountId: "acc-001", modelId: "gpt-4" },
        fallbacks: [],
        allowPaidFallback: true,
        maxRunCostMinor: 10000,
        currency: "USD",
      };
      pool.registerKey("anthropic", "an-approved", "acc-001");
      policy.fallbacks.push({
        accountId: "acc-001",
        modelId: "claude-3-5-sonnet-20241022",
      });
      const res = await router.complete({ prompt: "hello", policy });
      expect(res.content).toBe("paid-tier-4-result");
      expect(res.tierUsed).toBe(4);
    });

    it("complete() never reaches a paid tier-4 model when allowPaidFallback is false", async () => {
      const pool = new CredentialKeyPool();
      pool.hydrateFromEnvironment({
        GEMINI_API_KEYS: "gem-1",
        KILO_API_KEY: "kilo-1",
        OPENCODE_ZEN_KEYS: "oc-1",
        NVIDIA_NIM_API_KEYS: "nv-1",
        GROQ_API_KEYS: "gq-1",
        ANTHROPIC_API_KEY: "an-1",
      });
      const fetcher = (async () =>
        new Response("service unavailable", {
          status: 503,
        })) as unknown as typeof fetch;
      const router = new ResilientModelRouter(pool, {
        fetcher,
        enableDailyRefresh: false,
      });
      const policy: AgentModelPolicy = {
        primary: { accountId: "acc-001", modelId: "gpt-4" },
        fallbacks: [],
        allowPaidFallback: false,
        maxRunCostMinor: 0,
        currency: "USD",
      };
      await expect(
        router.complete({ prompt: "hello", policy }),
      ).rejects.toThrow("All resilient model tiers exhausted");
    });

    it("never routes to paid tier-4 when allowPaidFallback true but maxRunCostMinor is 0", async () => {
      const pool = new CredentialKeyPool();
      pool.hydrateFromEnvironment({ ANTHROPIC_API_KEY: "an-1" });
      const attempted: string[] = [];
      const fetcher = (async (
        _url: string | URL | Request,
        init?: RequestInit,
      ) => {
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        attempted.push(String(body.model));
        return new Response("down", { status: 503 });
      }) as unknown as typeof fetch;
      const router = new ResilientModelRouter(pool, {
        fetcher,
        enableDailyRefresh: false,
      });
      const policy: AgentModelPolicy = {
        primary: {
          accountId: "acc-001",
          modelId: "claude-3-5-sonnet-20241022",
        },
        fallbacks: [],
        allowPaidFallback: true,
        maxRunCostMinor: 0,
        currency: "USD",
      };
      await expect(
        router.complete({ prompt: "hello", policy }),
      ).rejects.toThrow("exhausted");
      // No budget => paid tier 4 must never be attempted
      expect(attempted).not.toContain("claude-3-5-sonnet-20241022");
    });

    it("allowedModelIds in provider/model format matches bare Tier 1 spec", async () => {
      const pool = new CredentialKeyPool();
      pool.hydrateFromEnvironment({ GEMINI_API_KEY: "gemini-1" });
      const fetcher = (async () =>
        Response.json({
          choices: [{ message: { content: "ok" } }],
        })) as unknown as typeof fetch;
      const router = new ResilientModelRouter(pool, {
        fetcher,
        enableDailyRefresh: false,
      });
      const res = await router.complete({
        prompt: "hello",
        allowedModelIds: ["gemini/gemini-2.5-flash"],
      });
      expect(res.content).toBe("ok");
      expect(res.modelUsed).toBe("gemini-2.5-flash");
    });
  });
});
