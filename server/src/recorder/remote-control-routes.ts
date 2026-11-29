import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppVariables } from "../auth/guards";
import {
  isRemoteControlCapabilities,
  isRemoteControlTarget,
  MAX_REMOTE_CONTROL_SESSION_BYTES,
  RemoteControlError,
  type RemoteControlProvider,
  type RemoteControlSession,
} from "./remote-control-provider";

const REMOTE_CONTROL_HANDSHAKE_TIMEOUT_MS = 20_000;
const ATTEMPT_WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 5;
const MAX_TRACKED_USERS = 1024;
const MAX_SESSIONS_PER_USER = 4;

/** A person's own remote control session: always person-initiated, always authenticated, never hidden.
 *
 * `GET /config` reports whether remote control is configured (the visibility surface). `POST /session`
 * takes the person's opted-in pointer/keyboard/clipboard capabilities and a validated target machine,
 * their explicit takeover, and returns a scoped control session. Every route is behind `requireUser`;
 * a cross-origin HTML form cannot set the `x-openbot-remote-control` header, so it cannot submit one.
 * Attempts are rate limited per person, a handshake is held for its duration so a second concurrent
 * takeover from the same person is refused, a session honors cancellation, and `emergency-stop` ends
 * every live session this person holds at once.
 */
export function createRemoteControlRoutes(
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>,
  provider: RemoteControlProvider | undefined,
) {
  const app = new Hono<{ Variables: AppVariables }>();
  const handshaking = new Set<string>();
  const live = new Map<string, Set<string>>();
  const attempts = new Map<string, { count: number; expires: number }>();
  app.use("*", requireUser);
  app.get("/config", (context) => {
    context.header("Cache-Control", "no-store");
    if (!provider)
      return context.json(
        {
          error: "Remote control isn't set up yet. Ask an admin to turn it on.",
        },
        503,
      );
    // The person learns whether takeover is available and over which transport: no hidden capture.
    return context.json({ transport: provider.transport });
  });
  const sessionBody = bodyLimit({
    maxSize: MAX_REMOTE_CONTROL_SESSION_BYTES,
    onError: (context) =>
      context.json({ error: "Remote control request is too large." }, 413),
  });
  app.post(
    "/session",
    async (context, next) => {
      context.header("Cache-Control", "no-store");
      // Cross-origin HTML forms cannot set this header; this route grants no CORS access.
      if (context.req.header("x-openbot-remote-control") !== "1") {
        return context.json({ error: "Invalid remote control request." }, 403);
      }
      if (!provider)
        return context.json(
          {
            error:
              "Remote control isn't set up yet. Ask an admin to turn it on.",
          },
          503,
        );
      const userId = context.var.actor.id;
      const now = Date.now();
      for (const [id, attempt] of attempts) {
        if (attempt.expires <= now) attempts.delete(id);
      }
      const attempt = attempts.get(userId);
      const userSessions = live.get(userId);
      if (
        handshaking.has(userId) ||
        (userSessions && userSessions.size >= MAX_SESSIONS_PER_USER) ||
        (attempt && attempt.count >= MAX_ATTEMPTS) ||
        (!attempt && attempts.size >= MAX_TRACKED_USERS)
      ) {
        context.header("Retry-After", "60");
        return context.json(
          {
            error: "Too many remote control attempts. Try again in a moment.",
          },
          429,
        );
      }
      attempts.set(userId, {
        count: (attempt?.count ?? 0) + 1,
        expires: attempt?.expires ?? now + ATTEMPT_WINDOW_MS,
      });
      handshaking.add(userId);
      try {
        await next();
      } finally {
        handshaking.delete(userId);
      }
    },
    sessionBody,
    async (context) => {
      if (
        context.req.header("content-type")?.split(";")[0]?.trim() !==
        "application/json"
      ) {
        return context.json(
          { error: "A JSON remote control request is required." },
          400,
        );
      }
      const body: unknown = await context.req.json().catch(() => null);
      const capabilities =
        body !== null && typeof body === "object" && "capabilities" in body
          ? body.capabilities
          : undefined;
      const target =
        body !== null && typeof body === "object" && "target" in body
          ? body.target
          : undefined;
      if (!isRemoteControlCapabilities(capabilities)) {
        return context.json(
          {
            error:
              "Opt in to pointer, keyboard, or clipboard to start a remote control session.",
          },
          400,
        );
      }
      if (!isRemoteControlTarget(target)) {
        return context.json(
          { error: "The takeover target is not a valid machine identifier." },
          400,
        );
      }
      if (!provider)
        return context.json(
          {
            error:
              "Remote control isn't set up yet. Ask an admin to turn it on.",
          },
          503,
        );
      const userId = context.var.actor.id;
      const timeout = new AbortController();
      const timer = setTimeout(
        () => timeout.abort(),
        REMOTE_CONTROL_HANDSHAKE_TIMEOUT_MS,
      );
      const signal = AbortSignal.any([context.req.raw.signal, timeout.signal]);
      try {
        signal.throwIfAborted();
        const session = await connectWithCancellation(provider, {
          capabilities,
          target,
          signal,
        });
        let userSessions = live.get(userId);
        if (!userSessions) {
          userSessions = new Set();
          live.set(userId, userSessions);
        }
        userSessions.add(session.sessionId);
        return context.json(session);
      } catch (error) {
        return signal.aborted
          ? context.json(
              {
                error: "The session timed out or was cancelled. Try again.",
              },
              504,
            )
          : context.json(
              {
                error:
                  error instanceof RemoteControlError
                    ? error.message
                    : "Couldn't start the remote control session. Try again.",
              },
              502,
            );
      } finally {
        clearTimeout(timer);
      }
    },
  );
  app.post("/session/:sessionId/revoke", async (context) => {
    const userId = context.var.actor.id;
    const sessionId = context.req.param("sessionId");
    if (!isRemoteControlTarget(sessionId)) {
      return context.json({ error: "Unknown session." }, 404);
    }
    const userSessions = live.get(userId);
    if (!userSessions?.has(sessionId)) {
      return context.json({ error: "That session is not live." }, 404);
    }
    userSessions.delete(sessionId);
    if (userSessions.size === 0) live.delete(userId);
    return context.body(null, 204);
  });
  app.post("/emergency-stop", async (context) => {
    const userId = context.var.actor.id;
    const userSessions = live.get(userId);
    if (userSessions) {
      userSessions.clear();
      live.delete(userId);
    }
    return context.body(null, 204);
  });
  return app;
}

/** A misbehaving adapter must not retain the user's handshake slot after cancellation. */
async function connectWithCancellation(
  provider: RemoteControlProvider,
  input: Parameters<RemoteControlProvider["connect"]>[0],
): Promise<RemoteControlSession> {
  const { signal } = input;
  let abort: () => void = () => {};
  try {
    return await Promise.race([
      provider.connect(input),
      new Promise<never>((_resolve, reject) => {
        abort = () => reject(signal.reason);
        signal.addEventListener("abort", abort, { once: true });
        if (signal.aborted) abort();
      }),
    ]);
  } finally {
    signal.removeEventListener("abort", abort);
  }
}
