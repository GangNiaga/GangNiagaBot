/**
 * HTTP surface for F80 event rules.
 *
 * Owner-scoped CRUD, enable/disable, cursor-paged execution history, preview/test, and the public
 * signed webhook ingress. Owner scoping lives in the store; the routes validate shape and map store
 * errors to status codes. The webhook ingress is unauthenticated by session: the trigger's own
 * signing secret authenticates the sender, and the rule row (never the request) decides the owner,
 * workflow and event id.
 */

import { Hono, type MiddlewareHandler } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { z } from "zod";
import type { AppVariables } from "../auth/guards";
import type { EventRule, Rule } from "./event-rule";
import {
  EventRuleNotFoundError,
  EventRuleRefusedError,
} from "./event-rule";
import { parseEventPayload, verifyWebhookDelivery } from "./webhook";

const ruleLeafSchema = z.object({
  field: z.string().trim().min(1).max(256),
  operator: z.enum([
    "equals",
    "notEquals",
    "contains",
    "exists",
    "notExists",
    "greaterThan",
    "lessThan",
  ]),
  value: z.unknown(),
});

const ruleGroupSchema: z.ZodType<Rule> = z.lazy(() =>
  z.object({
    kind: z.enum(["or", "and"]),
    rules: z.array(z.union([ruleLeafSchema, ruleGroupSchema])),
  }),
);

const ruleSchema = ruleGroupSchema;

const createRuleSchema = z.object({
  workflowId: z.string().trim().min(1),
  versionId: z.number().int().min(1),
  rule: ruleSchema,
  kind: z.enum(["webhook", "poll", "script"]),
});

const updateRuleSchema = z.object({
  rule: ruleSchema.optional(),
  kind: z.enum(["webhook", "poll", "script"]).optional(),
});

const enabledSchema = z.object({
  enabled: z.boolean(),
});

const previewSchema = z.object({
  event: z.record(z.string(), z.unknown()),
});

const historyQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z
    .string()
    .optional()
    .refine((value) => value === undefined || /^\d+$/.test(value), {
      message: "limit must be a number.",
    })
    .transform((value) => (value === undefined ? undefined : Number(value))),
});

function statusFor(error: unknown): ContentfulStatusCode {
  if (error instanceof EventRuleNotFoundError) return 404;
  if (error instanceof EventRuleRefusedError) return 400;
  return 500;
}

/** Owner-scoped rule management plus preview/test/history. */
export type EventRuleRouteDeps = {
  store: {
    list(ownerUserId: string): Promise<EventRule[]>;
    get(ownerUserId: string, id: string): Promise<EventRule | null>;
    create(
      ownerUserId: string,
      input: {
        workflowId: string;
        versionId: number;
        rule: Rule;
        kind: "webhook" | "poll" | "script";
      },
    ): Promise<EventRule>;
    update(
      ownerUserId: string,
      id: string,
      input: {
        rule?: Rule;
        kind?: "webhook" | "poll" | "script";
      },
    ): Promise<EventRule>;
    setEnabled(
      ownerUserId: string,
      id: string,
      enabled: boolean,
    ): Promise<EventRule>;
    remove(ownerUserId: string, id: string): Promise<void>;
    listHistory(
      ruleId: string,
      options?: { cursor?: string | null; limit?: number },
    ): Promise<{ executions: unknown[]; nextCursor: string | null }>;
  };
  /** `createEventEngine` result: handleEvent, preview, test. */
  eventEngine: {
    handleEvent(
      rule: EventRule,
      eventId: string,
      payload: Record<string, unknown>,
    ): Promise<{
      matched: boolean;
      runId: string | null;
      reason?: string;
    }>;
    preview(
      rule: EventRule,
      sample: Record<string, unknown>,
    ): Promise<{ matched: boolean }>;
  };
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>;
};

export function createEventRuleRoutes(deps: EventRuleRouteDeps) {
  const { store, eventEngine, requireUser } = deps;
  const routes = new Hono<{ Variables: AppVariables }>();

  routes.use("*", requireUser);

  routes.get("/rules", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);
    const rules = await store.list(actor.id);
    return context.json({ rules });
  });

  routes.post("/rules", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);
    const body = await context.req.json().catch(() => null);
    const parsed = createRuleSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        { error: "The rule could not be read.", details: parsed.error.issues },
        400,
      );
    }
    try {
      const rule = await store.create(actor.id, {
        workflowId: parsed.data.workflowId,
        versionId: parsed.data.versionId,
        rule: parsed.data.rule as unknown as Rule,
        kind: parsed.data.kind,
      });
      return context.json({ rule }, 201);
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        statusFor(error),
      );
    }
  });

  routes.get("/rules/:id", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);
    try {
      const rule = await store.get(actor.id, context.req.param("id"));
      if (!rule) throw new EventRuleNotFoundError(context.req.param("id"));
      return context.json({ rule });
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        statusFor(error),
      );
    }
  });

  routes.put("/rules/:id", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);
    const body = await context.req.json().catch(() => null);
    const parsed = updateRuleSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        { error: "The rule could not be read.", details: parsed.error.issues },
        400,
      );
    }
    try {
      const rule = await store.update(actor.id, context.req.param("id"), {
        rule: parsed.data.rule as unknown as Rule | undefined,
        kind: parsed.data.kind,
      });
      return context.json({ rule });
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        statusFor(error),
      );
    }
  });

  routes.put("/rules/:id/enabled", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);
    const body = await context.req.json().catch(() => null);
    const parsed = enabledSchema.safeParse(body);
    if (!parsed.success) {
      return context.json({ error: "enabled must be true or false." }, 400);
    }
    try {
      const rule = await store.setEnabled(
        actor.id,
        context.req.param("id"),
        parsed.data.enabled,
      );
      return context.json({ rule });
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        statusFor(error),
      );
    }
  });

  routes.delete("/rules/:id", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);
    try {
      await store.remove(actor.id, context.req.param("id"));
      return context.body(null, 204);
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        statusFor(error),
      );
    }
  });

  routes.get("/rules/:id/history", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);
    const parsed = historyQuerySchema.safeParse(context.req.query());
    if (!parsed.success) {
      return context.json(
        {
          error: "The history query could not be read.",
          details: parsed.error.issues,
        },
        400,
      );
    }
    const { executions, nextCursor } = await store.listHistory(
      context.req.param("id"),
      { cursor: parsed.data.cursor, limit: parsed.data.limit },
    );
    return context.json({ executions, nextCursor });
  });

  routes.post("/rules/:id/preview", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);
    const body = await context.req.json().catch(() => null);
    const parsed = previewSchema.safeParse(body);
    if (!parsed.success) {
      return context.json({ error: "Send a sample event object." }, 400);
    }
    const rule = await store.get(actor.id, context.req.param("id"));
    if (!rule) throw new EventRuleNotFoundError(context.req.param("id"));
    const { matched } = await eventEngine.preview(rule, parsed.data.event);
    return context.json({ matched });
  });

  routes.post("/rules/:id/test", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);
    const body = await context.req.json().catch(() => null);
    const parsed = previewSchema.safeParse(body);
    if (!parsed.success) {
      return context.json({ error: "Send a sample event object." }, 400);
    }
    const rule = await store.get(actor.id, context.req.param("id"));
    if (!rule) throw new EventRuleNotFoundError(context.req.param("id"));
    const result = await eventEngine.handleEvent(
      rule,
      `test-${crypto.randomUUID()}`,
      parsed.data.event,
    );
    return context.json(result, result.matched ? 200 : 202);
  });

  return routes;
}

/**
 * Public signed webhook ingress for one rule. No session: the rule's secret authenticates the
 * sender, and a verified delivery is matched against the rule and, when it matches, starts the
 * rule's workflow run. Returns 200 when accepted, 401 on bad signature, 404 when the rule is
 * unknown, 409 when the rule is disabled.
 */
export function createWebhookIngressRoutes(deps: {
  /** Resolve a rule by id without owner scoping, including its secret. */
  resolveRule: (id: string) => Promise<EventRule | null>;
  eventEngine: {
    handleEvent(
      rule: EventRule,
      eventId: string,
      payload: Record<string, unknown>,
    ): Promise<{
      matched: boolean;
      runId: string | null;
      reason?: string;
    }>;
  };
  now?: () => number;
}) {
  const now = deps.now ?? (() => Math.floor(Date.now() / 1000));
  const routes = new Hono();
  routes.post("/:ruleId", async (context) => {
    const rule = await deps.resolveRule(context.req.param("ruleId"));
    if (!rule) return context.json({ error: "Rule not found." }, 404);
    if (!rule.enabled)
      return context.json({ error: "This rule is disabled." }, 409);
    if (rule.kind !== "webhook")
      return context.json({ error: "This rule is not a webhook rule." }, 400);

    const raw = await context.req.text();
    const headers: Record<string, string | undefined> = {};
    for (const [key, value] of context.req.raw.headers.entries())
      headers[key] = value;

    const auth = verifyWebhookDelivery(rule.secret, raw, headers, now());
    if (!auth.ok)
      return context.json({ error: auth.reason ?? "Invalid signature." }, 401);

    const parsed = parseEventPayload(raw);
    if (!parsed)
      return context.json(
        { error: "Send a JSON object (or an empty body)." },
        400,
      );

    const eventId = auth.eventId ?? crypto.randomUUID();
    const result = await deps.eventEngine.handleEvent(
      rule,
      eventId,
      parsed.payload,
    );
    if (result.reason === "disabled")
      return context.json({ error: "This rule is disabled." }, 409);
    if (result.reason === "duplicate")
      return context.json(
        { accepted: true, queued: false, reason: "duplicate" },
        200,
      );
    return context.json(
      {
        accepted: true,
        queued: result.matched,
        duplicate: false,
        eventId,
        runId: result.runId,
        matched: result.matched,
      },
      200,
    );
  });
  return routes;
}
