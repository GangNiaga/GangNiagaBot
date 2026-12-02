import { afterAll, beforeAll, expect, spyOn, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SearchDialog } from "@/components/search/search-dialog";
import type { SearchPage } from "@/lib/search/types";

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

function page(overrides: Partial<SearchPage> = {}): SearchPage {
  return {
    hits: [],
    nextCursor: null,
    unavailableSources: [],
    indexAsOf: null,
    truncated: false,
    paginationSupported: false,
    ...overrides,
  };
}

test("a search asks the server and hands the page back", async () => {
  const calls: string[] = [];
  const originalFetch = globalThis.fetch;
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
  ) => {
    calls.push(String(input));
    return new Response(
      JSON.stringify(
        page({ unavailableSources: ["group: Source unavailable"] }),
      ),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  }) as unknown as typeof fetch);

  const received: SearchPage[] = [];
  const view = render(
    <SearchDialog onSearch={(result) => received.push(result)} />,
  );
  const person = userEvent.setup({ document: window.document });

  await person.click(view.getByRole("button", { name: "Search" }));
  await person.type(view.getByLabelText("Search queries"), "invoice");
  const buttons = view.getAllByRole("button", { name: "Search" });
  await person.click(buttons[buttons.length - 1]);

  await waitFor(() => expect(received.length).toBe(1));
  expect(received[0].unavailableSources).toEqual(["group: Source unavailable"]);
  expect(calls[0]).toContain("/api/search?q=invoice");

  fetchSpy.mockRestore();
  globalThis.fetch = originalFetch;
  cleanup();
});

test("a refused search says so instead of pretending it worked", async () => {
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation(
    (async () =>
      new Response(JSON.stringify({ error: "Authentication required." }), {
        status: 401,
        headers: { "content-type": "application/json" },
      })) as unknown as typeof fetch,
  );

  const received: SearchPage[] = [];
  const view = render(
    <SearchDialog onSearch={(result) => received.push(result)} />,
  );
  const person = userEvent.setup({ document: window.document });

  await person.click(view.getByRole("button", { name: "Search" }));
  await person.type(view.getByLabelText("Search queries"), "invoice");
  const buttons = view.getAllByRole("button", { name: "Search" });
  await person.click(buttons[buttons.length - 1]);

  await waitFor(() =>
    expect(view.getByRole("alert").textContent).toContain(
      "Authentication required.",
    ),
  );
  expect(received.length).toBe(0);

  fetchSpy.mockRestore();
  cleanup();
});

test("displays unavailableSources details on non-OK responses and places DialogFooter outside DialogBody", async () => {
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation(
    (async () =>
      new Response(
        JSON.stringify({
          hits: [],
          nextCursor: null,
          unavailableSources: ["file"],
          indexAsOf: null,
          truncated: false,
          paginationSupported: false,
        }),
        { status: 400, headers: { "content-type": "application/json" } },
      )) as unknown as typeof fetch,
  );

  const received: SearchPage[] = [];
  const view = render(
    <SearchDialog onSearch={(result) => received.push(result)} />,
  );
  const person = userEvent.setup({ document: window.document });

  await person.click(view.getByRole("button", { name: "Search" }));

  const dialogBody = document.querySelector('[data-slot="dialog-body"]');
  const dialogFooter = document.querySelector('[data-slot="dialog-footer"]');
  expect(dialogBody).toBeTruthy();
  expect(dialogFooter).toBeTruthy();
  expect(dialogBody?.contains(dialogFooter as Node)).toBe(false);

  await person.type(view.getByLabelText("Search queries"), "invoice");
  const buttons = view.getAllByRole("button", { name: "Search" });
  await person.click(buttons[buttons.length - 1]);

  await waitFor(() =>
    expect(view.getByRole("alert").textContent).toContain(
      "Source unavailable: file",
    ),
  );
  expect(received.length).toBe(0);

  fetchSpy.mockRestore();
  cleanup();
});
