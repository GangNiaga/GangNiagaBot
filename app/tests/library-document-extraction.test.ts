import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import type { AccessContext } from "@/lib/use-access-context";
import { documentExtractionService } from "@/lib/library/document-extraction";
import type { ExtractedField } from "@/lib/library/document-extraction";

const personalContext: AccessContext = {
  actor: { id: "user-1", email: "u1@example.com", role: "user" },
  actorId: "user-1",
  scope: { kind: "personal", ownerUserId: "user-1" },
  requestId: "req-1",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function mockFetchOnce(
  fetchSpy: ReturnType<typeof spyOn>,
  response: Response,
): void {
  fetchSpy.mockImplementationOnce((async (
    _input: RequestInfo | URL,
    _init?: RequestInit,
  ) => Promise.resolve(response)) as unknown as typeof fetch);
}

describe("documentExtractionService", () => {
  const fetchSpy = spyOn(globalThis, "fetch");

  beforeAll(() => {
    fetchSpy.mockClear();
  });

  afterAll(() => {
    fetchSpy.mockRestore();
  });

  test("readExtractedFields returns fields and warnings on success", async () => {
    mockFetchOnce(
      fetchSpy,
      jsonResponse({
        extractionId: "ext-1",
        fields: [
          {
            name: "invoice_total",
            value: "1250.00",
            page: 1,
            bounds: [0.1, 0.1, 0.9, 0.3],
            sourceRevision: "rev-1",
            status: "suggested",
          },
        ],
        warnings: [],
      }),
    );

    const result = await documentExtractionService.readExtractedFields(
      personalContext,
      "ext-1",
    );

    expect(result.extractionId).toBe("ext-1");
    expect(result.fields).toHaveLength(1);
    expect(result.fields[0].name).toBe("invoice_total");
    expect(result.warnings).toEqual([]);

    const calls = fetchSpy.mock.calls as [input: unknown, init?: RequestInit][];
    const call = calls[calls.length - 1];
    expect(String(call[0])).toBe("/api/library/documents/ext-1/fields");
    expect(call[1]?.method).toBe("GET");
    expect(call[1]?.credentials).toBe("include");
  });

  test("readExtractedFields returns 404 when extraction not found", async () => {
    mockFetchOnce(
      fetchSpy,
      jsonResponse(
        { error: 'No extraction "ext-missing" is available to you.' },
        404,
      ),
    );

    await expect(
      documentExtractionService.readExtractedFields(
        personalContext,
        "ext-missing",
      ),
    ).rejects.toThrow(/No extraction/);
  });

  test("confirmDocumentFields returns reviewId and sourceRevision on success", async () => {
    mockFetchOnce(
      fetchSpy,
      jsonResponse({ reviewId: "rev-abc", sourceRevision: "rev-2" }),
    );

    const result = await documentExtractionService.confirmDocumentFields(
      personalContext,
      {
        extractionId: "ext-1",
        expectedSourceRevision: "rev-1",
        fields: { invoice_total: "1200.00" },
      },
    );

    expect(result.reviewId).toBe("rev-abc");
    expect(result.sourceRevision).toBe("rev-2");

    const calls = fetchSpy.mock.calls as [input: unknown, init?: RequestInit][];
    const call = calls[calls.length - 1];
    expect(String(call[0])).toBe("/api/library/documents/ext-1/confirm");
    expect(call[1]?.method).toBe("POST");
    expect(call[1]?.credentials).toBe("include");
    const body = JSON.parse(String(call[1]?.body));
    expect(body.expectedSourceRevision).toBe("rev-1");
    expect(body.fields).toEqual({ invoice_total: "1200.00" });
  });

  test("confirmDocumentFields returns 409 on revision conflict", async () => {
    mockFetchOnce(
      fetchSpy,
      jsonResponse(
        {
          error:
            "This extraction has moved on since it was loaded: expected revision rev-1, but it is now at rev-2.",
        },
        409,
      ),
    );

    await expect(
      documentExtractionService.confirmDocumentFields(personalContext, {
        extractionId: "ext-1",
        expectedSourceRevision: "rev-1",
        fields: { invoice_total: "1200.00" },
      }),
    ).rejects.toThrow(/moved on/);
  });

  test("includes company header for company scope", async () => {
    mockFetchOnce(
      fetchSpy,
      jsonResponse({ extractionId: "ext-1", fields: [], warnings: [] }),
    );

    const companyContext: AccessContext = {
      ...personalContext,
      scope: { kind: "company", companyId: "comp_1" },
    };

    await documentExtractionService.readExtractedFields(
      companyContext,
      "ext-1",
    );

    const calls = fetchSpy.mock.calls as [input: unknown, init?: RequestInit][];
    const call = calls[calls.length - 1];
    const headers = new Headers(call[1]?.headers as Record<string, string>);
    expect(headers.get("x-openbot-company-id")).toBe("comp_1");
  });

  test("ExtractedField type has required shape", () => {
    const field: ExtractedField = {
      name: "test",
      value: null,
      page: null,
      bounds: null,
      sourceRevision: "rev-1",
      status: "unreadable",
    };
    expect(field.status).toBe("unreadable");
    expect(field.value).toBeNull();
  });
});
