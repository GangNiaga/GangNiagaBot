import { afterAll, beforeAll, expect, spyOn, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LibraryPage } from "@/components/library/library-page";
import { removeRecentMutation } from "@/lib/library/queries";
import type { AccessContext } from "@/lib/use-access-context";

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

const personalContext: AccessContext = {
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

test("the library searches the server and shows the returned hits", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    calls.push({ url: String(input), init });
    if (String(input).startsWith("/api/library/search")) {
      return jsonResponse({
        hits: [
          {
            ref: { kind: "file", id: "file-1" },
            title: "Q3 invoice",
            snippet: "Total RM 1,200",
            sourceRevision: "rev-3",
          },
        ],
        nextCursor: null,
        unavailableSources: [],
      });
    }
    return jsonResponse([]);
  }) as typeof fetch);

  const view = render(<LibraryPage />);
  const person = userEvent.setup({ document: window.document });

  expect(
    view.getByRole("heading", { name: "Library (Personal)" }),
  ).toBeTruthy();

  window.postMessage(
    { type: "access-context", context: personalContext },
    window.location.origin,
  );

  await person.type(view.getByPlaceholderText("Search library..."), "invoice");
  await person.click(view.getByRole("button", { name: "Search" }));

  await waitFor(() => expect(view.getByText("Q3 invoice")).toBeTruthy());
  expect(view.getByText("Total RM 1,200")).toBeTruthy();

  const searchCall = calls.find((call) =>
    call.url.startsWith("/api/library/search"),
  );
  expect(searchCall?.url).toContain("query=invoice");
  expect(searchCall?.init?.credentials).toBe("include");

  fetchSpy.mockRestore();
  cleanup();
});

test("a company scope names itself and asks the server for company data", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    calls.push({ url: String(input), init });
    return jsonResponse({ hits: [], nextCursor: null, unavailableSources: [] });
  }) as typeof fetch);

  const view = render(<LibraryPage />);
  const person = userEvent.setup({ document: window.document });

  window.postMessage(
    {
      type: "access-context",
      context: {
        ...personalContext,
        scope: { kind: "company", companyId: "comp_1" },
      } satisfies AccessContext,
    },
    window.location.origin,
  );

  await waitFor(() =>
    expect(
      view.getByRole("heading", { name: "Library (Company)" }),
    ).toBeTruthy(),
  );

  await person.type(view.getByPlaceholderText("Search library..."), "invoice");
  await person.click(view.getByRole("button", { name: "Search" }));

  await waitFor(() =>
    expect(
      calls.some((call) => call.url.startsWith("/api/library/search")),
    ).toBe(true),
  );
  const headers = new Headers(calls[0].init?.headers);
  expect(headers.get("x-openbot-company-id")).toBe("comp_1");

  fetchSpy.mockRestore();
  cleanup();
});

test("opening a hit asks the resource endpoint instead of handing out a file", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    calls.push({ url: String(input), init });
    if (String(input).startsWith("/api/library/search")) {
      return jsonResponse({
        hits: [
          {
            ref: { kind: "file", id: "file-1" },
            title: "Q3 invoice",
            snippet: "Total RM 1,200",
            sourceRevision: "rev-3",
          },
        ],
        nextCursor: null,
        unavailableSources: [],
      });
    }
    if (String(input) === "/api/library/resources/open") {
      return jsonResponse(
        { error: "Library metadata does not grant file access" },
        403,
      );
    }
    return jsonResponse([]);
  }) as typeof fetch);

  const view = render(<LibraryPage />);
  const person = userEvent.setup({ document: window.document });

  window.postMessage(
    { type: "access-context", context: personalContext },
    window.location.origin,
  );

  await person.type(view.getByPlaceholderText("Search library..."), "invoice");
  await person.click(view.getByRole("button", { name: "Search" }));
  await waitFor(() => expect(view.getByText("Q3 invoice")).toBeTruthy());

  await person.click(view.getByText("Q3 invoice"));

  await waitFor(() =>
    expect(
      calls.some((call) => call.url === "/api/library/resources/open"),
    ).toBe(true),
  );
  const openCall = calls.find(
    (call) => call.url === "/api/library/resources/open",
  );
  expect(openCall?.init?.method).toBe("POST");
  expect(String(openCall?.init?.body)).toContain('"intent":"read"');

  fetchSpy.mockRestore();
  cleanup();
});

test("works with default personal context, ignores cross-origin messages, unwraps folder envelopes, and adds/removes favorites", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  let favoriteList: {
    userId: string;
    resourceRefId: string;
    addedAt: string;
  }[] = [];

  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.startsWith("/api/library/folders")) {
      return jsonResponse({
        folders: [
          {
            id: "folder-1",
            name: "Receipts",
            ownerScope: "personal",
            resourceRefId: "lib-root-current-user",
            revision: 2,
            createdAt: "2026-11-19T00:00:00Z",
            updatedAt: "2026-11-19T00:00:00Z",
          },
        ],
      });
    }
    if (url.startsWith("/api/library/search")) {
      return jsonResponse({
        hits: [
          {
            ref: { kind: "attachment", attachmentId: "file-9" },
            title: "October receipt",
            snippet: "RM 45",
            sourceRevision: "rev-1",
          },
        ],
        nextCursor: null,
        unavailableSources: [],
      });
    }
    if (url === "/api/library/favorites" && init?.method === "POST") {
      favoriteList = [
        {
          userId: "current-user",
          resourceRefId: "file-9",
          addedAt: "2026-11-19T00:00:00Z",
        },
      ];
      return jsonResponse({ ok: true });
    }
    if (url === "/api/library/favorites/file-9" && init?.method === "DELETE") {
      favoriteList = [];
      return jsonResponse({ ok: true });
    }
    if (url === "/api/library/favorites") {
      return jsonResponse({ favorites: favoriteList });
    }
    return jsonResponse([]);
  }) as unknown as typeof fetch);

  const view = render(<LibraryPage />);
  const person = userEvent.setup({ document: window.document });

  window.dispatchEvent(
    new MessageEvent("message", {
      origin: "https://evil.example",
      data: {
        type: "access-context",
        context: {
          ...personalContext,
          scope: { kind: "company", companyId: "hijacked" },
        },
      },
    }),
  );
  expect(
    view.getByRole("heading", { name: "Library (Personal)" }),
  ).toBeTruthy();

  await person.click(view.getByRole("button", { name: "Load Folders" }));
  await waitFor(() => expect(view.getByText("Receipts")).toBeTruthy());

  await person.type(view.getByPlaceholderText("Search library..."), "receipt");
  await person.click(view.getByRole("button", { name: "Search" }));
  await waitFor(() => expect(view.getByText("October receipt")).toBeTruthy());

  await person.click(view.getByRole("button", { name: "Add to Favorites" }));
  await waitFor(() => expect(view.getByText("file-9")).toBeTruthy());

  await person.click(view.getByRole("button", { name: "Remove" }));
  await waitFor(() => expect(view.queryByText("file-9")).toBeNull());

  await removeRecentMutation(personalContext, "file-9");

  expect(
    calls.some(
      (call) =>
        call.url === "/api/library/favorites" && call.init?.method === "POST",
    ),
  ).toBe(true);
  expect(
    calls.some(
      (call) =>
        call.url === "/api/library/favorites/file-9" &&
        call.init?.method === "DELETE",
    ),
  ).toBe(true);
  expect(
    calls.some(
      (call) =>
        call.url === "/api/library/recent/file-9" &&
        call.init?.method === "DELETE",
    ),
  ).toBe(true);

  fetchSpy.mockRestore();
  cleanup();
});

test("autoLoad preserves fulfilled sections when one endpoint fails, displays error alert, and recovers on Retry", async () => {
  let failRecent = true;
  const fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (
    input: RequestInfo | URL,
  ) => {
    const url = String(input);
    if (url.startsWith("/api/access-context?scope=company")) {
      return jsonResponse({
        ok: true,
        accessContext: {
          actor: { id: "user-1", role: "member" },
          scope: { kind: "company", companyId: "comp_1" },
          requestId: "req-lib-1",
        },
      });
    }
    if (url.startsWith("/api/library/folders")) {
      return jsonResponse({
        folders: [
          {
            id: "folder-company-1",
            name: "SOP Kewangan",
            ownerScope: "company",
            resourceRefId: "lib-root-company-comp_1",
            revision: 1,
            createdAt: "2026-11-27T00:00:00Z",
            updatedAt: "2026-11-27T00:00:00Z",
          },
        ],
      });
    }
    if (url === "/api/library/favorites") {
      return jsonResponse({
        favorites: [
          {
            userId: "company:comp_1",
            resourceRefId: "SOP-Utama.pdf",
            addedAt: "2026-11-27T00:00:00Z",
          },
        ],
      });
    }
    if (url === "/api/library/recent") {
      if (failRecent) {
        return jsonResponse({ error: "Recent items store degraded" }, 503);
      }
      return jsonResponse({
        recent: [
          {
            userId: "company:comp_1",
            resourceRefId: "Invois-Terbaru.pdf",
            accessedAt: "2026-11-27T00:00:00Z",
          },
        ],
      });
    }
    return jsonResponse({});
  }) as unknown as typeof fetch);

  const view = render(<LibraryPage autoLoad />);
  const person = userEvent.setup({ document: window.document });

  await waitFor(() =>
    expect(view.getByRole("alert").textContent).toContain(
      "Recent items store degraded",
    ),
  );
  // Fulfilled sections (Folders & Favorites) are still displayed despite /recent failing
  expect(view.getByText("SOP Kewangan")).toBeTruthy();
  expect(view.getByText("SOP-Utama.pdf")).toBeTruthy();

  failRecent = false;
  await person.click(view.getByRole("button", { name: "Retry" }));

  await waitFor(() =>
    expect(view.getByText("Invois-Terbaru.pdf")).toBeTruthy(),
  );
  expect(view.queryByRole("alert")).toBeNull();

  fetchSpy.mockRestore();
  cleanup();
});
