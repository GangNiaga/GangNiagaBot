import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { YourRecordings } from "./your-recordings";

const originalFetch = globalThis.fetch;
const RECORDING_ID = "11111111-1111-4111-8111-111111111111";

beforeAll(() =>
  GlobalRegistrator.register({ url: "http://localhost/browser" }),
);

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  window.history.replaceState(null, "", "http://localhost/browser");
});

afterAll(async () => GlobalRegistrator.unregister());

function mockRecordingApi() {
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/recorder/recordings") {
        return Response.json({
          recordings: [
            {
              id: RECORDING_ID,
              title: "Invoice portal lookup",
              recordedAt: "2026-12-10T01:00:00.000Z",
              ended: "succeeded",
              reason: null,
            },
          ],
          nextCursor: null,
        });
      }
      if (url === `/api/recorder/recordings/${RECORDING_ID}`) {
        return Response.json({
          recording: {
            id: RECORDING_ID,
            title: "Invoice portal lookup",
            recordedAt: "2026-12-10T01:00:00.000Z",
            ended: "succeeded",
            reason: null,
            eventCount: 12,
            firstEventAt: "2026-12-10T01:00:02.000Z",
            lastEventAt: "2026-12-10T01:01:30.000Z",
          },
        });
      }
      return new Response("Not found", { status: 404 });
    },
    { preconnect: originalFetch.preconnect },
  );
}

function renderList() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <YourRecordings />
    </QueryClientProvider>,
  );
}

test("clicking Open displays recording details and syncs ?recording=<id> to URL", async () => {
  mockRecordingApi();
  const rendered = renderList();

  const openBtn = await rendered.findByRole(
    "button",
    { name: "Open" },
    { timeout: 5000 },
  );
  fireEvent.click(openBtn);

  await waitFor(
    () => {
      const panel = rendered.getByRole("region", { name: "Recording details" });
      expect(panel.textContent).toContain("Invoice portal lookup");
      expect(panel.textContent).toContain("12 recorded actions");
      expect(panel.textContent).toContain(RECORDING_ID);
    },
    { timeout: 5000 },
  );

  expect(new URLSearchParams(window.location.search).get("recording")).toBe(
    RECORDING_ID,
  );
}, 15_000);

test("mounting fresh with ?recording=<id> reopens the same recording after refresh", async () => {
  mockRecordingApi();
  window.history.replaceState(
    null,
    "",
    `http://localhost/browser?recording=${RECORDING_ID}`,
  );

  const rendered = renderList();

  await waitFor(() => {
    const panel = rendered.getByRole("region", { name: "Recording details" });
    expect(panel.textContent).toContain("Invoice portal lookup");
    expect(panel.textContent).toContain("12 recorded actions");
    expect(panel.textContent).toContain(RECORDING_ID);
  });
});
