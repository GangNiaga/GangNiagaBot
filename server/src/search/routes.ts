import { randomUUID } from "node:crypto";
import type { Context, MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { AccessContext } from "../access/context";
import {
  AccessDeniedError,
  createAccessContextResolver,
} from "../access/context";
import type { AppVariables } from "../auth/guards";
import type { Database } from "../db/client";
import { createGroupMessageAdapter } from "./sources";
import { search } from "./types";

export interface SearchRouteDeps {
  database: Database;
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>;
}

export function createSearchRoutes(deps: SearchRouteDeps) {
  const { database, requireUser } = deps;

  const groupAdapter = createGroupMessageAdapter(database);

  const router = new Hono<{ Variables: AppVariables }>();

  router.get("/", requireUser, async (context: Context) => {
    const limitParam = context.req.query("limit");
    const cursor = context.req.query("cursor");
    const kindsParam = context.req.query("kinds");

    // Validate query
    const query = context.req.query("q") ?? "";
    const trimmedQuery = query.trim();
    if (trimmedQuery.length === 0) {
      return context.json(
        {
          hits: [],
          nextCursor: null,
          unavailableSources: ["Query must not be empty or whitespace"],
          indexAsOf: null,
          truncated: false,
          paginationSupported: false,
        },
        400,
      );
    }
    if (trimmedQuery.length > 512) {
      return context.json(
        {
          hits: [],
          nextCursor: null,
          unavailableSources: [
            "Query exceeds maximum length of 512 characters",
          ],
          indexAsOf: null,
          truncated: false,
          paginationSupported: false,
        },
        400,
      );
    }

    // Validate limit - strict: only plain decimal integers, no leading zeros
    let limit: number;
    if (limitParam === undefined) {
      limit = 20;
    } else {
      // Reject non-integer formats: "1.5", "1x", "1e2", "", " 1", "+1", "01"
      if (
        !/^\d+$/.test(limitParam) ||
        (limitParam.length > 1 && limitParam.startsWith("0"))
      ) {
        return context.json(
          {
            hits: [],
            nextCursor: null,
            unavailableSources: [
              "Limit must be a finite integer between 1 and 50",
            ],
            indexAsOf: null,
            truncated: false,
            paginationSupported: false,
          },
          400,
        );
      }
      const parsed = parseInt(limitParam, 10);
      if (parsed < 1 || parsed > 50) {
        return context.json(
          {
            hits: [],
            nextCursor: null,
            unavailableSources: [
              "Limit must be a finite integer between 1 and 50",
            ],
            indexAsOf: null,
            truncated: false,
            paginationSupported: false,
          },
          400,
        );
      }
      limit = parsed;
    }

    // Reject any cursor parameter when pagination is unsupported, including empty string
    if (cursor !== undefined && cursor !== null) {
      return context.json(
        {
          hits: [],
          nextCursor: null,
          unavailableSources: ["Cursor pagination not supported in this slice"],
          indexAsOf: null,
          truncated: false,
          paginationSupported: false,
        },
        400,
      );
    }

    // Kinds validation - only message supported for this release
    const kinds =
      kindsParam === undefined
        ? (["message"] as const)
        : (kindsParam.split(",").map((k) => k.trim()) as unknown as (
            | "message"
            | "file"
          )[]);

    // Check for unsupported kinds
    const unsupportedKinds = kinds.filter((k) => k !== "message");
    if (unsupportedKinds.length > 0) {
      return context.json(
        {
          hits: [],
          nextCursor: null,
          unavailableSources: [
            `Unsupported search kind(s): ${unsupportedKinds.join(", ")}. Only "message" is available in this release.`,
          ],
          indexAsOf: null,
          truncated: false,
          paginationSupported: false,
        },
        400,
      );
    }

    // Resolve access context using the real resolver (D2: never fabricate AccessContext)
    // The actor comes from requireUser middleware (context.var.actor)
    // Requested scope is derived server-side, not trusted from client
    // - client-supplied ownerUserId different from actor → 403 forbidden_personal_owner
    // - client-supplied company scope goes through company path, refuses when no verified pinned company
    if (!context.var.actor) {
      return context.json({ error: "Authentication required." }, 401);
    }

    let accessContext: AccessContext;
    try {
      accessContext = await createAccessContextResolver()(context);
    } catch (error) {
      if (error instanceof AccessDeniedError) {
        return context.json(
          { error: error.message, reason: error.reason },
          error.status,
        );
      }
      return context.json(
        { error: "Internal server error", requestId: randomUUID() },
        503,
      );
    }

    // Abort signal handling (D6): check already-aborted request, propagate signal
    const requestSignal = context.req.raw.signal;

    // A request that arrives already aborted must not dispatch a query
    if (requestSignal.aborted) {
      return new Response(null, { status: 499 });
    }

    const controller = new AbortController();
    const signal = controller.signal;

    // Handle client disconnect by bridging signals
    // Use { once: true } to automatically remove the listener after it fires
    requestSignal.addEventListener(
      "abort",
      () => {
        controller.abort();
      },
      { once: true },
    );

    try {
      const result = await search(
        accessContext,
        { query: trimmedQuery, limit, kinds: ["message"] },
        signal,
        [groupAdapter],
      );

      return context.json(result);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        // Client disconnected or request aborted
        return new Response(null, { status: 499 });
      }

      // Dependency failure - safe 503
      return context.json(
        { error: "Search temporarily unavailable", requestId: randomUUID() },
        503,
      );
    }
  });

  return router;
}
