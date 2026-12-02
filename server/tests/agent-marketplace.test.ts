import { describe, expect, test } from "bun:test";
import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import {
  createAgentMarketplaceRoutes,
  createMemoryMarketplaceStore,
  type MarketplaceAgent,
} from "../src/agents/marketplace";
import { createAgentRoutes } from "../src/agents/routes";
import type { AgentProfileStore } from "../src/agents/profile-store";
import type { AgentProfile } from "../src/agents/profile-types";
import type { AppVariables } from "../src/auth/guards";

const actor = {
  id: "user-1",
  email: "member@openbot.test",
  role: "user",
} as const;

const AGENTS: readonly MarketplaceAgent[] = [
  {
    id: "agent-expenses",
    name: "Expenses",
    title: "Finance Operations",
    roleDescription: "Review receipts and prepare reimbursement reports.",
    version: "1.2.0",
    installable: true,
    visibility: "private",
  },
  {
    id: "agent-knowledge",
    name: "Knowledge",
    title: "Company knowledge",
    roleDescription: "Answers questions from the knowledge base.",
    version: "2.0.0",
    installable: false,
    visibility: "public",
  },
];

const installed: AgentProfile[] = [];

function profileStore() {
  return {
    async create(
      _receivedActor: { id: string; role: string },
      input: {
        name: string;
        title: string;
        roleDescription: string;
        visibility: "public" | "private";
        endpoint?: string;
      },
    ) {
      const profile: AgentProfile = {
        id: `agent_${installed.length + 1}`,
        name: input.name,
        title: input.title,
        roleDescription: input.roleDescription,
        avatarSeed: input.name,
        visibility: input.visibility,
        ownerUserId: actor.id,
        systemOwned: false,
        hidden: false,
        pinned: false,
        deletedAt: null,
        endpoint: input.endpoint ?? null,
        hasAuth: false,
        hasCallbackToken: false,
        isolated: false,
        ...(input.endpoint ? { endpoint: input.endpoint } : {}),
      };
      installed.push(profile);
      return profile;
    },
  } as unknown as AgentProfileStore;
}

const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
  context,
  next,
) => {
  context.set("actor", actor);
  await next();
};

function appFor(marketplace: {
  list: () => Promise<MarketplaceAgent[]>;
  get: () => Promise<MarketplaceAgent | null>;
}) {
  const app = new Hono<{ Variables: AppVariables }>();
  app.route(
    "/",
    createAgentMarketplaceRoutes(
      {
        async list() {
          return marketplace.list();
        },
        async get() {
          return marketplace.get();
        },
      },
      requireUser,
      profileStore(),
    ),
  );
  return app;
}

async function json(response: Response) {
  return response.json();
}

describe("agent marketplace", () => {
  test("discovers the agents this person may see, each with its reviewed version", async () => {
    const app = appFor({
      list: async () => [...AGENTS],
      get: async () => null,
    });
    const response = await app.request("http://openbot.test/marketplace");
    expect(response.status).toBe(200);
    const body = (await json(response)) as { agents: MarketplaceAgent[] };
    expect(body.agents).toHaveLength(2);
    expect(body.agents[0]).toMatchObject({
      id: "agent-expenses",
      version: "1.2.0",
    });
    expect(body.agents[1]).toMatchObject({
      id: "agent-knowledge",
      version: "2.0.0",
    });
  });

  test("previews one agent including its version and installable flag", async () => {
    const app = appFor({
      list: async () => [],
      get: async () => AGENTS[0],
    });
    const response = await app.request(
      "http://openbot.test/marketplace/agent-expenses",
    );
    expect(response.status).toBe(200);
    const body = (await json(response)) as { agent: MarketplaceAgent };
    expect(body.agent).toMatchObject({
      id: "agent-expenses",
      name: "Expenses",
      version: "1.2.0",
      installable: true,
    });
  });

  test("preview returns 404 for an agent nobody may see", async () => {
    const app = appFor({
      list: async () => [],
      get: async () => null,
    });
    const response = await app.request(
      "http://openbot.test/marketplace/missing",
    );
    expect(response.status).toBe(404);
    expect(await json(response)).toEqual({
      error: "Couldn't find that agent.",
    });
  });

  test("installs an agent when the version matches and it is installable", async () => {
    installed.length = 0;
    const app = appFor({
      list: async () => [],
      get: async () => AGENTS[0],
    });
    const response = await app.request(
      "http://openbot.test/marketplace/agent-expenses/install",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ version: "1.2.0" }),
      },
    );
    expect(response.status).toBe(201);
    const body = (await json(response)) as { agent: AgentProfile };
    expect(body.agent.name).toBe("Expenses");
    expect(body.agent.title).toBe("Finance Operations");
    expect(body.agent.visibility).toBe("private");
  });

  test("denies install when the version does not match the preview", async () => {
    installed.length = 0;
    const app = appFor({
      list: async () => [],
      get: async () => AGENTS[0],
    });
    const response = await app.request(
      "http://openbot.test/marketplace/agent-expenses/install",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ version: "9.9.9" }),
      },
    );
    expect(response.status).toBe(409);
    expect(await json(response)).toEqual({
      error: "That version is no longer available.",
    });
    expect(installed).toHaveLength(0);
  });

  test("denies install when the agent is not installable", async () => {
    installed.length = 0;
    const app = appFor({
      list: async () => [],
      get: async () => AGENTS[1],
    });
    const response = await app.request(
      "http://openbot.test/marketplace/agent-knowledge/install",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ version: "2.0.0" }),
      },
    );
    expect(response.status).toBe(403);
    expect(await json(response)).toEqual({
      error: "This agent cannot be installed right now.",
    });
    expect(installed).toHaveLength(0);
  });

  test("denies install for an unknown agent", async () => {
    installed.length = 0;
    const app = appFor({
      list: async () => [],
      get: async () => null,
    });
    const response = await app.request(
      "http://openbot.test/marketplace/missing/install",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ version: "1.0.0" }),
      },
    );
    expect(response.status).toBe(404);
    expect(await json(response)).toEqual({
      error: "Couldn't find that agent.",
    });
    expect(installed).toHaveLength(0);
  });

  test("denies install without a version", async () => {
    installed.length = 0;
    const app = appFor({
      list: async () => [],
      get: async () => AGENTS[0],
    });
    const response = await app.request(
      "http://openbot.test/marketplace/agent-expenses/install",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      },
    );
    expect(response.status).toBe(400);
    expect(await json(response)).toEqual({ error: "A version is required." });
    expect(installed).toHaveLength(0);
  });

  test("rejects a malformed install body", async () => {
    installed.length = 0;
    const app = appFor({
      list: async () => [],
      get: async () => AGENTS[0],
    });
    const response = await app.request(
      "http://openbot.test/marketplace/agent-expenses/install",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{",
      },
    );
    expect(response.status).toBe(400);
    expect(installed).toHaveLength(0);
  });

  test("mounted before createAgentRoutes under /api/agents so /api/agents/marketplace does not hit /:agentId 404", async () => {
    const app = new Hono<{ Variables: AppVariables }>();
    const store = {
      ...profileStore(),
      async list() {
        return [];
      },
      async get() {
        return null;
      },
    } as unknown as AgentProfileStore;
    app.route(
      "/api/agents",
      createAgentMarketplaceRoutes(
        createMemoryMarketplaceStore(AGENTS),
        requireUser,
        store,
      ),
    );
    app.route("/api/agents", createAgentRoutes(store, requireUser, false));

    const marketRes = await app.request(
      "http://openbot.test/api/agents/marketplace",
    );
    expect(marketRes.status).toBe(200);
    const body = (await json(marketRes)) as { agents: MarketplaceAgent[] };
    expect(body.agents).toHaveLength(2);

    const missingBotRes = await app.request(
      "http://openbot.test/api/agents/nonexistent-bot",
    );
    expect(missingBotRes.status).toBe(404);
  });
});
