import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AutomationPage } from "@/components/automation/automation-page";
import { WorkflowEditor } from "@/components/automation/workflow-editor";
import { setUiLanguage } from "@/lib/ui-language";

const originalFetch = globalThis.fetch;

beforeAll(() => {
  GlobalRegistrator.register({ url: "http://localhost:3010/" });
});

afterEach(() => {
  cleanup();
  globalThis.localStorage?.clear();
  globalThis.fetch = originalFetch;
});

afterAll(() => {
  GlobalRegistrator.unregister();
});

function createClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

describe("WorkflowEditor behavioral suite", () => {
  const requests: Array<{ url: string; method: string; body: unknown }> = [];

  beforeEach(() => {
    requests.length = 0;
    globalThis.localStorage?.clear();
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        const method = init?.method ?? "GET";
        const body =
          typeof init?.body === "string"
            ? (() => {
                try {
                  return JSON.parse(init.body);
                } catch {
                  return init.body;
                }
              })()
            : null;
        requests.push({ url, method, body });

        if (url.startsWith("/api/routines")) {
          return url.endsWith("/runs")
            ? Response.json({
                runs: [
                  {
                    id: "run-1",
                    status: "succeeded",
                    source: "schedule",
                    startedAt: "2026-01-02T00:00:00.000Z",
                    finishedAt: "2026-01-02T00:01:00.000Z",
                    error: null,
                  },
                ],
              })
            : Response.json({
                routines: [
                  {
                    id: "routine-1",
                    agentId: "a1",
                    enabled: false,
                    schedule: "0 9 * * 1-5",
                    timezone: "Asia/Kuala_Lumpur",
                    title: "Laporan RM500",
                    instruction: "Original: prepare the report.",
                    channel: {
                      id: "ch-1",
                      title: "Weekly reports",
                      gone: true,
                    },
                    nextRunAt: "2026-01-03T00:00:00.000Z",
                    lastRun: {
                      status: "succeeded",
                      at: "2026-01-02T00:00:00.000Z",
                    },
                  },
                ],
                sweep: { working: true, lastSweptAt: null },
              });
        }
        if (url.startsWith("/api/responsibilities")) {
          return Response.json({ responsibilities: [] });
        }
        if (url === "/api/automation/workflows") {
          return Response.json({
            workflows: [
              {
                id: "wf-1",
                name: "Invoice Approval",
                description: "Approve supplier invoices",
                currentRevision: 2,
                status: "active",
                createdAt: "2026-01-01T00:00:00.000Z",
                updatedAt: "2026-01-02T00:00:00.000Z",
              },
            ],
          });
        }
        if (url === "/api/automation/workflows/wf-1") {
          return Response.json({
            workflow: {
              id: "wf-1",
              name: "Invoice Approval",
              description: "Approve supplier invoices",
              currentRevision: 2,
              status: "active",
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-02T00:00:00.000Z",
            },
          });
        }
        if (url === "/api/automation/workflows/wf-1/revisions") {
          return Response.json({
            versions: [
              {
                id: "ver-2",
                workflowId: "wf-1",
                version: 2,
                graph: JSON.stringify({ nodes: [], edges: [] }),
                createdBy: "u1",
                createdAt: "2026-01-02T00:00:00.000Z",
              },
              {
                id: "ver-1",
                workflowId: "wf-1",
                version: 1,
                graph: JSON.stringify({ nodes: [], edges: [] }),
                createdBy: "u1",
                createdAt: "2026-01-01T00:00:00.000Z",
              },
            ],
          });
        }
        if (url.endsWith("/restore")) {
          return Response.json({
            graph: { nodes: [], edges: [] },
            versionId: "ver-3",
            revision: 3,
          });
        }
        if (url.endsWith("/delete")) {
          return Response.json({ success: true });
        }
        if (url === "/api/automation/validate") {
          return Response.json(
            {
              ok: false,
              errors: [{ nodeId: "n1", code: "disconnected_node" }],
            },
            { status: 400 },
          );
        }
        return Response.json({ error: "not found" }, { status: 404 });
      },
      { preconnect: originalFetch.preconnect },
    );
  });

  test("renders with dir=ltr, switches to Bahasa Melayu copy, and never flips to RTL", async () => {
    const user = userEvent.setup({ document });
    const client = createClient();

    const view = render(
      <QueryClientProvider client={client}>
        <WorkflowEditor workflowId="wf-1" />
      </QueryClientProvider>,
    );

    const heading = await view.findByRole("heading", {
      name: "Workflow Definition Editor",
    });
    const rootDirEl = heading.closest("[dir]");
    expect(rootDirEl?.getAttribute("dir")).toBe("ltr");

    await user.selectOptions(
      view.getByRole("combobox", { name: "Language" }),
      "bm",
    );

    expect(
      view.getByRole("heading", { name: "Editor Aliran Kerja" }),
    ).toBeTruthy();
    expect(
      view.getByText("Reka bentuk aliran kerja visual dengan sejarah versi"),
    ).toBeTruthy();
    expect(view.getByText("Syarat")).toBeTruthy();
    expect(view.getByText("Kelulusan")).toBeTruthy();
    expect(view.getByText("Pencetus")).toBeTruthy();
    await user.click(view.getByRole("button", { name: "Sejarah" }));
    expect(view.container.textContent).toContain("tidak boleh diubah");
    expect(rootDirEl?.getAttribute("dir")).toBe("ltr");
  });

  test("adds keyboard-accessible positioned nodes and connects them via Connect Node inspector", async () => {
    const user = userEvent.setup({ document });
    const client = createClient();

    const view = render(
      <QueryClientProvider client={client}>
        <WorkflowEditor workflowId="wf-1" />
      </QueryClientProvider>,
    );

    await view.findByRole("heading", { name: "Workflow Definition Editor" });

    await user.click(view.getByRole("button", { name: "Add Tool" }));
    await user.click(view.getByRole("button", { name: "Add Condition" }));

    const canvas = view.getByRole("grid", { name: "Workflow graph canvas" });
    const nodeButtons = Array.from(
      canvas.querySelectorAll<HTMLElement>('button[tabindex="0"]'),
    );
    expect(nodeButtons).toHaveLength(2);
    expect(nodeButtons[0]?.className).toContain("absolute");

    const targetSelect = view.getByRole("combobox", {
      name: "Select target node",
    }) as HTMLSelectElement;
    const firstTargetOption = Array.from(targetSelect.options).find(
      (opt) => opt.value.length > 0,
    );
    expect(firstTargetOption).toBeDefined();

    await user.selectOptions(targetSelect, firstTargetOption!.value);
    await user.click(view.getByRole("button", { name: "Connect Node" }));

    const edgeLines = canvas.querySelectorAll("line[role='presentation']");
    expect(edgeLines.length).toBe(1);

    const validateButton = view.getByRole("button", {
      name: "Validate workflow graph",
    }) as HTMLButtonElement;
    expect(validateButton.disabled).toBe(false);
  });

  test("undo redo layout zoom palette and list view preserve graph relationships", async () => {
    const user = userEvent.setup({ document });
    const view = render(
      <QueryClientProvider client={createClient()}>
        <WorkflowEditor workflowId="wf-1" />
      </QueryClientProvider>,
    );
    await view.findByRole("heading", { name: "Workflow Definition Editor" });
    await user.click(view.getByRole("button", { name: "Add Tool" }));
    await user.click(view.getByRole("button", { name: "Add Condition" }));
    const target = view.getByRole("combobox", {
      name: "Select target node",
    }) as HTMLSelectElement;
    await user.selectOptions(target, target.options[1]!.value);
    await user.click(view.getByRole("button", { name: "Connect Node" }));
    expect(view.getByText("2 steps · 1 connections")).toBeTruthy();
    await user.click(view.getByRole("button", { name: /^Undo$/ }));
    expect(view.getByText("2 steps · 0 connections")).toBeTruthy();
    await user.click(view.getByRole("button", { name: /^Redo$/ }));
    expect(view.getByText("2 steps · 1 connections")).toBeTruthy();
    await user.click(view.getByRole("button", { name: "Auto arrange" }));
    expect(view.getByText("2 steps · 1 connections")).toBeTruthy();
    const canvas = view.getByRole("grid", { name: "Workflow graph canvas" });
    expect(canvas.querySelectorAll("line")).toHaveLength(1);
    const nodes = Array.from(
      canvas.querySelectorAll<HTMLElement>('[aria-label^="Node "]'),
    );
    expect(nodes.map((n) => n.style.left).sort()).toEqual(
      ["234px", "24px"].sort(),
    );
    await user.click(view.getByRole("button", { name: "Zoom in" }));
    expect(
      view.getByRole("button", { name: "Reset zoom" }).textContent,
    ).toContain("125%");
    await user.click(view.getByRole("button", { name: "Reset zoom" }));
    const palette = view.getByRole("textbox", { name: "Search step types" });
    await user.type(palette, "approval");
    expect(view.queryByRole("button", { name: "Add Tool" })).toBeNull();
    expect(view.getByRole("button", { name: "Add Approval" })).toBeTruthy();
    await user.clear(palette);
    await user.click(view.getByRole("button", { name: "List view" }));
    expect(
      view.queryByRole("grid", { name: "Workflow graph canvas" }),
    ).toBeNull();
    expect(view.getByText("2 steps · 1 connections")).toBeTruthy();
    await user.click(view.getByRole("button", { name: "Canvas view" }));
    expect(
      view
        .getByRole("grid", { name: "Workflow graph canvas" })
        .querySelectorAll("line"),
    ).toHaveLength(1);
  });

  test("restores and deletes a specific version from the version history list", async () => {
    const user = userEvent.setup({ document });
    const client = createClient();

    const view = render(
      <QueryClientProvider client={client}>
        <WorkflowEditor workflowId="wf-1" />
      </QueryClientProvider>,
    );

    await view.findByRole("heading", { name: "Workflow Definition Editor" });

    await user.click(view.getByRole("button", { name: "History" }));
    const restoreV1 = await view.findByRole("button", {
      name: "Restore version 1",
    });
    const deleteV1 = view.getByRole("button", { name: "Delete version 1" });
    const restoreV2 = view.getByRole("button", {
      name: "Restore version 2",
    }) as HTMLButtonElement;
    expect(restoreV2.disabled).toBe(true);

    await user.click(restoreV1);
    await waitFor(() => {
      expect(
        requests.some(
          (req) =>
            req.method === "POST" &&
            req.url === "/api/automation/workflows/wf-1/revisions/1/restore",
        ),
      ).toBe(true);
    });

    await user.click(deleteV1);
    await user.click(view.getByRole("button", { name: "Confirm delete" }));
    await waitFor(() => {
      expect(
        requests.some(
          (req) =>
            req.method === "POST" &&
            req.url === "/api/automation/workflows/wf-1/revisions/1/delete",
        ),
      ).toBe(true);
    });
  });

  test("nested routine, goal and history UI follows the shared language without changing user text", async () => {
    const user = userEvent.setup({ document });
    const router = createRouter({
      routeTree: createRootRoute({ component: AutomationPage }),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    const view = render(
      <QueryClientProvider client={createClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await view.findByText("Invoice Approval");
    await user.click(view.getByRole("tab", { name: "Scheduled Routines" }));
    expect(await view.findByText("Original: prepare the report.")).toBeTruthy();
    expect(view.getByRole("button", { name: "Paused" })).toBeTruthy();
    act(() => setUiLanguage("bm"));
    expect(
      view.getByRole("tab", { name: "Rutin Berjadual", selected: true }),
    ).toBeTruthy();
    expect(view.getByRole("button", { name: "Dijeda" })).toBeTruthy();
    expect(view.getByText(/0 9 \* \* 1-5/)).toBeTruthy();
    expect(view.queryByRole("button", { name: "Paused" })).toBeNull();
    await user.click(view.getByRole("tab", { name: "Sejarah Rutin" }));
    expect(await view.findByText("Berjaya")).toBeTruthy();
    await user.click(view.getByRole("button", { name: "Lihat log" }));
    expect(await view.findByText(/Mengikut jadual/)).toBeTruthy();
    await user.click(view.getByRole("tab", { name: "Matlamat Bot" }));
    expect(await view.findByText("Belum ada matlamat")).toBeTruthy();
    await user.click(
      view.getAllByRole("button", { name: "Matlamat baharu" })[0],
    );
    expect(await view.findByRole("dialog")).toBeTruthy();
    expect(view.getByText("Kriteria kejayaan")).toBeTruthy();
    act(() => setUiLanguage("en"));
    expect(view.getByText("Success criteria")).toBeTruthy();
    expect(view.queryByText("Kriteria kejayaan")).toBeNull();
  });

  test("AutomationPage renders semantic section (no nested main), 3-tab Automation Hub, and shows HTTP 400 graph validation errors", async () => {
    const user = userEvent.setup({ document });
    const client = createClient();

    const view = render(
      <QueryClientProvider client={client}>
        <AutomationPage />
      </QueryClientProvider>,
    );

    expect(await view.findByText("Invoice Approval")).toBeTruthy();
    expect(view.container.querySelector("main")).toBeNull();
    expect(view.container.querySelector("section")).not.toBeNull();

    expect(
      view.queryByRole("heading", { name: "Workflow Definition Editor" }),
    ).toBeNull();
    expect(requests.some((req) => req.url.endsWith("/validate"))).toBe(false);

    const tablist = view.getByRole("tablist", {
      name: "Automation Hub sections",
    });
    expect(tablist).toBeTruthy();
    expect(
      view.getByRole("tab", { name: "Workflows", selected: true }),
    ).toBeTruthy();
    expect(
      view.getByRole("tab", { name: "Scheduled Routines", selected: false }),
    ).toBeTruthy();
    expect(
      view.getByRole("tab", { name: "Bot Goals", selected: false }),
    ).toBeTruthy();

    await user.click(view.getByRole("button", { name: /Invoice Approval/ }));
    expect(
      await view.findByRole("heading", { name: "Workflow Definition Editor" }),
    ).toBeTruthy();
    await user.click(view.getByRole("button", { name: "Add Tool" }));
    await user.click(
      view.getByRole("button", { name: "Validate workflow graph" }),
    );
    expect(await view.findByText(/disconnected_node/)).toBeTruthy();
    const validated = requests.find(
      (req) => req.url === "/api/automation/validate",
    );
    expect(validated).toBeDefined();
    const validatedBody = (validated?.body ?? {}) as {
      graph?: { nodes?: unknown[] };
    };
    expect(validatedBody.graph?.nodes?.length).toBe(1);
  });
});
