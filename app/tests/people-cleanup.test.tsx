import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { queryClient } from "../src/query-client";
import { Route } from "../src/routes/_authed/admin/people";

const realFetch = globalThis.fetch;
beforeAll(() => GlobalRegistrator.register());
afterEach(() => {
  cleanup();
  queryClient.clear();
  globalThis.fetch = realFetch;
});
afterAll(() => GlobalRegistrator.unregister());

function mount(
  options: { partial?: boolean; protectedPerson?: "self" | "configured" } = {},
) {
  let revoked = false;
  const sent: unknown[] = [];
  const memberId = options.protectedPerson === "self" ? "admin" : "member";
  globalThis.fetch = Object.assign(
    async (input: string | URL | Request, init?: RequestInit) => {
      const path = String(input);
      const json = (body: unknown, status = 200) =>
        new Response(JSON.stringify(body), {
          status,
          headers: { "content-type": "application/json" },
        });
      const person = () => ({
        id: memberId,
        email: "member@example.test",
        name: "Member",
        image: null,
        role: "user",
        providers: [],
        lastSignedInAt: null,
        revoked,
        configuredAdmin: options.protectedPerson === "configured",
      });
      if (path === "/api/me")
        return json({
          user: { id: "admin", email: "admin@example.test", role: "admin" },
        });
      if (path.startsWith("/api/admin/people") && init?.method !== "POST")
        return json({ people: [person()], nextCursor: null });
      if (path === `/api/admin/people/${memberId}/access`) {
        sent.push(JSON.parse(String(init?.body)));
        if (sent.length === 1) {
          if (options.partial) {
            revoked = true;
            return json(
              {
                error: "Access was removed, but cleanup is incomplete.",
                code: "PERSON_ACCESS_PARTIAL",
                accessRevoked: true,
                auditRecorded: false,
                credentialsRetired: false,
              },
              503,
            );
          }
          return json({ error: "Only an admin can do this." }, 403);
        }
        return json({ person: person() });
      }
      throw new Error(`Unexpected fixture request ${path}`);
    },
    { preconnect: realFetch.preconnect },
  );
  const root = createRootRoute({
    component: Route.options.component,
  });
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { view, sent };
}

test("committed removal refreshes the row and offers cleanup retry without restoring access", async () => {
  const { view, sent } = mount({ partial: true });
  fireEvent.click(await view.findByRole("button", { name: "Remove" }));
  await view.findByRole("button", { name: "Restore" });
  const retry = await view.findByRole("button", { name: "Retry cleanup" });
  fireEvent.click(retry);
  await waitFor(() =>
    expect(sent).toEqual([{ revoked: true }, { revoked: true }]),
  );
  await waitFor(() =>
    expect(view.queryByRole("button", { name: "Retry cleanup" })).toBeNull(),
  );
});

test("an ordinary refusal has no cleanup retry", async () => {
  const { view } = mount();
  fireEvent.click(await view.findByRole("button", { name: "Remove" }));
  await view.findByRole("alert");
  expect(view.queryByRole("button", { name: "Retry cleanup" })).toBeNull();
});

for (const protectedPerson of ["self", "configured"] as const) {
  test(`${protectedPerson} protection still disables removal`, async () => {
    const { view } = mount({ protectedPerson });
    const remove = await view.findByRole("button", { name: "Remove" });
    await waitFor(() =>
      expect((remove as HTMLButtonElement).disabled).toBe(true),
    );
    expect(view.queryByRole("button", { name: "Retry cleanup" })).toBeNull();
  });
}
