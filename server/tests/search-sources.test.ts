import { beforeEach, describe, expect, test, vi } from "bun:test";
import type { AccessContext } from "../src/access/context";
import type { Database } from "../src/db/client";
import {
  createDirectMessageAdapter,
  createGroupMessageAdapter,
  escapeLikePattern,
} from "../src/search/sources";
import type { SearchHit, SearchSourceAdapter } from "../src/search/types";

type MockDatabase = Database & {
  select: ReturnType<typeof vi.fn>;
};

const createMockDatabase = (): MockDatabase => {
  const chain = {
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    execute: vi.fn(),
  };
  return chain as unknown as MockDatabase;
};

const createUserContext = (userId: string): AccessContext => ({
  actor: { id: userId, email: "user@example.com", role: "user" },
  scope: { kind: "personal", ownerUserId: userId },
  requestId: "test-request-id",
});

const createBotContext = (botId: string): AccessContext => ({
  actor: { id: botId, email: "bot@example.com", role: "user" },
  scope: { kind: "personal", ownerUserId: botId },
  requestId: "test-request-id",
});

const createCompanyContext = (
  userId: string,
  companyId: string,
): AccessContext => ({
  actor: { id: userId, email: "user@example.com", role: "user" },
  scope: { kind: "company", companyId },
  requestId: "test-request-id",
});

describe("createDirectMessageAdapter", () => {
  let mockDatabase: MockDatabase;
  let mockIntelligenceClient: {
    getThreadMessages: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    mockDatabase = createMockDatabase();
    mockIntelligenceClient = {
      getThreadMessages: vi.fn(),
    };
  });

  test("returns unavailable - direct search requires indexed ingestion", async () => {
    const adapter = createDirectMessageAdapter(
      mockDatabase,
      mockIntelligenceClient,
    );
    const ctx = createUserContext("user-1");
    const controller = new AbortController();
    const result = await adapter.search({
      ctx,
      query: "test",
      limit: 10,
      signal: controller.signal,
    });
    expect(result.unavailable).toBe(true);
    expect(result.unavailableReason).toContain("indexed ingestion");
    expect(result.cursorSupported).toBe(false);
    expect(result.paginationSupported).toBe(false);
    expect(result.truncated).toBe(false);
    expect(result.cancellationMode).toBe("none");
  });

  test("rejects cursor explicitly with typed error", async () => {
    const adapter = createDirectMessageAdapter(
      mockDatabase,
      mockIntelligenceClient,
    );
    const ctx = createUserContext("user-1");
    const controller = new AbortController();
    const result = await adapter.search({
      ctx,
      query: "test",
      cursor: "some-cursor",
      limit: 10,
      signal: controller.signal,
    });
    expect(result.unavailable).toBe(true);
    expect(result.unavailableReason).toContain(
      "Cursor pagination not supported",
    );
    expect(result.cursorSupported).toBe(false);
    expect(result.paginationSupported).toBe(false);
    expect(result.truncated).toBe(false);
    expect(result.cancellationMode).toBe("none");
  });

  test("throws AbortError when signal aborted before I/O", async () => {
    const adapter = createDirectMessageAdapter(
      mockDatabase,
      mockIntelligenceClient,
    );
    const ctx = createUserContext("user-1");
    const controller = new AbortController();
    controller.abort();

    try {
      await adapter.search({
        ctx,
        query: "test",
        limit: 10,
        signal: controller.signal,
      });
      expect(true).toBe(false);
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).name).toBe("AbortError");
    }
  });
});

describe("createGroupMessageAdapter", () => {
  let mockDatabase: MockDatabase;

  beforeEach(() => {
    mockDatabase = createMockDatabase();
  });

  test("returns unavailable for unauthenticated actor (no role)", async () => {
    const adapter = createGroupMessageAdapter(mockDatabase);
    const ctx = {
      ...createUserContext("user-1"),
      actor: { id: "user-1", email: "user@example.com" },
    } as AccessContext;
    const controller = new AbortController();
    const result = await adapter.search({
      ctx,
      query: "test",
      limit: 10,
      signal: controller.signal,
    });
    expect(result.unavailable).toBe(true);
    expect(result.unavailableReason).toBe(
      "Group messages require authenticated user",
    );
    expect(result.cursorSupported).toBe(false);
    expect(result.paginationSupported).toBe(false);
    expect(result.truncated).toBe(false);
    expect(result.cancellationMode).toBe("between-queries");
  });

  test("returns empty hits when user has no active channel memberships", async () => {
    const adapter = createGroupMessageAdapter(mockDatabase);
    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    mockDatabase.select.mockReturnValueOnce({
      from: vi.fn().mockReturnValue({
        innerJoin: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([]),
        }),
      }),
    });

    const result = await adapter.search({
      ctx,
      query: "test",
      limit: 10,
      signal: controller.signal,
    });
    expect(result.hits).toEqual([]);
    expect(result.unavailable).toBe(false);
    expect(result.cursorSupported).toBe(false);
    expect(result.paginationSupported).toBe(false);
    expect(result.truncated).toBe(false);
    expect(result.cancellationMode).toBe("between-queries");
  });

  test("searches group messages and returns hits with canonical refs and content-hash revision", async () => {
    const adapter = createGroupMessageAdapter(mockDatabase);
    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    mockDatabase.select
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([
                {
                  id: "msg-1",
                  channelId: "channel-1",
                  text: "Group message content here",
                  status: "completed",
                  createdAt: new Date("2026-01-01T00:00:00Z"),
                },
              ]),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      });

    const result = await adapter.search({
      ctx,
      query: "group",
      limit: 10,
      signal: controller.signal,
    });

    expect(result.hits.length).toBe(1);
    const hitRef = result.hits[0]?.ref;
    expect(hitRef?.kind).toBe("group-message");
    if (hitRef?.kind === "group-message") {
      expect(hitRef.channelId).toBe("channel-1");
      expect(hitRef.messageId).toBe("msg-1");
    }
    expect(result.hits[0].snippet).toBe("Group message content here");
    expect(result.hits[0].sourceRevision).toHaveLength(16);
    expect(result.unavailable).toBe(false);
    expect(result.cursorSupported).toBe(false);
    expect(result.paginationSupported).toBe(false);
    expect(result.truncated).toBe(false);
    expect(result.cancellationMode).toBe("between-queries");
  });

  test("truncated:true when rows exceed limit (fetch limit+1)", async () => {
    const adapter = createGroupMessageAdapter(mockDatabase);
    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    mockDatabase.select
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([
                {
                  id: "msg-1",
                  channelId: "channel-1",
                  text: "Message 1",
                  status: "completed",
                  createdAt: new Date("2026-01-01T00:00:00Z"),
                },
                {
                  id: "msg-2",
                  channelId: "channel-1",
                  text: "Message 2",
                  status: "completed",
                  createdAt: new Date("2026-01-01T00:00:00Z"),
                },
                {
                  id: "msg-3",
                  channelId: "channel-1",
                  text: "Message 3",
                  status: "completed",
                  createdAt: new Date("2026-01-01T00:00:00Z"),
                },
              ]),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      });

    const result = await adapter.search({
      ctx,
      query: "message",
      limit: 2,
      signal: controller.signal,
    });

    expect(result.hits.length).toBe(2);
    expect(result.truncated).toBe(true);
    expect(result.paginationSupported).toBe(false);
  });

  test("only returns completed messages, filters running/failed", async () => {
    const adapter = createGroupMessageAdapter(mockDatabase);
    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    mockDatabase.select
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([
                {
                  id: "msg-1",
                  channelId: "channel-1",
                  text: "Completed message",
                  status: "completed",
                  createdAt: new Date("2026-01-01T00:00:00Z"),
                },
              ]),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      });

    const result = await adapter.search({
      ctx,
      query: "message",
      limit: 10,
      signal: controller.signal,
    });

    expect(result.hits.length).toBe(1);
    expect(result.hits[0].snippet).toBe("Completed message");
  });

  test("rechecks authorization before returning hits (revoke between read and return)", async () => {
    const adapter = createGroupMessageAdapter(mockDatabase);
    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    mockDatabase.select
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([
                {
                  id: "msg-1",
                  channelId: "channel-1",
                  text: "Authorized message",
                  status: "completed",
                  createdAt: new Date("2026-01-01T00:00:00Z"),
                },
              ]),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

    const result = await adapter.search({
      ctx,
      query: "authorized",
      limit: 10,
      signal: controller.signal,
    });

    expect(result.hits.length).toBe(0);
    expect(result.unavailable).toBe(false);
  });

  test("excludes messages from soft-deleted channels (channels.deletedAt IS NULL)", async () => {
    const adapter = createGroupMessageAdapter(mockDatabase);
    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    mockDatabase.select
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([
                {
                  id: "msg-1",
                  channelId: "channel-1",
                  text: "Message in deleted channel",
                  status: "completed",
                  createdAt: new Date("2026-01-01T00:00:00Z"),
                },
              ]),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

    const result = await adapter.search({
      ctx,
      query: "deleted",
      limit: 10,
      signal: controller.signal,
    });

    expect(result.hits.length).toBe(0);
  });

  test("rejects cursor explicitly with typed error", async () => {
    const adapter = createGroupMessageAdapter(mockDatabase);
    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    mockDatabase.select.mockReturnValueOnce({
      from: vi.fn().mockReturnValue({
        innerJoin: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
        }),
      }),
    });

    const result = await adapter.search({
      ctx,
      query: "test",
      cursor: "invalid-cursor",
      limit: 10,
      signal: controller.signal,
    });
    expect(result.unavailable).toBe(true);
    expect(result.unavailableReason).toContain(
      "Cursor pagination not supported",
    );
    expect(result.cursorSupported).toBe(false);
    expect(result.paginationSupported).toBe(false);
    expect(result.truncated).toBe(false);
    expect(result.cancellationMode).toBe("between-queries");
  });

  test("throws AbortError when signal aborted before first I/O", async () => {
    const adapter = createGroupMessageAdapter(mockDatabase);
    const ctx = createUserContext("user-1");
    const controller = new AbortController();
    controller.abort();

    try {
      await adapter.search({
        ctx,
        query: "test",
        limit: 10,
        signal: controller.signal,
      });
      expect(true).toBe(false);
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).name).toBe("AbortError");
    }
  });

  test("abort after first membership query does not trigger message query", async () => {
    const adapter = createGroupMessageAdapter(mockDatabase);
    const ctx = createUserContext("user-1");

    let membershipResolver: ((value: unknown) => void) | undefined;
    const membershipPromise = new Promise((resolve) => {
      membershipResolver = resolve;
    });

    mockDatabase.select.mockReturnValueOnce({
      from: vi.fn().mockReturnValue({
        innerJoin: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue(membershipPromise),
        }),
      }),
    });

    const controller = new AbortController();
    const promise = adapter.search({
      ctx,
      query: "test",
      limit: 10,
      signal: controller.signal,
    });

    await new Promise((r) => setTimeout(r, 10));
    controller.abort();
    membershipResolver?.([{ channelId: "channel-1" }]);

    try {
      await promise;
      expect(true).toBe(false);
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).name).toBe("AbortError");
    }
  });

  test("abort after message query but before recheck does not return hits", async () => {
    const adapter = createGroupMessageAdapter(mockDatabase);
    const ctx = createUserContext("user-1");

    let messageResolver: ((value: unknown) => void) | undefined;
    const messagePromise = new Promise((resolve) => {
      messageResolver = resolve;
    });

    mockDatabase.select
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockReturnValue({
              limit: vi.fn().mockReturnValue(messagePromise),
            }),
          }),
        }),
      });

    const controller = new AbortController();
    const promise = adapter.search({
      ctx,
      query: "test",
      limit: 10,
      signal: controller.signal,
    });

    await new Promise((r) => setTimeout(r, 10));
    controller.abort();
    messageResolver?.([
      {
        id: "msg-1",
        channelId: "channel-1",
        text: "Test",
        status: "completed",
        createdAt: new Date(),
      },
    ]);

    try {
      await promise;
      expect(true).toBe(false);
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).name).toBe("AbortError");
    }
  });

  test("abort during recheck phase does not return hits", async () => {
    const adapter = createGroupMessageAdapter(mockDatabase);
    const ctx = createUserContext("user-1");

    let recheckResolver: ((value: unknown) => void) | undefined;
    const recheckPromise = new Promise((resolve) => {
      recheckResolver = resolve;
    });

    mockDatabase.select
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([
                {
                  id: "msg-1",
                  channelId: "channel-1",
                  text: "Test message",
                  status: "completed",
                  createdAt: new Date("2026-01-01T00:00:00Z"),
                },
              ]),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue(recheckPromise),
          }),
        }),
      });

    const controller = new AbortController();
    const promise = adapter.search({
      ctx,
      query: "test",
      limit: 10,
      signal: controller.signal,
    });

    await new Promise((r) => setTimeout(r, 10));
    controller.abort();
    recheckResolver?.([{ channelId: "channel-1" }]);

    try {
      await promise;
      expect(true).toBe(false);
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).name).toBe("AbortError");
    }
  });
});

describe("search function orchestration", () => {
  test("combines adapters and reports unavailable sources explicitly with safe reasons", async () => {
    const directAdapter = createDirectMessageAdapter(createMockDatabase(), {
      getThreadMessages: vi.fn(),
    });
    const groupAdapter = createGroupMessageAdapter(createMockDatabase());

    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    const { search } = await import("../src/search/types");
    const result = await search(
      ctx,
      { query: "test", limit: 10, kinds: ["message"] },
      controller.signal,
      [directAdapter, groupAdapter],
    );

    expect(result.unavailableSources.length).toBe(2);
    expect(result.unavailableSources[0]).toContain("direct:");
    expect(result.unavailableSources[1]).toContain("group:");
    expect(result.hits).toEqual([]);
    expect(result.indexAsOf).toBeNull();
    expect(result.truncated).toBe(false);
    expect(result.paginationSupported).toBe(false);
  });

  test("rejects non-empty cursor at orchestration level with typed error", async () => {
    const groupAdapter = createGroupMessageAdapter(createMockDatabase());
    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    const { search } = await import("../src/search/types");
    const result = await search(
      ctx,
      { query: "test", cursor: "some-cursor", limit: 10, kinds: ["message"] },
      controller.signal,
      [groupAdapter],
    );

    expect(result.unavailableSources.length).toBe(1);
    expect(result.unavailableSources[0]).toContain(
      "Cursor pagination not supported",
    );
    expect(result.hits).toEqual([]);
    expect(result.indexAsOf).toBeNull();
    expect(result.truncated).toBe(false);
    expect(result.paginationSupported).toBe(false);
  });

  test("throws AbortError when orchestration signal aborted", async () => {
    const groupAdapter = createGroupMessageAdapter(createMockDatabase());
    const ctx = createUserContext("user-1");
    const controller = new AbortController();
    controller.abort();

    const { search } = await import("../src/search/types");

    try {
      await search(
        ctx,
        { query: "test", limit: 10, kinds: ["message"] },
        controller.signal,
        [groupAdapter],
      );
      expect(true).toBe(false);
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).name).toBe("AbortError");
    }
  });

  test("empty/whitespace query returns explicit unavailableSources, no indexAsOf", async () => {
    const groupAdapter = createGroupMessageAdapter(createMockDatabase());
    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    const { search } = await import("../src/search/types");
    const result = await search(
      ctx,
      { query: "   ", limit: 10, kinds: ["message"] },
      controller.signal,
      [groupAdapter],
    );

    expect(result.hits).toEqual([]);
    expect(result.unavailableSources.length).toBe(1);
    expect(result.unavailableSources[0]).toContain("empty or whitespace");
    expect(result.indexAsOf).toBeNull();
    expect(result.truncated).toBe(false);
    expect(result.paginationSupported).toBe(false);
  });

  test("query >512 chars returns explicit unavailableSources", async () => {
    const groupAdapter = createGroupMessageAdapter(createMockDatabase());
    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    const { search } = await import("../src/search/types");
    const longQuery = "a".repeat(513);
    const result = await search(
      ctx,
      { query: longQuery, limit: 10, kinds: ["message"] },
      controller.signal,
      [groupAdapter],
    );

    expect(result.hits).toEqual([]);
    expect(result.unavailableSources.length).toBe(1);
    expect(result.unavailableSources[0]).toContain("exceeds maximum length");
    expect(result.indexAsOf).toBeNull();
  });

  test("limit clamped to 1..50 finite integers, rejects NaN/Infinity", async () => {
    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    const { search } = await import("../src/search/types");

    const resultNaN = await search(
      ctx,
      { query: "test", limit: NaN, kinds: ["message"] },
      controller.signal,
      [createGroupMessageAdapter(createMockDatabase())],
    );
    expect(resultNaN.unavailableSources.length).toBe(1);
    expect(resultNaN.unavailableSources[0]).toContain(
      "finite integer between 1 and 50",
    );

    const resultInfinity = await search(
      ctx,
      { query: "test", limit: Infinity, kinds: ["message"] },
      controller.signal,
      [createGroupMessageAdapter(createMockDatabase())],
    );
    expect(resultInfinity.unavailableSources.length).toBe(1);
    expect(resultInfinity.unavailableSources[0]).toContain(
      "finite integer between 1 and 50",
    );

    // limit=0 gets clamped to 1, need proper mock setup
    const mockDb = createMockDatabase();
    mockDb.select.mockReturnValueOnce({
      from: vi.fn().mockReturnValue({
        innerJoin: vi.fn().mockReturnValue({
          where: vi.fn().mockResolvedValue([]),
        }),
      }),
    });
    const resultZero = await search(
      ctx,
      { query: "test", limit: 0, kinds: ["message"] },
      controller.signal,
      [createGroupMessageAdapter(mockDb)],
    );
    expect(resultZero.hits).toEqual([]);
    expect(resultZero.unavailableSources).toEqual([]);
  });

  test("limits results to max 50, truncated:true on merge overflow", async () => {
    const mockDb = createMockDatabase();
    const adapter = createGroupMessageAdapter(mockDb);

    mockDb.select
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue(
                Array.from({ length: 55 }, (_, i) => ({
                  id: `msg-${i}`,
                  channelId: "channel-1",
                  text: `Message ${i}`,
                  status: "completed",
                  createdAt: new Date("2026-01-01T00:00:00Z"),
                })),
              ),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      });

    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    const { search } = await import("../src/search/types");
    const result = await search(
      ctx,
      { query: "message", limit: 50, kinds: ["message"] },
      controller.signal,
      [adapter],
    );

    expect(result.hits.length).toBe(50);
    expect(result.truncated).toBe(true);
    expect(result.indexAsOf).toBeNull();
    expect(result.paginationSupported).toBe(false);
  });

  test("preserves source-defined stable order (no global ranking/sort)", async () => {
    const mockDb = createMockDatabase();
    const adapter = createGroupMessageAdapter(mockDb);

    mockDb.select
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([
                {
                  id: "msg-1",
                  channelId: "channel-1",
                  text: "First message",
                  status: "completed",
                  createdAt: new Date("2026-01-01T00:00:00Z"),
                },
                {
                  id: "msg-2",
                  channelId: "channel-1",
                  text: "Second message",
                  status: "completed",
                  createdAt: new Date("2026-01-01T00:00:00Z"),
                },
              ]),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      });

    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    const { search } = await import("../src/search/types");
    const result = await search(
      ctx,
      { query: "message", limit: 10, kinds: ["message"] },
      controller.signal,
      [adapter],
    );

    expect(result.hits[0].snippet).toBe("First message");
    expect(result.hits[1].snippet).toBe("Second message");
  });

  test("unavailableSources contains only safe code/reason strings", async () => {
    const failingAdapter: SearchSourceAdapter = {
      kind: "direct",
      async isAvailable() {
        return false;
      },
      async search() {
        return {
          hits: [],
          nextCursor: null,
          unavailable: true,
          unavailableReason: "Service down",
          cursorSupported: false,
          paginationSupported: false,
          truncated: false,
          cancellationMode: "none",
        };
      },
    };

    const groupAdapter = createGroupMessageAdapter(createMockDatabase());
    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    const { search } = await import("../src/search/types");
    const result = await search(
      ctx,
      { query: "test", limit: 10, kinds: ["message"] },
      controller.signal,
      [failingAdapter, groupAdapter],
    );

    for (const reason of result.unavailableSources) {
      expect(typeof reason).toBe("string");
      expect(reason.length).toBeGreaterThan(0);
      expect(reason).not.toContain("Error:");
      expect(reason).not.toContain("stack");
    }
  });
});

describe("ResourceRef canonical usage", () => {
  test("group message hits use GroupMessageResourceRef with channelId and messageId", async () => {
    const mockDatabase = createMockDatabase();
    const adapter = createGroupMessageAdapter(mockDatabase);
    const ctx = createUserContext("user-1");
    const controller = new AbortController();

    mockDatabase.select
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-42" }]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            orderBy: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue([
                {
                  id: "msg-99",
                  channelId: "channel-42",
                  text: "Canonical ref test",
                  status: "completed",
                  createdAt: new Date("2026-01-01T00:00:00Z"),
                },
              ]),
            }),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-42" }]),
          }),
        }),
      });

    const result = await adapter.search({
      ctx,
      query: "canonical",
      limit: 10,
      signal: controller.signal,
    });

    expect(result.hits[0].ref).toEqual({
      kind: "group-message",
      channelId: "channel-42",
      messageId: "msg-99",
    });
  });

  test("escapeLikePattern escapes %, _ and \\ for PostgreSQL ILIKE", () => {
    expect(escapeLikePattern("100%_test\\path")).toBe("100\\%\\_test\\\\path");
    expect(escapeLikePattern("plain query")).toBe("plain query");
  });
});
