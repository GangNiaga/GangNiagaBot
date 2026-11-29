export interface ExtractedField {
  name: string;
  value: string | null;
  page: number | null;
  bounds: [number, number, number, number] | null;
  sourceRevision: string;
  status: "suggested" | "unreadable" | "confirmed";
}

export interface ExtractedFieldsResult {
  extractionId: string;
  fields: ExtractedField[];
  warnings: string[];
}

export interface ConfirmDocumentFieldsParams {
  extractionId: string;
  expectedSourceRevision: string;
  fields: Record<string, string>;
}

export interface ConfirmDocumentFieldsResult {
  reviewId: string;
  sourceRevision?: string;
}
