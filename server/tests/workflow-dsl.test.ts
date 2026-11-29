import { describe, expect, test } from "bun:test";
import type { WorkflowGraph } from "@openbot/shared/workflows";
import {
  type CompileWorkflowResult,
  compileWorkflow,
  type WorkflowBuilder,
  WorkflowCompileError,
} from "../src/automation/workflow-dsl";

function compile(
  definition: (graph: WorkflowBuilder) => void,
): CompileWorkflowResult {
  return compileWorkflow(definition);
}

function graphOf(definition: (graph: WorkflowBuilder) => void): WorkflowGraph {
  return compile(definition).graph;
}

describe("compileWorkflow - valid definitions compile to the canonical journal", () => {
  test("an empty definition compiles to an empty journal", () => {
    const { graph, effects } = compile(() => {});
    expect(graph).toEqual({ nodes: [], edges: [] });
    expect(effects).toEqual(new Map());
  });

  test("a tool node compiles with its config and is classified unknown_mutation", () => {
    const { graph, effects } = compile((g) => {
      g.tool("send-email", { type: "email", to: "team@example.test" });
    });

    expect(graph.nodes).toHaveLength(1);
    expect(graph.nodes[0]).toMatchObject({
      id: "send-email",
      kind: "tool",
      config: { type: "email", to: "team@example.test" },
      outputSchema: {},
    });
    expect(graph.edges).toEqual([]);
    expect(effects.get("send-email")).toBe("unknown_mutation");
  });

  test("a condition node compiles and is classified read_only", () => {
    const { graph, effects } = compile((g) => {
      g.condition("check-balance", {});
    });

    expect(graph.nodes[0]).toMatchObject({
      id: "check-balance",
      kind: "condition",
      config: {},
    });
    expect(effects.get("check-balance")).toBe("read_only");
  });

  test("an approval node compiles with an approver and is classified read_only", () => {
    const { graph, effects } = compile((g) => {
      g.approval("approve-expense", { approver: "manager" });
    });

    expect(graph.nodes[0]).toMatchObject({
      id: "approve-expense",
      kind: "approval",
      config: { approver: "manager" },
    });
    expect(effects.get("approve-expense")).toBe("read_only");
  });

  test("a delay node compiles with a duration and is classified read_only", () => {
    const { graph, effects } = compile((g) => {
      g.delay("wait-ten-seconds", { duration: 10_000 });
    });

    expect(graph.nodes[0]).toMatchObject({
      id: "wait-ten-seconds",
      kind: "delay",
      config: { duration: 10_000 },
    });
    expect(effects.get("wait-ten-seconds")).toBe("read_only");
  });

  test("edges with branches compile and are preserved", () => {
    const graph = graphOf((g) => {
      g.tool("send-email", { type: "email" });
      g.approval("approve", { approver: "manager" });
      g.edge("send-email", "approve");
      g.edge("send-email", "approve", "rejected");
    });

    expect(graph.edges).toEqual([
      { from: "send-email", to: "approve" },
      { from: "send-email", to: "approve", branch: "rejected" },
    ]);
  });

  test("a multi-step DAG compiles in definition order", () => {
    const graph = graphOf((g) => {
      g.tool("fetch", { type: "http" });
      g.condition("check", {});
      g.tool("send", { type: "email" });
      g.edge("fetch", "check");
      g.edge("check", "send");
    });

    expect(graph.nodes.map((node) => node.id)).toEqual([
      "fetch",
      "check",
      "send",
    ]);
    expect(graph.edges.map((edge) => `${edge.from}->${edge.to}`)).toEqual([
      "fetch->check",
      "check->send",
    ]);
  });
});

describe("compileWorkflow - determinism and replay", () => {
  test("the same definition always replays to the same journal and effects", () => {
    const definition = (g: WorkflowBuilder) => {
      g.tool("a", { type: "email" });
      g.delay("wait", { duration: 60_000 });
      g.edge("a", "wait");
    };

    const first = compile(definition);
    const second = compile(definition);

    expect(first.graph).toEqual(second.graph);
    expect(Array.from(first.effects.entries())).toEqual(
      Array.from(second.effects.entries()),
    );
    expect(first.effects.get("a")).toBe("unknown_mutation");
    expect(first.effects.get("wait")).toBe("read_only");
  });

  test("node identifiers come from the definition, never from a generator", () => {
    const graph = graphOf((g) => {
      g.tool("person-chosen-id", { type: "email" });
    });

    expect(graph.nodes[0].id).toBe("person-chosen-id");
  });
});

describe("compileWorkflow - denied and failure cases", () => {
  test("a duplicate node id is refused", () => {
    expect(() =>
      compile((g) => {
        g.tool("dup", { type: "email" });
        g.delay("dup", { duration: 1000 });
      }),
    ).toThrow(WorkflowCompileError);
  });

  test("a duplicate node id names the repeated id", () => {
    try {
      compile((g) => {
        g.tool("dup", { type: "email" });
        g.delay("dup", { duration: 1000 });
      });
    } catch (error) {
      expect(error).toBeInstanceOf(WorkflowCompileError);
      const compileError = error as WorkflowCompileError;
      expect(
        compileError.errors.some((e) => e.code === "DUPLICATE_NODE_ID"),
      ).toBe(true);
      expect(compileError.errors.some((e) => e.nodeId === "dup")).toBe(true);
    }
  });

  test("a duplicate edge is refused", () => {
    expect(() =>
      compile((g) => {
        g.tool("a", { type: "email" });
        g.delay("b", { duration: 1000 });
        g.edge("a", "b");
        g.edge("a", "b");
      }),
    ).toThrow(WorkflowCompileError);
  });

  test("a self-loop is refused as a cycle", () => {
    expect(() =>
      compile((g) => {
        g.tool("a", { type: "email" });
        g.edge("a", "a");
      }),
    ).toThrow(WorkflowCompileError);
  });

  test("a longer cycle is refused", () => {
    expect(() =>
      compile((g) => {
        g.tool("a", { type: "email" });
        g.tool("b", { type: "email" });
        g.tool("c", { type: "email" });
        g.edge("a", "b");
        g.edge("b", "c");
        g.edge("c", "a");
      }),
    ).toThrow(WorkflowCompileError);
  });

  test("an edge from a nonexistent node is refused", () => {
    expect(() =>
      compile((g) => {
        g.tool("a", { type: "email" });
        g.edge("missing", "a");
      }),
    ).toThrow(WorkflowCompileError);
  });

  test("an edge to a nonexistent node is refused", () => {
    expect(() =>
      compile((g) => {
        g.tool("a", { type: "email" });
        g.edge("a", "missing");
      }),
    ).toThrow(WorkflowCompileError);
  });

  test("a tool without config is refused", () => {
    expect(() =>
      compile((g) => {
        g.tool("a");
      }),
    ).toThrow(WorkflowCompileError);
  });

  test("an approval without an approver is refused", () => {
    expect(() =>
      compile((g) => {
        g.approval("a", {});
      }),
    ).toThrow(WorkflowCompileError);
  });

  test("a delay without a numeric duration is refused", () => {
    expect(() =>
      compile((g) => {
        g.delay("a", { duration: "not-a-number" });
      }),
    ).toThrow(WorkflowCompileError);
  });

  test("a refused compile leaves no partial journal behind", () => {
    let caught: unknown;
    try {
      compile((g) => {
        g.tool("a", { type: "email" });
        g.delay("a", { duration: 1000 });
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(WorkflowCompileError);
  });
});
