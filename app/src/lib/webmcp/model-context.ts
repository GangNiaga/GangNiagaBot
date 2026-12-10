import { useEffect, useRef } from "react";

/**
 * Browser WebMCP annotations (W3C / Chrome 149–162 Origin Trial).
 *
 * Annotations are strictly opt-in: omit flags whose value would be `false`.
 */
export type WebMcpToolAnnotations = {
  readOnlyHint?: true;
  consequentialHint?: true;
  untrustedContentHint?: true;
  debugging?: true;
};

export type WebMcpToolClient = {
  signal?: AbortSignal;
  requestUserInteraction?: <T>(callback: () => Promise<T> | T) => Promise<T>;
};

export type WebMcpToolDefinition = {
  name: string;
  description: string;
  inputSchema?: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  annotations?: WebMcpToolAnnotations;
  execute: (
    args: Record<string, unknown>,
    client?: WebMcpToolClient,
  ) => unknown | Promise<unknown>;
};

export type BrowserModelContext = {
  registerTool: (
    tool: WebMcpToolDefinition,
    options?: { signal?: AbortSignal },
  ) => unknown;
  unregisterTool?: (name: string) => unknown;
  getTools?: () => unknown;
};

/**
 * Resolve the browser's native WebMCP host.
 *
 * Chrome 149–162 exposes `document.modelContext`; earlier Canary builds exposed
 * `navigator.modelContext`. Returns `null` on unsupported browsers or SSR.
 */
export function resolveBrowserModelContext(): BrowserModelContext | null {
  if (typeof document !== "undefined") {
    const docContext = (
      document as Document & { modelContext?: BrowserModelContext }
    ).modelContext;
    if (docContext && typeof docContext.registerTool === "function") {
      return docContext;
    }
  }
  if (typeof navigator !== "undefined") {
    const navContext = (
      navigator as Navigator & { modelContext?: BrowserModelContext }
    ).modelContext;
    if (navContext && typeof navContext.registerTool === "function") {
      return navContext;
    }
  }
  return null;
}

function normalizeArgs(input: unknown): Record<string, unknown> {
  if (input && typeof input === "object" && !Array.isArray(input)) {
    return input as Record<string, unknown>;
  }
  return {};
}

export type UseWebMcpToolOptions = {
  name: string;
  description: string;
  inputSchema?: Record<string, unknown>;
  outputSchema?: Record<string, unknown>;
  annotations?: WebMcpToolAnnotations;
  enabled?: boolean;
  execute: (
    args: Record<string, unknown>,
    client?: WebMcpToolClient,
  ) => unknown | Promise<unknown>;
};

/**
 * Registers an imperative WebMCP tool for the lifetime of a mounted React component.
 *
 * Keeps `execute` in a ref so render-fresh closures never churn browser tool discovery,
 * uses an `AbortController` signal for clean teardown, and catches errors into `{ error }`
 * so browsers do not surface unhandled `DOMException: OperationError` rejections.
 */
export function useWebMcpTool(options: UseWebMcpToolOptions): void {
  const {
    name,
    description,
    inputSchema,
    outputSchema,
    annotations,
    enabled = true,
    execute,
  } = options;

  const executeRef = useRef(execute);
  executeRef.current = execute;

  const inputSchemaKey = inputSchema ? JSON.stringify(inputSchema) : "";
  const outputSchemaKey = outputSchema ? JSON.stringify(outputSchema) : "";
  const annotationsKey = annotations ? JSON.stringify(annotations) : "";

  useEffect(() => {
    if (!enabled) return;
    const modelContext = resolveBrowserModelContext();
    if (!modelContext) return;

    const controller = new AbortController();
    const parsedInputSchema = inputSchemaKey
      ? (JSON.parse(inputSchemaKey) as Record<string, unknown>)
      : undefined;
    const parsedOutputSchema = outputSchemaKey
      ? (JSON.parse(outputSchemaKey) as Record<string, unknown>)
      : undefined;
    const parsedAnnotations = annotationsKey
      ? (JSON.parse(annotationsKey) as WebMcpToolAnnotations)
      : undefined;

    const definition: WebMcpToolDefinition = {
      name,
      description,
      ...(parsedInputSchema ? { inputSchema: parsedInputSchema } : {}),
      ...(parsedOutputSchema ? { outputSchema: parsedOutputSchema } : {}),
      ...(parsedAnnotations ? { annotations: parsedAnnotations } : {}),
      execute: async (rawArgs, client) => {
        if (controller.signal.aborted || client?.signal?.aborted) {
          return { error: "Tool execution was cancelled." };
        }
        try {
          return await executeRef.current(normalizeArgs(rawArgs), client);
        } catch (caught) {
          const message =
            caught instanceof Error && caught.message.trim()
              ? caught.message.trim().slice(0, 200)
              : "Tool execution failed.";
          return { error: message };
        }
      },
    };

    try {
      const registration = modelContext.registerTool(definition, {
        signal: controller.signal,
      });
      if (
        registration &&
        typeof (registration as Promise<unknown>).catch === "function"
      ) {
        void (registration as Promise<unknown>).catch(() => {
          // Permissions Policy or duplicate registration refusal is non-fatal for the app.
        });
      }
    } catch {
      // Non-fatal: unsupported origin or Permissions Policy refusal must never break UI.
    }

    return () => {
      controller.abort();
      try {
        modelContext.unregisterTool?.(name);
      } catch {
        // Already removed via AbortSignal.
      }
    };
  }, [
    annotationsKey,
    description,
    enabled,
    inputSchemaKey,
    name,
    outputSchemaKey,
  ]);
}
