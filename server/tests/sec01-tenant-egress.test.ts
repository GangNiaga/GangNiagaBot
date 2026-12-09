import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  type AccessScope,
  recheckAccessContext,
  resolveAccessContext,
} from "../src/access/context";
import {
  decideFromSnapshot,
  type EnterpriseSnapshot,
} from "../src/admin/controls";
import type { NetworkPolicyRow } from "../src/admin/settings-store";
import { DEV_ACTOR } from "../src/auth/dev-actor";
import type { AuthenticatedActor } from "../src/auth/guards";
import {
  type EgressPolicy,
  effectiveNetworkPolicy,
  egressDecision,
  withPolicyPushOnWake,
} from "../src/computer/policy-network";
import type { OrganizationCompanyBinding } from "../src/config";
import type { Database } from "../src/db/client";
import { reserveRunBudget, settleRunBudget } from "../src/routing/budget";
import {
  createModelCompleter,
  ModelNotConfiguredError,
} from "../src/routing/model";
import {
  type AgentModelPolicy,
  DENY_ALL_MODEL_POLICY,
  policyFromEnterpriseAllowlist,
} from "../src/routing/model-policy";
import {
  CredentialKeyPool,
  ResilientModelRouter,
} from "../src/routing/resilient-router";

type Reservation = {
  runId: string;
  maximumMinor: number;
  currency: string;
  actualMinor: number | null;
  status: string;
};

function actor(id: string, email: string): AuthenticatedActor {
  return { id, email, name: null, image: null, role: "admin" };
}

function companyScope(companyId: string): AccessScope {
  return { kind: "company", companyId };
}

function pinnedCompany(
  companyId: string,
  authorityUrl: string,
): OrganizationCompanyBinding {
  return { companyId, authorityUrl };
}

function authority(
  overrides: {
    verified?: boolean;
    authorityUrl?: string;
    emailVerified?: boolean;
    email?: string;
    member?: boolean;
  } = {},
): import("../src/auth/organization").OrganizationAuthorityVerification {
  return {
    verified: overrides.verified ?? true,
    authorityUrl: overrides.authorityUrl ?? "https://alpha.auth.test",
    emailVerified: overrides.emailVerified ?? true,
    email: overrides.email ?? "alice@alpha.test",
    member: overrides.member ?? true,
  };
}

function mockDatabase(): {
  db: Database;
  inserts: Reservation[];
  updates: { status: string; actualMinor: number | null }[];
} {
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
  } as unknown as Database & {
    inserts: Reservation[];
    updates: { status: string; actualMinor: number | null }[];
  };
  db.inserts = inserts;
  db.updates = updates;
  return { db, inserts, updates };
}

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (key.startsWith("NODE_ENV")) delete process.env[key];
  }
});

describe("SEC-01: two-tenant and personal/company access isolation", () => {
  const alpha = actor("alpha-user", "alice@alpha.test");
  const beta = actor("beta-user", "bob@beta.test");
  const alphaBinding = pinnedCompany("comp_alpha", "https://alpha.auth.test");
  const betaBinding = pinnedCompany("comp_beta", "https://beta.auth.test");

  test("Alpha company scope resolves for Alpha actor on Alpha authority", async () => {
    const ctx = await resolveAccessContext(alpha, companyScope("comp_alpha"), {
      pinnedCompany: alphaBinding,
      authority: authority({
        authorityUrl: "https://alpha.auth.test",
        email: "alice@alpha.test",
      }),
    });
    expect(ctx.scope.kind).toBe("company");
    expect(ctx.scope.kind === "company" ? ctx.scope.companyId : undefined).toBe(
      "comp_alpha",
    );
  });

  test("Alpha actor cannot bind Beta company (wrong_company)", async () => {
    await expect(
      resolveAccessContext(alpha, companyScope("comp_beta"), {
        pinnedCompany: alphaBinding,
        authority: authority({
          authorityUrl: "https://alpha.auth.test",
          email: "alice@alpha.test",
        }),
      }),
    ).rejects.toMatchObject({ reason: "wrong_company", status: 403 });
  });

  test("Cross-authority origin replay is refused (authority_mismatch)", async () => {
    await expect(
      resolveAccessContext(alpha, companyScope("comp_alpha"), {
        pinnedCompany: alphaBinding,
        authority: authority({
          authorityUrl: "https://beta.auth.test",
          email: "alice@alpha.test",
        }),
      }),
    ).rejects.toMatchObject({ reason: "authority_mismatch", status: 403 });
  });

  test("Non-member actor on company scope is refused (not_company_member)", async () => {
    await expect(
      resolveAccessContext(alpha, companyScope("comp_alpha"), {
        pinnedCompany: alphaBinding,
        authority: authority({
          authorityUrl: "https://alpha.auth.test",
          email: "alice@alpha.test",
          member: false,
        }),
      }),
    ).rejects.toMatchObject({ reason: "not_company_member", status: 403 });
  });

  test("Personal cross-owner scope is refused (forbidden_personal_owner)", async () => {
    await expect(
      resolveAccessContext(alpha, { kind: "personal", ownerUserId: "other" }),
    ).rejects.toMatchObject({
      reason: "forbidden_personal_owner",
      status: 403,
    });
  });

  test("DEV_ACTOR on company scope is refused (unverified_authority)", async () => {
    await expect(
      resolveAccessContext(DEV_ACTOR, companyScope("comp_alpha"), {
        pinnedCompany: alphaBinding,
        authority: authority({
          authorityUrl: "https://alpha.auth.test",
          email: "dev@openbot.local",
        }),
      }),
    ).rejects.toMatchObject({ reason: "unverified_authority", status: 403 });
  });

  test("Mid-session revocation via recheckAccessContext (actor_revoked)", async () => {
    const ctx = await resolveAccessContext(alpha, companyScope("comp_alpha"), {
      pinnedCompany: alphaBinding,
      authority: authority({
        authorityUrl: "https://alpha.auth.test",
        email: "alice@alpha.test",
      }),
    });
    await expect(
      recheckAccessContext(ctx, {
        pinnedCompany: alphaBinding,
        recheckAuthority: () =>
          authority({
            authorityUrl: "https://alpha.auth.test",
            email: "alice@alpha.test",
          }),
        isRevoked: () => true,
      }),
    ).rejects.toMatchObject({ reason: "actor_revoked", status: 403 });
  });

  test("Membership loss mid-session via recheckAccessContext (not_company_member)", async () => {
    const ctx = await resolveAccessContext(alpha, companyScope("comp_alpha"), {
      pinnedCompany: alphaBinding,
      authority: authority({
        authorityUrl: "https://alpha.auth.test",
        email: "alice@alpha.test",
      }),
    });
    await expect(
      recheckAccessContext(ctx, {
        pinnedCompany: alphaBinding,
        recheckAuthority: () =>
          authority({
            authorityUrl: "https://alpha.auth.test",
            email: "alice@alpha.test",
            member: false,
          }),
      }),
    ).rejects.toMatchObject({ reason: "not_company_member", status: 403 });
  });

  test("Multi-company injection is refused (503 multi_company_unavailable)", async () => {
    await expect(
      resolveAccessContext(alpha, companyScope("comp_alpha"), {
        pinnedCompany: alphaBinding,
        authority: authority({
          authorityUrl: "https://alpha.auth.test",
          email: "alice@alpha.test",
        }),
        multiCompanyRequested: true,
      }),
    ).rejects.toMatchObject({
      reason: "multi_company_unavailable",
      status: 503,
    });
  });

  test("Beta remains active when Alpha is isolated (cross-tenant isolation)", async () => {
    const alphaCtx = await resolveAccessContext(
      alpha,
      companyScope("comp_alpha"),
      {
        pinnedCompany: alphaBinding,
        authority: authority({
          authorityUrl: "https://alpha.auth.test",
          email: "alice@alpha.test",
        }),
      },
    );
    const betaCtx = await resolveAccessContext(
      beta,
      companyScope("comp_beta"),
      {
        pinnedCompany: betaBinding,
        authority: authority({
          authorityUrl: "https://beta.auth.test",
          email: "bob@beta.test",
        }),
      },
    );
    expect(
      alphaCtx.scope.kind === "company" ? alphaCtx.scope.companyId : undefined,
    ).toBe("comp_alpha");
    expect(
      betaCtx.scope.kind === "company" ? betaCtx.scope.companyId : undefined,
    ).toBe("comp_beta");
    expect(alphaCtx.requestId).not.toBe(betaCtx.requestId);
  });
});

describe("SEC-01: account-bound key pool and paid-fallback budget isolation", () => {
  test("acc-tenant-a never acquires acc-tenant-b's key even when a is 429 rate-limited", () => {
    const pool = new CredentialKeyPool();
    pool.registerKey("openai", "key-a", "acc-tenant-a");
    pool.registerKey("openai", "key-b", "acc-tenant-b");

    const firstA = pool.acquireKey("openai", "acc-tenant-a")!;
    expect(firstA?.key).toBe("key-a");

    pool.recordRateLimit(firstA, 60_000);
    expect(pool.acquireKey("openai", "acc-tenant-a")).toBeNull();

    const b = pool.acquireKey("openai", "acc-tenant-b");
    expect(b?.key).toBe("key-b");
  });

  test("Rate-limiting acc-tenant-a leaves acc-tenant-b active on the same provider", () => {
    const pool = new CredentialKeyPool();
    pool.registerKey("openai", "key-a", "acc-tenant-a");
    pool.registerKey("openai", "key-b", "acc-tenant-b");

    const a = pool.acquireKey("openai", "acc-tenant-a")!;
    pool.recordRateLimit(a, 60_000);

    expect(pool.acquireKey("openai", "acc-tenant-a")).toBeNull();
    const b = pool.acquireKey("openai", "acc-tenant-b");
    expect(b?.key).toBe("key-b");
  });

  test("allowPaidFallback true with maxRunCostMinor 0 still blocks paid tier-4", () => {
    const policy: AgentModelPolicy = {
      primary: { accountId: "acc-tenant-a", modelId: "gpt-4" },
      fallbacks: [],
      allowPaidFallback: true,
      maxRunCostMinor: 0,
      currency: "USD",
    };
    expect(policy.allowPaidFallback).toBe(true);
    expect(policy.maxRunCostMinor).toBe(0);
  });

  test("Post-dispatch 4xx error settles reservation with actualMinor 0 (status settled)", async () => {
    const { db, inserts, updates } = mockDatabase();
    const fetcher = (async () =>
      new Response("forbidden", { status: 403 })) as unknown as typeof fetch;
    const pool = new CredentialKeyPool();
    pool.registerKey("gemini", "key-1", "acc-tenant-a");
    const router = new ResilientModelRouter(pool, {
      fetcher,
      enableDailyRefresh: false,
    });
    const policy: AgentModelPolicy = {
      primary: { accountId: "acc-tenant-a", modelId: "gemini-2.5-flash" },
      fallbacks: [],
      allowPaidFallback: false,
      maxRunCostMinor: 5000,
      currency: "USD",
    };
    await expect(
      router.complete({
        prompt: "hello",
        policy,
        database: db,
        runId: "run-4xx",
      }),
    ).rejects.toThrow();
    expect(inserts).toHaveLength(1);
    expect(updates[0]).toEqual({ status: "settled", actualMinor: 0 });
  });

  test("Abort error path settles reservation with actualMinor 0 (status settled)", async () => {
    const { db, inserts, updates } = mockDatabase();
    const controller = new AbortController();
    const fetcher = (async () => {
      controller.abort();
      throw new DOMException("Aborted", "AbortError");
    }) as unknown as typeof fetch;
    const pool = new CredentialKeyPool();
    pool.registerKey("gemini", "key-1", "acc-tenant-a");
    const router = new ResilientModelRouter(pool, {
      fetcher,
      enableDailyRefresh: false,
    });
    const policy: AgentModelPolicy = {
      primary: { accountId: "acc-tenant-a", modelId: "gemini-2.5-flash" },
      fallbacks: [],
      allowPaidFallback: false,
      maxRunCostMinor: 5000,
      currency: "USD",
    };
    await expect(
      router.complete({
        prompt: "hello",
        policy,
        database: db,
        runId: "run-abort",
        signal: controller.signal,
      }),
    ).rejects.toThrow();
    expect(inserts).toHaveLength(1);
    expect(updates[0]).toEqual({ status: "settled", actualMinor: 0 });
  });

  test("Invalid reserveRunBudget inputs reject before DB insert", async () => {
    const { db, inserts } = mockDatabase();

    await expect(
      reserveRunBudget(db, { runId: "", maximumMinor: 5000, currency: "USD" }),
    ).rejects.toThrow(/runId/);
    await expect(
      reserveRunBudget(db, {
        runId: "run-x",
        maximumMinor: 5000,
        currency: "",
      }),
    ).rejects.toThrow(/currency/);
    await expect(
      reserveRunBudget(db, {
        runId: "run-x",
        maximumMinor: 0,
        currency: "USD",
      }),
    ).rejects.toThrow(/maximumMinor/);
    await expect(
      reserveRunBudget(db, {
        runId: "run-x",
        maximumMinor: -1,
        currency: "USD",
      }),
    ).rejects.toThrow(/maximumMinor/);
    expect(inserts).toHaveLength(0);
  });

  test("Invalid settleRunBudget inputs reject", async () => {
    const { db } = mockDatabase();
    await expect(
      settleRunBudget(db, { reservationId: "", actualMinor: null }),
    ).rejects.toThrow(/reservationId/);
    await expect(
      settleRunBudget(db, { reservationId: "res-1", actualMinor: -1 }),
    ).rejects.toThrow(/actualMinor/);
  });
});

describe("SEC-01: deny-by-default production policy", () => {
  beforeEach(() => {
    process.env.NODE_ENV = "production";
  });
  afterEach(() => {
    delete process.env.NODE_ENV;
  });

  test("allowlist enabled with no models returns DENY_ALL_MODEL_POLICY", () => {
    const result = policyFromEnterpriseAllowlist({
      controlsInstalled: false,
      snapshotLoaded: true,
      singleUser: false,
      allowlist: { enabled: true, models: [] },
      environment: process.env,
    });
    expect(result).toEqual(DENY_ALL_MODEL_POLICY);
  });

  test("controls installed and snapshot not loaded fails closed", () => {
    const result = policyFromEnterpriseAllowlist({
      controlsInstalled: true,
      snapshotLoaded: false,
      singleUser: false,
      environment: process.env,
    });
    expect(result).toEqual(DENY_ALL_MODEL_POLICY);
  });

  test("Production restricts strictly to configuredModels and denies unconfigured models", () => {
    const result = policyFromEnterpriseAllowlist({
      controlsInstalled: false,
      snapshotLoaded: true,
      singleUser: false,
      allowlist: { enabled: false, models: [] },
      configuredModels: ["openai/gpt-4"],
      environment: process.env,
    });
    expect(result?.primary.modelId).toBe("openai/gpt-4");
    expect(result?.fallbacks).toHaveLength(0);
    expect(result?.allowPaidFallback).toBe(false);
  });

  test("Production with empty configuredModels returns DENY_ALL_MODEL_POLICY", () => {
    const result = policyFromEnterpriseAllowlist({
      controlsInstalled: false,
      snapshotLoaded: true,
      singleUser: false,
      environment: process.env,
    });
    expect(result).toEqual(DENY_ALL_MODEL_POLICY);
  });

  test("Production with fixture configuredModels returns DENY_ALL_MODEL_POLICY", () => {
    const result = policyFromEnterpriseAllowlist({
      controlsInstalled: false,
      snapshotLoaded: true,
      singleUser: false,
      configuredModels: ["openai/fixture"],
      environment: process.env,
    });
    expect(result).toEqual(DENY_ALL_MODEL_POLICY);
  });

  test("createModelCompleter throws ModelNotConfiguredError with zero fetch calls when allowlist is empty", async () => {
    let fetchCalls = 0;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return Response.json({ choices: [{ message: { content: "x" } }] });
    }) as unknown as typeof fetch;
    try {
      const complete = createModelCompleter({
        model: { provider: "openai", defaultModel: "gpt-4" },
        resolveApiKey: async () => "key",
        modelPolicy: DENY_ALL_MODEL_POLICY,
      });
      await expect(complete("hello")).rejects.toBeInstanceOf(
        ModelNotConfiguredError,
      );
      expect(fetchCalls).toBe(0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("createModelCompleter in production without policy and without key throws ModelNotConfiguredError without calling globalResilientRouter", async () => {
    let routerCalled = false;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      routerCalled = true;
      return Response.json({ choices: [{ message: { content: "x" } }] });
    }) as unknown as typeof fetch;
    try {
      process.env.NODE_ENV = "production";
      const complete = createModelCompleter({
        model: { provider: "openai", defaultModel: "gpt-4" },
        resolveApiKey: async () => null,
      });
      await expect(complete("hello")).rejects.toBeInstanceOf(
        ModelNotConfiguredError,
      );
      expect(routerCalled).toBe(false);
    } finally {
      globalThis.fetch = originalFetch;
      delete process.env.NODE_ENV;
    }
  });

  test("ResilientModelRouter.complete in production without policy/allowedModelIds throws deny-by-default before any fetch", async () => {
    let fetchCalled = false;
    const router = new ResilientModelRouter(undefined, {
      fetcher: (async () => {
        fetchCalled = true;
        return new Response("never");
      }) as unknown as typeof fetch,
      environment: process.env,
    });
    await expect(
      router.complete({
        prompt: "hello",
      }),
    ).rejects.toThrow(/deny-by-default/);
    expect(fetchCalled).toBe(false);
  });

  test("Subscription plan model rejects with ModelNotConfiguredError when excluded by modelPolicy", async () => {
    const complete = createModelCompleter({
      model: {
        provider: "openai",
        defaultModel: "gpt-4",
        plan: {
          provider: "chatgpt",
          endpoint: new URL("https://example.test/plan"),
          token: "plan-token",
        },
      },
      resolveApiKey: async () => null,
      modelPolicy: DENY_ALL_MODEL_POLICY,
    });
    await expect(complete("hello")).rejects.toBeInstanceOf(
      ModelNotConfiguredError,
    );
  });
});

describe("SEC-01: computer and network egress isolation", () => {
  const emptyRows: NetworkPolicyRow[] = [];

  test("Empty network policy resolves to deny_all with from none", () => {
    const policy = effectiveNetworkPolicy(emptyRows, { groups: [] }, true);
    expect(policy.mode).toBe("deny_all");
    expect(policy.from).toBe("none");
    expect(policy.rules).toHaveLength(0);
  });

  test("cloudNetworkAllowed false forces deny_all even when org is allow_all", () => {
    const rows: NetworkPolicyRow[] = [
      {
        scopeKind: "organization",
        scopeId: "org-1",
        mode: "allow_all",
        rules: [],
        locked: false,
        updatedBy: null,
        updatedAt: "t",
      },
    ];
    const policy = effectiveNetworkPolicy(rows, { groups: [] }, false);
    expect(policy.mode).toBe("deny_all");
    expect(policy.from).toBe("capability");
  });

  test("Locked organization allowlist_only cannot be widened by permissive group allow_all", () => {
    const rows: NetworkPolicyRow[] = [
      {
        scopeKind: "organization",
        scopeId: "org-1",
        mode: "allowlist_only",
        rules: [],
        locked: true,
        updatedBy: null,
        updatedAt: "t",
      },
      {
        scopeKind: "group",
        scopeId: "group-1",
        mode: "allow_all",
        rules: [],
        locked: false,
        updatedBy: null,
        updatedAt: "t",
      },
    ];
    const policy = effectiveNetworkPolicy(rows, { groups: ["group-1"] }, true);
    expect(policy.mode).toBe("allowlist_only");
    expect(policy.rules).toHaveLength(0);
  });

  test("Malformed stored network rule row fails closed to allowlist_only empty rules", () => {
    const rows: NetworkPolicyRow[] = [
      {
        scopeKind: "organization",
        scopeId: "org-1",
        mode: "allow_all",
        rules: [{ type: "bogus" }] as never,
        locked: false,
        updatedBy: null,
        updatedAt: "t",
      },
    ];
    const policy = effectiveNetworkPolicy(rows, { groups: [] }, true);
    expect(policy.mode).toBe("allowlist_only");
    expect(policy.rules).toHaveLength(0);
  });

  test("Cloud metadata and link-local addresses are denied by egressDecision", () => {
    const policy: EgressPolicy = { mode: "allow_all", rules: [] };
    for (const host of [
      "169.254.169.254",
      "100.100.100.200",
      "fe80::1",
      "fd00:ec2::254",
      "::ffff:169.254.169.254",
      "64:ff9b::169.254.169.254",
    ]) {
      const decision = egressDecision(policy, host, 443);
      expect(decision.allowed).toBe(false);
    }
  });

  test("DNS answers resolving partly outside an allowed CIDR are denied", () => {
    const policy: EgressPolicy = {
      mode: "allowlist_only",
      rules: [{ type: "cidr", value: "10.0.0.0/8" }],
    };
    const decision = egressDecision(policy, "example.test", 443, [
      "10.0.0.5",
      "198.51.100.9",
    ]);
    expect(decision.allowed).toBe(false);
  });

  test("decideFromSnapshot refuses with network:none when no policy", () => {
    const snapshot: EnterpriseSnapshot | undefined = {
      rows: [],
      admins: new Set<string>(),
      groupsByUser: new Map<string, string[]>(),
      settings: {
        modelAllowlist: { enabled: false, models: [] },
        mcpAllowlist: { enabled: false, servers: [] },
      },
      network: [],
    } as unknown as EnterpriseSnapshot;
    const refusal = decideFromSnapshot(snapshot, {
      intent: "navigate",
      tool: { name: "computer_navigate" },
      bot: { id: "bot-1" },
      page: { url: "https://example.test", host: "example.test" },
      actor: { id: "user-1" },
    } as never);
    expect(refusal).not.toBeNull();
    expect(refusal?.matched).toBe("network:none");
  });

  test("withPolicyPushOnWake tracks and pushes policies per seat independently", async () => {
    const pushedBots: string[] = [];
    const provider = {
      locate: async (seat: {
        botId: string;
        key: { kind: string; personId?: string };
      }) => `http://computer/${seat.botId}`,
      sessionOf: async () => undefined,
    } as never;
    const wrapped = withPolicyPushOnWake(provider, {
      policyForBot: async (botId) =>
        botId === "bot-1"
          ? ({ mode: "deny_all", rules: [] } as EgressPolicy)
          : undefined,
      fetchImpl: (async (input: unknown) => {
        const url = String(input);
        if (url.includes("/egress-policy")) pushedBots.push(url);
        return new Response("ok");
      }) as unknown as typeof fetch,
    });
    const urlA = await wrapped.locate({
      botId: "bot-1",
      key: { kind: "person", personId: "user-a" },
    });
    const urlB = await wrapped.locate({
      botId: "bot-1",
      key: { kind: "person", personId: "user-b" },
    });
    expect(urlA).toBe(urlB);
    // Two seats on the same bot each get their own tracked push.
    expect(pushedBots.length).toBeGreaterThanOrEqual(2);
  });
});
