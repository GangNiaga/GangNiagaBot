import type {
  ValidateGraphOutput,
  WorkflowGraph,
} from "@openbot/shared/workflows";

export const validateGraph = (graph: WorkflowGraph): ValidateGraphOutput => {
  const errors: Array<{ nodeId?: string; code: string }> = [];

  const nodeIds = new Set<string>();

  // Check for duplicate node IDs
  for (const node of graph.nodes) {
    if (nodeIds.has(node.id)) {
      errors.push({ nodeId: node.id, code: "DUPLICATE_NODE_ID" });
    }
    nodeIds.add(node.id);
  }

  // Check for cycles via shared DFS helper
  if (hasCycle(graph)) {
    errors.push({ code: "CYCLE" });
  }

  // Check edge validity (from and to must reference existing nodes)
  for (const edge of graph.edges) {
    if (!nodeIds.has(edge.from)) {
      errors.push({ code: "INVALID_EDGE_FROM", nodeId: edge.from });
    }
    if (!nodeIds.has(edge.to)) {
      errors.push({ code: "INVALID_EDGE_TO", nodeId: edge.to });
    }
  }

  // Check node kind-specific validation
  for (const node of graph.nodes) {
    switch (node.kind) {
      case "tool": {
        if (!node.config || Object.keys(node.config).length === 0) {
          errors.push({ nodeId: node.id, code: "TOOL_MISSING_CONFIG" });
        }
        break;
      }
      case "condition": {
        if (!node.config) {
          errors.push({ nodeId: node.id, code: "CONDITION_MISSING_CONFIG" });
        }
        break;
      }
      case "approval": {
        if (!node.config || !node.config.approver) {
          errors.push({ nodeId: node.id, code: "APPROVAL_MISSING_APPROVER" });
        }
        break;
      }
      case "delay": {
        if (!node.config || typeof node.config.duration !== "number") {
          errors.push({ nodeId: node.id, code: "DELAY_MISSING_DURATION" });
        }
        break;
      }
      default: {
        errors.push({ nodeId: node.id, code: "UNKNOWN_NODE_KIND" });
        break;
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
  };
};

export const hasCycle = (graph: WorkflowGraph): boolean => {
  const adjacency = new Map<string, string[]>();
  for (const edge of graph.edges) {
    if (!adjacency.has(edge.from)) {
      adjacency.set(edge.from, []);
    }
    adjacency.get(edge.from)!.push(edge.to);
  }

  const visited = new Set<string>();
  const recursionStack = new Set<string>();

  const dfs = (nodeId: string): boolean => {
    visited.add(nodeId);
    recursionStack.add(nodeId);

    const neighbors = adjacency.get(nodeId) || [];
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        if (dfs(neighbor)) return true;
      } else if (recursionStack.has(neighbor)) {
        return true;
      }
    }

    recursionStack.delete(nodeId);
    return false;
  };

  for (const node of graph.nodes) {
    if (!visited.has(node.id)) {
      if (dfs(node.id)) return true;
    }
  }

  return false;
};

export const getNode = (graph: WorkflowGraph, id: string) => {
  return graph.nodes.find((node) => node.id === id);
};

export const getOutgoingEdges = (graph: WorkflowGraph, from: string) => {
  return graph.edges.filter((edge) => edge.from === from);
};

export const getIncomingEdges = (graph: WorkflowGraph, to: string) => {
  return graph.edges.filter((edge) => edge.to === to);
};
