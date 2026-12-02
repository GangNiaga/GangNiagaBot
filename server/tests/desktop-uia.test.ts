import { describe, expect, test } from "bun:test";
import { botSeat } from "../src/computer/computer-key";
import {
  DesktopUIABridge,
  desktop_click_element,
} from "../src/computer/desktop-uia";
import type { ComputerGateway } from "../src/computer/gateway";
import { createHeadlessComputerTools } from "../src/computer/headless-tools";

const mockGateway = {
  seatFor: async (botId: string, _personId: string) => botSeat(botId),
} as unknown as ComputerGateway;

describe("DesktopUIABridge Primitives", () => {
  test("instantiates with default configuration", () => {
    const bridge = new DesktopUIABridge();
    expect(bridge).toBeDefined();
    expect(typeof bridge.clickElement).toBe("function");
    expect(typeof bridge.typeText).toBe("function");
    expect(typeof bridge.readTable).toBe("function");
    expect(typeof bridge.captureWindow).toBe("function");
    expect(typeof bridge.focusWindow).toBe("function");
  });

  test("executes via WebBridge when daemon is available", async () => {
    const customFetch = (async (
      _url: string | URL | Request,
      init?: RequestInit,
    ) => {
      const body = JSON.parse(String(init?.body || "{}"));
      if (body.action === "desktop_click_element") {
        return new Response(
          JSON.stringify({
            ok: true,
            action: body.action,
            data: {
              clicked: true,
              method: "WebBridgeUIA",
              selector: body.args.selector,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (body.action === "desktop_type_text") {
        return new Response(
          JSON.stringify({
            ok: true,
            action: body.action,
            data: {
              typed: true,
              method: "WebBridgeValue",
              selector: body.args.selector,
              text: body.args.text,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (body.action === "desktop_read_table") {
        return new Response(
          JSON.stringify({
            ok: true,
            action: body.action,
            data: {
              headers: ["DocNo", "Date", "Customer", "Amount"],
              rows: [["INV-001", "2026-11-17", "SME Mart", 1250.5]],
              rowCount: 1,
              columnCount: 4,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (body.action === "desktop_capture_window") {
        return new Response(
          JSON.stringify({
            ok: true,
            action: body.action,
            data: {
              bounds: { x: 0, y: 0, width: 1024, height: 768 },
              image: "data:image/png;base64,mockpngdata",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (body.action === "desktop_focus_window") {
        return new Response(
          JSON.stringify({
            ok: true,
            action: body.action,
            data: {
              focused: true,
              handle: 998877,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("{}", { status: 404 });
    }) as unknown as typeof fetch;

    const bridge = new DesktopUIABridge({
      webBridgeUrl: "http://127.0.0.1:10087",
      apiKey: "test-key-123",
      customFetch,
    });

    // 1. click
    const clickRes = await bridge.clickElement(
      "AutoCount Accounting",
      "btnSave",
      "Save",
    );
    expect(clickRes.ok).toBe(true);
    expect(clickRes.source).toBe("webbridge");
    expect(clickRes.data?.clicked).toBe(true);

    // 2. type
    const typeRes = await bridge.typeText(
      "SQL Accounting",
      "txtSearch",
      "INV-2026",
    );
    expect(typeRes.ok).toBe(true);
    expect(typeRes.source).toBe("webbridge");
    expect(typeRes.data?.typed).toBe(true);
    expect(typeRes.data?.text).toBe("INV-2026");

    // 3. read table
    const tableRes = await bridge.readTable(
      "AutoCount Accounting",
      "gridJournal",
    );
    expect(tableRes.ok).toBe(true);
    expect(tableRes.source).toBe("webbridge");
    expect(tableRes.data?.rowCount).toBe(1);
    expect(tableRes.data?.headers).toEqual([
      "DocNo",
      "Date",
      "Customer",
      "Amount",
    ]);

    // 4. capture
    const captureRes = await bridge.captureWindow("AutoCount Accounting");
    expect(captureRes.ok).toBe(true);
    expect(captureRes.source).toBe("webbridge");
    expect(captureRes.data?.image).toContain("mockpngdata");

    // 5. focus
    const focusRes = await bridge.focusWindow("Excel");
    expect(focusRes.ok).toBe(true);
    expect(focusRes.source).toBe("webbridge");
    expect(focusRes.data?.focused).toBe(true);
  });

  test("falls back to PowerShell runner when WebBridge is unreachable", async () => {
    // Failing fetch simulates offline WebBridge
    const customFetch = (async () => {
      throw new Error("ECONNREFUSED 127.0.0.1:10087");
    }) as unknown as typeof fetch;

    const customPowerShellRunner = async (script: string) => {
      if (script.includes("desktop_click_element")) {
        return {
          success: true,
          stdout: JSON.stringify({
            ok: true,
            action: "desktop_click_element",
            windowTitle: "AutoCount Accounting",
            data: {
              clicked: true,
              method: "InvokePattern",
              selector: "btnPost",
              automationId: "btnPost",
            },
          }),
          stderr: "",
          exitCode: 0,
        };
      }
      if (script.includes("desktop_type_text")) {
        return {
          success: true,
          stdout: JSON.stringify({
            ok: true,
            action: "desktop_type_text",
            windowTitle: "AutoCount Accounting",
            data: {
              typed: true,
              method: "ValuePattern",
              selector: "txtAmount",
              text: "1500.00",
            },
          }),
          stderr: "",
          exitCode: 0,
        };
      }
      if (script.includes("desktop_read_table")) {
        return {
          success: true,
          stdout: JSON.stringify({
            ok: true,
            action: "desktop_read_table",
            windowTitle: "SQL Accounting",
            data: {
              headers: ["ItemCode", "Description", "Qty", "UnitPrice"],
              rows: [
                ["ITEM-01", "Kicap Manis 500ml", 10, 4.5],
                ["ITEM-02", "Sos Tiram 350ml", 5, 6.2],
              ],
              rowCount: 2,
              columnCount: 4,
            },
          }),
          stderr: "",
          exitCode: 0,
        };
      }
      if (script.includes("desktop_capture_window")) {
        return {
          success: true,
          stdout: JSON.stringify({
            ok: true,
            action: "desktop_capture_window",
            windowTitle: "AutoCount Accounting",
            data: {
              bounds: { x: 50, y: 50, width: 800, height: 600 },
              handle: 12345,
              image: "data:image/png;base64,powershellcapture",
            },
          }),
          stderr: "",
          exitCode: 0,
        };
      }
      if (script.includes("desktop_focus_window")) {
        return {
          success: true,
          stdout: JSON.stringify({
            ok: true,
            action: "desktop_focus_window",
            windowTitle: "AutoCount Accounting",
            data: {
              handle: 12345,
              processId: 4321,
              focused: true,
            },
          }),
          stderr: "",
          exitCode: 0,
        };
      }
      return {
        success: false,
        stdout: "",
        stderr: "Unknown script",
        exitCode: 1,
      };
    };

    const bridge = new DesktopUIABridge({
      customFetch,
      customPowerShellRunner,
    });

    const clickRes = await bridge.clickElement(
      "AutoCount Accounting",
      "btnPost",
    );
    expect(clickRes.ok).toBe(true);
    expect(clickRes.source).toBe("powershell");
    expect(clickRes.data?.method).toBe("InvokePattern");

    const typeRes = await bridge.typeText(
      "AutoCount Accounting",
      "txtAmount",
      "1500.00",
    );
    expect(typeRes.ok).toBe(true);
    expect(typeRes.source).toBe("powershell");
    expect(typeRes.data?.text).toBe("1500.00");

    const tableRes = await bridge.readTable("SQL Accounting");
    expect(tableRes.ok).toBe(true);
    expect(tableRes.source).toBe("powershell");
    expect(tableRes.data?.rowCount).toBe(2);

    const captureRes = await bridge.captureWindow("AutoCount Accounting");
    expect(captureRes.ok).toBe(true);
    expect(captureRes.source).toBe("powershell");
    expect(captureRes.data?.image).toContain("powershellcapture");

    const focusRes = await bridge.focusWindow("AutoCount Accounting");
    expect(focusRes.ok).toBe(true);
    expect(focusRes.source).toBe("powershell");
    expect(focusRes.data?.focused).toBe(true);
  });

  test("standalone helper functions delegate with custom options", async () => {
    const customFetch = (async () => {
      return new Response(
        JSON.stringify({
          ok: true,
          action: "desktop_click_element",
          data: { clicked: true, method: "CustomHelper" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as unknown as typeof fetch;

    const res = await desktop_click_element("POS App", "btnCheckout", "Pay", {
      customFetch,
    });
    expect(res.ok).toBe(true);
    expect(res.source).toBe("webbridge");
    expect(res.data?.clicked).toBe(true);
  });
});

describe("Headless Tools Registration for Desktop UIA", () => {
  test("registers all 5 desktop automation tools in createHeadlessComputerTools", () => {
    const tools = createHeadlessComputerTools({
      gateway: mockGateway,
      seat: botSeat("test-bot"),
      actor: { id: "user-1", userId: "user-1" },
    });

    const toolNames = tools.map((t) => t.definition.name);

    expect(toolNames).toContain("desktop_click_element");
    expect(toolNames).toContain("desktop_type_text");
    expect(toolNames).toContain("desktop_read_table");
    expect(toolNames).toContain("desktop_capture_window");
    expect(toolNames).toContain("desktop_focus_window");

    // Check descriptions
    const clickTool = tools.find(
      (t) => t.definition.name === "desktop_click_element",
    );
    expect(clickTool?.definition.description).toContain("AutoCount");

    const typeTool = tools.find(
      (t) => t.definition.name === "desktop_type_text",
    );
    expect(typeTool?.definition.description).toContain("controls");

    const tableTool = tools.find(
      (t) => t.definition.name === "desktop_read_table",
    );
    expect(tableTool?.definition.description).toContain("records");

    const captureTool = tools.find(
      (t) => t.definition.name === "desktop_capture_window",
    );
    expect(captureTool?.definition.description).toContain("screenshot");

    const focusTool = tools.find(
      (t) => t.definition.name === "desktop_focus_window",
    );
    expect(focusTool?.definition.description).toContain("foreground");
  });

  test("executes registered desktop tools cleanly through execute() interface", async () => {
    const mockBridge = new DesktopUIABridge({
      customFetch: (async (
        _url: string | URL | Request,
        init?: RequestInit,
      ) => {
        const body = JSON.parse(String(init?.body || "{}"));
        return new Response(
          JSON.stringify({
            ok: true,
            action: body.action,
            data: { executedCleanly: true, ...body.args },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }) as unknown as typeof fetch,
    });

    const tools = createHeadlessComputerTools({
      gateway: mockGateway,
      seat: botSeat("test-bot"),
      actor: { id: "user-1", userId: "user-1" },
      desktopBridge: mockBridge,
    });

    const clickTool = tools.find(
      (t) => t.definition.name === "desktop_click_element",
    )!;
    const typeTool = tools.find(
      (t) => t.definition.name === "desktop_type_text",
    )!;
    const tableTool = tools.find(
      (t) => t.definition.name === "desktop_read_table",
    )!;
    const captureTool = tools.find(
      (t) => t.definition.name === "desktop_capture_window",
    )!;
    const focusTool = tools.find(
      (t) => t.definition.name === "desktop_focus_window",
    )!;

    const signal = new AbortController().signal;

    // 1. Execute desktop_click_element
    const clickResult = (await clickTool.execute(
      { windowTitle: "AutoCount", selector: "SaveBtn", label: "Save" },
      { toolCallId: "call-1", signal },
    )) as { ok: boolean; data?: { executedCleanly: boolean } };
    expect(clickResult.ok).toBe(true);
    expect(clickResult.data?.executedCleanly).toBe(true);

    // 2. Execute desktop_type_text
    const typeResult = (await typeTool.execute(
      { windowTitle: "Excel", selector: "FormulaBar", text: "=SUM(A1:A10)" },
      { toolCallId: "call-2", signal },
    )) as { ok: boolean; data?: { executedCleanly: boolean } };
    expect(typeResult.ok).toBe(true);
    expect(typeResult.data?.executedCleanly).toBe(true);

    // 3. Execute desktop_read_table
    const tableResult = (await tableTool.execute(
      { windowTitle: "SQL Accounting", tableSelector: "GridInvoices" },
      { toolCallId: "call-3", signal },
    )) as { ok: boolean; data?: { executedCleanly: boolean } };
    expect(tableResult.ok).toBe(true);
    expect(tableResult.data?.executedCleanly).toBe(true);

    // 4. Execute desktop_capture_window
    const captureResult = (await captureTool.execute(
      { windowTitle: "POS App" },
      { toolCallId: "call-4", signal },
    )) as { ok: boolean; data?: { executedCleanly: boolean } };
    expect(captureResult.ok).toBe(true);
    expect(captureResult.data?.executedCleanly).toBe(true);

    // 5. Execute desktop_focus_window
    const focusResult = (await focusTool.execute(
      { windowTitle: "AutoCount" },
      { toolCallId: "call-5", signal },
    )) as { ok: boolean; data?: { executedCleanly: boolean } };
    expect(focusResult.ok).toBe(true);
    expect(focusResult.data?.executedCleanly).toBe(true);
  });
});

import { createUiaElementCache } from "../src/memory/runtime";
import { createHookPerformanceTracker } from "../src/telemetry/product";

describe("Desktop UIA Observe-Plan-Batch-Verify + Cache Integration", () => {
  test("observeWindow populates UIA cache, click/type invalidates it, and executeBatch runs post-action verification", async () => {
    const actions: string[] = [];
    let currentTxtAmount = "";
    const hookTracker = createHookPerformanceTracker();
    const uiaCache = createUiaElementCache({ ttlMs: 30_000, hookTracker });

    const bridge = new DesktopUIABridge({
      uiaCache,
      hookTracker,
      customFetch: (async (
        _url: string | URL | Request,
        init?: RequestInit,
      ) => {
        const body = JSON.parse(String(init?.body || "{}")) as {
          action: string;
          args: Record<string, unknown>;
        };
        actions.push(body.action);
        if (body.action === "desktop_observe_window") {
          return new Response(
            JSON.stringify({
              ok: true,
              data: {
                observed: true,
                elements: [
                  {
                    selectorKey: "txtAmount",
                    automationId: "txtAmount",
                    controlName: "Amount",
                    value: currentTxtAmount,
                  },
                  {
                    selectorKey: "btnSave",
                    automationId: "btnSave",
                    controlName: "Save",
                  },
                ],
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (body.action === "desktop_type_text") {
          currentTxtAmount = String(body.args.text ?? "");
          return new Response(
            JSON.stringify({
              ok: true,
              data: { typed: true, text: currentTxtAmount },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response(
          JSON.stringify({ ok: true, data: { clicked: true, focused: true } }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }) as unknown as typeof fetch,
    });

    // First observe hits backend; second hits UIA cache without network
    const firstObs = await bridge.observeWindow("AutoCount Accounting");
    expect(firstObs.ok).toBe(true);
    expect(firstObs.data?.cacheHit).toBe(false);
    expect(actions).toEqual(["desktop_observe_window"]);

    const cachedObs = await bridge.observeWindow("AutoCount Accounting");
    expect(cachedObs.ok).toBe(true);
    expect(cachedObs.data?.cacheHit).toBe(true);
    expect(actions).toEqual(["desktop_observe_window"]);

    const filteredCacheHit = await bridge.observeWindow(
      "AutoCount Accounting",
      {
        filter: "txtAmount",
      },
    );
    expect(filteredCacheHit.ok).toBe(true);
    expect(filteredCacheHit.data?.cacheHit).toBe(true);
    expect(filteredCacheHit.data?.elements[0]?.selectorKey).toBe("txtAmount");
    expect(actions).toEqual(["desktop_observe_window"]);

    // Batch execution with Observe-Plan-Batch-Verify
    const batchRes = await bridge.executeBatch(
      "AutoCount Accounting",
      [
        { kind: "type", selector: "txtAmount", text: "2500.00", verify: true },
        { kind: "click", selector: "btnSave", label: "Save", verify: true },
      ],
      { stopOnError: true },
    );
    expect(batchRes.ok).toBe(true);
    expect(batchRes.data?.phase).toBe("verify");
    expect(batchRes.data?.completedSteps).toBe(2);
    expect(batchRes.data?.steps[0]?.verified).toBe(true);
    expect(batchRes.data?.steps[1]?.verified).toBe(true);

    // Fails closed if verified text mismatches post-type
    const failClick = await bridge.typeText(
      "AutoCount Accounting",
      "txtAmount",
      "999.00",
      undefined,
      { selector: "txtAmount", expectedText: "DIFFERENT_VALUE" },
    );
    expect(failClick.ok).toBe(false);
    expect(failClick.error).toContain("did not match");

    const hooks = hookTracker.stats().hooks.map((h) => h.hookName);
    expect(hooks).toContain("uia.observe_window");
    expect(hooks).toContain("uia.execute_batch");
    expect(hooks).toContain("uia.element_cache.get");
  });

  test("registers desktop_observe_window and desktop_execute_batch in createHeadlessComputerTools", () => {
    const tools = createHeadlessComputerTools({
      gateway: mockGateway,
      seat: botSeat("test-bot"),
      actor: { id: "user-1", userId: "user-1" },
    });
    const names = tools.map((t) => t.definition.name);
    expect(names).toContain("desktop_observe_window");
    expect(names).toContain("desktop_execute_batch");
  });
});

describe("Desktop UIA failure isolation and credential safety", () => {
  test("returns a refused result instead of throwing when WebBridge and PowerShell both fail", async () => {
    const customFetch = (async () => {
      throw new Error("ECONNREFUSED 127.0.0.1:10087");
    }) as unknown as typeof fetch;
    const customPowerShellRunner = async () => {
      throw new Error("powershell runner unavailable");
    };
    const bridge = new DesktopUIABridge({
      customFetch,
      customPowerShellRunner,
    });

    const res = await bridge.clickElement("AutoCount Accounting", "btnSave");

    expect(res.ok).toBe(false);
    expect(res.error).toBeDefined();
    expect(res.source).toBe("powershell");
  });

  test("falls back to PowerShell when WebBridge returns a non-ok status", async () => {
    const customFetch = (async () => {
      return new Response("bridge error", { status: 500 });
    }) as unknown as typeof fetch;
    const customPowerShellRunner = async () => ({
      success: true,
      stdout: JSON.stringify({
        ok: true,
        action: "desktop_click_element",
        windowTitle: "AutoCount Accounting",
        data: { clicked: true, method: "InvokePattern", selector: "btnSave" },
      }),
      stderr: "",
      exitCode: 0,
    });
    const bridge = new DesktopUIABridge({
      customFetch,
      customPowerShellRunner,
    });

    const res = await bridge.clickElement("AutoCount Accounting", "btnSave");

    expect(res.ok).toBe(true);
    expect(res.source).toBe("powershell");
    expect(res.data?.clicked).toBe(true);
  });

  test("falls back to PowerShell when the fetch is aborted", async () => {
    const customFetch = (async () => {
      throw new DOMException("The operation was aborted.", "AbortError");
    }) as unknown as typeof fetch;
    const customPowerShellRunner = async () => ({
      success: true,
      stdout: JSON.stringify({
        ok: true,
        action: "desktop_focus_window",
        windowTitle: "Excel",
        data: { focused: true, handle: 42 },
      }),
      stderr: "",
      exitCode: 0,
    });
    const bridge = new DesktopUIABridge({
      customFetch,
      customPowerShellRunner,
    });

    const res = await bridge.focusWindow("Excel");

    expect(res.ok).toBe(true);
    expect(res.source).toBe("powershell");
  });

  test("recovers from unparseable PowerShell output without throwing", async () => {
    const customFetch = (async () => {
      throw new Error("down");
    }) as unknown as typeof fetch;
    const customPowerShellRunner = async () => ({
      success: true,
      stdout: "garbage output\nnot json either",
      stderr: "",
      exitCode: 0,
    });
    const bridge = new DesktopUIABridge({
      customFetch,
      customPowerShellRunner,
    });

    const res = await bridge.clickElement("AutoCount Accounting", "btnPost");

    expect(res).toBeDefined();
    expect(res.source).toBe("powershell");
  });

  test("never leaks the WebBridge API key in error results", async () => {
    const secret = "gwb_api_key_must_not_appear_in_errors";
    const customFetch = (async () => {
      throw new Error("down");
    }) as unknown as typeof fetch;
    const bridge = new DesktopUIABridge({
      webBridgeUrl: "http://127.0.0.1:10087",
      apiKey: secret,
      customFetch,
    });

    const res = await bridge.clickElement("AutoCount Accounting", "btnSave");

    expect(res.ok).toBe(false);
    expect(res.error).not.toContain(secret);
    expect(JSON.stringify(res)).not.toContain(secret);
  });
});
