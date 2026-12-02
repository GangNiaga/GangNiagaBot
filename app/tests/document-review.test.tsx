import { afterAll, beforeAll, expect, spyOn, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AccessContext } from "@/lib/use-access-context";
import { ExtractionReviewPage } from "@/components/library/extraction-review";

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const personalContext: AccessContext = {
  actor: { id: "user-1", email: "u1@example.com", role: "user" },
  actorId: "user-1",
  scope: { kind: "personal", ownerUserId: "user-1" },
  requestId: "req-1",
};

const suggestedFields = {
  fields: [
    {
      name: "invoice_total",
      value: "1250.00",
      page: 1,
      bounds: [0, 0, 1, 1],
      sourceRevision: "rev-123",
      status: "suggested",
    },
    {
      name: "unreadable_field",
      value: null,
      page: null,
      bounds: null,
      sourceRevision: "rev-123",
      status: "unreadable",
    },
  ],
  warnings: ["OCR unavailable: page 2 was not read"],
};

test("the review shows what the server extracted, including unreadable fields", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    calls.push({ url: String(input), init });
    return jsonResponse(suggestedFields);
  }) as unknown as typeof fetch);

  const view = render(
    <ExtractionReviewPage
      extractionId="ext-1"
      accessContext={personalContext}
    />,
  );

  await waitFor(() => expect(view.getByText("invoice_total")).toBeTruthy());
  expect(view.getByText("1250.00")).toBeTruthy();
  expect(view.getByText("—")).toBeTruthy();
  expect(view.getByText("OCR unavailable: page 2 was not read")).toBeTruthy();
  expect(view.getByText(/Bounds:/)).toBeTruthy();
  expect(calls[0].url).toContain("/api/library/documents/ext-1/fields");

  fetchSpy.mockRestore();
  cleanup();
});

test("a correction is confirmed against the source revision it was read from", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    calls.push({ url: String(input), init });
    if (String(input).endsWith("/confirm")) {
      return jsonResponse({ reviewId: "review-9", sourceRevision: "rev-124" });
    }
    return jsonResponse(suggestedFields);
  }) as unknown as typeof fetch);

  const view = render(
    <ExtractionReviewPage
      extractionId="ext-1"
      accessContext={personalContext}
    />,
  );
  const person = userEvent.setup({ document: window.document });

  await waitFor(() => expect(view.getByText("invoice_total")).toBeTruthy());

  const correctButtons = view.getAllByRole("button", {
    name: "Correct & Confirm",
  });
  await person.click(correctButtons[0]);
  const input = await view.findByLabelText("Corrected value for invoice_total");
  await person.clear(input);
  await person.type(input, "1300.00");
  await person.click(view.getByRole("button", { name: "Confirm" }));

  await waitFor(() =>
    expect(view.getByText(/confirmed with review review-9/)).toBeTruthy(),
  );

  const confirmCall = calls.find((call) => call.url.endsWith("/confirm"));
  expect(confirmCall?.init?.method).toBe("POST");
  expect(String(confirmCall?.init?.body)).toContain("rev-123");
  expect(String(confirmCall?.init?.body)).toContain("1300.00");

  fetchSpy.mockRestore();
  cleanup();
});

test("a failed load is reported instead of showing an empty review", async () => {
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async () =>
    jsonResponse(
      { error: "Extraction not found" },
      404,
    )) as unknown as typeof fetch);

  const view = render(
    <ExtractionReviewPage
      extractionId="missing"
      accessContext={personalContext}
    />,
  );

  await waitFor(() =>
    expect(view.getByText("Extraction not found")).toBeTruthy(),
  );
  expect(view.queryByText("invoice_total")).toBeNull();

  fetchSpy.mockRestore();
  cleanup();
});

test("carries forward updated sourceRevision after confirmation without a phantom trigger", async () => {
  const confirmBodies: string[] = [];
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    if (String(input).endsWith("/confirm")) {
      confirmBodies.push(String(init?.body ?? ""));
      return jsonResponse({ reviewId: "review-10", sourceRevision: "rev-124" });
    }
    return jsonResponse(suggestedFields);
  }) as unknown as typeof fetch);

  const view = render(
    <ExtractionReviewPage
      extractionId="ext-1"
      accessContext={personalContext}
    />,
  );
  const person = userEvent.setup({ document: window.document });

  await waitFor(() => expect(view.getByText("invoice_total")).toBeTruthy());

  const firstButtons = view.getAllByRole("button", {
    name: "Correct & Confirm",
  });
  await person.click(firstButtons[0]);

  expect(
    view.queryByRole("button", { name: 'Confirm "invoice_total"' }),
  ).toBeNull();

  await person.click(view.getByRole("button", { name: "Confirm" }));
  await waitFor(() =>
    expect(view.getByText(/confirmed with review review-10/)).toBeTruthy(),
  );

  // Confirm the second field and verify it uses the updated revision rev-124
  await person.click(view.getByRole("button", { name: "Correct & Confirm" }));
  const input = await view.findByLabelText(
    "Corrected value for unreadable_field",
  );
  await person.type(input, "MYR");
  await person.click(view.getByRole("button", { name: "Confirm" }));

  await waitFor(() => expect(confirmBodies.length).toBe(2));
  expect(confirmBodies[0]).toContain("rev-123");
  expect(confirmBodies[1]).toContain("rev-124");

  fetchSpy.mockRestore();
  cleanup();
});
