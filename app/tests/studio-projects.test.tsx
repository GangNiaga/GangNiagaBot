import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, fireEvent, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StudioProjectsPane } from "@/components/studio/studio-projects-pane";

const originalFetch = globalThis.fetch;
beforeAll(() => GlobalRegistrator.register());
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});
afterAll(() => GlobalRegistrator.unregister());

test("lists projects and loads media when a project is selected", async () => {
  const calls: Array<{
    url: string;
    body?: { name?: string; fileName?: string } | null;
  }> = [];
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body
        ? (JSON.parse(String(init.body)) as {
            name?: string;
            fileName?: string;
          })
        : null;
      calls.push({ url, body });
      expect(init?.credentials).toBe("include");
      if (url === "/api/library/projects") {
        return Response.json({
          projects: [
            {
              id: "proj-1",
              name: "Project Alpha",
              revision: 1,
              createdAt: "2026-11-01T00:00:00Z",
              updatedAt: "2026-11-01T00:00:00Z",
            },
            {
              id: "proj-2",
              name: "Project Beta",
              revision: 1,
              createdAt: "2026-11-02T00:00:00Z",
              updatedAt: "2026-11-02T00:00:00Z",
            },
          ],
        });
      }
      if (url === "/api/library/projects/proj-1/media") {
        return Response.json({
          media: [
            {
              entryId: "media-1",
              projectId: "proj-1",
              entryType: "media",
              revision: 1,
              provenance: {
                source: "import",
                sourceRef: "studio://import/clip.mp4",
                ingestedAt: "2026-11-03T00:00:00Z",
                fileName: "clip.mp4",
                mimeType: "video/mp4",
                sizeBytes: 5000,
              },
              fileGrants: [],
              createdAt: "2026-11-03T00:00:00Z",
              updatedAt: "2026-11-03T00:00:00Z",
            },
          ],
        });
      }
      return Response.json({ error: "Not found" }, { status: 404 });
    },
    originalFetch,
  );

  const view = render(<StudioProjectsPane />);

  await view.findByText("Project Alpha");
  await view.findByText("Project Beta");

  fireEvent.click(await view.findByRole("button", { name: /Project Alpha/i }));
  await view.findByText("clip.mp4");
  expect(
    calls.some((c) => c.url === "/api/library/projects/proj-1/media"),
  ).toBe(true);
});

test("creates a new project through the dialog", async () => {
  const calls: Array<{
    url: string;
    body?: { name?: string; fileName?: string } | null;
  }> = [];
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body
        ? (JSON.parse(String(init.body)) as {
            name?: string;
            fileName?: string;
          })
        : null;
      calls.push({ url, body });
      if (url === "/api/library/projects" && init?.method === "POST") {
        return Response.json({
          project: {
            id: "proj-new",
            name: body?.name ?? "",
            revision: 1,
            createdAt: "2026-11-04T00:00:00Z",
            updatedAt: "2026-11-04T00:00:00Z",
          },
        });
      }
      if (url === "/api/library/projects") {
        return Response.json({ projects: [] });
      }
      return Response.json({ error: "Not found" }, { status: 404 });
    },
    originalFetch,
  );

  const user = userEvent.setup({ document });
  const view = render(<StudioProjectsPane />);
  fireEvent.click(await view.findByRole("button", { name: /New Project/i }));
  await view.findByRole("dialog");

  const input = view.getByPlaceholderText("Project name");
  await user.type(input, "My New Project");
  expect((input as HTMLInputElement).value).toBe("My New Project");
  const createButton = await view.findByRole("button", { name: /Create/i });
  expect(createButton.hasAttribute("disabled")).toBe(false);
  fireEvent.click(createButton);

  await view.findByText("My New Project");
  expect(
    calls.some(
      (c) =>
        c.url === "/api/library/projects" && c.body?.name === "My New Project",
    ),
  ).toBe(true);
});

test("ingests media into a selected project", async () => {
  const calls: Array<{
    url: string;
    body?: { name?: string; fileName?: string } | null;
  }> = [];
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = init?.body
        ? (JSON.parse(String(init.body)) as {
            name?: string;
            fileName?: string;
          })
        : null;
      calls.push({ url, body });
      if (url === "/api/library/projects") {
        return Response.json({
          projects: [
            {
              id: "proj-1",
              name: "Alpha Clip",
              revision: 1,
              createdAt: "2026-11-01T00:00:00Z",
              updatedAt: "2026-11-01T00:00:00Z",
            },
          ],
        });
      }
      if (
        url === "/api/library/projects/proj-1/media" &&
        init?.method === "POST"
      ) {
        const payload = body as {
          fileName?: string;
          mimeType?: string;
          sizeBytes?: number;
        } | null;
        return Response.json({
          media: {
            entryId: "media-1",
            projectId: "proj-1",
            entryType: "media",
            revision: 1,
            provenance: {
              source: "upload",
              sourceRef: "studio://upload/clip.mp4",
              ingestedAt: "2026-11-05T00:00:00Z",
              fileName: payload?.fileName ?? "",
              mimeType: payload?.mimeType ?? "video/mp4",
              sizeBytes: payload?.sizeBytes ?? 0,
            },
            fileGrants: [],
            createdAt: "2026-11-05T00:00:00Z",
            updatedAt: "2026-11-05T00:00:00Z",
          },
        });
      }
      if (url === "/api/library/projects/proj-1/media") {
        return Response.json({ media: [] });
      }
      return Response.json({ error: "Not found" }, { status: 404 });
    },
    originalFetch,
  );

  const user = userEvent.setup({ document });
  const view = render(<StudioProjectsPane />);
  fireEvent.click(await view.findByRole("button", { name: /Alpha Clip/i }));
  await view.findByText(/No media items yet/i);

  fireEvent.click(await view.findByRole("button", { name: /Add Media/i }));
  await view.findByRole("dialog");

  const fileNameInput = view.getByPlaceholderText("file.mp4");
  await user.type(fileNameInput, "intro.mp4");

  fireEvent.click(await view.findByRole("button", { name: /Ingest/i }));
  await view.findByText("intro.mp4");

  expect(
    calls.some(
      (c) =>
        c.url === "/api/library/projects/proj-1/media" &&
        c.body?.fileName === "intro.mp4",
    ),
  ).toBe(true);
});

test("rejects unsupported file types during ingest", async () => {
  const calls: Array<{ url: string; method: string }> = [];
  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, method: init?.method ?? "GET" });
      if (url === "/api/library/projects") {
        return Response.json({
          projects: [
            {
              id: "proj-1",
              name: "Alpha Clip",
              revision: 1,
              createdAt: "2026-11-01T00:00:00Z",
              updatedAt: "2026-11-01T00:00:00Z",
            },
          ],
        });
      }
      if (url === "/api/library/projects/proj-1/media") {
        return Response.json({ media: [] });
      }
      return Response.json({ error: "Not found" }, { status: 404 });
    },
    originalFetch,
  );

  const user = userEvent.setup({ document });
  const view = render(<StudioProjectsPane />);
  fireEvent.click(await view.findByRole("button", { name: /Alpha Clip/i }));
  await view.findByText(/No media items yet/i);

  fireEvent.click(await view.findByRole("button", { name: /Add Media/i }));
  await view.findByRole("dialog");

  const fileNameInput = view.getByPlaceholderText("file.mp4");
  await user.type(fileNameInput, "document.pdf");
  fireEvent.click(await view.findByRole("button", { name: /Ingest/i }));

  await view.findByText(/Unsupported file type: "document\.pdf"/);
  expect(
    calls.some((c) => c.url.endsWith("/media") && c.method === "POST"),
  ).toBe(false);
});
