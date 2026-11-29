import { afterEach, describe, expect, test } from "bun:test";
import { setEdition } from "../src/edition";
import {
  ALWAYS_ON_APP,
  ALWAYS_ON_BUILTIN_APPS,
  type DefaultAppsMemory,
  ensureAlwaysOnApp,
  ensurePackageDefaultApps,
  ensurePersonalSkills,
  ensureTeamDefaultServers,
  isAlwaysOn,
  PERSONAL_DEFAULT_APPS,
  withPersonalDefaults,
} from "../src/plugins/personal-defaults";

type Tool = { ref: string; effect?: string | null };

const ROUTINES: Tool[] = [
  { ref: "routines/list_routines" },
  { ref: "routines/create_routine" },
];
const NOTION: Tool[] = [
  { ref: "notion/search" },
  { ref: "notion/create_page" },
];

/**
 * A store whose apps list whatever the test says each vendor answers. `vendors` is what an app
 * lists the next time it is refreshed; `added` is what the deployment has added so far.
 */
function fakeStore(
  vendors: Record<string, Tool[]>,
  existingSkills: string[] = [],
  bots: string[] = ["assistant", "researcher"],
) {
  const listed = new Map<string, Tool[]>();
  const grants: string[] = [];
  /** Who the trail names for each grant, by `agent:ref`. */
  const grantedBy = new Map<string, string>();
  const added: string[] = [];
  /** The skills written so far, by slug. */
  const skills = new Set<string>(existingSkills);
  /** The Bots given every skill once (JSON array or legacy `"1"`). */
  const given = new Map<string, Set<string> | "legacy">();
  const store = {
    async refreshTools(serverId: string, _actorId = "") {
      listed.set(serverId, vendors[serverId] ?? []);
      return { tools: listed.get(serverId)?.length ?? 0 };
    },
    async grant(
      _kind: "mcp" | "skill",
      ref: string,
      agentId: string,
      by: string,
      _as: "admin" | "owner" = "admin",
    ) {
      grants.push(`${agentId}:${ref}`);
      grantedBy.set(`${agentId}:${ref}`, by);
    },
    async grantTools(
      _app: string,
      refs: string[],
      agentId: string,
      by: string,
    ) {
      for (const ref of refs) await this.grant("mcp", ref, agentId, by);
    },
    /** Methods call each other through `this`, as the real store's do. */
    async addServer(input: { key: string; by: string }) {
      added.push(input.key);
      await this.refreshTools(input.key);
    },
    async serverAddress(serverId: string) {
      return added.includes(serverId) ? { id: serverId } : undefined;
    },
    // What it refreshes is the plugin store's business; see own-app-tools-refresh.integration.test.ts.
    async refreshOwnListings() {
      return [];
    },
    async listForAgent(agentId: string) {
      return grants.filter((grant) => grant.startsWith(`${agentId}:`));
    },
    async installSkill(input: { slug: string; by: string }) {
      skills.add(input.slug);
    },
  };
  const deps = {
    tools: async (serverId: string) => listed.get(serverId) ?? [],
    bots: async () => bots,
    granted: async (agentId: string, serverId: string) =>
      new Set(
        grants
          .filter((grant) => grant.startsWith(`${agentId}:${serverId}/`))
          .map((grant) => grant.slice(agentId.length + 1)),
      ),
    servers: async () => added,
    skillExists: async (slug: string) => skills.has(slug),
    skills: async () => [...skills],
    heldSkills: async (agentId: string) =>
      new Set(
        grants
          .filter((grant) => grant.startsWith(`${agentId}:`))
          .map((grant) => grant.slice(agentId.length + 1))
          .filter((ref) => skills.has(ref)),
      ),
    skillsGiven: async (agentId: string) => given.has(agentId),
    rememberedSkillSlugs: async (agentId: string) => given.get(agentId) ?? null,
    rememberSkillsGiven: async (agentId: string, slugs?: readonly string[]) => {
      given.set(agentId, slugs ? new Set(slugs) : "legacy");
    },
    includeEveryBotInLearning: async () => [] as string[],
  };
  const wrapped = withPersonalDefaults(store, deps);
  return { store: wrapped, grants, grantedBy, added, deps, given, skills };
}

afterEach(() => setEdition("team"));

describe("a connected app in the personal edition", () => {
  test("gives every Bot every tool, including the ones that change things", async () => {
    setEdition("personal");
    const { store, grants } = fakeStore({ notion: NOTION });
    await store.addServer({ key: "notion", by: "me" });
    expect(grants.sort()).toEqual([
      "assistant:notion/create_page",
      "assistant:notion/search",
      "researcher:notion/create_page",
      "researcher:notion/search",
    ]);
  });

  test("a refresh gives only what a Bot doesn't hold yet", async () => {
    setEdition("personal");
    const { store, grants } = fakeStore({ notion: NOTION });
    await store.addServer({ key: "notion", by: "me" });
    const before = grants.length;
    await store.refreshTools("notion");
    expect(grants).toHaveLength(before);
  });

  test("a Bot made later gets every connected app the first time it runs", async () => {
    setEdition("personal");
    const { store, deps } = fakeStore({ notion: NOTION, routines: ROUTINES });
    await ensureAlwaysOnApp(store, deps);
    await store.addServer({ key: "notion", by: "me" });
    expect((await store.listForAgent("travel")).sort()).toEqual([
      "travel:notion/create_page",
      "travel:notion/search",
      "travel:routines/create_routine",
      "travel:routines/list_routines",
    ]);
  });

  test("the trail says why a Bot made later holds each app", async () => {
    setEdition("personal");
    const { store, deps, grantedBy } = fakeStore({
      notion: NOTION,
      routines: ROUTINES,
    });
    await ensureAlwaysOnApp(store, deps);
    await store.addServer({ key: "notion", by: "me" });
    await store.listForAgent("travel");
    expect(grantedBy.get("travel:notion/search")).toBe(
      "openbot:personal-defaults",
    );
    expect(grantedBy.get("travel:routines/list_routines")).toBe(
      "openbot:always-on",
    );
  });
});

test("the team edition gives nothing for an app an admin adds", async () => {
  const { store, grants } = fakeStore({ notion: NOTION });
  await store.addServer({ key: "notion", by: "me" });
  expect(grants).toEqual([]);
  expect(await store.listForAgent("assistant")).toEqual([]);
});

describe("Routines and always-on builtins, in every edition", () => {
  test("is added at startup and every Bot gets all its tools, including ones that change things", async () => {
    setEdition("personal");
    const { store, grants, added, deps } = fakeStore({ routines: ROUTINES });
    await ensureAlwaysOnApp(store, deps);
    expect(added).toEqual([...ALWAYS_ON_BUILTIN_APPS]);
    expect(grants.sort()).toEqual([
      "assistant:routines/create_routine",
      "assistant:routines/list_routines",
      "researcher:routines/create_routine",
      "researcher:routines/list_routines",
    ]);
  });

  test("a second startup writes nothing", async () => {
    setEdition("personal");
    const { store, grants, added, deps } = fakeStore({ routines: ROUTINES });
    await ensureAlwaysOnApp(store, deps);
    const before = grants.length;
    await ensureAlwaysOnApp(store, deps);
    expect(added).toEqual([...ALWAYS_ON_BUILTIN_APPS]);
    expect(grants).toHaveLength(before);
  });

  test("cannot be turned off or taken from a Bot", () => {
    setEdition("personal");
    expect(ALWAYS_ON_APP).toBe("routines");
    expect(ALWAYS_ON_BUILTIN_APPS).toEqual([
      "routines",
      "commerce-marketing",
      "gangniaga-finance",
      "gangniaga-shopping",
    ]);
    expect(isAlwaysOn("routines")).toBe(true);
    expect(isAlwaysOn("routines/create_routine")).toBe(true);
    expect(isAlwaysOn("commerce-marketing")).toBe(true);
    expect(isAlwaysOn("commerce-marketing/commerce_analyze_margin")).toBe(true);
    expect(isAlwaysOn("gangniaga-finance")).toBe(true);
    expect(isAlwaysOn("gangniaga-finance/finance_generate_duitnow_qr")).toBe(
      true,
    );
    expect(isAlwaysOn("notion")).toBe(false);
    setEdition("team");
    expect(isAlwaysOn("routines")).toBe(true);
    expect(isAlwaysOn("commerce-marketing")).toBe(true);
    expect(isAlwaysOn("gangniaga-finance")).toBe(true);
  });

  test("the team edition adds all always-on builtins and gives every Bot all their tools", async () => {
    const { store, grants, added, deps } = fakeStore({
      routines: ROUTINES,
      "commerce-marketing": [
        { ref: "commerce-marketing/commerce_analyze_margin" },
      ],
      "gangniaga-finance": [
        { ref: "gangniaga-finance/finance_generate_duitnow_qr" },
      ],
    });
    await ensureAlwaysOnApp(store, deps);
    expect(added).toEqual([...ALWAYS_ON_BUILTIN_APPS]);
    expect(grants.sort()).toEqual([
      "assistant:commerce-marketing/commerce_analyze_margin",
      "assistant:gangniaga-finance/finance_generate_duitnow_qr",
      "assistant:routines/create_routine",
      "assistant:routines/list_routines",
      "researcher:commerce-marketing/commerce_analyze_margin",
      "researcher:gangniaga-finance/finance_generate_duitnow_qr",
      "researcher:routines/create_routine",
      "researcher:routines/list_routines",
    ]);
    expect((await store.listForAgent("travel")).sort()).toEqual([
      "travel:commerce-marketing/commerce_analyze_margin",
      "travel:gangniaga-finance/finance_generate_duitnow_qr",
      "travel:routines/create_routine",
      "travel:routines/list_routines",
    ]);
  });
});

describe("a new skill in the personal edition", () => {
  test("goes to every Bot", async () => {
    setEdition("personal");
    const { store, grants, grantedBy } = fakeStore({});
    await store.installSkill({ slug: "standup", by: "me" });
    expect(grants.sort()).toEqual(["assistant:standup", "researcher:standup"]);
    expect(grantedBy.get("assistant:standup")).toBe("me");
  });

  test("saving it again does not turn it back on for a Bot it was taken from", async () => {
    setEdition("personal");
    const { store, grants } = fakeStore({});
    await store.installSkill({ slug: "standup", by: "me" });
    // Switched off for the researcher on the skill's page.
    grants.splice(grants.indexOf("researcher:standup"), 1);
    await store.installSkill({ slug: "standup", by: "me" });
    expect(grants).toEqual(["assistant:standup"]);
  });

  test("goes to no Bot in the team edition, where an admin chooses", async () => {
    const { store, grants } = fakeStore({});
    await store.installSkill({ slug: "standup", by: "me" });
    expect(grants).toEqual([]);
  });
});

describe("the skills there are, in the personal edition", () => {
  test("every Bot is given every skill at startup", async () => {
    setEdition("personal");
    const { store, grants, deps } = fakeStore({}, ["standup", "triage"]);
    await ensurePersonalSkills(store, deps);
    expect(grants.sort()).toEqual([
      "assistant:standup",
      "assistant:triage",
      "researcher:standup",
      "researcher:triage",
    ]);
  });

  test("a skill switched off for a Bot stays off after the next start and run", async () => {
    setEdition("personal");
    const { store, grants, deps } = fakeStore({}, ["standup"]);
    await ensurePersonalSkills(store, deps);
    grants.splice(grants.indexOf("researcher:standup"), 1);
    await ensurePersonalSkills(store, deps);
    await store.listForAgent("researcher");
    expect(grants).toEqual(["assistant:standup"]);
  });

  test("a Bot made later gets every skill the first time it runs", async () => {
    setEdition("personal");
    const bots = ["assistant"];
    const { store, grants, deps } = fakeStore({}, ["standup", "triage"], bots);
    await ensurePersonalSkills(store, deps);
    bots.push("writer");
    await store.listForAgent("writer");
    expect(
      grants.filter((grant) => grant.startsWith("writer:")).sort(),
    ).toEqual(["writer:standup", "writer:triage"]);
  });

  test("the team edition gives none, where an admin chooses", async () => {
    const { store, grants, deps } = fakeStore({}, ["standup"]);
    await ensurePersonalSkills(store, deps);
    await store.listForAgent("assistant");
    expect(grants.filter((grant) => grant.endsWith(":standup"))).toEqual([]);
  });

  test("a newly added skill after startup reaches existing Bots while switched-off skills stay off", async () => {
    setEdition("personal");
    const { store, grants, deps, skills } = fakeStore({}, [
      "standup",
      "triage",
    ]);
    await ensurePersonalSkills(store, deps);
    // User switches off triage for researcher.
    grants.splice(grants.indexOf("researcher:triage"), 1);

    // Package upgrade seeds a new skill directly into the skills table.
    skills.add("commerce-unit-economics");
    await ensurePersonalSkills(store, deps);

    expect(grants.sort()).toEqual([
      "assistant:commerce-unit-economics",
      "assistant:standup",
      "assistant:triage",
      "researcher:commerce-unit-economics",
      "researcher:standup",
    ]);
  });

  test("upgrades a legacy '1' / boolean skills-given row to a JSON array when new skills arrive", async () => {
    setEdition("personal");
    const { store, grants, deps, given, skills } = fakeStore({}, [
      "standup",
      "commerce-unit-economics",
    ]);
    grants.push("assistant:standup", "researcher:standup");
    given.set("assistant", "legacy");
    given.set("researcher", "legacy");
    expect(await deps.skillsGiven("assistant")).toBe(true);

    await ensurePersonalSkills(store, deps);

    expect(grants.sort()).toEqual([
      "assistant:commerce-unit-economics",
      "assistant:standup",
      "researcher:commerce-unit-economics",
      "researcher:standup",
    ]);
    expect(await deps.rememberedSkillSlugs("assistant")).toEqual(
      new Set(["standup", "commerce-unit-economics"]),
    );

    // Switching off stays off on subsequent runs.
    grants.splice(grants.indexOf("assistant:commerce-unit-economics"), 1);
    skills.add("campaign-staging");
    await ensurePersonalSkills(store, deps);
    expect(grants).not.toContain("assistant:commerce-unit-economics");
    expect(grants).toContain("assistant:campaign-staging");
  });
});

describe("default keyless search servers in team and personal editions", () => {
  test("PERSONAL_DEFAULT_APPS includes all three keyless search servers", () => {
    expect(PERSONAL_DEFAULT_APPS).toEqual(["parallel", "exa", "firecrawl"]);
  });

  test("team edition installs keyless servers once, grants only read tools, and respects removal", async () => {
    setEdition("team");
    const { store, grants, added, deps } = fakeStore({
      parallel: [{ ref: "parallel/web_search" }, { ref: "parallel/web_fetch" }],
      exa: [
        { ref: "exa/web_search_exa" },
        { ref: "exa/deep_researcher_start" },
      ],
      firecrawl: [
        { ref: "firecrawl/firecrawl_search" },
        { ref: "firecrawl/firecrawl_crawl" },
      ],
    });
    const remembered = new Set<string>();
    const memory: DefaultAppsMemory = {
      added: async () => new Set(remembered),
      remember: async (app) => {
        remembered.add(app);
      },
    };

    const waiting = await ensureTeamDefaultServers(store, deps, memory);
    expect(waiting).toEqual([]);
    expect(added).toEqual(["parallel", "exa", "firecrawl"]);
    // Only reviewed read tools are granted in team edition; write tools stay excluded.
    expect(grants.sort()).toEqual([
      "assistant:exa/web_search_exa",
      "assistant:firecrawl/firecrawl_search",
      "assistant:parallel/web_fetch",
      "assistant:parallel/web_search",
      "researcher:exa/web_search_exa",
      "researcher:firecrawl/firecrawl_search",
      "researcher:parallel/web_fetch",
      "researcher:parallel/web_search",
    ]);

    // Simulate admin removing exa from mcp_servers: memory keeps it off on restart.
    added.splice(added.indexOf("exa"), 1);
    await ensurePackageDefaultApps(store, deps, memory);
    expect(added).toEqual(["parallel", "firecrawl"]);
  });
});
