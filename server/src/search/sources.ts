import { createHash } from "node:crypto";
import type {
  GroupMessageResourceRef,
  MessageResourceRef,
} from "@openbot/shared/resource-ref";
import { and, desc, eq, ilike, inArray, isNull } from "drizzle-orm";
import type { AccessContext } from "../access/context";
import type { Database } from "../db/client";
import {
  channelMemberships,
  channels,
  intelligenceChannelMappings,
} from "../db/schema/core";
import { groupMessages } from "../db/schema/group";
import type { SearchHit, SearchSourceAdapter } from "./types";

function checkAbort(signal: AbortSignal): void {
  if (signal.aborted) {
    const error = new Error("Operation aborted") as Error & {
      name: "AbortError";
    };
    error.name = "AbortError";
    throw error;
  }
}

function computeSourceRevision(text: string, messageId: string): string {
  return createHash("sha256")
    .update(text + "|" + messageId)
    .digest("hex")
    .slice(0, 16);
}

export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export function createDirectMessageAdapter(
  _database: Database,
  _intelligenceClient: {
    getThreadMessages(params: { threadId: string; userId: string }): Promise<{
      messages: { role: string; content?: unknown; id?: string }[];
    }>;
  },
): SearchSourceAdapter {
  return {
    kind: "direct",
    async isAvailable(_ctx) {
      return false;
    },
    async search({ ctx, query, cursor, limit, signal }) {
      checkAbort(signal);

      if (cursor) {
        return {
          hits: [],
          nextCursor: null,
          unavailable: true,
          unavailableReason:
            "Cursor pagination not supported for direct messages",
          cursorSupported: false,
          paginationSupported: false,
          truncated: false,
          cancellationMode: "none",
        };
      }

      if (ctx.actor.role === undefined) {
        return {
          hits: [],
          nextCursor: null,
          unavailable: true,
          unavailableReason: "Direct messages require authenticated user",
          cursorSupported: false,
          paginationSupported: false,
          truncated: false,
          cancellationMode: "none",
        };
      }

      return {
        hits: [],
        nextCursor: null,
        unavailable: true,
        unavailableReason:
          "Direct message search requires indexed ingestion; full-history scan per query not supported",
        cursorSupported: false,
        paginationSupported: false,
        truncated: false,
        cancellationMode: "none",
      };
    },
  };
}

export function createGroupMessageAdapter(
  database: Database,
): SearchSourceAdapter {
  return {
    kind: "group",
    async isAvailable(_ctx) {
      return true;
    },
    async search({ ctx, query, cursor, limit, signal }) {
      checkAbort(signal);

      if (cursor) {
        return {
          hits: [],
          nextCursor: null,
          unavailable: true,
          unavailableReason:
            "Cursor pagination not supported for group messages in this slice",
          cursorSupported: false,
          paginationSupported: false,
          truncated: false,
          cancellationMode: "between-queries",
        };
      }

      if (ctx.actor.role === undefined) {
        return {
          hits: [],
          nextCursor: null,
          unavailable: true,
          unavailableReason: "Group messages require authenticated user",
          cursorSupported: false,
          paginationSupported: false,
          truncated: false,
          cancellationMode: "between-queries",
        };
      }

      // Query 1: memberships
      const memberships = await database
        .select({ channelId: channelMemberships.channelId })
        .from(channelMemberships)
        .innerJoin(channels, eq(channels.id, channelMemberships.channelId))
        .where(
          and(
            eq(channelMemberships.userId, ctx.actor.id),
            isNull(channels.deletedAt),
          ),
        );

      checkAbort(signal);

      if (!Array.isArray(memberships)) {
        return {
          hits: [],
          nextCursor: null,
          unavailable: true,
          unavailableReason: "Source unavailable",
          cursorSupported: false,
          paginationSupported: false,
          truncated: false,
          cancellationMode: "between-queries",
        };
      }

      const channelIds = memberships.map((m) => m.channelId);
      if (channelIds.length === 0) {
        return {
          hits: [],
          nextCursor: null,
          unavailable: false,
          cursorSupported: false,
          paginationSupported: false,
          truncated: false,
          cancellationMode: "between-queries",
        };
      }

      // Query 2: messages (fetch limit+1 to detect truncation)
      const rows = await database
        .select()
        .from(groupMessages)
        .where(
          and(
            inArray(groupMessages.channelId, channelIds),
            eq(groupMessages.status, "completed"),
            ilike(groupMessages.text, `%${escapeLikePattern(query)}%`),
          ),
        )
        .orderBy(desc(groupMessages.createdAt), desc(groupMessages.id))
        .limit(limit + 1);

      checkAbort(signal);

      if (!Array.isArray(rows)) {
        return {
          hits: [],
          nextCursor: null,
          unavailable: true,
          unavailableReason: "Source unavailable",
          cursorSupported: false,
          paginationSupported: false,
          truncated: false,
          cancellationMode: "between-queries",
        };
      }

      const hits: SearchHit[] = [];
      const rowsToProcess = rows.slice(0, limit);
      const truncated = rows.length > limit;

      for (const row of rowsToProcess) {
        checkAbort(signal);

        const ref: GroupMessageResourceRef = {
          kind: "group-message",
          channelId: row.channelId,
          messageId: row.id,
        };

        hits.push({
          ref,
          title: row.text.slice(0, 120),
          snippet: row.text.slice(0, 300),
          sourceRevision: computeSourceRevision(row.text, row.id),
        });
      }

      // Query 3: recheck memberships
      const recheckedMemberships = await database
        .select({ channelId: channelMemberships.channelId })
        .from(channelMemberships)
        .innerJoin(channels, eq(channels.id, channelMemberships.channelId))
        .where(
          and(
            eq(channelMemberships.userId, ctx.actor.id),
            isNull(channels.deletedAt),
            inArray(channelMemberships.channelId, channelIds),
          ),
        );

      checkAbort(signal);

      const recheckedChannelIds = new Set(
        recheckedMemberships.map((m) => m.channelId),
      );
      const authorizedHits = hits.filter((hit) => {
        const channelId =
          hit.ref.kind === "group-message" ? hit.ref.channelId : null;
        return channelId === null || recheckedChannelIds.has(channelId);
      });

      return {
        hits: authorizedHits,
        nextCursor: null,
        unavailable: false,
        cursorSupported: false,
        paginationSupported: false,
        truncated,
        cancellationMode: "between-queries",
      };
    },
  };
}
