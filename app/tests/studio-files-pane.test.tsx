import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { StudioFilesPane } from "@/components/studio/studio-files-pane";

const originalFetch = globalThis.fetch;
beforeAll(() => GlobalRegistrator.register());
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});
afterAll(() => GlobalRegistrator.unregister());

test("filters the governed listing and shows a denied read without displaying file contents", async () => {
  const calls: string[] = [];
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push(String(input));
      expect(init?.credentials).toBe("include");
      if (String(input).endsWith("/list"))
        return Response.json({
          entries: [
            { path: "a.txt", kind: "file" },
            { path: "b.md", kind: "file" },
          ],
          truncated: false,
        });
      expect(JSON.parse(String(init?.body))).toEqual({ path: "b.md" });
      return Response.json({ error: "Permission denied." }, { status: 403 });
    },
    originalFetch,
  );
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <StudioFilesPane agentId="bot1" initialSearch=".md" />
    </QueryClientProvider>,
  );
  fireEvent.click(await view.findByRole("button", { name: "b.md" }));
  expect((await view.findByRole("alert")).textContent).toContain(
    "Permission denied.",
  );
  expect(view.queryByText("a.txt")).toBeNull();
  expect(calls).toEqual([
    "/api/computers/bot1/files/list",
    "/api/computers/bot1/files/read",
  ]);
});

test("navigates into folders, preserves folder context when returning from a file, and links governed download", async () => {
  const calls: Array<{ url: string; body: unknown }> = [];
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({ url, body });
      if (url.endsWith("/list") && !body?.path) {
        return Response.json({
          entries: [
            { path: "reports", kind: "folder" },
            { path: "reports/q1.csv", kind: "file", bytes: 420 },
            { path: "notes.txt", kind: "file", bytes: 18 },
          ],
          truncated: false,
        });
      }
      if (url.endsWith("/list") && body?.path === "reports") {
        return Response.json({
          entries: [{ path: "reports/q1.csv", kind: "file", bytes: 420 }],
          truncated: false,
        });
      }
      if (url.endsWith("/read") && body?.path === "reports/q1.csv") {
        return Response.json({
          text: "sku,qty\nBOX,80\n",
          truncated: false,
          bytes: 420,
        });
      }
      return Response.json({ error: "Not found" }, { status: 404 });
    },
    originalFetch,
  );
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <StudioFilesPane agentId="bot1" />
    </QueryClientProvider>,
  );
  const folder = await view.findByRole("button", { name: "reports" });
  expect(view.queryByRole("button", { name: "reports/q1.csv" })).toBeNull();
  fireEvent.click(folder);
  const fileButton = await view.findByRole("button", { name: "q1.csv" });
  expect(view.getByText("420 B")).toBeTruthy();
  fireEvent.click(fileButton);
  expect(await view.findByText(/sku,qty/)).toBeTruthy();
  const download = view.getByRole("link", { name: "Download" });
  expect(download.getAttribute("href")).toBe(
    "/api/computers/bot1/files/download?path=reports%2Fq1.csv",
  );
  fireEvent.click(view.getByRole("button", { name: "Back to files" }));
  expect(await view.findByRole("button", { name: "q1.csv" })).toBeTruthy();
  fireEvent.click(view.getByRole("button", { name: "Up" }));
  expect(await view.findByRole("button", { name: "notes.txt" })).toBeTruthy();
  expect(calls.slice(0, 3)).toEqual([
    { url: "/api/computers/bot1/files/list", body: {} },
    { url: "/api/computers/bot1/files/list", body: { path: "reports" } },
    { url: "/api/computers/bot1/files/read", body: { path: "reports/q1.csv" } },
  ]);
});
