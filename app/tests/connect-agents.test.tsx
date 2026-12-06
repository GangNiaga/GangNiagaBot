import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AgentConnectionCatalog } from "@/components/connections/connect-agents-page";
import { setUiLanguage } from "@/lib/ui-language";

const originalFetch = globalThis.fetch;
beforeAll(() => GlobalRegistrator.register({ url: "http://localhost:3010/" }));
afterEach(() => {
  cleanup();
  setUiLanguage("en");
  globalThis.fetch = originalFetch;
});
afterAll(() => GlobalRegistrator.unregister());

test("catalogue filters and registers the selected external agent", async () => {
  const user = userEvent.setup({ document });
  const names: string[] = [];
  const view = render(
    <AgentConnectionCatalog
      admin={false}
      onRegister={(name) => names.push(name)}
      mcpAction={<span>Manage plugins</span>}
    />,
  );
  expect(
    view.getByRole("button", { name: "Connect Hermes Agent" }),
  ).toBeTruthy();
  await user.type(
    view.getByRole("textbox", { name: "Search agents" }),
    "codex",
  );
  expect(
    view.queryByRole("button", { name: "Connect Hermes Agent" }),
  ).toBeNull();
  await user.click(view.getByRole("button", { name: "Connect Codex" }));
  expect(view.queryByRole("button", { name: "Inspect Runtime" })).toBeNull();
  await user.click(view.getByRole("button", { name: "Register external Bot" }));
  expect(names).toEqual(["Codex"]);
  await user.click(view.getByRole("button", { name: "Back to all agents" }));
  expect(view.getByRole("button", { name: "Connect Codex" })).toBeTruthy();
});

test("MCP uses existing plugin controls and never promises an inbound endpoint", async () => {
  const user = userEvent.setup({ document });
  const view = render(
    <AgentConnectionCatalog
      admin={true}
      onRegister={() => {
        throw new Error("unexpected registration");
      }}
      mcpAction={<button type="button">Manage plugins</button>}
    />,
  );
  await user.click(view.getByRole("button", { name: "Connect Custom MCP" }));
  expect(view.getByRole("button", { name: "Manage plugins" })).toBeTruthy();
  expect(
    view.queryByRole("button", { name: "Register external Bot" }),
  ).toBeNull();
  expect(view.getByText(/does not expose a public/)).toBeTruthy();
});

test("admin inspection uses existing ACP route and reports success only for a valid response", async () => {
  const user = userEvent.setup({ document });
  const requests: Array<{ url: string; body: unknown }> = [];
  globalThis.fetch = Object.assign(
    async (url: RequestInfo | URL, init?: RequestInit) => {
      requests.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return Response.json({
        runtimeId: "configured-adapter",
        protocolVersion: "1.0",
        advertised: ["tools"],
      });
    },
    { preconnect: originalFetch.preconnect },
  );
  const view = render(
    <AgentConnectionCatalog
      admin={true}
      onRegister={() => {}}
      mcpAction={null}
    />,
  );
  await user.click(view.getByRole("button", { name: "Connect Hermes Agent" }));
  await user.type(
    view.getByRole("textbox", { name: "Configured runtime ID" }),
    "configured-adapter",
  );
  await user.click(view.getByRole("button", { name: "Inspect Runtime" }));
  expect(
    await view.findByText("Inspection succeeded: configured-adapter"),
  ).toBeTruthy();
  expect(requests).toEqual([
    { url: "/api/acp/inspect", body: { runtimeId: "configured-adapter" } },
  ]);
});

test("missing runtime is not displayed as connected", async () => {
  const user = userEvent.setup({ document });
  globalThis.fetch = Object.assign(
    async () => Response.json({ error: "missing" }, { status: 404 }),
    { preconnect: originalFetch.preconnect },
  );
  const view = render(
    <AgentConnectionCatalog
      admin={true}
      onRegister={() => {}}
      mcpAction={null}
    />,
  );
  await user.click(view.getByRole("button", { name: "Connect Claude Code" }));
  await user.type(
    view.getByRole("textbox", { name: "Configured runtime ID" }),
    "missing",
  );
  await user.click(view.getByRole("button", { name: "Inspect Runtime" }));
  expect(await view.findByRole("alert")).toBeTruthy();
  expect(view.queryByText(/Inspection succeeded/)).toBeNull();
});

test("BM updates an already-open runtime inspection notice without sending another request", async () => {
  const user = userEvent.setup({ document });
  let requests = 0;
  globalThis.fetch = Object.assign(
    async () => {
      requests += 1;
      return Response.json({ error: "unconfigured" }, { status: 404 });
    },
    { preconnect: originalFetch.preconnect },
  );
  const view = render(
    <AgentConnectionCatalog admin onRegister={() => {}} mcpAction={null} />,
  );
  await user.click(view.getByRole("button", { name: "Connect Claude Code" }));
  await user.type(
    view.getByRole("textbox", { name: "Configured runtime ID" }),
    "unconfigured",
  );
  await user.click(view.getByRole("button", { name: "Inspect Runtime" }));
  expect((await view.findByRole("alert")).textContent).toContain(
    "Runtime or ACP endpoint is not configured.",
  );
  act(() => setUiLanguage("bm"));
  expect(
    await view.findByRole("region", { name: "Persediaan Claude Code" }),
  ).toBeTruthy();
  expect(view.getByRole("button", { name: "Semak persekitaran" })).toBeTruthy();
  expect(view.getByRole("alert").textContent).toContain(
    "Persekitaran atau titik akhir ACP belum disediakan.",
  );
  expect(requests).toBe(1);
});
