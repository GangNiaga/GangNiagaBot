export const CAPABILITY_IDS = [
  "triage",
  "relevance",
  "claim-support",
  "document-extraction",
  "browser-procedure",
] as const;

export type CapabilityId = (typeof CAPABILITY_IDS)[number];

export interface EvaluationCase {
  id: string;
  capabilityId: CapabilityId;
  locale: "en" | "bm";
  input: Record<string, unknown>;
  expected: Record<string, unknown>;
  fixtureVersion: string;
  datasetRevision: string;
}

export interface EvaluationResult {
  caseId: string;
  status: "pass" | "fail" | "blocked" | "skipped";
  sourceRevision: string;
  datasetRevision: string;
  fixtureVersion: string;
  mode: "offline" | "provider";
  durationMs: number;
  evidencePaths: string[];
}

export type CapabilityHandler = (
  input: Record<string, unknown>,
  signal: AbortSignal,
) => Promise<{
  observed: Record<string, unknown>;
  evidencePaths: string[];
}>;

export interface EvaluationContext {
  sourceRevision: string;
  datasetRevision: string;
  mode: "offline" | "provider";
  handlers: Map<CapabilityId, CapabilityHandler>;
  timeoutMs: number;
}

export type EvaluationMode = "offline" | "provider";
