import { describe, expect, test } from "bun:test";
import type { CDPSession } from "playwright";
import {
  ALLOWED_CDP_METHODS,
  AmbiguousTargetError,
  CdpMethodRefusedError,
  ChangedContentError,
  MissingElementError,
  restrict,
  UnknownEffectError,
} from "../src/cdp";

/** A CDPSession that records every method sent to it. */
function recording() {
  const sent: { method: string; params: unknown }[] = [];
  const client: CDPSession = {
    send: async (method: string, params?: unknown) => {
      sent.push({ method, params });
    },
    on: () => {},
    once: () => {},
    removeListener: () => {},
    removeAllListeners: () => {},
    detach: async () => {},
  } as unknown as CDPSession;
  return { client, sent };
}

describe("the CDP allowlist", () => {
  test("every method actually used is on it", () => {
    for (const method of [
      "Page.startScreencast",
      "Page.stopScreencast",
      "Page.screencastFrameAck",
      "Input.dispatchMouseEvent",
      "Input.dispatchKeyEvent",
      "Input.insertText",
      "Fetch.enable",
      "Fetch.disable",
      "Fetch.failRequest",
      "Fetch.continueRequest",
      "Browser.getVersion",
      "Network.setUserAgentOverride",
      "Runtime.evaluate",
      "Target.attachToTarget",
      "Target.detachFromTarget",
      "Target.getTargetInfo",
      "Target.getTargets",
      "Target.sendMessageToTarget",
      "Target.setAutoAttach",
      "ServiceWorker.enable",
      "ServiceWorker.startWorker",
      "Debugger.enable",
      "Debugger.disable",
      "Debugger.getScriptSource",
      "Runtime.runIfWaitingForDebugger",
    ]) {
      expect(ALLOWED_CDP_METHODS.has(method)).toBe(true);
    }
  });

  test("a method nothing uses is not on it", () => {
    expect(ALLOWED_CDP_METHODS.has("Page.navigate")).toBe(false);
    expect(ALLOWED_CDP_METHODS.has("DOM.getDocument")).toBe(false);
    expect(ALLOWED_CDP_METHODS.has("Network.enable")).toBe(false);
    expect(ALLOWED_CDP_METHODS.has("Runtime.callFunctionOn")).toBe(false);
  });
});

describe("a restricted CDP session", () => {
  test("sends an allowlisted method through", async () => {
    const { client, sent } = recording();
    const restricted = restrict(client);
    await restricted.send("Page.screencastFrameAck", { sessionId: 1 });
    expect(sent).toEqual([
      { method: "Page.screencastFrameAck", params: { sessionId: 1 } },
    ]);
  });

  test("refuses a method not on the allowlist", async () => {
    const { client } = recording();
    const restricted = restrict(client);
    let error: unknown;
    try {
      await restricted.send("Page.navigate", { url: "https://evil.example" });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(CdpMethodRefusedError);
    expect((error as CdpMethodRefusedError).method).toBe("Page.navigate");
    expect(String(error)).toContain("Page.navigate");
  });

  test("still forwards every other session method", () => {
    const { client } = recording();
    const restricted = restrict(client);
    expect(typeof restricted.on).toBe("function");
    expect(typeof restricted.detach).toBe("function");
    restricted.on("Page.screencastFrame", () => {});
    expect((client as { on: () => void }).on).toBeDefined();
  });
});

describe("typed diagnostics errors", () => {
  test("MissingElementError names the ref", () => {
    const error = new MissingElementError("e5");
    expect(error.name).toBe("MissingElementError");
    expect(error.ref).toBe("e5");
    expect(String(error)).toContain("e5");
  });

  test("AmbiguousTargetError names the description", () => {
    const error = new AmbiguousTargetError('the button labelled "Submit"');
    expect(error.name).toBe("AmbiguousTargetError");
    expect(error.description).toBe('the button labelled "Submit"');
  });

  test("ChangedContentError carries both revisions", () => {
    const error = new ChangedContentError(3, 7);
    expect(error.name).toBe("ChangedContentError");
    expect(error.seenRevision).toBe(3);
    expect(error.currentRevision).toBe(7);
    expect(String(error)).toContain("3");
    expect(String(error)).toContain("7");
  });

  test("UnknownEffectError names the action", () => {
    const error = new UnknownEffectError("submit");
    expect(error.name).toBe("UnknownEffectError");
    expect(error.action).toBe("submit");
  });
});
