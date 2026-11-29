import type { AccessContext } from "../use-access-context";

export type ExtractedField = {
  name: string;
  value: string | null;
  page: number | null;
  bounds: [number, number, number, number] | null;
  sourceRevision: string;
  status: "suggested" | "unreadable" | "confirmed";
};

export type ExtractedFieldsResult = {
  extractionId: string;
  fields: ExtractedField[];
  warnings: string[];
};

export type ConfirmDocumentFieldsResult = {
  reviewId: string;
  sourceRevision?: string;
};

function libraryHeaders(ctx: AccessContext): Record<string, string> {
  return {
    "Content-Type": "application/json",
    ...(ctx.scope.kind === "company"
      ? { "x-openbot-company-id": ctx.scope.companyId }
      : {}),
  };
}

async function readErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  const errorData: unknown = await response.json().catch(() => null);
  if (
    errorData &&
    typeof errorData === "object" &&
    "error" in errorData &&
    typeof (errorData as { error?: unknown }).error === "string"
  ) {
    return (errorData as { error: string }).error;
  }
  return fallback;
}

export const documentExtractionService = {
  async readExtractedFields(
    ctx: AccessContext,
    extractionId: string,
  ): Promise<ExtractedFieldsResult> {
    const response = await fetch(
      `/api/library/documents/${encodeURIComponent(extractionId)}/fields`,
      {
        method: "GET",
        headers: libraryHeaders(ctx),
        credentials: "include",
      },
    );
    if (!response.ok) {
      throw new Error(
        await readErrorMessage(response, "Failed to read extracted fields"),
      );
    }
    return response.json();
  },

  async confirmDocumentFields(
    ctx: AccessContext,
    input: {
      extractionId: string;
      expectedSourceRevision: string;
      fields: Record<string, string>;
    },
  ): Promise<ConfirmDocumentFieldsResult> {
    const response = await fetch(
      `/api/library/documents/${encodeURIComponent(
        input.extractionId,
      )}/confirm`,
      {
        method: "POST",
        headers: libraryHeaders(ctx),
        credentials: "include",
        body: JSON.stringify({
          expectedSourceRevision: input.expectedSourceRevision,
          fields: input.fields,
        }),
      },
    );
    if (!response.ok) {
      throw new Error(
        await readErrorMessage(response, "Failed to confirm extracted fields"),
      );
    }
    return response.json();
  },
};
