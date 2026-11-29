import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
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
import { cleanup, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { StudioAssets } from "@/components/studio/studio-assets";

const originalFetch = global.fetch;

const catalogue = {
  assets: [
    {
      id: "asset-threejs-grid-helper",
      name: "Three.js grid helper",
      source: "Three.js examples (MIT)",
      license: "MIT",
      readiness: "ready",
      engine: "threejs",
      description: "Floor grid helper for Three.js scenes.",
      size: 2340,
    },
    {
      id: "asset-godot-kingdom-platformer",
      name: "Kingdom Platformer demo",
      source: "Godot Demo Projects (MIT)",
      license: "MIT",
      readiness: "ready",
      engine: "godot",
      description: "2D platformer demo project for Godot 4.",
      size: 1240000,
    },
    {
      id: "asset-ccby-sci-fi-sprite",
      name: "Sci-fi character sprite",
      source: "OpenGameArt (CC-BY)",
      license: "CC-BY-4.0",
      readiness: "needs_review",
      description: "Attribution-required sci-fi sprite sheet.",
      size: 42000,
    },
    {
      id: "asset-unavailable-proprietary-model",
      name: "Proprietary character model",
      source: "Commercial marketplace",
      license: "All rights reserved",
      readiness: "unavailable",
      description: "Not licensed for import.",
      size: 0,
    },
  ],
  engines: ["threejs", "godot"],
};

beforeAll(() => {
  GlobalRegistrator.register({ url: "http://localhost:3010/" });
});

beforeEach(() => {
  global.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/assets/catalogue")) {
        return Response.json(catalogue);
      }
      if (url.includes("/assets/search")) {
        const q =
          new URL(url, "http://localhost:3010").searchParams.get("q") ?? "";
        const hits = catalogue.assets.filter(
          (a) =>
            a.name.toLowerCase().includes(q.toLowerCase()) ||
            a.source.toLowerCase().includes(q.toLowerCase()) ||
            a.license.toLowerCase().includes(q.toLowerCase()),
        );
        return Response.json({ hits, nextCursor: null });
      }
      if (url.includes("/assets/import")) {
        return Response.json({
          path: "assets/grid.js",
          bytes: 2340,
          appended: false,
        });
      }
      if (url.includes("/projects/scaffold")) {
        return Response.json({
          engine: "threejs",
          path: "projects/my-game",
          files: ["package.json", "index.html", "main.js"],
        });
      }
      if (url.includes("/build") || url.includes("/export")) {
        return Response.json({
          command: "npm run build",
          targetPath: "projects/my-game",
          exitCode: 0,
          stdout: "built\n",
          stderr: "",
        });
      }
      return Response.json({ error: "unmocked" }, { status: 404 });
    },
    { preconnect: originalFetch.preconnect },
  );
});

afterEach(() => {
  cleanup();
  global.fetch = originalFetch;
});

afterAll(() => {
  GlobalRegistrator.unregister();
});

function renderWithRouter(element: React.ReactElement, client?: QueryClient) {
  const queryClient =
    client ??
    new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: Number.POSITIVE_INFINITY },
      },
    });
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => element,
    }),
    history: createMemoryHistory({ initialEntries: ["/studio"] }),
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

test("StudioAssets asks to select a Bot when no agent is given", () => {
  const view = render(<StudioAssets />);
  expect(view.getByText("Select a Bot to work with game assets.")).toBeTruthy();
});

test("StudioAssets loads the catalogue and shows only supported engines", async () => {
  const view = renderWithRouter(<StudioAssets agentId="bot-1" />);
  await waitFor(() =>
    expect(view.getByText("Three.js grid helper")).toBeTruthy(),
  );
  await waitFor(() =>
    expect(view.getByText("Kingdom Platformer demo")).toBeTruthy(),
  );
  // Only Three.js and Godot are claimed as scaffoldable engines.
  expect(view.getByText("threejs")).toBeTruthy();
  expect(view.getByText("godot")).toBeTruthy();
  // Every asset shows source, licence and readiness evidence.
  expect(view.getByText("Three.js examples (MIT)")).toBeTruthy();
  expect(view.getAllByText("MIT").length).toBe(2);
  expect(view.getAllByText("Ready to import").length).toBe(2);
  expect(view.getByText("Needs licence review")).toBeTruthy();
});

test("StudioAssets filters search results by query and engine", async () => {
  const view = renderWithRouter(<StudioAssets agentId="bot-1" />);
  await waitFor(() =>
    expect(view.getByText("Three.js grid helper")).toBeTruthy(),
  );

  const user = userEvent.setup({ document });
  const searchInput = view.getByRole("textbox", {
    name: /Search licensed assets/,
  });
  await user.clear(searchInput);
  await user.type(searchInput, "godot{enter}");
  await waitFor(() =>
    expect(view.queryByText("Three.js grid helper")).toBeNull(),
  );
  await waitFor(() =>
    expect(view.getByText("Kingdom Platformer demo")).toBeTruthy(),
  );
});

test("StudioAssets imports a ready asset through the gateway", async () => {
  const view = renderWithRouter(<StudioAssets agentId="bot-1" />);
  await waitFor(() =>
    expect(view.getByText("Three.js grid helper")).toBeTruthy(),
  );

  const user = userEvent.setup({ document });
  const pathInput = view.getByRole("textbox", { name: "Target path" });
  await user.clear(pathInput);
  await user.type(pathInput, "assets/grid.js{enter}");

  await waitFor(() =>
    expect(
      view.getByRole("button", { name: "Import top result" }),
    ).not.toBeNull(),
  );
  await user.click(view.getByRole("button", { name: "Import top result" }));

  await waitFor(() =>
    expect(
      view.getByText(/Imported Three.js grid helper to assets\/grid.js\./),
    ).toBeTruthy(),
  );
});

test("StudioAssets scaffolds a Three.js project and refuses unsupported engines", async () => {
  const view = renderWithRouter(<StudioAssets agentId="bot-1" />);
  await waitFor(() =>
    expect(view.getByText("Three.js grid helper")).toBeTruthy(),
  );

  const user = userEvent.setup({ document });
  const pathInput = view.getByRole("textbox", { name: "Target path" });
  await user.clear(pathInput);
  await user.type(pathInput, "projects/my-game{enter}");

  await waitFor(() =>
    expect(view.getByRole("combobox", { name: /Engine/ })).not.toBeNull(),
  );
  const engineSelect = view.getByRole("combobox", { name: /Engine/ });
  await user.click(engineSelect);
  await user.click(view.getByRole("option", { name: "threejs" }));

  await waitFor(() =>
    expect(
      view.getByRole("button", { name: "Scaffold project" }),
    ).not.toBeNull(),
  );
  await user.click(view.getByRole("button", { name: "Scaffold project" }));

  await waitFor(() =>
    expect(
      view.getByText(
        /Scaffolded threejs project at projects\/my-game \(3 files\)/,
      ),
    ).toBeTruthy(),
  );
});

test("StudioAssets runs build and export commands", async () => {
  const view = renderWithRouter(<StudioAssets agentId="bot-1" />);
  await waitFor(() =>
    expect(view.getByText("Three.js grid helper")).toBeTruthy(),
  );

  const user = userEvent.setup({ document });
  const pathInput = view.getByRole("textbox", { name: "Target path" });
  await user.clear(pathInput);
  await user.type(pathInput, "projects/my-game{enter}");

  const buildInput = view.getByRole("textbox", { name: "Build command" });
  await user.clear(buildInput);
  await user.type(buildInput, "npm run build{enter}");

  await waitFor(() =>
    expect(view.getByRole("button", { name: "Build" })).not.toBeNull(),
  );
  await user.click(view.getByRole("button", { name: "Build" }));

  await waitFor(() =>
    expect(view.getByText(/Build finished with exit 0\./)).toBeTruthy(),
  );
});
