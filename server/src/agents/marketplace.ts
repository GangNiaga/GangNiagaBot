import type { Context, MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { AppVariables } from "../auth/guards";
import type { AgentProfileStore } from "./profile-store";
import {
  AgentNotFoundError,
  AgentNotManageableError,
  ProtectedAgentError,
} from "./profile-store";
import type { AgentActor } from "./profile-types";

/**
 * An agent the marketplace can offer, before anybody installs it.
 *
 * `version` is the reviewed contract: an install that names any other version is refused, so a
 * person never installs a stale or unsigned build by mistake. `installable` is whether this
 * deployment may install it right now; a marketplace entry that is not installable is shown for
 * discovery but not offered for install.
 */
export type MarketplaceAgent = {
  id: string;
  name: string;
  title: string;
  roleDescription: string;
  version: string;
  /** Whether this deployment may install it right now. */
  installable: boolean;
  visibility: "public" | "private";
  /** Where it runs. Absent means the Bot in the box. */
  endpoint?: string;
  /** What runs it, by name, when OpenBot knows. */
  framework?: string;
};

export type MarketplaceStore = {
  /** The agents this actor may discover. */
  list(actor: AgentActor): Promise<MarketplaceAgent[]>;
  /** The preview for one agent, or null when the actor may not see it. */
  get(actor: AgentActor, id: string): Promise<MarketplaceAgent | null>;
};

export type InstallAgentInput = {
  /** The version the person is asking to install; must match the preview exactly. */
  version: string;
};

function isInstallInputObject(input: unknown): input is { version?: unknown } {
  return typeof input === "object" && input !== null && !Array.isArray(input);
}

function parseInstallInput(
  input: unknown,
): { ok: true; value: InstallAgentInput } | { ok: false; error: string } {
  if (!isInstallInputObject(input)) {
    return { ok: false, error: "Install request must be a JSON object." };
  }
  const version = input.version;
  if (typeof version !== "string" || !version.trim()) {
    return { ok: false, error: "A version is required." };
  }
  return { ok: true, value: { version: version.trim() } };
}

/**
 * The Agent marketplace surface: discover what can be installed, preview one, and install it.
 *
 * Mounted beside the agent routes (which manage installed Bots), not in place of them: this only
 * creates, never edits, and an install is scoped to the marketplace entry's own fields.
 */
export function createAgentMarketplaceRoutes(
  marketplace: MarketplaceStore,
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>,
  profileStore: AgentProfileStore,
) {
  const routes = new Hono<{ Variables: AppVariables }>();

  /**
   * Discover: every agent this person may see in the catalogue, with its reviewed version.
   */
  routes.get("/marketplace", requireUser, async (context) => {
    const agents = await marketplace.list(context.var.actor);
    return context.json({ agents });
  });

  /**
   * Preview: one marketplace entry, including its version and whether it may be installed.
   */
  routes.get("/marketplace/:agentId", requireUser, async (context) => {
    const id = context.req.param("agentId");
    if (!id.trim()) {
      return context.json({ error: "An agent id is required." }, 400);
    }
    const agent = await marketplace.get(context.var.actor, id);
    if (!agent) {
      return context.json({ error: "Couldn't find that agent." }, 404);
    }
    return context.json({ agent });
  });

  /**
   * Install: create a scoped Bot from one marketplace entry.
   *
   * Refused when the version does not match the preview, when the entry is not installable, or
   * when the store refuses the creation. The version is checked against the entry the person
   * previewed, never against anything they typed, so a stale install cannot slip through.
   */
  routes.post("/marketplace/:agentId/install", requireUser, async (context) => {
    const id = context.req.param("agentId");
    if (!id.trim()) {
      return context.json({ error: "An agent id is required." }, 400);
    }

    const parsed = parseInstallInput(
      await context.req.json().catch(() => null),
    );
    if (!parsed.ok) {
      return context.json({ error: parsed.error }, 400);
    }

    const agent = await marketplace.get(context.var.actor, id);
    if (!agent) {
      return context.json({ error: "Couldn't find that agent." }, 404);
    }

    // Validate the version against the reviewed entry before anything is created.
    if (parsed.value.version !== agent.version) {
      return context.json(
        { error: "That version is no longer available." },
        409,
      );
    }

    // Denied install: this deployment may not install it right now.
    if (!agent.installable) {
      return context.json(
        { error: "This agent cannot be installed right now." },
        403,
      );
    }

    try {
      const installed = await profileStore.create(context.var.actor, {
        name: agent.name,
        title: agent.title,
        roleDescription: agent.roleDescription,
        visibility: agent.visibility,
        ...(agent.endpoint ? { endpoint: agent.endpoint } : {}),
      });
      return context.json({ agent: installed }, 201);
    } catch (error) {
      return mapStoreError(context, error);
    }
  });

  return routes;
}

function mapStoreError(context: Context, error: unknown): Response {
  if (error instanceof AgentNotFoundError) {
    return context.json({ error: "Couldn't find that Bot." }, 404);
  }
  if (error instanceof AgentNotManageableError) {
    return context.json({ error: "You can't manage this Bot." }, 403);
  }
  if (error instanceof ProtectedAgentError) {
    return context.json(
      { error: "This Bot is built in and can't be changed." },
      403,
    );
  }
  throw error;
}

/** A marketplace backed by a fixed list, for tests and deployments with no catalogue store. */
export function createMemoryMarketplaceStore(
  agents: readonly MarketplaceAgent[],
): MarketplaceStore {
  return {
    async list() {
      return [...agents];
    },
    async get(_actor, id) {
      return agents.find((agent) => agent.id === id) ?? null;
    },
  };
}
