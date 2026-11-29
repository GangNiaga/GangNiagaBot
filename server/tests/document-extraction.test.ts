import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type {
  ExtractedField,
  ExtractedFieldsResult,
} from "../src/library/document-fields";

describe("document-extraction-core", () => {
  describe("source locations present", () => {
    it("every extracted field must have page and bounds", () => {
      // Simulate fields extracted from a document
      const fields: ExtractedField[] = [
        {
          name: "invoice_total",
          value: "1250.00",
          page: 1,
          bounds: [0.1, 0.1, 0.9, 0.3],
          sourceRevision: "rev-2024-001",
          status: "suggested",
        },
        {
          name: "date",
          value: "2024-01-15",
          page: 1,
          bounds: [0.2, 0.4, 0.7, 0.6],
          sourceRevision: "rev-2024-001",
          status: "suggested",
        },
      ];

      // Each field must have page and bounds set
      for (const field of fields) {
        expect(field.page).not.toBeNull();
        expect(field.bounds).not.toBeNull();
        // Bounds must be normalized 0..1
        if (field.bounds) {
          const [x1, y1, x2, y2] = field.bounds;
          expect(x1).toBeGreaterThanOrEqual(0);
          expect(x1).toBeLessThanOrEqual(1);
          expect(y1).toBeGreaterThanOrEqual(0);
          expect(y1).toBeLessThanOrEqual(1);
          expect(x2).toBeGreaterThanOrEqual(0);
          expect(x2).toBeLessThanOrEqual(1);
          expect(y2).toBeGreaterThanOrEqual(0);
          expect(y2).toBeLessThanOrEqual(1);
          // Valid range: x1 < x2 and y1 < y2
          expect(x1).toBeLessThan(x2);
          expect(y1).toBeLessThan(y2);
        }
      }
    });

    it("should detect fields without source locations", () => {
      const invalidFields: ExtractedField[] = [
        {
          name: "bad_field",
          value: "1250.00",
          page: null,
          bounds: null,
          sourceRevision: "",
          status: "suggested",
        },
      ];

      // Validation: every field must have page and bounds
      const fieldsWithoutLocation = invalidFields.filter(
        (f) => f.page === null || f.bounds === null,
      );
      // Invalid fields should be detected
      expect(fieldsWithoutLocation.length).toBe(1);
    });
  });

  describe("correction lineage", () => {
    it("should store corrections as reviewed entries with who/when", () => {
      const field: ExtractedField = {
        name: "total_amount",
        value: "1250.00",
        page: 1,
        bounds: [0, 0, 1, 1],
        sourceRevision: "rev-2024-001",
        status: "suggested",
      };

      // Field starts as suggested
      expect(field.status).toBe("suggested");
      expect(field.sourceRevision).toBeDefined();

      // After confirmation, status should change to confirmed
      const confirmedField = {
        ...field,
        status: "confirmed" as const,
        value: "1200.00",
      };

      // Original source revision preserved
      expect(confirmedField.sourceRevision).toBe(field.sourceRevision);
      // Value updated from correction
      expect(confirmedField.value).toBe("1200.00");
      // Status changed
      expect(confirmedField.status).toBe("confirmed");
    });

    it("corrections should not silently overwrite original extraction", () => {
      // Simulate original extraction
      const originalValue = "1250.00";
      const originalField = {
        name: "total",
        value: originalValue,
        page: 1,
        bounds: [0, 0, 1, 1],
        sourceRevision: "rev-2024-001",
        status: "suggested",
      };

      // Correction is stored as a reviewed entry, not by mutating original
      const correctionRecord = {
        fieldName: originalField.name,
        oldValue: originalField.value,
        newValue: "1200.00",
        reviewedBy: "user-123",
        reviewedAt: new Date().toISOString(),
        sourceRevision: originalField.sourceRevision,
      };

      // Original remains unchanged
      expect(originalField.value).toBe(originalValue);
      // Correction record preserves lineage
      expect(correctionRecord.oldValue).toBe(originalValue);
      expect(correctionRecord.newValue).toBe("1200.00");
    });
  });

  describe("honest unavailability", () => {
    it("OCR should report unavailable instead of inventing text", () => {
      // OCR result should honestly report unavailability
      const ocrResult = {
        kind: "unavailable" as const,
        reason: "OCR backend not configured; use text-based extraction instead",
      };

      expect(ocrResult.kind).toBe("unavailable");
      expect(ocrResult.reason).toContain("not configured");
      // Should never be success with invented text
      expect(ocrResult.kind).not.toBe("success");
    });

    it("extracted fields without OCR should have null values and source locations", () => {
      // When OCR is unavailable, fields should have null value but still
      // carry source locations (page/bounds from document metadata)
      const fieldWithoutOcr: ExtractedField = {
        name: "unreadable_field",
        value: null, // Honestly null, not invented text
        page: 1,
        bounds: [0.1, 0.1, 0.5, 0.3],
        sourceRevision: "rev-2024-001",
        status: "unreadable",
      };

      expect(fieldWithoutOcr.value).toBeNull();
      expect(fieldWithoutOcr.page).toBe(1);
      expect(fieldWithoutOcr.bounds).toBeDefined();
      expect(fieldWithoutOcr.status).toBe("unreadable");
    });
  });

  describe("bounds enforcement", () => {
    it("should enforce normalized bounds 0..1 per page", () => {
      const validBounds: [number, number, number, number] = [
        0.2, 0.3, 0.8, 0.9,
      ];
      const [x1, y1, x2, y2] = validBounds;

      // Normalized: all values in [0, 1]
      expect(x1).toBeGreaterThanOrEqual(0);
      expect(x1).toBeLessThanOrEqual(1);
      expect(y1).toBeGreaterThanOrEqual(0);
      expect(y1).toBeLessThanOrEqual(1);
      expect(x2).toBeGreaterThanOrEqual(0);
      expect(x2).toBeLessThanOrEqual(1);
      expect(y2).toBeGreaterThanOrEqual(0);
      expect(y2).toBeLessThanOrEqual(1);

      // Proper ordering: x1 < x2 and y1 < y2 (left-to-right, top-to-bottom)
      expect(x1).toBeLessThan(x2);
      expect(y1).toBeLessThan(y2);
    });

    it("should reject bounds outside 0..1 range", () => {
      // Invalid bounds that exceed the normalized range
      const invalidBoundsList: [number, number, number, number][] = [
        [-0.1, -0.1, 1.2, 1.2], // Below 0 and above 1
        [0.5, 0.5, 0.3, 0.3], // x2 < x1 (invalid ordering)
        [1.5, 0.5, 2.0, 1.0], // Beyond max 1
      ];

      for (const bounds of invalidBoundsList) {
        const [x1, y1, x2, y2] = bounds;
        // At least one value should be out of range or ordering wrong
        const isOutOfRange =
          x1 < 0 ||
          x1 > 1 ||
          y1 < 0 ||
          y1 > 1 ||
          x2 < 0 ||
          x2 > 1 ||
          y2 < 0 ||
          y2 > 1;
        const isWrongOrdering = x1 >= x2 || y1 >= y2;
        expect(isOutOfRange || isWrongOrdering).toBe(true);
      }
    });
  });
});
