import { z } from "zod";

export type OrganizationLanguage = "bm" | "en";

export type LocalizedText = Readonly<Record<OrganizationLanguage, string>>;

export const WorkflowNodeKind = z.enum([
  "tool",
  "condition",
  "approval",
  "delay",
]);
export type WorkflowNodeKind = z.infer<typeof WorkflowNodeKind>;

export const WorkflowNode = z.object({
  id: z.string(),
  kind: WorkflowNodeKind,
  config: z.record(z.string(), z.unknown()),
  outputSchema: z.record(z.string(), z.unknown()),
});
export type WorkflowNode = z.infer<typeof WorkflowNode>;

export const WorkflowEdge = z.object({
  from: z.string(),
  to: z.string(),
  branch: z.string().optional(),
});
export type WorkflowEdge = z.infer<typeof WorkflowEdge>;

export const WorkflowGraph = z.object({
  nodes: z.array(WorkflowNode),
  edges: z.array(WorkflowEdge),
});
export type WorkflowGraph = z.infer<typeof WorkflowGraph>;

export const WorkflowValidationError = z.object({
  nodeId: z.string().optional(),
  code: z.string(),
});
export type WorkflowValidationError = z.infer<typeof WorkflowValidationError>;

export const saveWorkflowRevisionSchema = z.object({
  workflowId: z.string(),
  expectedRevision: z.number(),
  graph: WorkflowGraph,
});
export type SaveWorkflowRevisionInput = z.infer<
  typeof saveWorkflowRevisionSchema
>;

export const saveWorkflowRevisionResponse = z.object({
  versionId: z.string(),
  revision: z.number(),
});
export type SaveWorkflowRevisionOutput = z.infer<
  typeof saveWorkflowRevisionResponse
>;

export const validateGraphSchema = z.object({
  graph: WorkflowGraph,
});
export type ValidateGraphInput = z.infer<typeof validateGraphSchema>;

export const validateGraphResponse = z.object({
  ok: z.boolean(),
  errors: z.array(WorkflowValidationError),
});
export type ValidateGraphOutput = z.infer<typeof validateGraphResponse>;
