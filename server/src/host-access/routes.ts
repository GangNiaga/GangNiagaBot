import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import { sameToken } from "../agents/callback-token";
import type { BotAccessCheck } from "../agents/profile-policy";
import { type AuditStore, recordAuditEvent } from "../audit";
import type { AppVariables } from "../auth/guards";
import { type HostAccessBroker, HostAccessRefusedError } from "./broker";
import {
  asHostAccessDesktopResult,
  HOST_ACCESS_DESKTOP_LEASE_MS,
  HOST_ACCESS_REQUEST_VERSION,
  type HostAccessCallRequest,
  type HostAccessRouteStatus,
} from "./schema";

/**
 * Said when a folder is asked for and no desktop can answer. Refused at once: queued, the request
 * waited for the operation's two minutes and then failed with the broker's expiry message.
 */
export const NO_DESKTOP_HOST =
  "Only OpenBot Desktop can open folders on this computer. This OpenBot isn't running in it.";
export const DESKTOP_HOST_OFFLINE =
  "The desktop app is offline. Open it, then choose the folder again.";

function bearerToken(request: Request): string | null {
  const value = request.headers.get("authorization") ?? "";
  const [scheme, token] = value.split(/\s+/, 2);
  return scheme?.toLowerCase() === "bearer" && token ? token : null;
}

function desktopAuthorized(request: Request, token: string) {
  const given = bearerToken(request);
  return !!given && given.length === token.length && sameToken(given, token);
}

/**
 * A person giving a Bot a folder, taking one away, or stopping folder access, on the trail with the
 * Bot (`bot`, which Activity's Bot column and its Bot filter read) and the folder by the name the
 * Computer page shows it under. Never the folder's path, which the desktop keeps to itself.
 */
async function audit(
  auditStore: AuditStore | undefined,
  input: {
    actorUserId: string;
    targetId?: string;
    change: string;
    bot?: string;
    folder?: string;
    folders?: string[];
  },
) {
  if (!auditStore) return;
  const { actorUserId, targetId, ...payload } = input;
  await recordAuditEvent(auditStore, {
    eventType: "configuration.changed",
    targetType: "host_access",
    ...(targetId ? { targetId } : {}),
    actorUserId,
    payload,
  });
}

export function createHostAccessRoutes(options: {
  broker: HostAccessBroker;
  desktopToken?: string;
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>;
  canUseBot: BotAccessCheck;
  auditStore?: AuditStore;
  botName?: (
    botId: string,
    actor: AppVariables["actor"],
  ) => Promise<string | null>;
}) {
  const routes = new Hono<{ Variables: AppVariables }>();
  const { broker, requireUser, canUseBot, auditStore } = options;

  const requireDesktop: MiddlewareHandler = async (context, next) => {
    const token = options.desktopToken;
    if (!token)
      return context.json(
        { error: "Desktop host access is not configured." },
        503,
      );
    if (!desktopAuthorized(context.req.raw, token)) {
      return context.json(
        { error: "Desktop host access authentication failed." },
        401,
      );
    }
    await next();
  };

  routes.get("/desktop/next", requireDesktop, (context) => {
    const next = broker.nextDesktopOperation();
    return context.json(
      next ?? { operations: [], leaseMs: HOST_ACCESS_DESKTOP_LEASE_MS },
    );
  });

  routes.post("/desktop/result", requireDesktop, async (context) => {
    const parsed = asHostAccessDesktopResult(
      await context.req.json().catch(() => null),
    );
    if (!parsed)
      return context.json(
        { error: "Send a valid desktop operation result." },
        400,
      );
    broker.resolveDesktopOperation(parsed);
    return context.json({ ok: true });
  });

  routes.get("/", requireUser, (context) =>
    context.json({
      ...broker.statusFor(context.var.actor.id),
      desktop: !!options.desktopToken,
    } satisfies HostAccessRouteStatus),
  );

  routes.post("/grants", requireUser, async (context) => {
    const body = (await context.req.json().catch(() => null)) as {
      botId?: unknown;
    } | null;
    // Whitespace-only is truthy and would pass to `canUseBot` (404) and the broker naming
    // nothing. Trimmed non-empty here, so malformed reads as malformed.
    const botId = typeof body?.botId === "string" ? body.botId.trim() : "";
    if (!botId) {
      return context.json({ error: "botId is required." }, 400);
    }
    const actor = context.var.actor;
    if (!(await canUseBot(actor, botId))) {
      return context.json({ error: "That Bot is not available to you." }, 404);
    }
    if (!options.desktopToken)
      return context.json({ error: NO_DESKTOP_HOST }, 409);
    if (!broker.statusFor(actor.id).connected)
      return context.json({ error: DESKTOP_HOST_OFFLINE }, 409);
    try {
      const grant = await broker.requestFolderGrant({
        botId,
        botName: (await options.botName?.(botId, actor)) ?? botId,
        actorId: actor.id,
      });
      await audit(auditStore, {
        actorUserId: actor.id,
        targetId: grant.id,
        change: "host_folder_granted",
        bot: botId,
        folder: grant.displayName,
      });
      return context.json({ grant });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "The folder was not granted.";
      return context.json(
        { error: message },
        error instanceof HostAccessRefusedError ? 409 : 500,
      );
    }
  });

  routes.delete("/grants/:id", requireUser, async (context) => {
    const actor = context.var.actor;
    // The catch below maps every error to 404, so a malformed id would read as "not found"
    // instead of malformed. Checked here, before the broker or audit row.
    const id = context.req.param("id");
    if (!id.trim()) {
      return context.json({ error: "A grant id is required." }, 400);
    }
    try {
      const grant = broker.revokeGrant(id, actor.id);
      await audit(auditStore, {
        actorUserId: actor.id,
        targetId: id,
        change: "host_folder_revoked",
        bot: grant.botId,
        folder: grant.displayName,
      });
      return context.json({ ok: true });
    } catch (error) {
      return context.json(
        {
          error:
            error instanceof Error
              ? error.message
              : "The folder grant could not be revoked.",
        },
        404,
      );
    }
  });

  routes.post("/stop", requireUser, async (context) => {
    const actor = context.var.actor;
    // The folders this ends, read before the broker marks them ended.
    const open = broker
      .statusFor(actor.id)
      .grants.filter((grant) => !grant.revoked);
    broker.stop(actor.id);
    const bots = new Set(open.map((grant) => grant.botId));
    await audit(auditStore, {
      actorUserId: actor.id,
      change: "host_access_stopped",
      ...(bots.size === 1 ? { bot: [...bots][0] } : {}),
      folders: open.map((grant) => grant.displayName),
    });
    return context.json({ ok: true });
  });

  /**
   * The authenticated local IPC surface of the host utility service. A signed-in person asks the
   * native host to run one folder operation on their behalf, under a versioned request schema and
   * scoped to a grant they own. `requestId` dedupes replays of the same run/request.
   */
  routes.post("/call", requireUser, async (context) => {
    const actor = context.var.actor;
    const body = (await context.req.json().catch(() => null)) as
      | { version?: unknown; requestId?: unknown; [key: string]: unknown }
      | null;
    if (!body) {
      return context.json(
        { error: "Send a valid host operation request." },
        400,
      );
    }
    const version =
      typeof body.version === "number" ? body.version : undefined;
    const requestId =
      typeof body.requestId === "string" ? body.requestId : undefined;
    const kind =
      typeof body.kind === "string" ? body.kind : undefined;
    const botId = typeof body.botId === "string" ? body.botId : "";
    const grantId = typeof body.grantId === "string" ? body.grantId : "";
    const validKinds: readonly HostAccessCallRequest["kind"][] = [
      "list_files",
      "read_file",
      "write_file",
      "run_command",
      "send_mail",
      "read_call_history",
      "read_sms_history",
      "create_terminal",
      "attach_terminal",
      "resize_terminal",
      "write_terminal",
      "close_terminal",
      "watch_files",
      "search_files",
    ];
    if (
      version === undefined ||
      version !== HOST_ACCESS_REQUEST_VERSION ||
      requestId === undefined ||
      !kind ||
      !validKinds.includes(kind as HostAccessCallRequest["kind"]) ||
      !botId ||
      !grantId
    ) {
      return context.json(
        {
          error: `Send a versioned request: version (${HOST_ACCESS_REQUEST_VERSION}), requestId, kind, botId and grantId are required.`,
        },
        400,
      );
    }
    // Kind-specific required fields, refused before any broker or desktop call.
    if (kind === "send_mail") {
      const to =
        typeof body.to === "string" ? body.to.trim() : "";
      const subject =
        typeof body.subject === "string" ? body.subject.trim() : "";
      const mailBody =
        typeof body.body === "string" ? body.body.trim() : "";
      if (!to || !subject || !mailBody) {
        return context.json(
          { error: "A mail send needs a recipient, subject and body." },
          400,
        );
      }
    }
    if (kind === "write_file" && typeof body.content !== "string") {
      return context.json(
        { error: "A file write needs content." },
        400,
      );
    }
    if (kind === "run_command" && typeof body.command !== "string") {
      return context.json(
        { error: "A command run needs a command." },
        400,
      );
    }
    if (!(await canUseBot(actor, botId))) {
      return context.json(
        { error: "That Bot is not available to you." },
        404,
      );
    }
    try {
      const result = await broker.callHost(
        {
          version,
          requestId,
          kind: kind as HostAccessCallRequest["kind"],
          botId,
          actorId: actor.id,
          grantId,
          ...(typeof body.relativePath === "string"
            ? { relativePath: body.relativePath }
            : {}),
          ...(typeof body.content === "string"
            ? { content: body.content }
            : {}),
          ...(typeof body.command === "string"
            ? { command: body.command }
            : {}),
          ...(body.writable === true ? { writable: true } : {}),
          ...(kind === "send_mail"
            ? {
                to: typeof body.to === "string" ? body.to.trim() : "",
                subject: typeof body.subject === "string"
                  ? body.subject.trim()
                  : "",
                body: typeof body.body === "string"
                  ? body.body.trim()
                  : "",
                ...(Array.isArray(body.attachments)
                  ? {
                      attachments: body.attachments.filter(
                        (value): value is string =>
                          typeof value === "string",
                      ),
                    }
                  : {}),
              }
            : {}),
          ...(typeof body.terminalId === "string"
            ? { terminalId: body.terminalId }
            : {}),
          ...(typeof body.rows === "number" ? { rows: body.rows } : {}),
          ...(typeof body.cols === "number" ? { cols: body.cols } : {}),
          ...(typeof body.data === "string" ? { data: body.data } : {}),
          ...(typeof body.watch === "string" ? { watch: body.watch } : {}),
          ...(typeof body.query === "string" ? { query: body.query } : {}),
        },
        {
          onDispatch: async () => {
            await audit(auditStore, {
              actorUserId: actor.id,
              targetId: grantId,
              change: "host_operation_dispatched",
              bot: botId,
              folder: grantId,
              ...(typeof body.command === "string"
                ? { command: body.command }
                : {}),
            });
          },
        },
      );
      return context.json({ ok: true, version, requestId, result });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "The host operation was refused.";
      return context.json(
        { error: message },
        error instanceof HostAccessRefusedError ? 409 : 500,
      );
    }
  });

  routes.post("/devices", requireUser, async (context) => {
    const actor = context.var.actor;
    const body = (await context.req.json().catch(() => null)) as {
      deviceId?: unknown;
    } | null;
    const deviceId =
      typeof body?.deviceId === "string" ? body.deviceId.trim() : "";
    if (!deviceId) {
      return context.json({ error: "deviceId is required." }, 400);
    }
    const enrollment = broker.enrollDevice({
      actorId: actor.id,
      deviceId,
    });
    await audit(auditStore, {
      actorUserId: actor.id,
      targetId: enrollment.device.id,
      change: "host_device_enrolled",
      folder: enrollment.device.deviceId,
    });
    return context.json({ enrollment });
  });

  routes.get("/devices", requireUser, (context) => {
    const actor = context.var.actor;
    return context.json({ devices: broker.devicesForActor(actor.id) });
  });

  routes.delete("/devices/:id", requireUser, async (context) => {
    const actor = context.var.actor;
    const id = context.req.param("id");
    if (!id.trim()) {
      return context.json({ error: "A device id is required." }, 400);
    }
    try {
      const device = broker.revokeDevice(id, actor.id);
      await audit(auditStore, {
        actorUserId: actor.id,
        targetId: id,
        change: "host_device_revoked",
        folder: device.deviceId,
      });
      return context.json({ ok: true });
    } catch (error) {
      return context.json(
        {
          error:
            error instanceof Error
              ? error.message
              : "The device could not be revoked.",
        },
        404,
      );
    }
  });

  return routes;
}
