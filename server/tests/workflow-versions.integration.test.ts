import { describe, expect, test } from "bun:test";
import type { WorkflowGraph } from "@openbot/shared/workflows";
import { hasCycle, validateGraph } from "../src/automation/graph";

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

describe("Workflow version store - immutability", () => {
  test("validateGraph detects cycles", () => {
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
    expect(result.errors.map((e) => e.code)).toContain("CYCLE");
  });

  test("validateGraph detects self-loop", () => {
    const graph: WorkflowGraph = createGraph(
      [{ id: "n1", kind: "tool" }],
      [{ from: "n1", to: "n1" }],
    );

    const result = validateGraph(graph);
    expect(result.ok).toBe(false);
    expect(result.errors.map((e) => e.code)).toContain("CYCLE");
  });

  test("validateGraph passes valid DAG", () => {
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
});
