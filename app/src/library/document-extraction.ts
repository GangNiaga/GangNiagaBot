import { client } from "@/lib/client";
import type {
  ConfirmDocumentFieldsParams,
  ConfirmDocumentFieldsResult,
  ExtractedFieldsResult,
} from "./document-fields";

export const documentExtractionService = {
  async readExtractedFields(
    extractionId: string,
    signal?: AbortSignal,
  ): Promise<ExtractedFieldsResult> {
    const response = await client(
      `/api/library/documents/${encodeURIComponent(extractionId)}/fields`,
      { ...(signal ? { signal } : {}) },
    );
    if (!response.ok) {
      throw new Error("Couldn't load the extracted fields.");
    }
    return (await response.json()) as ExtractedFieldsResult;
  },

  async confirmDocumentFields(
    params: ConfirmDocumentFieldsParams,
  ): Promise<ConfirmDocumentFieldsResult> {
    const response = await client(
      `/api/library/documents/${encodeURIComponent(params.extractionId)}/confirm`,
      {
        method: "POST",
        body: {
          expectedSourceRevision: params.expectedSourceRevision,
          fields: params.fields,
        },
        fallback: "Couldn't confirm extracted document fields.",
      },
    );
    return (await response.json()) as ConfirmDocumentFieldsResult;
  },
};
