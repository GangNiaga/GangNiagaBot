import { describe, expect, test } from "bun:test";
import type { RuntimeModel } from "../src/copilot";
import { createModelCompleter } from "../src/routing/model";
import type { AgentModelPolicy } from "../src/routing/model-policy";

/**
 * SEC-01: the model allowlist is a gate on the model that may be called.
 *
 * The deployment's own credential is the only one that can serve the deployment's own model, so the
 * gate is applied before the call rather than by handing the request to another credential path.
 * These tests drive the gate through the public completer with a fetch that records what was asked.
 */

type Recorded = { url: string; body: { model?: unknown } };

function runtimeModel(overrides: Partial<RuntimeModel> = {}): RuntimeModel {
  return {
    provider: "openai",
    defaultModel: "gpt-4o",
    ...overrides,
  } as RuntimeModel;
}

function policy(overrides: Partial<AgentModelPolicy> = {}): AgentModelPolicy {
  return {
    primary: { accountId: "default", modelId: "openai/gpt-4o" },
    fallbacks: [],
    allowPaidFallback: false,
    maxRunCostMinor: 0,
    currency: "USD",
    ...overrides,
  };
}

function completerWith(
  model: RuntimeModel,
  modelPolicy: AgentModelPolicy | null,
  fastModel?: string,
) {
  return createModelCompleter({
    model,
    resolveApiKey: async () => "test-key",
    fastModel,
    ...(modelPolicy
      ? { resolveModelPolicy: async () => modelPolicy }
      : { resolveModelPolicy: async () => null }),
  });
}

describe("SEC-01: the model allowlist gates the model that is called", () => {
  test("calls the deployment model when the allowlist names it", async () => {
    const calls: Recorded[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      calls.push({
        url: String(url),
        body: init?.body ? JSON.parse(String(init.body)) : {},
      });
      return Response.json({ choices: [{ message: { content: "allowed" } }] });
    }) as typeof fetch;
    try {
      const complete = completerWith(runtimeModel(), policy());
      const answer = await complete("hello");
      expect(answer).toBe("allowed");
      expect(calls).toHaveLength(1);
      expect(calls[0]!.body.model).toBe("gpt-4o");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("refuses a model the allowlist leaves out, and asks for nothing", async () => {
    const calls: Recorded[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      calls.push({
        url: String(url),
        body: init?.body ? JSON.parse(String(init.body)) : {},
      });
      return Response.json({
        choices: [{ message: { content: "should not happen" } }],
      });
    }) as typeof fetch;
    try {
      const complete = completerWith(
        runtimeModel(),
        policy({
          primary: { accountId: "default", modelId: "openai/some-other-model" },
        }),
      );
      await expect(complete("hello")).rejects.toThrow();
      expect(calls).toHaveLength(0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("a fast model outside the allowlist is not called", async () => {
    const calls: Recorded[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      calls.push({
        url: String(url),
        body: init?.body ? JSON.parse(String(init.body)) : {},
      });
      return Response.json({ choices: [{ message: { content: "allowed" } }] });
    }) as typeof fetch;
    try {
      const complete = completerWith(
        runtimeModel(),
        policy({ primary: { accountId: "default", modelId: "openai/gpt-4o" } }),
        "openai/gpt-4o-mini",
      );
      await complete("hello");
      expect(calls.map((call) => call.body.model)).toEqual(["gpt-4o"]);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("no allowlist means the deployment model is called as before", async () => {
    const calls: Recorded[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      calls.push({
        url: String(url),
        body: init?.body ? JSON.parse(String(init.body)) : {},
      });
      return Response.json({
        choices: [{ message: { content: "unrestricted" } }],
      });
    }) as typeof fetch;
    try {
      const complete = completerWith(runtimeModel(), null);
      const answer = await complete("hello");
      expect(answer).toBe("unrestricted");
      expect(calls[0]!.body.model).toBe("gpt-4o");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("an allowlist with no usable entry refuses every model", async () => {
    const calls: Recorded[] = [];
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (
      url: string | URL | Request,
      init?: RequestInit,
    ) => {
      calls.push({
        url: String(url),
        body: init?.body ? JSON.parse(String(init.body)) : {},
      });
      return Response.json({
        choices: [{ message: { content: "should not happen" } }],
      });
    }) as typeof fetch;
    try {
      const empty = policy({
        primary: { accountId: "", modelId: "" },
        fallbacks: [],
      });
      const complete = completerWith(runtimeModel(), empty);
      await expect(complete("hello")).rejects.toThrow();
      expect(calls).toHaveLength(0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
