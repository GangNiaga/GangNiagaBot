import { describe, expect, test } from "bun:test";
import type { WorkflowGraph } from "@openbot/shared/workflows";
import { Hono, type MiddlewareHandler } from "hono";
import type { AppVariables, AuthenticatedActor } from "../src/auth/guards";
import { hasCycle, validateGraph } from "../src/automation/graph";
import { createAutomationRoutes } from "../src/automation/routes";
import {
  saveWorkflowRevision,
  WorkflowRevisionConflictError,
} from "../src/automation/store";
import type { Database } from "../src/db/client";

const createGraph = (
  nodes: Array<{ id: string; kind: string; config?: Record<string, unknown> }>,
  edges: Array<{ from: string; to: string }>,
): WorkflowGraph => ({
  nodes: nodes.map((n) => ({
    id: n.id,
    kind: n.kind as WorkflowGraph["nodes"][number]["kind"],
    config: n.config || {},
    outputSchema: {},
  })),
  edges: edges.map((e) => ({ from: e.from, to: e.to, branch: undefined })),
});

describe("Workflow graph validation", () => {
  test("valid graph with all required config passes validation", () => {
    const graph: WorkflowGraph = createGraph(
      [
        { id: "n1", kind: "tool", config: { type: "email" } },
        { id: "n2", kind: "approval", config: { approver: "manager" } },
      ],
      [{ from: "n1", to: "n2" }],
    );

    const result = validateGraph(graph);
    expect(result.ok).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  test("detects cycle in graph", () => {
    const graph: WorkflowGraph = createGraph(
      [
        { id: "n1", kind: "tool" },
        { id: "n2", kind: "tool" },
        { id: "n3", kind: "tool" },
      ],
      [
        { from: "n1", to: "n2" },
        { from: "n2", to: "n3" },
        { from: "n3", to: "n1" },
      ],
    );

    const result = validateGraph(graph);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === "CYCLE")).toBe(true);
  });

  test("detects self-loop as cycle", () => {
    const graph: WorkflowGraph = createGraph(
      [{ id: "n1", kind: "tool" }],
      [{ from: "n1", to: "n1" }],
    );

    const result = validateGraph(graph);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === "CYCLE")).toBe(true);
  });

  test("rejects invalid edge source", () => {
    const graph: WorkflowGraph = createGraph(
      [{ id: "n1", kind: "tool" }],
      [{ from: "nonexistent", to: "n1" }],
    );

    const result = validateGraph(graph);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === "INVALID_EDGE_FROM")).toBe(
      true,
    );
  });

  test("rejects invalid edge target", () => {
    const graph: WorkflowGraph = createGraph(
      [{ id: "n1", kind: "tool" }],
      [{ from: "n1", to: "nonexistent" }],
    );

    const result = validateGraph(graph);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === "INVALID_EDGE_TO")).toBe(true);
  });

  test("validates tool node has config when config present", () => {
    const graph: WorkflowGraph = createGraph(
      [
        { id: "n1", kind: "tool", config: { type: "email" } },
        { id: "n2", kind: "approval", config: { approver: "manager" } },
      ],
      [{ from: "n1", to: "n2" }],
    );
    (graph.nodes[0] as { config: Record<string, unknown> }).config = {};

    const result = validateGraph(graph);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === "TOOL_MISSING_CONFIG")).toBe(
      true,
    );
  });

  test("validates approval node has approver when config present", () => {
    const graph: WorkflowGraph = createGraph(
      [
        { id: "n1", kind: "tool", config: { type: "email" } },
        { id: "n2", kind: "approval" },
      ],
      [{ from: "n1", to: "n2" }],
    );
    (graph.nodes[1] as { config: Record<string, unknown> }).config = {};

    const result = validateGraph(graph);
    expect(result.ok).toBe(false);
    expect(
      result.errors.some((e) => e.code === "APPROVAL_MISSING_APPROVER"),
    ).toBe(true);
  });

  test("validates delay node has duration when config present", () => {
    const graph: WorkflowGraph = createGraph(
      [
        { id: "n1", kind: "delay", config: { duration: 100 } },
        { id: "n2", kind: "tool", config: { type: "email" } },
      ],
      [{ from: "n1", to: "n2" }],
    );
    (graph.nodes[0] as { config: Record<string, unknown> }).config = {};

    const result = validateGraph(graph);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.code === "DELAY_MISSING_DURATION")).toBe(
      true,
    );
  });

  test("hasCycle function detects simple cycle", () => {
    const graph: WorkflowGraph = createGraph(
      [
        { id: "n1", kind: "tool" },
        { id: "n2", kind: "tool" },
        { id: "n3", kind: "tool" },
      ],
      [
        { from: "n1", to: "n2" },
        { from: "n2", to: "n3" },
        { from: "n3", to: "n1" },
      ],
    );

    expect(hasCycle(graph)).toBe(true);
  });

  test("hasCycle function returns false for DAG", () => {
    const graph: WorkflowGraph = createGraph(
      [
        { id: "n1", kind: "tool" },
        { id: "n2", kind: "tool" },
      ],
      [{ from: "n1", to: "n2" }],
    );

    expect(hasCycle(graph)).toBe(false);
  });

  test("hasCycle function returns false for empty graph", () => {
    const graph: WorkflowGraph = { nodes: [], edges: [] };

    expect(hasCycle(graph)).toBe(false);
  });

  test("hasCycle function returns false for single node", () => {
    const graph: WorkflowGraph = {
      nodes: [{ id: "n1", kind: "tool", config: {}, outputSchema: {} }],
      edges: [],
    };

    expect(hasCycle(graph)).toBe(false);
  });

  test("rejects unknown node kind with UNKNOWN_NODE_KIND", () => {
    const graph: WorkflowGraph = createGraph(
      [{ id: "n1", kind: "mystery_kind", config: { foo: 1 } }],
      [],
    );

    const result = validateGraph(graph);
    expect(result.ok).toBe(false);
    expect(result.errors).toContainEqual({
      nodeId: "n1",
      code: "UNKNOWN_NODE_KIND",
    });
  });
});

describe("Automation routes validation & conflict mapping", () => {
  const actor: AuthenticatedActor = {
    id: "user-1",
    email: "user@openbot.test",
    role: "user",
  };
  const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
    context,
    next,
  ) => {
    context.set("actor", actor);
    await next();
  };

  test("POST /validate rejects { nodes: [null], edges: [] } with 400", async () => {
    const app = new Hono<{ Variables: AppVariables }>();
    app.route(
      "/api/automation",
      createAutomationRoutes({ database: {} as Database, requireUser }),
    );

    const res = await app.fetch(
      new Request("http://localhost/api/automation/validate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ graph: { nodes: [null], edges: [] } }),
      }),
    );

    expect(res.status).toBe(400);
  });

  test("restore/delete reject non-numeric trailing characters in :version with 400", async () => {
    const app = new Hono<{ Variables: AppVariables }>();
    app.route(
      "/api/automation",
      createAutomationRoutes({ database: {} as Database, requireUser }),
    );

    const restoreRes = await app.fetch(
      new Request(
        "http://localhost/api/automation/workflows/wf-1/revisions/1abc/restore",
        { method: "POST" },
      ),
    );
    expect(restoreRes.status).toBe(400);

    const deleteRes = await app.fetch(
      new Request(
        "http://localhost/api/automation/workflows/wf-1/revisions/2xyz/delete",
        { method: "POST" },
      ),
    );
    expect(deleteRes.status).toBe(400);
  });

  test("saveWorkflowRevision maps PostgreSQL 23505 unique constraint violation to WorkflowRevisionConflictError", async () => {
    const pgUniqueError = Object.assign(new Error("duplicate key"), {
      code: "23505",
    });
    const fakeDb = {
      transaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
        fn({
          select: () => ({
            from: () => ({
              where: () => ({
                limit: async () => [
                  {
                    id: "wf-1",
                    ownerUserId: "user-1",
                    currentRevision: 1,
                  },
                ],
              }),
            }),
          }),
          insert: () => ({
            values: async () => {
              throw pgUniqueError;
            },
          }),
        }),
    } as unknown as Database;

    await expect(
      saveWorkflowRevision(fakeDb, {
        workflowId: "wf-1",
        ownerUserId: "user-1",
        expectedRevision: 1,
        graph: createGraph(
          [{ id: "n1", kind: "tool", config: { type: "email" } }],
          [],
        ),
      }),
    ).rejects.toBeInstanceOf(WorkflowRevisionConflictError);
  });
});
