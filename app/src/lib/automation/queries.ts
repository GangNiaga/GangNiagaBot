import type { WorkflowGraph } from "@openbot/shared/workflows";
import { useQuery } from "@tanstack/react-query";

export interface WorkflowSummary {
  id: string;
  name: string;
  description: string | null;
  currentRevision: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowRevisionRow {
  id: string;
  workflowId: string;
  version: number;
  graph: string;
  createdBy: string | null;
  createdAt: string;
}

export interface GraphValidationResult {
  ok: boolean;
  errors: Array<{ nodeId?: string; code: string }>;
}

export interface UseWorkflowsOptions {
  language?: "en" | "bm";
}

function isGraphValidationResult(body: unknown): body is GraphValidationResult {
  if (!body || typeof body !== "object") return false;
  const candidate = body as { ok?: unknown; errors?: unknown };
  return typeof candidate.ok === "boolean" && Array.isArray(candidate.errors);
}

async function readJson(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

function messageFrom(body: unknown, fallback: string): string {
  if (body && typeof body === "object" && "error" in body) {
    return String((body as { error: unknown }).error);
  }
  return fallback;
}

export const useWorkflows = (options: UseWorkflowsOptions = {}) => {
  const { language = "en" } = options;

  return useQuery<{ workflows: WorkflowSummary[] }, Error>({
    queryKey: ["automation", "workflows", language],
    queryFn: async () => {
      const response = await fetch("/api/automation/workflows", {
        credentials: "include",
        headers: { "Accept-Language": language },
      });
      const body = await readJson(response);
      if (!response.ok) {
        throw new Error(messageFrom(body, "Failed to fetch workflows"));
      }
      const page = (body ?? {}) as { workflows?: WorkflowSummary[] };
      return { workflows: page.workflows ?? [] };
    },
    staleTime: 300000,
  });
};

export interface UseWorkflowDetailOptions {
  workflowId: string;
  language?: "en" | "bm";
}

export const useWorkflowDetail = ({
  workflowId,
  language = "en",
}: UseWorkflowDetailOptions) => {
  return useQuery<{ workflow: WorkflowSummary }, Error>({
    queryKey: ["automation", "workflows", workflowId, language],
    enabled: workflowId.length > 0,
    queryFn: async () => {
      const response = await fetch(
        `/api/automation/workflows/${encodeURIComponent(workflowId)}`,
        {
          credentials: "include",
          headers: { "Accept-Language": language },
        },
      );
      const body = await readJson(response);
      if (!response.ok) {
        throw new Error(messageFrom(body, "Failed to fetch workflow"));
      }
      return body as { workflow: WorkflowSummary };
    },
    staleTime: 300000,
  });
};

export interface UseValidateGraphOptions {
  graph: WorkflowGraph;
}

export const useValidateGraph = ({ graph }: UseValidateGraphOptions) => {
  return useQuery<GraphValidationResult, Error>({
    queryKey: ["automation", "validateGraph", JSON.stringify(graph)],
    queryFn: async () => {
      const response = await fetch("/api/automation/validate", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graph }),
      });
      const body = await readJson(response);
      if (response.status === 400 && isGraphValidationResult(body)) {
        return body;
      }
      if (!response.ok) {
        throw new Error(messageFrom(body, "Failed to validate graph"));
      }
      return body as GraphValidationResult;
    },
    staleTime: 60000,
  });
};

export interface UseWorkflowRevisionsOptions {
  workflowId: string;
  language?: "en" | "bm";
}

export const useWorkflowRevisions = ({
  workflowId,
  language = "en",
}: UseWorkflowRevisionsOptions) => {
  return useQuery<{ versions: WorkflowRevisionRow[] }, Error>({
    queryKey: ["automation", "workflows", workflowId, "revisions", language],
    enabled: workflowId.length > 0,
    queryFn: async () => {
      const response = await fetch(
        `/api/automation/workflows/${encodeURIComponent(workflowId)}/revisions`,
        {
          credentials: "include",
          headers: { "Accept-Language": language },
        },
      );
      const body = await readJson(response);
      if (!response.ok) {
        throw new Error(messageFrom(body, "Failed to fetch workflow versions"));
      }
      const page = (body ?? {}) as { versions?: WorkflowRevisionRow[] };
      return { versions: page.versions ?? [] };
    },
    staleTime: 300000,
  });
};
