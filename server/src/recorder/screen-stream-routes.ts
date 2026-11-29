import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { AppVariables } from "../auth/guards";
import {
  isScreenStreamSdp,
  MAX_SCREEN_STREAM_SDP_BYTES,
  type ScreenStreamConnection,
  ScreenStreamError,
  type ScreenStreamProvider,
} from "./screen-stream-provider";

const SCREEN_STREAM_HANDSHAKE_TIMEOUT_MS = 20_000;
const ATTEMPT_WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 5;
const MAX_TRACKED_USERS = 1024;

/** A person's own screen stream: always person-initiated, always authenticated, never hidden.
 *
 * `GET /config` reports whether streaming is configured (the privacy/visibility surface). `POST /stream`
 * takes the person's SDP offer — their explicit share — and returns the signaling answer. Every route is
 * behind `requireUser`; a cross-origin HTML form cannot set the `x-openbot-screen-stream` header, so it
 * cannot submit one. Attempts are rate limited per person, and a handshake honors cancellation so a
 * stopped stream releases its slot at once.
 */
export function createScreenStreamRoutes(
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>,
  provider: ScreenStreamProvider | undefined,
) {
  const app = new Hono<{ Variables: AppVariables }>();
  const active = new Set<string>();
  const attempts = new Map<string, { count: number; expires: number }>();
  app.use("*", requireUser);
  app.get("/config", (context) => {
    context.header("Cache-Control", "no-store");
    if (!provider)
      return context.json(
        {
          error:
            "Screen streaming isn't set up yet. Ask an admin to turn it on.",
        },
        503,
      );
    // The person learns whether sharing is available and over which transport: no hidden capture.
    return context.json({ transport: provider.transport });
  });
  app.post(
    "/stream",
    async (context, next) => {
      context.header("Cache-Control", "no-store");
      // Cross-origin HTML forms cannot set this header; this route grants no CORS access.
      if (context.req.header("x-openbot-screen-stream") !== "1") {
        return context.json({ error: "Invalid screen stream request." }, 403);
      }
      if (!provider)
        return context.json(
          {
            error:
              "Screen streaming isn't set up yet. Ask an admin to turn it on.",
          },
          503,
        );
      const userId = context.var.actor.id;
      const now = Date.now();
      for (const [id, attempt] of attempts) {
        if (attempt.expires <= now) attempts.delete(id);
      }
      const attempt = attempts.get(userId);
      if (
        active.has(userId) ||
        active.size >= 8 ||
        (attempt && attempt.count >= MAX_ATTEMPTS) ||
        (!attempt && attempts.size >= MAX_TRACKED_USERS)
      ) {
        context.header("Retry-After", "60");
        return context.json(
          {
            error: "Too many stream attempts. Try again in a moment.",
          },
          429,
        );
      }
      attempts.set(userId, {
        count: (attempt?.count ?? 0) + 1,
        expires: attempt?.expires ?? now + ATTEMPT_WINDOW_MS,
      });
      active.add(userId);
      try {
        await next();
      } finally {
        active.delete(userId);
      }
    },
    bodyLimit({
      maxSize: MAX_SCREEN_STREAM_SDP_BYTES,
      onError: (context) =>
        context.json({ error: "Screen stream request is too large." }, 413),
    }),
    async (context) => {
      if (
        context.req.header("content-type")?.split(";")[0]?.trim() !==
        "application/json"
      ) {
        return context.json(
          { error: "A JSON screen stream request is required." },
          400,
        );
      }
      const body: unknown = await context.req.json().catch(() => null);
      const offer =
        body !== null && typeof body === "object" && "sdp" in body
          ? body.sdp
          : undefined;
      if (!isScreenStreamSdp(offer)) {
        return context.json(
          { error: "A valid video SDP offer is required." },
          400,
        );
      }
      if (!provider)
        return context.json(
          {
            error:
              "Screen streaming isn't set up yet. Ask an admin to turn it on.",
          },
          503,
        );
      const timeout = new AbortController();
      const timer = setTimeout(
        () => timeout.abort(),
        SCREEN_STREAM_HANDSHAKE_TIMEOUT_MS,
      );
      const signal = AbortSignal.any([context.req.raw.signal, timeout.signal]);
      try {
        signal.throwIfAborted();
        const connection = await connectWithCancellation(provider, {
          sdp: offer,
          signal,
        });
        return context.json(connection);
      } catch (error) {
        return signal.aborted
          ? context.json(
              {
                error: "The stream timed out or was cancelled. Try again.",
              },
              504,
            )
          : context.json(
              {
                // ScreenStreamError carries only fixed text written for the caller; anything else may
                // hold an upstream body and stays generic.
                error:
                  error instanceof ScreenStreamError
                    ? error.message
                    : "Couldn't start the stream. Try again.",
              },
              502,
            );
      } finally {
        clearTimeout(timer);
      }
    },
  );
  return app;
}

/** A misbehaving adapter must not retain the user's handshake slot after cancellation. */
async function connectWithCancellation(
  provider: ScreenStreamProvider,
  input: Parameters<ScreenStreamProvider["connect"]>[0],
): Promise<ScreenStreamConnection> {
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
