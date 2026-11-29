import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import { z } from "zod";
import {
  type AuditStore,
  DEPLOYMENT_INITIATOR,
  recordAuditEvent,
} from "../../audit";
import type { AppVariables } from "../../auth/guards";
import { requireAdmin } from "../../auth/guards";
import type { AcpAdapter } from "./adapter";
import { RuntimeNotConfiguredError } from "./adapter";
import { RuntimeProcessError } from "./process";

const inspectSchema = z.object({
  runtimeId: z.string().trim().min(1).max(120),
});

const startSchema = inspectSchema.extend({
  runId: z.string().trim().min(1).max(200),
  threadId: z.string().trim().min(1).max(200),
});

/**
 * The runtime adapters an administrator may look at and start.
 *
 * The caller names which configured runtime to use; it never names a program. The executable and its
 * arguments come from the deployment's configuration, so this surface cannot be turned into a way
 * to run an arbitrary program on this machine.
 */
export function createAcpRoutes(options: {
  adapter: AcpAdapter;
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>;
  auditStore: AuditStore | undefined;
}) {
  const routes = new Hono<{ Variables: AppVariables }>();

  routes.post("/inspect", options.requireUser, async (context) => {
    const denied = requireAdmin(context);
    if (denied) return denied;
    const body = await context.req.json().catch(() => null);
    const parsed = inspectSchema.safeParse(body);
    if (!parsed.success) {
      return context.json({ error: "A runtimeId is required." }, 400);
    }
    try {
      const capabilities = await options.adapter.inspect({
        runtimeId: parsed.data.runtimeId,
        signal: context.req.raw.signal,
      });
      if (options.auditStore) {
        await recordAuditEvent(options.auditStore, {
          eventType: "bot.acp_inspected",
          targetType: "agent_runtime",
          targetId: parsed.data.runtimeId,
          actorUserId: context.var.actor.id,
          initiator: DEPLOYMENT_INITIATOR,
          payload: { runtimeId: parsed.data.runtimeId },
        });
      }
      return context.json(capabilities);
    } catch (error) {
      if (error instanceof RuntimeNotConfiguredError) {
        return context.json({ error: error.message }, 404);
      }
      if (error instanceof RuntimeProcessError) {
        return context.json({ error: error.message }, 502);
      }
      throw error;
    }
  });

  routes.post("/start", options.requireUser, async (context) => {
    const denied = requireAdmin(context);
    if (denied) return denied;
    const body = await context.req.json().catch(() => null);
    const parsed = startSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        { error: "A runtimeId, runId and threadId are required." },
        400,
      );
    }
    try {
      const session = await options.adapter.start({
        runtimeId: parsed.data.runtimeId,
        runId: parsed.data.runId,
        threadId: parsed.data.threadId,
        signal: context.req.raw.signal,
      });
      if (options.auditStore) {
        await recordAuditEvent(options.auditStore, {
          eventType: "bot.acp_started",
          targetType: "agent_runtime",
          targetId: parsed.data.runtimeId,
          actorUserId: context.var.actor.id,
          initiator: DEPLOYMENT_INITIATOR,
          payload: {
            runtimeId: parsed.data.runtimeId,
            runId: parsed.data.runId,
            threadId: parsed.data.threadId,
          },
        });
      }
      return context.json(session);
    } catch (error) {
      if (error instanceof RuntimeNotConfiguredError) {
        return context.json({ error: error.message }, 404);
      }
      if (error instanceof RuntimeProcessError) {
        return context.json({ error: error.message }, 502);
      }
      throw error;
    }
  });

  return routes;
}
