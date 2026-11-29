import { and, eq } from "drizzle-orm";
import type { Database } from "../db/client";
import {
  documentExtractions,
  documentReviews,
  extractedFields,
} from "../db/schema/document-extraction";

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
}

export class ExtractionNotFoundError extends Error {
  constructor(extractionId: string) {
    super(`No extraction "${extractionId}" is available to you.`);
    this.name = "ExtractionNotFoundError";
  }
}

export class ExtractionRevisionConflictError extends Error {
  constructor(expected: string, actual: string) {
    super(
      `This extraction has moved on since it was loaded: expected revision ${expected}, but it is now at ${actual}.`,
    );
    this.name = "ExtractionRevisionConflictError";
  }
}

function parseBounds(
  value: string | null,
): [number, number, number, number] | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    if (
      Array.isArray(parsed) &&
      parsed.length === 4 &&
      parsed.every((entry) => typeof entry === "number")
    ) {
      return parsed as [number, number, number, number];
    }
  } catch {
    return null;
  }
  return null;
}

async function ownedExtraction(
  database: Database,
  extractionId: string,
  ownerUserId: string,
) {
  const [row] = await database
    .select()
    .from(documentExtractions)
    .where(
      and(
        eq(documentExtractions.extractionId, extractionId),
        eq(documentExtractions.ownerUserId, ownerUserId),
      ),
    )
    .limit(1);
  if (!row) throw new ExtractionNotFoundError(extractionId);
  return row;
}

export async function readExtractedFields(
  database: Database,
  extractionId: string,
  ownerUserId: string,
): Promise<ExtractedFieldsResult> {
  await ownedExtraction(database, extractionId, ownerUserId);
  const rows = await database
    .select()
    .from(extractedFields)
    .where(eq(extractedFields.extractionId, extractionId));

  const warnings: string[] = [];
  const fields: ExtractedField[] = rows.map((row) => {
    if (row.status === "unreadable") {
      warnings.push(`The field "${row.name}" could not be read from the file.`);
    }
    return {
      name: row.name,
      value: row.value,
      page: row.pageNumber,
      bounds: parseBounds(row.bounds),
      sourceRevision: row.sourceRevision,
      status: row.status as ExtractedField["status"],
    };
  });

  return { extractionId, fields, warnings };
}

export async function confirmExtractedFields(
  database: Database,
  input: ConfirmDocumentFieldsParams,
  ownerUserId: string,
): Promise<ConfirmDocumentFieldsResult> {
  return database.transaction(async (tx) => {
    const [extraction] = await tx
      .select()
      .from(documentExtractions)
      .where(
        and(
          eq(documentExtractions.extractionId, input.extractionId),
          eq(documentExtractions.ownerUserId, ownerUserId),
        ),
      )
      .limit(1);
    if (!extraction) throw new ExtractionNotFoundError(input.extractionId);

    const rows = await tx
      .select()
      .from(extractedFields)
      .where(eq(extractedFields.extractionId, input.extractionId));

    const currentRevision = rows[0]?.sourceRevision;
    if (currentRevision !== input.expectedSourceRevision) {
      throw new ExtractionRevisionConflictError(
        input.expectedSourceRevision,
        currentRevision ?? "unknown",
      );
    }

    let primaryReviewId: string | null = null;
    for (const [fieldName, newValue] of Object.entries(input.fields)) {
      const row = rows.find((candidate) => candidate.name === fieldName);
      if (!row) continue;
      const rowReviewId = crypto.randomUUID();
      if (primaryReviewId === null) {
        primaryReviewId = rowReviewId;
      }
      await tx
        .update(extractedFields)
        .set({
          value: newValue,
          status: "confirmed",
          updatedAt: new Date(),
        })
        .where(eq(extractedFields.id, row.id));
      await tx.insert(documentReviews).values({
        id: rowReviewId,
        extractionId: input.extractionId,
        fieldName,
        oldValue: row.value,
        newValue,
        reviewedBy: ownerUserId,
        sourceRevision: row.sourceRevision,
      });
    }

    return { reviewId: primaryReviewId ?? crypto.randomUUID() };
  });
}
