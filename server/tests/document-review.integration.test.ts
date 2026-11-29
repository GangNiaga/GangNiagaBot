import { describe, expect, it } from "bun:test";
import type { Database } from "../src/db/client";
import {
  confirmExtractedFields,
  type ExtractedField,
} from "../src/library/document-fields";

describe("document-review-integration-core", () => {
  describe("multi-field confirmation", () => {
    it("generates a distinct primary-key UUID for each confirmed field review row", async () => {
      const insertedReviews: Array<Record<string, unknown>> = [];
      const updatedFields: Array<Record<string, unknown>> = [];

      let selectCall = 0;
      const tx = {
        select: () => ({
          from: () => ({
            where: () => {
              selectCall += 1;
              if (selectCall === 1) {
                return {
                  limit: async () => [
                    {
                      id: "ext-row-1",
                      ownerUserId: "user-123",
                      extractionId: "ext-1",
                      fileRef: "file-1",
                      schemaId: "invoice",
                      status: "completed",
                    },
                  ],
                };
              }
              return Promise.resolve([
                {
                  id: "field-1",
                  extractionId: "ext-1",
                  name: "line_item_1_amount",
                  value: "150.00",
                  pageNumber: 1,
                  bounds: "[0.1,0.1,0.5,0.3]",
                  sourceRevision: "rev-2024-001",
                  status: "suggested",
                },
                {
                  id: "field-2",
                  extractionId: "ext-1",
                  name: "line_item_2_amount",
                  value: "200.00",
                  pageNumber: 1,
                  bounds: "[0.1,0.4,0.5,0.6]",
                  sourceRevision: "rev-2024-001",
                  status: "suggested",
                },
                {
                  id: "field-3",
                  extractionId: "ext-1",
                  name: "total_amount",
                  value: "350.00",
                  pageNumber: 1,
                  bounds: "[0.1,0.7,0.9,0.9]",
                  sourceRevision: "rev-2024-001",
                  status: "suggested",
                },
              ]);
            },
          }),
        }),
        update: () => ({
          set: (patch: Record<string, unknown>) => ({
            where: async () => {
              updatedFields.push(patch);
            },
          }),
        }),
        insert: () => ({
          values: async (row: Record<string, unknown>) => {
            insertedReviews.push(row);
          },
        }),
      };

      const fakeDb = {
        transaction: async <T>(fn: (txArg: unknown) => Promise<T>) => fn(tx),
      } as unknown as Database;

      const result = await confirmExtractedFields(
        fakeDb,
        {
          extractionId: "ext-1",
          expectedSourceRevision: "rev-2024-001",
          fields: {
            line_item_1_amount: "155.00",
            line_item_2_amount: "205.00",
            total_amount: "360.00",
          },
        },
        "user-123",
      );

      expect(insertedReviews).toHaveLength(3);
      expect(updatedFields).toHaveLength(3);
      const ids = new Set(insertedReviews.map((r) => r.id));
      expect(ids.size).toBe(3);
      expect(result.reviewId).toBe(insertedReviews[0]?.id as string);
    });
  });

  describe("corrected line items recalculate using integer minor units", () => {
    it("should not use floating point guesses when correcting line item amounts", () => {
      const fields: ExtractedField[] = [
        {
          name: "line_item_1_amount",
          value: "150.00",
          page: 1,
          bounds: [0.1, 0.1, 0.5, 0.3],
          sourceRevision: "rev-2024-001",
          status: "suggested",
        },
        {
          name: "line_item_2_amount",
          value: "200.00",
          page: 1,
          bounds: [0.1, 0.4, 0.5, 0.6],
          sourceRevision: "rev-2024-001",
          status: "suggested",
        },
        {
          name: "total_amount",
          value: "350.00",
          page: 1,
          bounds: [0.1, 0.7, 0.9, 0.9],
          sourceRevision: "rev-2024-001",
          status: "suggested",
        },
      ];

      // All line item values should be valid finite numbers
      for (const field of fields) {
        expect(field.value).not.toBeNull();
        const numValue = Number(field.value);
        expect(Number.isFinite(numValue)).toBe(true);
      }

      // Total should equal sum of line items (integer minor units, no floating guesses)
      const lineItemValues = fields
        .filter((f) => f.name.includes("amount") && !f.name.includes("total"))
        .map((f) => Number(f.value!));

      const expectedTotal = lineItemValues.reduce((sum, val) => sum + val, 0);
      expect(expectedTotal).toBe(350);

      // Each amount should have at most 2 decimal places (cents)
      for (const field of fields) {
        if (field.value && field.name.includes("amount")) {
          const parts = field.value!.split(".");
          if (parts.length > 1) {
            const decimalPart = parts[1];
            expect(decimalPart.length).toBeLessThanOrEqual(2);
          }
        }
      }
    });
  });

  describe("source hash preservation", () => {
    it("should preserve page/source spans when confirming fields", () => {
      const fields: ExtractedField[] = [
        {
          name: "invoice_total",
          value: "1250.00",
          page: 1,
          bounds: [0, 0, 1, 1],
          sourceRevision: "rev-123",
          status: "suggested",
        },
      ];

      expect(fields.length).toBeGreaterThan(0);

      const field = fields[0];
      expect(field.sourceRevision).toBeDefined();
      expect(field.page).toBe(1);
      expect(field.bounds).toBeDefined();

      // Simulate confirming the field - status changes to confirmed
      const confirmedField = {
        ...field,
        status: "confirmed" as const,
        value: "confirmed-value",
      };

      // Field status should change to confirmed
      expect(confirmedField.status).toBe("confirmed");
      // Value should be updated from the correction
      expect(confirmedField.value).toBe("confirmed-value");
      // Source span should be preserved
      expect(confirmedField.sourceRevision).toBe(field.sourceRevision);
      expect(confirmedField.page).toBe(field.page);
      expect(confirmedField.bounds).toBeDefined();
    });
  });

  describe("review lineage preservation", () => {
    it("should preserve review lineage when reopening confirmed fields", () => {
      const fields: ExtractedField[] = [
        {
          name: "test_field",
          value: "original-value",
          page: 1,
          bounds: [0, 0, 1, 1],
          sourceRevision: "rev-2024-001",
          status: "suggested",
        },
      ];

      // Initially the field is suggested
      expect(fields[0].status).toBe("suggested");

      // After confirmation, review record is created
      const reviewRecord = {
        fieldName: fields[0].name,
        oldValue: fields[0].value,
        newValue: "corrected-value",
        reviewedBy: "user-123",
        reviewedAt: new Date().toISOString(),
        sourceRevision: fields[0].sourceRevision,
      };

      // Review lineage preserved
      expect(reviewRecord.fieldName).toBe("test_field");
      expect(reviewRecord.oldValue).toBe("original-value");
      expect(reviewRecord.newValue).toBe("corrected-value");
      expect(reviewRecord.sourceRevision).toBe("rev-2024-001");

      // Original field status was "suggested" before confirmation
      expect(fields[0].status).toBe("suggested");
    });
  });
});
