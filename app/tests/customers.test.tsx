import { afterAll, beforeAll, expect, spyOn, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CustomersPage } from "@/components/customers/customers-page";
import {
  fetchServerAccessContext,
  parseAccessContextEnvelope,
} from "@/lib/use-access-context";

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const VERIFIED_COMPANY_ID = "comp-gangniaga-01";

const verifiedCompanyEnvelope = {
  ok: true,
  accessContext: {
    actor: {
      id: "user-aminah",
      role: "member",
      email: "aminah@gangniaga.example",
    },
    scope: {
      kind: "company",
      companyId: VERIFIED_COMPANY_ID,
    },
    requestId: "req-verified-1",
  },
  companyId: VERIFIED_COMPANY_ID,
};

const sampleDuplicates = [
  {
    customerId: "cust-1",
    name: "Amina Rahman",
    email: "amina@example.com",
    status: "active",
    tags: ["vip"],
    companyId: VERIFIED_COMPANY_ID,
    activityTimestamp: "2026-11-19T00:00:00Z",
  },
  {
    customerId: "cust-2",
    name: "Amina R.",
    email: "amina@example.com",
    status: "lead",
    tags: [],
    companyId: VERIFIED_COMPANY_ID,
    activityTimestamp: "2026-11-18T00:00:00Z",
  },
];

test("parses nested accessContext envelope and never synthesizes a default company on denial", async () => {
  const parsedCompany = parseAccessContextEnvelope(verifiedCompanyEnvelope);
  expect(parsedCompany).toEqual({
    actor: verifiedCompanyEnvelope.accessContext.actor,
    actorId: "user-aminah",
    scope: { kind: "company", companyId: VERIFIED_COMPANY_ID },
    companyId: VERIFIED_COMPANY_ID,
    requestId: "req-verified-1",
  });

  const parsedPersonal = parseAccessContextEnvelope({
    ok: true,
    accessContext: {
      actor: { id: "user-aminah", role: "user" },
      scope: { kind: "personal", ownerUserId: "user-aminah" },
      requestId: "req-personal-1",
    },
    companyId: "leaked-company-should-be-ignored",
  });
  expect(parsedPersonal?.scope).toEqual({
    kind: "personal",
    ownerUserId: "user-aminah",
  });
  expect(parsedPersonal?.companyId).toBeNull();

  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
  ) => {
    const url = String(input);
    if (url.startsWith("/api/access-context")) {
      return jsonResponse({ error: "Forbidden", reason: "wrong_company" }, 403);
    }
    return jsonResponse({});
  }) as unknown as typeof fetch);

  expect(await fetchServerAccessContext("company")).toBeNull();

  const view = render(<CustomersPage />);
  await waitFor(() =>
    expect(
      (
        view.getByPlaceholderText(
          "Enter email to check for duplicates",
        ) as HTMLInputElement
      ).disabled,
    ).toBe(true),
  );
  expect(
    (
      view.getByRole("button", {
        name: "Check Duplicates",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);

  fetchSpy.mockRestore();
  cleanup();
});

test("detects duplicate emails and displays matching customers using verified nested company scope", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.startsWith("/api/access-context")) {
      return jsonResponse(verifiedCompanyEnvelope);
    }
    if (url.startsWith("/api/customers/duplicates")) {
      return jsonResponse({ duplicates: sampleDuplicates });
    }
    return jsonResponse({});
  }) as unknown as typeof fetch);

  const view = render(<CustomersPage />);
  const person = userEvent.setup({ document: window.document });

  const emailInput = view.getByPlaceholderText(
    "Enter email to check for duplicates",
  ) as HTMLInputElement;
  await waitFor(() => expect(emailInput.disabled).toBe(false));

  await person.type(emailInput, "amina@example.com");
  await person.click(view.getByRole("button", { name: "Check Duplicates" }));

  await waitFor(() => expect(view.getByText("Amina Rahman")).toBeTruthy());
  expect(view.getByText("Amina R.")).toBeTruthy();

  const dupCall = calls.find((call) =>
    call.url.startsWith("/api/customers/duplicates"),
  );
  expect(dupCall?.url).toContain("email=amina%40example.com");
  const headers = new Headers(dupCall?.init?.headers);
  expect(headers.get("x-openbot-company-id")).toBe(VERIFIED_COMPANY_ID);
  expect(
    (view.getByLabelText("Selected customer ID") as HTMLInputElement).value,
  ).toBe("cust-1");

  fetchSpy.mockRestore();
  cleanup();
});

test("supports selecting source/target duplicates and proposing then applying a merge", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.startsWith("/api/access-context")) {
      return jsonResponse(verifiedCompanyEnvelope);
    }
    if (url.startsWith("/api/customers/duplicates")) {
      return jsonResponse({ duplicates: sampleDuplicates });
    }
    if (url === "/api/customers/merge/propose") {
      return jsonResponse({
        proposalId: "prop-42",
        sourceCustomerId: "cust-2",
        targetCustomerId: "cust-1",
        conflicts: [],
        status: "pending",
      });
    }
    if (url === "/api/customers/merge/apply") {
      return jsonResponse({
        undoToken: "undo-99",
        mergedRevisions: { "cust-1": 2 },
      });
    }
    return jsonResponse({});
  }) as unknown as typeof fetch);

  const view = render(<CustomersPage />);
  const person = userEvent.setup({ document: window.document });

  const emailInput = view.getByPlaceholderText(
    "Enter email to check for duplicates",
  ) as HTMLInputElement;
  await waitFor(() => expect(emailInput.disabled).toBe(false));

  await person.type(emailInput, "amina@example.com");
  await person.click(view.getByRole("button", { name: "Check Duplicates" }));
  await waitFor(() => expect(view.getByText("Amina R.")).toBeTruthy());

  const sourceButtons = view.getAllByRole("button", { name: "Set as Source" });
  const targetButtons = view.getAllByRole("button", { name: "Set as Target" });
  await person.click(sourceButtons[1]);
  await person.click(targetButtons[0]);

  await waitFor(() =>
    expect(view.getByText("Source: cust-2 → Target: cust-1")).toBeTruthy(),
  );

  await person.click(
    view.getByRole("button", {
      name: "Propose Merge (advisory only, requires review)",
    }),
  );

  await waitFor(() => expect(view.getByText("Conflicts: None")).toBeTruthy());

  await person.click(
    view.getByRole("button", { name: "Apply Merge (requires review)" }),
  );

  await waitFor(() =>
    expect(view.getByText("Merge applied for proposal prop-42")).toBeTruthy(),
  );

  const proposeCall = calls.find(
    (call) => call.url === "/api/customers/merge/propose",
  );
  expect(proposeCall?.init?.method).toBe("POST");
  expect(String(proposeCall?.init?.body)).toContain('"sourceId":"cust-2"');
  expect(String(proposeCall?.init?.body)).toContain('"targetId":"cust-1"');

  const applyCall = calls.find(
    (call) => call.url === "/api/customers/merge/apply",
  );
  expect(applyCall?.init?.method).toBe("POST");
  expect(String(applyCall?.init?.body)).toContain('"proposalId":"prop-42"');

  fetchSpy.mockRestore();
  cleanup();
});

test("links a payment transaction and fetches lineage using selected customerId", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.startsWith("/api/access-context")) {
      return jsonResponse(verifiedCompanyEnvelope);
    }
    if (url === "/api/customers/cust-7/payments") {
      return jsonResponse({
        transactionId: "txn-555",
        gateway: "stripe",
        gatewayTxnId: "pi_555",
        amount: 25000,
        amountUnit: "minor",
        currency: "MYR",
        status: "paid",
        linkedAt: "2026-11-19T01:00:00Z",
        source: "customer-sale",
      });
    }
    if (url === "/api/customers/cust-7/lineage") {
      return jsonResponse({
        proposals: [
          {
            proposalId: "prop-1",
            sourceId: "cust-old",
            targetId: "cust-7",
            status: "approved",
            createdAt: "2026-11-18T01:00:00Z",
            conflicts: [],
          },
        ],
        paymentReferenceUpdates: [
          {
            transactionId: "txn-555",
            changeType: "repointed",
            timestamp: "2026-11-18T02:00:00Z",
          },
        ],
        advisory: ["Lineage preserved for audit"],
      });
    }
    return jsonResponse({});
  }) as unknown as typeof fetch);

  const view = render(<CustomersPage />);
  const person = userEvent.setup({ document: window.document });

  const customerInput = view.getByLabelText(
    "Selected customer ID",
  ) as HTMLInputElement;
  await waitFor(() => expect(customerInput.disabled).toBe(false));

  await person.type(customerInput, "cust-7");
  await person.type(
    view.getByPlaceholderText("Enter payment transaction ID"),
    "txn-555",
  );
  await person.click(
    view.getByRole("button", { name: "Link to Payment Transaction" }),
  );

  await waitFor(() => expect(view.getByText("Gateway: stripe")).toBeTruthy());
  expect(view.getByText("Amount: 25000 minor")).toBeTruthy();
  expect(view.getByText("Source: customer-sale")).toBeTruthy();

  await person.click(view.getByRole("button", { name: "Show Lineage" }));
  await waitFor(() => expect(view.getByText("Proposals: 1")).toBeTruthy());
  expect(view.getByText("Payment reference updates: 1")).toBeTruthy();
  expect(view.getByText("Lineage preserved for audit")).toBeTruthy();

  const paymentCall = calls.find(
    (call) => call.url === "/api/customers/cust-7/payments",
  );
  expect(paymentCall?.init?.method).toBe("POST");
  expect(String(paymentCall?.init?.body)).toContain(
    '"transactionId":"txn-555"',
  );

  const lineageCall = calls.find(
    (call) => call.url === "/api/customers/cust-7/lineage",
  );
  expect(lineageCall?.init?.method).toBe("GET");

  fetchSpy.mockRestore();
  cleanup();
});

test("displays server error feedback when a customer action fails", async () => {
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
  ) => {
    const url = String(input);
    if (url.startsWith("/api/access-context")) {
      return jsonResponse(verifiedCompanyEnvelope);
    }
    if (url.startsWith("/api/customers/duplicates")) {
      return jsonResponse({ error: "Customer store unavailable" }, 503);
    }
    if (url.startsWith("/api/customers?")) {
      return jsonResponse({ customers: [] });
    }
    return jsonResponse({});
  }) as unknown as typeof fetch);

  const view = render(<CustomersPage />);
  const person = userEvent.setup({ document: window.document });

  const emailInput = view.getByPlaceholderText(
    "Enter email to check for duplicates",
  ) as HTMLInputElement;
  await waitFor(() => expect(emailInput.disabled).toBe(false));

  await person.type(emailInput, "broken@example.com");
  await person.click(view.getByRole("button", { name: "Check Duplicates" }));

  await waitFor(() =>
    expect(view.getByRole("alert").textContent).toContain(
      "Customer store unavailable",
    ),
  );

  fetchSpy.mockRestore();
  cleanup();
});

test("surfaces initial customer list loading failure instead of showing 0 records and recovers on Retry", async () => {
  let shouldFailList = true;
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
  ) => {
    const url = String(input);
    if (url.startsWith("/api/access-context")) {
      return jsonResponse(verifiedCompanyEnvelope);
    }
    if (url.startsWith("/api/customers?")) {
      if (shouldFailList) {
        return jsonResponse({ error: "Customer directory unavailable" }, 503);
      }
      return jsonResponse({
        customers: [sampleDuplicates[0]],
      });
    }
    return jsonResponse({});
  }) as unknown as typeof fetch);

  const view = render(<CustomersPage />);
  const person = userEvent.setup({ document: window.document });

  await waitFor(() =>
    expect(view.getByRole("alert").textContent).toContain(
      "Customer directory unavailable",
    ),
  );
  expect(
    view.getByText(
      `Active Company: ${VERIFIED_COMPANY_ID} (records unavailable)`,
    ),
  ).toBeTruthy();

  shouldFailList = false;
  await person.click(view.getByRole("button", { name: "Retry" }));

  await waitFor(() => expect(view.getByText("Amina Rahman")).toBeTruthy());
  expect(
    view.getByText(`Active Company: ${VERIFIED_COMPANY_ID} (1 records)`),
  ).toBeTruthy();
  expect(view.queryByRole("alert")).toBeNull();

  fetchSpy.mockRestore();
  cleanup();
});
