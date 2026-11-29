import { afterEach, beforeEach, describe, expect, test, vi } from "bun:test";
import { randomUUID } from "node:crypto";
import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { AccessContext } from "../src/access/context";
import type { AppVariables, AuthenticatedActor } from "../src/auth/guards";
import type { Database } from "../src/db/client";
import { createSearchRoutes } from "../src/search/routes";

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

const actor: AuthenticatedActor = {
  id: "user-1",
  email: "member@openbot.test",
  role: "user",
};

const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
  context,
  next,
) => {
  context.set("actor", actor);
  await next();
};

function appFor(
  database: Database,
  middleware: MiddlewareHandler<{ Variables: AppVariables }> = requireUser,
) {
  const app = new Hono<{ Variables: AppVariables }>();
  app.route(
    "/api/search",
    createSearchRoutes({ database, requireUser: middleware }),
  );
  return app;
}

async function getJson(
  app: Hono<{ Variables: AppVariables }>,
  path: string,
  headers?: Record<string, string>,
) {
  const req = new Request(`http://localhost${path}`, { headers });
  const res = await app.fetch(req);
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

describe("Search Routes", () => {
  let mockDatabase: MockDatabase;
  let app: Hono<{ Variables: AppVariables }>;

  beforeEach(() => {
    mockDatabase = createMockDatabase();
    app = appFor(mockDatabase);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("Authentication", () => {
    test("denies unauthenticated requests (no requireUser middleware)", async () => {
      const noAuthApp = new Hono<{ Variables: AppVariables }>();
      noAuthApp.route(
        "/api/search",
        createSearchRoutes({
          database: mockDatabase,
          requireUser: async (context, next) => {
            // Don't set actor, just call next - will fail in handler
            await next();
          },
        }),
      );

      const { status, body } = await getJson(noAuthApp, "/api/search?q=test");
      expect(status).toBe(401);
      expect(body?.error).toBe("Authentication required.");
    });

    test("returns 401 when requireUser middleware rejects", async () => {
      const rejectAuth: MiddlewareHandler<{ Variables: AppVariables }> = async (
        context,
      ) => {
        return context.json({ error: "Authentication required." }, 401);
      };
      const authApp = appFor(mockDatabase, rejectAuth);
      const { status, body } = await getJson(authApp, "/api/search?q=test");
      expect(status).toBe(401);
      expect(body?.error).toBe("Authentication required.");
    });
  });

  describe("Query validation", () => {
    test("rejects empty query with 400", async () => {
      const { status, body } = await getJson(app, "/api/search?q=");
      expect(status).toBe(400);
      expect(body?.unavailableSources).toContain(
        "Query must not be empty or whitespace",
      );
      expect(body?.hits).toEqual([]);
      expect(body?.indexAsOf).toBeNull();
      expect(body?.paginationSupported).toBe(false);
    });

    test("rejects whitespace-only query with 400", async () => {
      const { status, body } = await getJson(app, "/api/search?q=   ");
      expect(status).toBe(400);
      expect(body?.unavailableSources).toContain(
        "Query must not be empty or whitespace",
      );
    });

    test("rejects query > 512 chars with 400", async () => {
      const longQuery = "a".repeat(513);
      const { status, body } = await getJson(
        app,
        `/api/search?q=${encodeURIComponent(longQuery)}`,
      );
      expect(status).toBe(400);
      expect(body?.unavailableSources).toContain(
        "Query exceeds maximum length of 512 characters",
      );
    });

    test("accepts query up to 512 chars", async () => {
      const longQuery = "a".repeat(512);
      // Need to mock database to return empty
      mockDatabase.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      const { status, body } = await getJson(
        app,
        `/api/search?q=${encodeURIComponent(longQuery)}`,
      );
      // Should not be 400 for length
      expect(status).not.toBe(400);
    });
  });

  describe("Limit validation", () => {
    test("rejects non-integer limit with 400", async () => {
      const { status, body } = await getJson(
        app,
        "/api/search?q=test&limit=1.5",
      );
      expect(status).toBe(400);
      expect(body?.unavailableSources).toContain(
        "Limit must be a finite integer between 1 and 50",
      );
    });

    test("rejects NaN limit with 400", async () => {
      const { status, body } = await getJson(
        app,
        "/api/search?q=test&limit=NaN",
      );
      expect(status).toBe(400);
      expect(body?.unavailableSources).toContain(
        "Limit must be a finite integer between 1 and 50",
      );
    });

    test("rejects Infinity limit with 400", async () => {
      const { status, body } = await getJson(
        app,
        "/api/search?q=test&limit=Infinity",
      );
      expect(status).toBe(400);
      expect(body?.unavailableSources).toContain(
        "Limit must be a finite integer between 1 and 50",
      );
    });

    test("rejects limit < 1 with 400", async () => {
      const { status, body } = await getJson(app, "/api/search?q=test&limit=0");
      expect(status).toBe(400);
      expect(body?.unavailableSources).toContain(
        "Limit must be a finite integer between 1 and 50",
      );
    });

    test("rejects limit > 50 with 400", async () => {
      const { status, body } = await getJson(
        app,
        "/api/search?q=test&limit=51",
      );
      expect(status).toBe(400);
      expect(body?.unavailableSources).toContain(
        "Limit must be a finite integer between 1 and 50",
      );
    });

    test("accepts valid limit 1..50", async () => {
      mockDatabase.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      const { status } = await getJson(app, "/api/search?q=test&limit=25");
      expect(status).not.toBe(400);
    });

    test("defaults to limit=20 when not provided", async () => {
      mockDatabase.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      const { status, body } = await getJson(app, "/api/search?q=test");
      expect(status).toBe(200);
    });
  });

  describe("Cursor rejection", () => {
    test("rejects cursor parameter with 400 before any I/O", async () => {
      const { status, body } = await getJson(
        app,
        "/api/search?q=test&cursor=some-cursor",
      );
      expect(status).toBe(400);
      expect(body?.unavailableSources).toContain(
        "Cursor pagination not supported in this slice",
      );
      // Ensure no database calls were made
      expect(mockDatabase.select).not.toHaveBeenCalled();
    });

    test("rejects empty cursor string with 400", async () => {
      const { status, body } = await getJson(app, "/api/search?q=test&cursor=");
      expect(status).toBe(400);
      expect(body?.unavailableSources).toContain(
        "Cursor pagination not supported in this slice",
      );
    });
  });

  describe("Kinds validation", () => {
    test("rejects unsupported kinds with 400", async () => {
      const { status, body } = await getJson(
        app,
        "/api/search?q=test&kinds=file",
      );
      expect(status).toBe(400);
      expect(body?.unavailableSources[0]).toContain(
        "Unsupported search kind(s): file",
      );
    });

    test("rejects multiple unsupported kinds with 400", async () => {
      const { status, body } = await getJson(
        app,
        "/api/search?q=test&kinds=file,direct",
      );
      expect(status).toBe(400);
      expect(body?.unavailableSources[0]).toContain(
        "Unsupported search kind(s): file, direct",
      );
    });

    test("accepts only message kind", async () => {
      mockDatabase.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      const { status } = await getJson(app, "/api/search?q=test&kinds=message");
      expect(status).toBe(200);
    });

    test("defaults to message kind when not provided", async () => {
      mockDatabase.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      const { status } = await getJson(app, "/api/search?q=test");
      expect(status).toBe(200);
    });
  });

  describe("Actor identity forwarding", () => {
    test("forwards actor identity to search context", async () => {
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
              where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
            }),
          }),
        });

      const { status, body } = await getJson(app, "/api/search?q=test");
      expect(status).toBe(200);
      expect(body?.hits.length).toBe(1);
      // Verify the actor was passed through (indirectly verified by successful search)
      expect(body?.hits[0].ref.channelId).toBe("channel-1");
    });

    test("cannot access another user's messages via forged ownerUserId", async () => {
      mockDatabase.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      const { status, body } = await getJson(
        app,
        "/api/search?q=test&ownerUserId=user-999",
      );
      expect(status).toBe(403);
      expect(body?.reason).toBe("forbidden_personal_owner");
      expect(mockDatabase.select).not.toHaveBeenCalled();
    });
  });

  describe("Dependency failure handling", () => {
    test("returns safe 503 on database error", async () => {
      mockDatabase.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi
              .fn()
              .mockRejectedValue(new Error("Database connection failed")),
          }),
        }),
      });

      const { status, body } = await getJson(app, "/api/search?q=test");
      expect(status).toBe(503);
      expect(body?.error).toBe("Search temporarily unavailable");
      expect(body?.requestId).toBeDefined();
    });

    test("propagates abort signal between queries", async () => {
      let resolveMemberships: ((value: unknown) => void) | undefined;
      const membershipsPromise = new Promise((resolve) => {
        resolveMemberships = resolve;
      });

      mockDatabase.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockReturnValue(membershipsPromise),
          }),
        }),
      });

      const controller = new AbortController();
      const req = new Request("http://localhost/api/search?q=test", {
        signal: controller.signal,
      });

      const promise = app.fetch(req);

      // Wait a bit then abort
      await new Promise((r) => setTimeout(r, 10));
      controller.abort();
      resolveMemberships?.([{ channelId: "channel-1" }]);

      const response = await promise;
      // 499 is the status for client closed request
      expect(response.status).toBe(499);
    });
  });

  describe("Unavailable sources reporting", () => {
    test("reports direct/file search as explicitly unavailable", async () => {
      mockDatabase.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      const { status, body } = await getJson(
        app,
        "/api/search?q=test&kinds=direct",
      );
      expect(status).toBe(400);
      expect(body?.unavailableSources[0]).toContain(
        "Unsupported search kind(s): direct",
      );
    });

    test("group search reports unavailable when actor has no role", async () => {
      const noRoleActor: AuthenticatedActor = {
        ...actor,
        role: undefined as unknown as AuthenticatedActor["role"],
      };
      const noRoleRequireUser: MiddlewareHandler<{
        Variables: AppVariables;
      }> = async (context, next) => {
        context.set("actor", noRoleActor);
        await next();
      };
      const noRoleApp = appFor(mockDatabase, noRoleRequireUser);

      mockDatabase.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([{ channelId: "channel-1" }]),
          }),
        }),
      });

      const { status, body } = await getJson(noRoleApp, "/api/search?q=test");
      expect(status).toBe(200);
      expect(body?.unavailableSources.length).toBeGreaterThan(0);
      expect(body?.unavailableSources[0]).toContain(
        "Group messages require authenticated user",
      );
    });
  });

  describe("Group search success", () => {
    test("returns canonical refs with channelId and messageId", async () => {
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

      const { status, body } = await getJson(app, "/api/search?q=canonical");
      expect(status).toBe(200);
      expect(body?.hits.length).toBe(1);
      expect(body?.hits[0].ref).toEqual({
        kind: "group-message",
        channelId: "channel-42",
        messageId: "msg-99",
      });
      expect(body?.hits[0].title).toBe("Canonical ref test");
      expect(body?.hits[0].snippet).toBe("Canonical ref test");
      expect(body?.hits[0].sourceRevision).toHaveLength(16);
    });

    test("returns truncated:true when results exceed limit", async () => {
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

      const { status, body } = await getJson(
        app,
        "/api/search?q=message&limit=2",
      );
      expect(status).toBe(200);
      expect(body?.hits.length).toBe(2);
      expect(body?.truncated).toBe(true);
      expect(body?.paginationSupported).toBe(false);
    });

    test("returns paginationSupported:false and indexAsOf:null", async () => {
      mockDatabase.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      const { status, body } = await getJson(app, "/api/search?q=test");
      expect(status).toBe(200);
      expect(body?.paginationSupported).toBe(false);
      expect(body?.indexAsOf).toBeNull();
      expect(body?.nextCursor).toBeNull();
    });

    test("filters to completed messages only", async () => {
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

      const { status, body } = await getJson(app, "/api/search?q=completed");
      expect(status).toBe(200);
      expect(body?.hits.length).toBe(1);
      expect(body?.hits[0].snippet).toBe("Completed message");
    });

    test("excludes messages from soft-deleted channels", async () => {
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

      const { status, body } = await getJson(app, "/api/search?q=deleted");
      expect(status).toBe(200);
      expect(body?.hits.length).toBe(0);
    });
  });

  describe("Response structure", () => {
    test("includes source coverage info in unavailableSources", async () => {
      mockDatabase.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      const { status, body } = await getJson(app, "/api/search?q=test");
      expect(status).toBe(200);
      expect(body?.unavailableSources).toEqual([]);
      expect(Array.isArray(body?.unavailableSources)).toBe(true);
    });

    test("no misleading full-global claims in response", async () => {
      mockDatabase.select.mockReturnValueOnce({
        from: vi.fn().mockReturnValue({
          innerJoin: vi.fn().mockReturnValue({
            where: vi.fn().mockResolvedValue([]),
          }),
        }),
      });

      const { status, body } = await getJson(app, "/api/search?q=test");
      expect(status).toBe(200);
      // Should not claim global search
      expect(JSON.stringify(body)).not.toContain("global");
      expect(JSON.stringify(body)).not.toContain("all messages");
      // Should have explicit limitations
      expect(body?.paginationSupported).toBe(false);
      expect(body?.indexAsOf).toBeNull();
      expect(body?.nextCursor).toBeNull();
    });
  });
});
