import { afterAll, afterEach, beforeAll, expect, spyOn, test } from "bun:test";
import * as ReactCoreV2 from "@copilotkit/react-core/v2";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { sandboxedKeys, type SandboxedRecord } from "@/lib/sandboxed/queries";
import { Route } from "@/routes/_authed/admin/playground";
import { settleReactWork } from "./settle-react-work";

beforeAll(() => GlobalRegistrator.register({ url: "http://localhost/" }));
const renderer = spyOn(ReactCoreV2, "OpenGenerativeUIActivityRenderer");
const originalFetch = global.fetch;
const clients: QueryClient[] = [];
afterEach(() => {
  cleanup();
  for (const client of clients.splice(0)) client.clear();
  global.fetch = originalFetch;
});
afterAll(async () => {
  renderer.mockRestore();
  await settleReactWork();
  GlobalRegistrator.unregister();
});

function page(saved?: SandboxedRecord[]) {
  renderer.mockImplementation(() => <div>Sandbox preview</div>);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  clients.push(client);
  if (saved) client.setQueryData(sandboxedKeys.list(), saved);
  const Playground = Route.options.component!;
  return render(
    <QueryClientProvider client={client}>
      <Playground />
    </QueryClientProvider>,
  );
}

function fetching(handler: () => Promise<Response>) {
  global.fetch = Object.assign(handler, {
    preconnect: originalFetch.preconnect,
  });
}

test("loading saved components is distinct from an answered empty collection", async () => {
  let finish!: (response: Response) => void;
  fetching(
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
  );
  const view = page();
  expect(
    view.getByRole("progressbar", { name: "Loading saved components" }),
  ).toBeTruthy();
  expect(
    view.queryByText("Nothing saved yet. Save a draft to see it here."),
  ).toBeNull();
  finish(Response.json({ components: [] }));
  expect(
    await view.findByText("Nothing saved yet. Save a draft to see it here."),
  ).toBeTruthy();
  expect(view.queryByRole("progressbar")).toBeNull();
});

test("a failed read is announced, and Retry loads the real empty result", async () => {
  let calls = 0;
  fetching(async () =>
    ++calls === 1
      ? new Response(null, { status: 500 })
      : Response.json({ components: [] }),
  );
  const view = page();
  const error = await view.findByText(
    "Couldn't load saved components. Try again.",
  );
  expect(error.closest('[aria-live="polite"]')).toBeTruthy();
  expect(
    view.queryByText("Nothing saved yet. Save a draft to see it here."),
  ).toBeNull();
  fireEvent.click(view.getByRole("button", { name: "Retry" }));
  expect(
    await view.findByText("Nothing saved yet. Save a draft to see it here."),
  ).toBeTruthy();
  expect(
    view.queryByText("Couldn't load saved components. Try again."),
  ).toBeNull();
  expect(calls).toBe(2);
});

test("a refresh failure preserves previously loaded components and the editor", async () => {
  let finish!: (response: Response) => void;
  fetching(
    () =>
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
  );
  const component: SandboxedRecord = {
    name: "custom_weather",
    title: "Weather",
    draftDescription: "Show weather",
    draftHtml: "<p>Weather</p>",
    draftCss: "",
    draftJsFunctions: "",
    draftArgumentSchema: {},
    sampleArguments: {},
    publishedHtml: null,
    publishedCss: null,
    publishedJsFunctions: null,
    publishedArgumentSchema: null,
    revision: 0,
    published: false,
    publishedAt: null,
    authoredBy: null,
    hasUnpublishedChanges: false,
  };
  const view = page([component]);
  const user = userEvent.setup({ document: view.container.ownerDocument });
  await user.type(view.getByLabelText("Title"), "Unsaved editor title");
  expect(view.getByDisplayValue("Unsaved editor title")).toBeTruthy();
  finish(new Response(null, { status: 500 }));
  await waitFor(() =>
    expect(
      view.getByText(
        "Couldn't refresh saved components. Showing the last loaded list.",
      ),
    ).toBeTruthy(),
  );
  expect(view.getByText("custom_weather")).toBeTruthy();
  expect(view.getByDisplayValue("Unsaved editor title")).toBeTruthy();
  expect(view.getByRole("button", { name: "Open" })).toBeTruthy();
  expect(
    view.queryByText("Nothing saved yet. Save a draft to see it here."),
  ).toBeNull();
});
