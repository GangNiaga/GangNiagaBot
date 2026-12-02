import type { WorkflowGraph } from "@openbot/shared/workflows";
import { useMutation, useQueryClient } from "@tanstack/react-query";

export interface SaveWorkflowRevisionInput {
  workflowId: string;
  expectedRevision: number;
  graph: WorkflowGraph;
}

export interface SaveWorkflowRevisionResponse {
  versionId: string;
  revision: number;
}

export interface RestoreWorkflowVersionInput {
  workflowId: string;
  version: number;
}

export interface RestoreWorkflowVersionResponse {
  graph: WorkflowGraph;
  versionId: string;
  revision: number;
}

export interface DeleteWorkflowVersionInput {
  workflowId: string;
  version: number;
}

export interface DeleteWorkflowVersionResponse {
  success: boolean;
}

export interface CreateWorkflowInput {
  name: string;
  description?: string;
}

export interface CreateWorkflowResponse {
  id: string;
  name: string;
  description?: string | null;
}

export interface ValidateGraphInput {
  graph: WorkflowGraph;
}

export interface ValidateGraphResponse {
  ok: boolean;
  errors: Array<{ nodeId?: string; code: string }>;
}

async function readError(
  response: Response,
  fallback: string,
): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (body && typeof body === "object" && "error" in body) {
    return String((body as { error: unknown }).error);
  }
  return fallback;
}

export const useSaveWorkflowRevision = () => {
  const queryClient = useQueryClient();
  return useMutation<
    SaveWorkflowRevisionResponse,
    Error,
    SaveWorkflowRevisionInput
  >({
    mutationKey: ["saveWorkflowRevision"],
    mutationFn: async ({ workflowId, expectedRevision, graph }) => {
      const response = await fetch(
        `/api/automation/workflows/${encodeURIComponent(workflowId)}/revisions`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ workflowId, expectedRevision, graph }),
        },
      );
      if (!response.ok) {
        throw new Error(
          await readError(response, "Failed to save workflow revision"),
        );
      }
      return (await response.json()) as SaveWorkflowRevisionResponse;
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: ["automation", "workflows"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["automation", "workflows", variables.workflowId],
      });
      void queryClient.invalidateQueries({
        queryKey: [
          "automation",
          "workflows",
          variables.workflowId,
          "revisions",
        ],
      });
    },
  });
};

export const useRestoreWorkflowVersion = () => {
  const queryClient = useQueryClient();
  return useMutation<
    RestoreWorkflowVersionResponse,
    Error,
    RestoreWorkflowVersionInput
  >({
    mutationKey: ["restoreWorkflowVersion"],
    mutationFn: async ({ workflowId, version }) => {
      const response = await fetch(
        `/api/automation/workflows/${encodeURIComponent(workflowId)}/revisions/${version}/restore`,
        {
          method: "POST",
          credentials: "include",
        },
      );
      if (!response.ok) {
        throw new Error(
          await readError(response, "Failed to restore workflow version"),
        );
      }
      return (await response.json()) as RestoreWorkflowVersionResponse;
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: ["automation", "workflows"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["automation", "workflows", variables.workflowId],
      });
      void queryClient.invalidateQueries({
        queryKey: [
          "automation",
          "workflows",
          variables.workflowId,
          "revisions",
        ],
      });
    },
  });
};

export const useDeleteWorkflowVersion = () => {
  const queryClient = useQueryClient();
  return useMutation<
    DeleteWorkflowVersionResponse,
    Error,
    DeleteWorkflowVersionInput
  >({
    mutationKey: ["deleteWorkflowVersion"],
    mutationFn: async ({ workflowId, version }) => {
      const response = await fetch(
        `/api/automation/workflows/${encodeURIComponent(workflowId)}/revisions/${version}/delete`,
        {
          method: "POST",
          credentials: "include",
        },
      );
      if (!response.ok) {
        throw new Error(
          await readError(response, "Failed to delete workflow version"),
        );
      }
      return (await response.json()) as DeleteWorkflowVersionResponse;
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({
        queryKey: ["automation", "workflows"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["automation", "workflows", variables.workflowId],
      });
      void queryClient.invalidateQueries({
        queryKey: [
          "automation",
          "workflows",
          variables.workflowId,
          "revisions",
        ],
      });
    },
  });
};

export const useCreateWorkflow = () => {
  const queryClient = useQueryClient();
  return useMutation<CreateWorkflowResponse, Error, CreateWorkflowInput>({
    mutationKey: ["createWorkflow"],
    mutationFn: async ({ name, description }) => {
      const response = await fetch("/api/automation/workflows", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description }),
      });
      if (!response.ok) {
        throw new Error(await readError(response, "Failed to create workflow"));
      }
      return (await response.json()) as CreateWorkflowResponse;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["automation", "workflows"],
      });
    },
  });
};

export const useValidateGraphMutation = () => {
  const queryClient = useQueryClient();
  return useMutation<ValidateGraphResponse, Error, ValidateGraphInput>({
    mutationKey: ["validateGraph"],
    mutationFn: async ({ graph }) => {
      const response = await fetch("/api/automation/validate", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graph }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (
        response.status === 400 &&
        body &&
        typeof body === "object" &&
        "ok" in body &&
        typeof (body as { ok: unknown }).ok === "boolean" &&
        "errors" in body &&
        Array.isArray((body as { errors: unknown }).errors)
      ) {
        return body as ValidateGraphResponse;
      }
      if (!response.ok) {
        const message =
          body && typeof body === "object" && "error" in body
            ? String((body as { error: unknown }).error)
            : "Failed to validate graph";
        throw new Error(message);
      }
      return body as ValidateGraphResponse;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["automation", "workflows"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["automation", "validateGraph"],
      });
    },
  });
};
