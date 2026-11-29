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
import { cleanup, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RuntimeSettings } from "@/components/bot-profile/runtime-settings";

const originalFetch = globalThis.fetch;

beforeAll(() => {
  GlobalRegistrator.register({ url: "http://localhost:3010/" });
});

afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});

afterAll(() => {
  GlobalRegistrator.unregister();
});

describe("RuntimeSettings behavioral suite", () => {
  const requests: Array<{ url: string; method: string; body: unknown }> = [];

  beforeEach(() => {
    requests.length = 0;
    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        const method = init?.method ?? "GET";
        const body =
          typeof init?.body === "string" ? JSON.parse(init.body) : null;
        requests.push({ url, method, body });

        if (url === "/api/acp/inspect") {
          if (body?.runtimeId === "missing") {
            return Response.json(
              { error: "Runtime not configured." },
              { status: 404 },
            );
          }
          return Response.json({
            runtimeId: body?.runtimeId ?? "claude-acp",
            protocolVersion: "1.0",
            advertised: ["tools", "streaming"],
          });
        }
        if (url === "/api/acp/start") {
          return Response.json({
            runtimeId: body?.runtimeId ?? "claude-acp",
            sessionId: "sess-42",
            pid: 9001,
          });
        }
        return Response.json({ error: "not found" }, { status: 404 });
      },
      { preconnect: originalFetch.preconnect },
    );
  });

  test("switches between Built-in and ACP modes cleanly", async () => {
    const user = userEvent.setup({ document });
    const view = render(<RuntimeSettings />);

    const builtinRadio = view.getByRole("radio", { name: "Built-in" });
    const acpRadio = view.getByRole("radio", { name: "ACP" });

    expect(builtinRadio.getAttribute("aria-checked")).toBe("true");
    expect(acpRadio.getAttribute("aria-checked")).toBe("false");
    expect(view.queryByRole("textbox", { name: "Runtime id" })).toBeNull();

    await user.click(acpRadio);

    expect(acpRadio.getAttribute("aria-checked")).toBe("true");
    expect(view.getByRole("textbox", { name: "Runtime id" })).toBeTruthy();

    await user.click(builtinRadio);

    expect(builtinRadio.getAttribute("aria-checked")).toBe("true");
    expect(view.queryByRole("textbox", { name: "Runtime id" })).toBeNull();
  });

  test("probes ACP capabilities and starts a runtime session using generated IDs", async () => {
    const user = userEvent.setup({ document });
    const view = render(<RuntimeSettings />);

    await user.click(view.getByRole("radio", { name: "ACP" }));

    const input = view.getByRole("textbox", { name: "Runtime id" });
    await user.type(input, "claude-acp");

    await user.click(view.getByRole("button", { name: "Inspect Runtime" }));
    expect(await view.findByText(/"protocolVersion": "1.0"/)).toBeTruthy();
    expect(view.container.textContent).toContain("streaming");

    await user.click(view.getByRole("button", { name: "Start Runtime" }));
    expect(await view.findByText("Session sess-42 (pid 9001)")).toBeTruthy();

    const startReq = requests.find((req) => req.url === "/api/acp/start");
    expect(startReq).toBeDefined();
    const startBody = startReq?.body as {
      runtimeId: string;
      runId: string;
      threadId: string;
    };
    expect(startBody.runtimeId).toBe("claude-acp");
    expect(startBody.runId.length).toBeGreaterThan(10);
    expect(startBody.threadId.length).toBeGreaterThan(10);
    expect(startBody.runId).not.toBe(startBody.threadId);
  });

  test("displays server error alert when probing an unconfigured ACP runtime", async () => {
    const user = userEvent.setup({ document });
    const view = render(<RuntimeSettings initialMode="acp" />);

    const input = view.getByRole("textbox", { name: "Runtime id" });
    await user.type(input, "missing");

    await user.click(view.getByRole("button", { name: "Inspect Runtime" }));

    const alert = await view.findByRole("alert");
    expect(alert.textContent).toContain("Runtime not configured.");
  });
});
