// app/src/components/customers/customers-page.test.tsx
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CustomersPage } from "./customers-page";

beforeAll(() => GlobalRegistrator.register());
afterEach(cleanup);
afterAll(() => GlobalRegistrator.unregister());

const originalFetch = global.fetch;
const applyCalls: Array<{ proposalId: string }> = [];

beforeEach(() => {
  applyCalls.length = 0;
  global.fetch = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;

      if (url.includes("/api/access-context")) {
        return Response.json({
          accessContext: {
            scope: { kind: "company", companyId: "c1" },
            actor: { id: "a1", role: "member" },
          },
        });
      }
      if (
        url.includes("/api/customers") &&
        !url.includes("/duplicates") &&
        !url.includes("/merge")
      ) {
        return Response.json({ customers: [] });
      }
      if (url.includes("/api/customers/duplicates")) {
        return Response.json({
          duplicates: [
            {
              customerId: "d1",
              id: "d1",
              name: "Syarikat A",
              email: "a@x.my",
              status: "active",
              companyId: "c1",
              tags: [],
              activityTimestamp: "2026-01-01T00:00:00Z",
            },
            {
              customerId: "d2",
              id: "d2",
              name: "Syarikat B",
              email: "b@x.my",
              status: "active",
              companyId: "c1",
              tags: [],
              activityTimestamp: "2026-01-01T00:00:00Z",
            },
          ],
        });
      }
      if (url.includes("/api/customers/merge/propose")) {
        return Response.json({
          proposalId: "p-1",
          sourceCustomerId: body.sourceId,
          targetCustomerId: body.targetId,
          conflicts: [],
          status: "pending",
        });
      }
      if (url.includes("/api/customers/merge/apply")) {
        applyCalls.push({ proposalId: body.proposalId });
        return Response.json({ undoToken: "x", mergedRevisions: {} });
      }
      return Response.json(
        { error: `unexpected endpoint: ${url}` },
        { status: 404 },
      );
    },
    { preconnect: originalFetch.preconnect },
  );
});
afterEach(() => {
  global.fetch = originalFetch;
});

test("Apply Merge button is rendered disabled because the backend does not support applying merges", async () => {
  const view = render(<CustomersPage />);

  // Access context resolves to a company scope asynchronously; wait until the
  // duplicate-detection controls are usable.
  await waitFor(() => {
    expect(
      (view.getByPlaceholderText(/duplicates/i) as HTMLInputElement).disabled,
    ).toBe(false);
  });

  // Check duplicates for an email.
  await userEvent.type(view.getByPlaceholderText(/duplicates/i), "a@x.my");

  const checkDuplicates = view.getByRole("button", {
    name: /Check Duplicates/,
  }) as HTMLButtonElement;
  expect(checkDuplicates.disabled).toBe(false);
  await userEvent.click(checkDuplicates);

  const results = await waitFor(() => view.getByTestId("duplicate-results"));

  // First record: Set as Source; second record: Set as Target.
  const setAsSource = view
    .getAllByRole("button", { name: /Set as Source/ })
    .filter((b) => results.contains(b));
  const setAsTarget = view
    .getAllByRole("button", { name: /Set as Target/ })
    .filter((b) => results.contains(b));
  expect(setAsSource.length).toBeGreaterThanOrEqual(1);
  expect(setAsTarget.length).toBeGreaterThanOrEqual(1);
  await userEvent.click(setAsSource[0]);
  await userEvent.click(setAsTarget[1]);

  // Propose the merge (creates mergeProposal so the Apply button renders).
  await userEvent.click(view.getByRole("button", { name: /Propose Merge/ }));

  const apply = await waitFor(() =>
    view.getByRole("button", { name: /Apply Merge/ }),
  );
  expect((apply as HTMLButtonElement).disabled).toBe(true);

  // The disabled button must not trigger the backend apply endpoint.
  await userEvent.click(apply);
  expect(applyCalls).toEqual([]);
});
