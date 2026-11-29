/**
 * Deterministic code-defined workflow frontend for F77.
 *
 * `compileWorkflow` takes a code/DSL definition and compiles it to the same canonical
 * `WorkflowGraph` journal that the visual editor (`app/src/components/automation/workflow-editor.tsx`)
 * and the graph executor (`server/src/automation/executor.ts`) already consume. Nothing here owns a
 * database, a queue, the clock, or a random source: the compiler is a pure function of its definition,
 * so the same definition always replays to the same journal.
 *
 * Node and edge identifiers are supplied by the definition (never generated here), which is what makes
 * compilation deterministic and replayable. Each node's effect is classified exactly once through the
 * shared `classifyEffect`, so there are no duplicate effects and no divergent classifications between
 * the visual and code options.
 */

import type {
  WorkflowEdge,
  WorkflowGraph,
  WorkflowNode,
} from "@openbot/shared/workflows";
import { validateGraph } from "./graph";
import { classifyEffect } from "./receipts";

export type WorkflowNodeKind = "tool" | "condition" | "approval" | "delay";

export interface WorkflowBuilder {
  tool: (id: string, config?: Record<string, unknown>) => void;
  condition: (id: string, config?: Record<string, unknown>) => void;
  approval: (id: string, config?: Record<string, unknown>) => void;
  delay: (id: string, config?: Record<string, unknown>) => void;
  edge: (from: string, to: string, branch?: string) => void;
}

/**
 * The recorded result of a deterministic compilation: the canonical journal plus the effect
 * classification recorded once per node, so a replay can re-derive the same verdicts without
 * re-running any effectful work.
 */
export interface CompileWorkflowResult {
  graph: WorkflowGraph;
  effects: Map<string, "read_only" | "idempotent" | "unknown_mutation">;
}

export class WorkflowCompileError extends Error {
  constructor(
    public readonly errors: Array<{ nodeId?: string; code: string }>,
  ) {
    super(
      `Workflow did not compile: ${errors.map((error) => error.code).join(", ")}`,
    );
    this.name = "WorkflowCompileError";
  }
}

/**
 * Compile a validated code/DSL definition to the canonical workflow journal.
 *
 * Throws `WorkflowCompileError` when a node id is repeated, an edge is repeated, or the built graph
 * fails validation (cycle, invalid edge, missing config, unknown kind). The compiler performs no I/O,
 * reads no clock, and generates no identifiers, so compilation is deterministic: identical definitions
 * produce identical journals.
 */
export function compileWorkflow(
  definition: (graph: WorkflowBuilder) => void,
): CompileWorkflowResult {
  const nodes: WorkflowNode[] = [];
  const edges: WorkflowEdge[] = [];
  const nodeIds = new Set<string>();
  const edgeKeys = new Set<string>();

  const addNode = (
    kind: WorkflowNodeKind,
    id: string,
    config: Record<string, unknown>,
  ): void => {
    if (nodeIds.has(id)) {
      throw new WorkflowCompileError([
        { nodeId: id, code: "DUPLICATE_NODE_ID" },
      ]);
    }
    nodeIds.add(id);
    nodes.push({ id, kind, config, outputSchema: {} });
  };

  const addEdge = (from: string, to: string, branch?: string): void => {
    const key = `${from}::${to}::${branch ?? ""}`;
    if (edgeKeys.has(key)) {
      throw new WorkflowCompileError([
        { nodeId: from, code: "DUPLICATE_EDGE" },
      ]);
    }
    edgeKeys.add(key);
    edges.push(branch === undefined ? { from, to } : { from, to, branch });
  };

  const builder: WorkflowBuilder = {
    tool: (id, config = {}) => addNode("tool", id, config),
    condition: (id, config = {}) => addNode("condition", id, config),
    approval: (id, config = {}) => addNode("approval", id, config),
    delay: (id, config = {}) => addNode("delay", id, config),
    edge: addEdge,
  };

  definition(builder);

  const graph: WorkflowGraph = { nodes, edges };
  const validation = validateGraph(graph);
  if (!validation.ok) {
    throw new WorkflowCompileError(validation.errors);
  }

  const effects = new Map<
    string,
    "read_only" | "idempotent" | "unknown_mutation"
  >();
  for (const node of nodes) {
    effects.set(node.id, classifyEffect(node));
  }

  return { graph, effects };
}
