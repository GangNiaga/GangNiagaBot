import { afterEach, describe, expect, test } from "bun:test";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { setEdition } from "../src/edition";
import type { DefaultAppsMemory } from "../src/plugins/personal-defaults";
import {
  loadTenantPackage,
  startTenantPluginSynchronization,
  synchronizeTenantPlugins,
  type TenantPluginStore,
  type TenantPluginSyncDeps,
  validateTenantPackage,
} from "../src/tenant-package";

const base = {
  brand: "tenant: { id: acme, product_name: AcmeBot }",
  agents: `agents:
  - id: general-assistant
    name: General Assistant
    title: Daily Ops
    role_description: Assist with daily operations.
    type: built-in
    system_prompt: Help with daily work.
    skills: [research-public-web, business-sop-lookup]
  - id: finance-specialist
    name: Finance Specialist
    title: Finance
    role_description: Handle billing and ledgers.
    type: built-in
    system_prompt: Manage finance.
    skills: [duitnow-qr-generator]`,
  channels: "channels: []",
  model:
    "model: { provider: openai, credential_secret_ref: openai-key, default_model: gpt-5.6-terra }",
  knowledge: "sources: []",
  skills: `skills:
  - slug: research-public-web
    title: Web Research
    summary: Search the public web.
    instructions: Search and cite sources.
    tools: ["@research/search", "@research/fetch"]
  - slug: business-sop-lookup
    title: SOP Lookup
    summary: Read company SOPs.
    instructions: Search Drive SOPs first.
    tools: ["google-drive/search_files", "google-drive/read_file_content"]
  - slug: duitnow-qr-generator
    title: DuitNow QR
    summary: Generate DuitNow QR codes.
    instructions: Generate EMVCo QR codes.
    tools: ["gangniaga-finance/finance_generate_duitnow_qr", "gangniaga-finance/finance_record_payment_intent"]`,
  themeCss: "",
};

function fakeSyncEnv(
  vendors: Record<string, { ref: string; effect?: string | null }[]>,
  bots: string[] = ["general-assistant", "finance-specialist"],
) {
  const added = new Set<string>();
  const listed = new Map<string, { ref: string; effect?: string | null }[]>();
  const grants = new Map<string, Set<string>>();
  const remembered = new Set<string>();

  const store: TenantPluginStore = {
    async serverAddress(serverId) {
      return added.has(serverId) ? { id: serverId } : undefined;
    },
    async addServer(input) {
      added.add(input.key);
      await this.refreshTools(input.key);
    },
    async refreshTools(serverId) {
      const tools = vendors[serverId] ?? [];
      listed.set(serverId, tools);
      return { tools: tools.length };
    },
    async grantTools(_app, refs, agentId) {
      let set = grants.get(agentId);
      if (!set) {
        set = new Set();
        grants.set(agentId, set);
      }
      for (const ref of refs) set.add(ref);
    },
  };

  const memory: DefaultAppsMemory = {
    added: async () => new Set(remembered),
    remember: async (app) => {
      remembered.add(app);
    },
  };

  const deps: TenantPluginSyncDeps = {
    tools: async (serverId) => listed.get(serverId) ?? [],
    bots: async () => bots,
    granted: async (agentId, serverId) => {
      const set = grants.get(agentId) ?? new Set<string>();
      return new Set([...set].filter((ref) => ref.startsWith(`${serverId}/`)));
    },
    memory,
  };

  return { store, deps, added, listed, grants, remembered };
}

afterEach(() => setEdition("team"));

describe("plugins.yaml validation and loading", () => {
  test("absent plugins.yaml defaults to an empty server list", () => {
    const pkg = validateTenantPackage(base);
    expect(pkg.plugins).toEqual({ servers: [] });
  });

  test("parses servers with snake_case and camelCase options", () => {
    const pkg = validateTenantPackage({
      ...base,
      plugins: `servers:
  - key: parallel
    auto_grant_read_tools: true
  - key: exa
    autoGrantReadTools: true
    autoGrantTo: [general-assistant]
  - key: google-drive`,
    });
    expect(pkg.plugins.servers).toEqual([
      { key: "parallel", autoGrantReadTools: true },
      {
        key: "exa",
        autoGrantReadTools: true,
        autoGrantTo: ["general-assistant"],
      },
      { key: "google-drive", autoGrantReadTools: false },
    ]);
  });

  test("rejects duplicate server keys, non-boolean autoGrantReadTools, and unknown agents", () => {
    expect(() =>
      validateTenantPackage({
        ...base,
        plugins: "servers: [{ key: parallel }, { key: parallel }]",
      }),
    ).toThrow('plugin server "parallel" is declared twice');

    expect(() =>
      validateTenantPackage({
        ...base,
        plugins: 'servers: [{ key: parallel, autoGrantReadTools: "yes" }]',
      }),
    ).toThrow('plugin server "parallel" autoGrantReadTools must be a boolean');

    expect(() =>
      validateTenantPackage({
        ...base,
        plugins: "servers: [{ key: parallel, autoGrantTo: [nobody] }]",
      }),
    ).toThrow(
      'plugins.yaml server "parallel" references unknown agent "nobody"',
    );
  });

  test("editing plugins.yaml changes the package checksum", async () => {
    const directory = await mkdtemp(join(tmpdir(), "openbot-plugins-pkg-"));
    try {
      await cp(
        fileURLToPath(new URL("../../examples/gangniaga", import.meta.url)),
        directory,
        { recursive: true },
      );
      const before = (await loadTenantPackage(directory)).checksum;
      await writeFile(
        join(directory, "plugins.yaml"),
        "servers:\n  - key: routines\n    auto_grant_read_tools: true\n",
        "utf8",
      );
      const after = (await loadTenantPackage(directory)).checksum;
      expect(after).not.toBe(before);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});

describe("examples/gangniaga package contract", () => {
  test("loads plugins.yaml, bound finance/SOP/commerce/routine skills, and agent assignments", async () => {
    const pkg = await loadTenantPackage(
      fileURLToPath(new URL("../../examples/gangniaga", import.meta.url)),
    );
    expect(pkg.tenantId).toBe("gangniaga");
    expect(pkg.plugins.servers.map((server) => server.key)).toEqual([
      "routines",
      "commerce-marketing",
      "gangniaga-finance",
      "parallel",
      "exa",
      "firecrawl",
      "google-drive",
    ]);

    const toolsBySlug = new Map(
      pkg.skills.map((skill) => [skill.slug, skill.tools]),
    );
    expect(toolsBySlug.get("duitnow-qr-generator")).toEqual([
      "gangniaga-finance/finance_generate_duitnow_qr",
      "gangniaga-finance/finance_record_payment_intent",
    ]);
    expect(toolsBySlug.get("stripe-invoice-manager")).toEqual([
      "gangniaga-finance/finance_stripe_invoice_status",
      "gangniaga-finance/finance_audit_transactions",
    ]);
    expect(toolsBySlug.get("b2b-transaction-audit")).toEqual([
      "gangniaga-finance/finance_audit_transactions",
    ]);
    expect(toolsBySlug.get("business-sop-lookup")).toEqual([
      "google-drive/search_files",
      "google-drive/read_file_content",
      "notion/notion-search",
      "notion/notion-fetch",
    ]);
    expect(toolsBySlug.get("commerce-unit-economics")).toEqual([
      "commerce-marketing/commerce_analyze_margin",
      "commerce-marketing/commerce_calculate_roas",
      "commerce-marketing/commerce_audit_utm",
      "commerce-marketing/commerce_segment_rfm",
      "commerce-marketing/commerce_list_staged",
    ]);
    expect(toolsBySlug.get("campaign-staging")).toEqual([
      "commerce-marketing/commerce_stage_pricing_rule",
      "commerce-marketing/commerce_stage_campaign_brief",
      "commerce-marketing/commerce_list_staged",
    ]);
    expect(toolsBySlug.get("routine-automation")).toEqual([
      "routines/create_routine",
      "routines/list_routines",
      "routines/update_routine",
      "routines/create_goal",
      "routines/list_goals",
      "routines/create_trigger",
    ]);

    const skillCreator = pkg.skills.find((s) => s.slug === "skill-creator");
    expect(skillCreator?.instructions).toContain("list_skills");
    expect(skillCreator?.instructions).toContain("read_skill");
    expect(skillCreator?.instructions).toContain("list_skill_tools");
    expect(skillCreator?.instructions).toContain("save_skill");

    const botCreator = pkg.skills.find((s) => s.slug === "bot-creator");
    expect(botCreator?.instructions).toContain("list_bots");
    expect(botCreator?.instructions).toContain("read_bot");
    expect(botCreator?.instructions).toContain("list_bot_skills");
    expect(botCreator?.instructions).toContain("save_bot");

    const byAgent = new Map(
      pkg.agents.map((agent) => [agent.id, agent.skills]),
    );
    expect(byAgent.get("general-assistant")).toEqual([
      "bot-creator",
      "skill-creator",
      "research-public-web",
      "business-sop-lookup",
      "routine-automation",
      "commerce-unit-economics",
      "campaign-staging",
    ]);
    expect(byAgent.get("finance-specialist")).toEqual([
      "duitnow-qr-generator",
      "stripe-invoice-manager",
      "b2b-transaction-audit",
      "commerce-unit-economics",
      "routine-automation",
    ]);
  });
});

describe("synchronizeTenantPlugins", () => {
  test("installs declared servers, grants read tools and skill-resolved tools, and respects admin removal", async () => {
    const pkg = validateTenantPackage({
      ...base,
      plugins: `servers:
  - key: parallel
    auto_grant_read_tools: true
  - key: firecrawl
    auto_grant_read_tools: true
    auto_grant_to: [general-assistant]
  - key: google-drive
    auto_grant_read_tools: false`,
    });

    const env = fakeSyncEnv({
      parallel: [{ ref: "parallel/web_search" }, { ref: "parallel/web_fetch" }],
      firecrawl: [
        { ref: "firecrawl/firecrawl_search" },
        { ref: "firecrawl/firecrawl_scrape" },
        { ref: "firecrawl/firecrawl_crawl" },
      ],
      "google-drive": [
        { ref: "google-drive/search_files" },
        { ref: "google-drive/read_file_content" },
        { ref: "google-drive/list_recent_files" },
      ],
    });

    const { waiting } = await synchronizeTenantPlugins(
      pkg,
      env.store,
      env.deps,
    );
    expect(waiting).toEqual([]);
    expect([...env.added].sort()).toEqual([
      "firecrawl",
      "google-drive",
      "parallel",
    ]);

    // general-assistant gets parallel reads, firecrawl reads (NOT firecrawl_crawl write), and Drive tools from its skill.
    expect([...(env.grants.get("general-assistant") ?? [])].sort()).toEqual([
      "firecrawl/firecrawl_scrape",
      "firecrawl/firecrawl_search",
      "google-drive/read_file_content",
      "google-drive/search_files",
      "parallel/web_fetch",
      "parallel/web_search",
    ]);

    // finance-specialist gets parallel reads (auto_grant_read_tools: true with no auto_grant_to filter),
    // does NOT get firecrawl (auto_grant_to restricted to general-assistant) and does NOT get Drive.
    expect([...(env.grants.get("finance-specialist") ?? [])].sort()).toEqual([
      "parallel/web_fetch",
      "parallel/web_search",
    ]);

    // If an admin removes firecrawl, re-sync respects removal and does not re-add it.
    env.added.delete("firecrawl");
    env.listed.delete("firecrawl");
    await synchronizeTenantPlugins(pkg, env.store, env.deps);
    expect(env.added.has("firecrawl")).toBe(false);
  });

  test("handles offline remote MCPs non-blocking and completes grants when background retry succeeds", async () => {
    const pkg = validateTenantPackage({
      ...base,
      plugins: `servers:
  - key: exa
    auto_grant_read_tools: true`,
    });

    const vendors: Record<string, { ref: string }[]> = { exa: [] };
    const env = fakeSyncEnv(vendors);

    const stop = startTenantPluginSynchronization(pkg, env.store, env.deps, {
      retryMs: [20],
    });
    try {
      await waitFor(async () => env.added.has("exa"));
      expect(env.grants.get("general-assistant")).toBeUndefined();

      // Network recovers and Exa lists its tools.
      vendors.exa = [
        { ref: "exa/web_search_exa" },
        { ref: "exa/web_fetch_exa" },
        { ref: "exa/deep_researcher_start" },
      ];
      await waitFor(
        async () => (env.grants.get("general-assistant")?.size ?? 0) === 2,
      );
      expect([...(env.grants.get("general-assistant") ?? [])].sort()).toEqual([
        "exa/web_fetch_exa",
        "exa/web_search_exa",
      ]);
    } finally {
      stop();
    }
  });
});

async function waitFor(condition: () => Promise<boolean>) {
  const deadline = Date.now() + 5_000;
  while (!(await condition())) {
    if (Date.now() > deadline) throw new Error("timed out waiting");
    await Bun.sleep(15);
  }
}
