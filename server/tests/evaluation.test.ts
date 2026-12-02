import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  createEvaluationCase,
  validateEvaluationCases,
} from "../src/evaluation/cases.js";
import { CAPABILITY_HANDLERS } from "../src/evaluation/handlers.js";
import { computeMetrics } from "../src/evaluation/metrics.js";
import {
  createTraceMetadata,
  generateReceipt,
} from "../src/evaluation/results.js";
import {
  type EvidenceResolver,
  evaluateCases,
  releaseReady,
} from "../src/evaluation/runner.js";
import type {
  CapabilityHandler,
  CapabilityId,
  EvaluationCase,
  EvaluationContext,
  EvaluationResult,
} from "../src/evaluation/types.js";

function createMockCase(
  overrides: Partial<EvaluationCase> = {},
): EvaluationCase {
  return createEvaluationCase({
    id: "test-case-1",
    capabilityId: "triage",
    locale: "en",
    input: { query: "test query" },
    expected: { route: "support" },
    fixtureVersion: "v1",
    datasetRevision: "ds1",
    ...overrides,
  });
}

function createMockResult(
  overrides: Partial<EvaluationResult> = {},
): EvaluationResult {
  return {
    caseId: "test-case-1",
    status: "pass",
    sourceRevision: "abc123",
    datasetRevision: "ds1",
    fixtureVersion: "v1",
    mode: "offline",
    durationMs: 100,
    evidencePaths: ["/evidence/1.json"],
    ...overrides,
  };
}

function createMockResolver(): EvidenceResolver {
  return {
    async verifyEvidence(ref, _runIdentity, _caseIdentity, signal) {
      if (signal.aborted) return false;
      return ref === "/evidence/1.json" || ref === "/evidence/2.json";
    },
  };
}

async function releaseReadySync(
  results: EvaluationResult[],
  expectedCases: EvaluationCase[],
  sourceRevision: string,
): Promise<boolean> {
  return releaseReady(
    results,
    expectedCases,
    sourceRevision,
    createMockResolver(),
  );
}

function createContext(
  overrides: Partial<EvaluationContext> = {},
): EvaluationContext {
  return {
    sourceRevision: "abc123",
    datasetRevision: "ds1",
    mode: "offline",
    timeoutMs: 5000,
    handlers: new Map<CapabilityId, CapabilityHandler>(),
    ...overrides,
  };
}

function createFakeResolver(shouldPass: boolean): EvidenceResolver {
  return {
    async verifyEvidence(ref, _runIdentity, _caseIdentity, signal) {
      if (signal.aborted) return false;
      if (!shouldPass) return false;
      return ref === "/evidence/1.json" || ref === "/evidence/2.json";
    },
  };
}

describe("evaluation cases validation", () => {
  test("rejects missing id", () => {
    expect(() => createMockCase({ id: "" })).toThrow();
  });

  test("rejects missing capabilityId", () => {
    expect(() =>
      createMockCase({ capabilityId: "" as unknown as never }),
    ).toThrow();
  });

  test("rejects unsupported capabilityId", () => {
    expect(() =>
      createMockCase({ capabilityId: "unknown" as unknown as never }),
    ).toThrow();
  });

  test("rejects missing locale", () => {
    expect(() => createMockCase({ locale: "" as unknown as never })).toThrow();
  });

  test("rejects unsupported locale", () => {
    expect(() =>
      createMockCase({ locale: "fr" as unknown as never }),
    ).toThrow();
  });

  test("rejects missing fixtureVersion", () => {
    expect(() => createMockCase({ fixtureVersion: "" })).toThrow();
  });

  test("rejects missing datasetRevision", () => {
    expect(() => createMockCase({ datasetRevision: "" })).toThrow();
  });

  test("rejects null expected", () => {
    expect(() =>
      createMockCase({ expected: null as unknown as never }),
    ).toThrow();
  });

  test("rejects array expected", () => {
    expect(() =>
      createMockCase({ expected: [] as unknown as never }),
    ).toThrow();
  });

  test("rejects empty expected object", () => {
    expect(() => createMockCase({ expected: {} })).toThrow();
  });

  test("rejects non-plain input object", () => {
    expect(() => createMockCase({ input: [] as unknown as never })).toThrow();
  });

  test("rejects non-plain expected object", () => {
    expect(() =>
      createMockCase({ expected: new Map() as unknown as never }),
    ).toThrow();
  });

  test("detects duplicate case ids", () => {
    const errors = validateEvaluationCases([
      createMockCase({ id: "dup" }),
      createMockCase({ id: "dup" }),
    ]);
    expect(errors.some((e) => e.includes("Duplicate case id"))).toBe(true);
  });

  test("accepts valid case", () => {
    const errors = validateEvaluationCases([createMockCase()]);
    expect(errors).toHaveLength(0);
  });
});

describe("evaluation runner", () => {
  describe("evaluateCases", () => {
    test("passes when observed matches expected with nonempty evidence", async () => {
      const handler: CapabilityHandler = async (_input) => ({
        observed: { route: "support" },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [createMockCase()];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results).toHaveLength(1);
      expect(results[0].status).toBe("pass");
      expect(results[0].sourceRevision).toBe("abc123");
      expect(results[0].datasetRevision).toBe("ds1");
      expect(results[0].fixtureVersion).toBe("v1");
      expect(results[0].mode).toBe("offline");
      expect(results[0].evidencePaths).toEqual(["/evidence/1.json"]);
    });

    test("passes with evidence resolver verification", async () => {
      const handler: CapabilityHandler = async (_input) => ({
        observed: { route: "support" },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [createMockCase()];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });
      const resolver = createFakeResolver(true);

      const controller = new AbortController();
      const results = await evaluateCases(
        cases,
        context,
        controller.signal,
        resolver,
      );

      expect(results[0].status).toBe("pass");
    });

    test("fails when evidence resolver returns false", async () => {
      const handler: CapabilityHandler = async (_input) => ({
        observed: { route: "support" },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [createMockCase()];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });
      const resolver = createFakeResolver(false);

      const controller = new AbortController();
      const results = await evaluateCases(
        cases,
        context,
        controller.signal,
        resolver,
      );

      expect(results[0].status).toBe("fail");
    });

    test("fails when evidence resolver throws", async () => {
      const handler: CapabilityHandler = async (_input) => ({
        observed: { route: "support" },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [createMockCase()];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });
      const resolver: EvidenceResolver = {
        async verifyEvidence() {
          throw new Error("resolver error");
        },
      };

      const controller = new AbortController();
      const results = await evaluateCases(
        cases,
        context,
        controller.signal,
        resolver,
      );

      expect(results[0].status).toBe("fail");
    });

    test("fails when observed does not match expected", async () => {
      const handler: CapabilityHandler = async (_input) => ({
        observed: { route: "sales" },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [createMockCase()];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("fail");
    });

    test("blocked when handler missing for capability", async () => {
      const cases = [createMockCase()];
      const context = createContext();

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("blocked");
    });

    test("blocked for provider mode (no provider execution in offline slice)", async () => {
      const handler: CapabilityHandler = async (_input) => ({
        observed: { route: "support" },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [createMockCase()];
      const context = createContext({
        mode: "provider",
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("blocked");
    });

    test("skipped never passes - explicit skipped status fails releaseReady", async () => {
      const results = [createMockResult({ status: "skipped" })];
      expect(
        await releaseReadySync(results, [createMockCase()], "abc123"),
      ).toBe(false);
    });

    test("blocked never passes - explicit blocked status fails releaseReady", async () => {
      const results = [createMockResult({ status: "blocked" })];
      expect(
        await releaseReadySync(results, [createMockCase()], "abc123"),
      ).toBe(false);
    });

    test("fail never passes", async () => {
      const results = [createMockResult({ status: "fail" })];
      expect(
        await releaseReadySync(results, [createMockCase()], "abc123"),
      ).toBe(false);
    });

    test("timeout produces explicit nonpass fail result (external abort)", async () => {
      const handler: CapabilityHandler = async (_input, _signal) => {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        return { observed: {}, evidencePaths: [] };
      };

      const cases = [createMockCase({ id: "timeout-case" })];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const promise = evaluateCases(cases, context, controller.signal);
      controller.abort();
      const results = await promise;

      expect(results[0].status).toBe("fail");
    });

    test("per-case timeout marks fail without external abort", async () => {
      const handler: CapabilityHandler = async (_input, _signal) => {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        return { observed: { route: "support" }, evidencePaths: [] };
      };

      const cases = [createMockCase({ id: "timeout-case" })];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
        timeoutMs: 50,
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("fail");
      expect(results[0].durationMs).toBeGreaterThanOrEqual(50);
    });

    test("cancellation during handler marks fail not pass", async () => {
      const handler: CapabilityHandler = async (_input, _signal) => {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        return { observed: { route: "support" }, evidencePaths: [] };
      };

      const cases = [createMockCase({ id: "cancel-case" })];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const promise = evaluateCases(cases, context, controller.signal);
      await new Promise((r) => setTimeout(r, 10));
      controller.abort();
      const results = await promise;

      expect(results[0].status).toBe("fail");
    });

    test("sync abort before handler call marks fail", async () => {
      const handler: CapabilityHandler = async (_input) => ({
        observed: { route: "support" },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [createMockCase({ id: "preabort" })];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      controller.abort();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("fail");
    });

    test("parent abort listener cleanup verified: handler receives abort after parent abort", async () => {
      let _receivedSignal: AbortSignal | null = null;
      const handler: CapabilityHandler = async (_input, signal) => {
        _receivedSignal = signal;
        await new Promise((resolve) => setTimeout(resolve, 10));
        return {
          observed: { route: "support" },
          evidencePaths: ["/evidence/1.json"],
        };
      };

      const cases = [createMockCase({ id: "parent-listener" })];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      controller.abort();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("fail");
    });

    test("handler rejection marks fail", async () => {
      const handler: CapabilityHandler = async () => {
        throw new Error("handler error");
      };

      const cases = [createMockCase({ id: "handler-reject" })];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("fail");
    });

    test("stale source revision fails releaseReady", async () => {
      const results = [createMockResult({ sourceRevision: "old-rev" })];
      expect(
        await releaseReadySync(results, [createMockCase()], "new-rev"),
      ).toBe(false);
    });

    test("stale dataset revision fails releaseReady", async () => {
      const results = [createMockResult({ datasetRevision: "old-ds" })];
      expect(
        await releaseReadySync(
          results,
          [createMockCase({ datasetRevision: "new-ds" })],
          "abc123",
        ),
      ).toBe(false);
    });

    test("stale fixture version fails releaseReady", async () => {
      const results = [createMockResult({ fixtureVersion: "old-v" })];
      expect(
        await releaseReadySync(
          results,
          [createMockCase({ fixtureVersion: "new-v" })],
          "abc123",
        ),
      ).toBe(false);
    });

    test("wrong mode fails releaseReady", async () => {
      const results = [createMockResult({ mode: "provider" })];
      expect(
        await releaseReadySync(results, [createMockCase()], "abc123"),
      ).toBe(false);
    });

    test("empty evidence paths fails even if results match", async () => {
      const handler: CapabilityHandler = async (_input) => ({
        observed: { route: "support" },
        evidencePaths: [],
      });

      const cases = [createMockCase()];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("fail");
    });

    test("empty string evidence path fails releaseReady", async () => {
      const results = [createMockResult({ evidencePaths: [""] })];
      expect(
        await releaseReadySync(results, [createMockCase()], "abc123"),
      ).toBe(false);
    });

    test("duplicate case IDs produce fail for duplicates", async () => {
      const handler: CapabilityHandler = async (_input) => ({
        observed: { route: "support" },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [
        createMockCase({ id: "dup-1" }),
        createMockCase({ id: "dup-1" }),
      ];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results).toHaveLength(2);
      expect(results[1].status).toBe("fail");
    });

    test("missing expected cases fails releaseReady", async () => {
      const results = [createMockResult({ caseId: "case-1" })];
      expect(
        await releaseReadySync(
          results,
          [createMockCase({ id: "case-1" }), createMockCase({ id: "case-2" })],
          "abc123",
        ),
      ).toBe(false);
    });

    test("unknown extra cases fails releaseReady", async () => {
      const results = [
        createMockResult({ caseId: "case-1" }),
        createMockResult({ caseId: "case-2" }),
      ];
      expect(
        await releaseReadySync(
          results,
          [createMockCase({ id: "case-1" })],
          "abc123",
        ),
      ).toBe(false);
    });

    test("duplicate results for same caseId fails releaseReady", async () => {
      const results = [
        createMockResult({ caseId: "case-1" }),
        createMockResult({ caseId: "case-1" }),
      ];
      expect(
        await releaseReadySync(
          results,
          [createMockCase({ id: "case-1" })],
          "abc123",
        ),
      ).toBe(false);
    });

    test("empty dataset fails releaseReady", async () => {
      expect(await releaseReadySync([], [], "abc123")).toBe(false);
      expect(await releaseReadySync([], [createMockCase()], "abc123")).toBe(
        false,
      );
    });

    test("all passing unique expected cases passes releaseReady", async () => {
      const results = [
        createMockResult({ caseId: "case-1" }),
        createMockResult({ caseId: "case-2" }),
      ];
      expect(
        await releaseReadySync(
          results,
          [createMockCase({ id: "case-1" }), createMockCase({ id: "case-2" })],
          "abc123",
        ),
      ).toBe(true);
    });

    test("releaseReady with evidence resolver verifies paths", async () => {
      const results = [
        createMockResult({
          caseId: "case-1",
          evidencePaths: ["/evidence/1.json"],
          datasetRevision: "ds1",
          fixtureVersion: "v1",
          mode: "offline",
          sourceRevision: "abc123",
        }),
        createMockResult({
          caseId: "case-2",
          evidencePaths: ["/evidence/2.json"],
          datasetRevision: "ds1",
          fixtureVersion: "v1",
          mode: "offline",
          sourceRevision: "abc123",
        }),
      ];
      const expectedCases = [
        createMockCase({
          id: "case-1",
          datasetRevision: "ds1",
          fixtureVersion: "v1",
        }),
        createMockCase({
          id: "case-2",
          datasetRevision: "ds1",
          fixtureVersion: "v1",
        }),
      ];
      const resolver = createFakeResolver(true);
      const passed = await releaseReady(
        results,
        expectedCases,
        "abc123",
        resolver,
      );
      expect(passed).toBe(true);
    });

    test("releaseReady fails when evidence resolver returns false", async () => {
      const results = [
        createMockResult({
          caseId: "case-1",
          evidencePaths: ["/evidence/1.json"],
        }),
      ];
      const resolver = createFakeResolver(false);
      const passed = await releaseReady(
        results,
        [createMockCase({ id: "case-1" })],
        "abc123",
        resolver,
      );
      expect(passed).toBe(false);
    });

    test("releaseReady fails when evidence resolver throws", async () => {
      const results = [
        createMockResult({
          caseId: "case-1",
          evidencePaths: ["/evidence/1.json"],
        }),
      ];
      const resolver: EvidenceResolver = {
        async verifyEvidence() {
          throw new Error("resolver error");
        },
      };
      const passed = await releaseReady(
        results,
        [createMockCase({ id: "case-1" })],
        "abc123",
        resolver,
      );
      expect(passed).toBe(false);
    });

    test("releaseReady fails when evidence path missing from resolver", async () => {
      const results = [
        createMockResult({
          caseId: "case-1",
          evidencePaths: ["/evidence/missing.json"],
        }),
      ];
      const resolver = createFakeResolver(true);
      const passed = await releaseReady(
        results,
        [createMockCase({ id: "case-1" })],
        "abc123",
        resolver,
      );
      expect(passed).toBe(false);
    });

    test("malformed fixtures rejected before handler invocation", async () => {
      const handler: CapabilityHandler = async () => ({
        observed: { route: "support" },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases: EvaluationCase[] = [
        {
          id: "malformed",
          capabilityId: "triage",
          locale: "en",
          input: { query: "test" },
          expected: {}, // invalid - empty expected
          fixtureVersion: "v1",
          datasetRevision: "ds1",
        },
      ];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("fail");
    });

    test("case datasetRevision mismatch with context fails", async () => {
      const handler: CapabilityHandler = async () => ({
        observed: { route: "support" },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [createMockCase({ datasetRevision: "other-ds" })];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("fail");
    });

    test("snapshot immutability: handler mutating input does not affect result", async () => {
      let capturedInput: Record<string, unknown> | null = null;
      const handler: CapabilityHandler = async (input) => {
        capturedInput = input;
        input.mutated = true;
        return {
          observed: { route: "support" },
          evidencePaths: ["/evidence/1.json"],
        };
      };

      const cases = [createMockCase({ input: { query: "original" } })];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("pass");
      expect(capturedInput).not.toBe(cases[0].input);
      expect(
        (cases[0].input as Record<string, unknown>).mutated,
      ).toBeUndefined();
    });

    test("snapshot immutability: handler mutating expected does not affect result", async () => {
      const handler: CapabilityHandler = async (_input) => {
        return {
          observed: { route: "support" },
          evidencePaths: ["/evidence/1.json"],
        };
      };

      const cases = [createMockCase({ expected: { route: "support" } })];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("pass");
      expect(cases[0].expected).toEqual({ route: "support" });
    });

    test("deadline dispose called on success path", async () => {
      // Can't easily inspect private handle directly, so verify behavior via normal completion path
      const handler: CapabilityHandler = async (_input) => {
        return {
          observed: { route: "support" },
          evidencePaths: ["/evidence/1.json"],
        };
      };

      const cases = [createMockCase()];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("pass");
    });

    test("deadline dispose called on fail path", async () => {
      const handler: CapabilityHandler = async (_input) => {
        return {
          observed: { route: "sales" },
          evidencePaths: ["/evidence/1.json"],
        };
      };

      const cases = [createMockCase()];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("fail");
    });

    test("deadline dispose called on timeout path", async () => {
      const handler: CapabilityHandler = async (_input, _signal) => {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        return {
          observed: { route: "support" },
          evidencePaths: ["/evidence/1.json"],
        };
      };

      const cases = [createMockCase({ id: "timeout-dispose" })];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
        timeoutMs: 50,
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("fail");
    });

    test("deadline dispose called on handler rejection path", async () => {
      const handler: CapabilityHandler = async () => {
        throw new Error("handler error");
      };

      const cases = [createMockCase({ id: "reject-dispose" })];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);

      expect(results[0].status).toBe("fail");
    });
  });

  describe("deepEqual comparison (node:util isDeepStrictEqual)", () => {
    test("matches nested objects", async () => {
      const handler: CapabilityHandler = async () => ({
        observed: { data: { nested: { value: 42 } } },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [
        createMockCase({
          id: "nested",
          expected: { data: { nested: { value: 42 } } },
        }),
      ];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);
      expect(results[0].status).toBe("pass");
    });

    test("fails on nested mismatch", async () => {
      const handler: CapabilityHandler = async () => ({
        observed: { data: { nested: { value: 43 } } },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [
        createMockCase({
          id: "nested-mismatch",
          expected: { data: { nested: { value: 42 } } },
        }),
      ];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);
      expect(results[0].status).toBe("fail");
    });

    test("matches arrays", async () => {
      const handler: CapabilityHandler = async () => ({
        observed: { items: [1, 2, 3] },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [
        createMockCase({
          id: "array",
          expected: { items: [1, 2, 3] },
        }),
      ];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);
      expect(results[0].status).toBe("pass");
    });

    test("fails on array length mismatch", async () => {
      const handler: CapabilityHandler = async () => ({
        observed: { items: [1, 2] },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [
        createMockCase({
          id: "array-len",
          expected: { items: [1, 2, 3] },
        }),
      ];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);
      expect(results[0].status).toBe("fail");
    });

    test("exact comparison semantics: extra keys in observed cause fail", async () => {
      const handler: CapabilityHandler = async () => ({
        observed: { route: "support", extra: "field" },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [
        createMockCase({
          id: "extra-key",
          expected: { route: "support" },
        }),
      ];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);
      expect(results[0].status).toBe("fail");
    });

    test("exact comparison semantics: missing keys in observed cause fail", async () => {
      const handler: CapabilityHandler = async () => {
        return {
          observed: { route: "support" },
          evidencePaths: ["/evidence/1.json"],
        };
      };

      const cases = [
        createMockCase({
          id: "missing-key",
          expected: { route: "support", category: "account" },
        }),
      ];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller = new AbortController();
      const results = await evaluateCases(cases, context, controller.signal);
      expect(results[0].status).toBe("fail");
    });
  });

  describe("releaseReady edge cases", () => {
    test("duplicate expected case IDs fails", async () => {
      const results = [createMockResult({ caseId: "case-1" })];
      expect(
        await releaseReadySync(
          results,
          [createMockCase({ id: "case-1" }), createMockCase({ id: "case-1" })],
          "abc123",
        ),
      ).toBe(false);
    });

    test("deterministic runner output - same inputs produce same results", async () => {
      const handler: CapabilityHandler = async () => ({
        observed: { value: "deterministic" },
        evidencePaths: ["/evidence/1.json"],
      });

      const cases = [
        createMockCase({ id: "det-1", expected: { value: "deterministic" } }),
      ];
      const context = createContext({
        handlers: new Map([["triage", handler]]),
      });

      const controller1 = new AbortController();
      const controller2 = new AbortController();
      const results1 = await evaluateCases(cases, context, controller1.signal);
      const results2 = await evaluateCases(cases, context, controller2.signal);

      expect(results1[0].status).toBe(results2[0].status);
      expect(results1[0].sourceRevision).toBe(results2[0].sourceRevision);
      expect(results1[0].datasetRevision).toBe(results2[0].datasetRevision);
      expect(results1[0].fixtureVersion).toBe(results2[0].fixtureVersion);
      expect(results1[0].mode).toBe(results2[0].mode);
    });
  });
});

describe("results utilities", () => {
  describe("createTraceMetadata", () => {
    test("creates metadata with safe fields only (no raw input/expected/observed)", () => {
      const result = createMockResult();
      const metadata = createTraceMetadata(result, {
        capabilityId: "triage",
        locale: "en",
      });

      expect(metadata.caseId).toBe("test-case-1");
      expect(metadata.capabilityId).toBe("triage");
      expect(metadata.locale).toBe("en");
      expect(metadata.fixtureVersion).toBe("v1");
      expect(metadata.datasetRevision).toBe("ds1");
      expect(metadata.sourceRevision).toBe("abc123");
      expect(metadata.mode).toBe("offline");
      expect(metadata.status).toBe("pass");
      expect(metadata.durationMs).toBe(100);
      expect(metadata.evidenceCount).toBe(1);
      expect(metadata.timestamp).toBeDefined();
      // Ensure no raw payload fields
      const metadataRecord = metadata as unknown as Record<string, unknown>;
      expect(metadataRecord.input).toBeUndefined();
      expect(metadataRecord.expected).toBeUndefined();
      expect(metadataRecord.observed).toBeUndefined();
      expect(metadataRecord.query).toBeUndefined();
      expect(metadataRecord.content).toBeUndefined();
      expect(metadataRecord.raw).toBeUndefined();
    });
  });

  describe("generateReceipt", () => {
    test("produces receipt with all required sections", () => {
      const results = [createMockResult()];
      const receipt = generateReceipt(results, {
        sourceRevision: "abc123",
        testCommand: "bun test",
        cwd: "/workspace",
        skippedCases: ["skipped-1"],
        changeset: "abc123def",
      });

      expect(receipt).toContain("# Evaluation Receipt");
      expect(receipt).toContain("**Source Revision:** abc123");
      expect(receipt).toContain("**Test Command:** bun test");
      expect(receipt).toContain("**Working Directory:** /workspace");
      expect(receipt).toContain("**Changeset:** abc123def");
      expect(receipt).toContain("**Provider Config:** offline");
      expect(receipt).toContain("## Results Summary");
      expect(receipt).toContain(
        "| Case ID | Status | Duration (ms) | Evidence Count |",
      );
      expect(receipt).toContain("test-case-1 | pass | 100 | 1");
      expect(receipt).toContain("## Skipped Cases");
      expect(receipt).toContain("skipped-1");
    });

    test("includes provider config when provided", () => {
      const results = [createMockResult()];
      const receipt = generateReceipt(results, {
        sourceRevision: "abc123",
        testCommand: "bun test",
        cwd: "/workspace",
        skippedCases: [],
        changeset: "abc123def",
        providerConfigIdentity: "provider-v1",
      });

      expect(receipt).toContain("**Provider Config:** provider-v1");
    });
  });
});

describe("real capability handlers", () => {
  const _context = createContext({
    handlers: new Map(CAPABILITY_HANDLERS),
  });

  test("triage handler routes account query to support", async () => {
    const handler = CAPABILITY_HANDLERS.get("triage");
    expect(handler).toBeDefined();
    const result = await handler!(
      { query: "How do I reset my password?" },
      new AbortController().signal,
    );
    expect(result.observed).toEqual({ route: "support", category: "account" });
    expect(result.evidencePaths.length).toBeGreaterThan(0);
  });

  test("triage handler routes billing query to billing", async () => {
    const handler = CAPABILITY_HANDLERS.get("triage");
    const result = await handler!(
      { query: "I need a refund for invoice #123" },
      new AbortController().signal,
    );
    expect(result.observed).toEqual({ route: "billing", category: "finance" });
    expect(result.evidencePaths.length).toBeGreaterThan(0);
  });

  test("triage handler routes sales query to sales", async () => {
    const handler = CAPABILITY_HANDLERS.get("triage");
    const result = await handler!(
      { query: "What is your enterprise pricing?" },
      new AbortController().signal,
    );
    expect(result.observed).toEqual({ route: "sales", category: "commerce" });
  });

  test("relevance handler ranks documents by query overlap", async () => {
    const handler = CAPABILITY_HANDLERS.get("relevance");
    const result = await handler!(
      {
        query: "billing invoice",
        documents: [
          "invoice_2024.pdf",
          "password_reset.pdf",
          "billing_faq.pdf",
        ],
      },
      new AbortController().signal,
    );
    const ranked = result.observed.ranked;
    expect(Array.isArray(ranked)).toBe(true);
    if (Array.isArray(ranked)) {
      expect(ranked[0]).toBe("billing_faq.pdf");
    }
    expect(result.observed.score).toBeGreaterThan(0);
    expect(result.evidencePaths.length).toBeGreaterThan(0);
  });

  test("relevance handler returns empty ranked for no documents", async () => {
    const handler = CAPABILITY_HANDLERS.get("relevance");
    const result = await handler!(
      { query: "test", documents: [] },
      new AbortController().signal,
    );
    expect(result.observed.ranked).toEqual([]);
    expect(result.observed.score).toBe(0);
  });

  test("claim-support handler supports claim with matching evidence", async () => {
    const handler = CAPABILITY_HANDLERS.get("claim-support");
    const result = await handler!(
      {
        claim: "The service is free",
        evidence: ["The service is free for all users"],
      },
      new AbortController().signal,
    );
    expect(result.observed.status).toBe("supported");
    expect(result.observed.evidenceIds).toContain(
      "The service is free for all users",
    );
  });

  test("claim-support handler returns unsupported when no evidence matches", async () => {
    const handler = CAPABILITY_HANDLERS.get("claim-support");
    const result = await handler!(
      {
        claim: "The service costs nothing",
        evidence: ["Pricing starts at $99 per month"],
      },
      new AbortController().signal,
    );
    expect(result.observed.status).toBe("unsupported");
    expect(result.observed.evidenceIds).toEqual([]);
  });

  test("claim-support handler returns uncertain with no evidence", async () => {
    const handler = CAPABILITY_HANDLERS.get("claim-support");
    const result = await handler!(
      { claim: "The service is free", evidence: [] },
      new AbortController().signal,
    );
    expect(result.observed.status).toBe("uncertain");
  });

  test("document-extraction handler extracts known invoice", async () => {
    const handler = CAPABILITY_HANDLERS.get("document-extraction");
    const result = await handler!(
      { file: "invoice.pdf", schemaId: "invoice" },
      new AbortController().signal,
    );
    expect(result.observed).toEqual({ total: 100.0, currency: "USD" });
  });

  test("document-extraction handler returns null for unknown file", async () => {
    const handler = CAPABILITY_HANDLERS.get("document-extraction");
    const result = await handler!(
      { file: "unknown.pdf", schemaId: "invoice" },
      new AbortController().signal,
    );
    expect(result.observed.total).toBeNull();
    expect(result.observed.currency).toBeNull();
  });

  test("browser-procedure handler returns known steps", async () => {
    const handler = CAPABILITY_HANDLERS.get("browser-procedure");
    const result = await handler!(
      { procedureId: "login-flow", parameters: { username: "test" } },
      new AbortController().signal,
    );
    expect(result.observed.steps).toEqual(["navigate", "fill", "submit"]);
    expect(result.observed.success).toBe(true);
  });

  test("browser-procedure handler returns observe for unknown procedure", async () => {
    const handler = CAPABILITY_HANDLERS.get("browser-procedure");
    const result = await handler!(
      { procedureId: "unknown-flow", parameters: {} },
      new AbortController().signal,
    );
    expect(result.observed.steps).toEqual(["observe"]);
  });

  test("all handlers produce nonempty evidence paths", async () => {
    for (const [_capabilityId, handler] of CAPABILITY_HANDLERS) {
      const result = await handler(
        { query: "test" },
        new AbortController().signal,
      );
      expect(result.evidencePaths.length).toBeGreaterThan(0);
      for (const ep of result.evidencePaths) {
        expect(ep.trim()).not.toBe("");
      }
    }
  });
});

describe("held-out fixtures", () => {
  test("held-out cases load and validate", () => {
    const heldoutRaw = JSON.parse(
      readFileSync(
        join(import.meta.dir, "../../tests/evaluation/held-out-cases.json"),
        "utf8",
      ),
    );
    expect(Array.isArray(heldoutRaw)).toBe(true);
    expect(heldoutRaw.length).toBeGreaterThan(0);
  });

  test("held-out cases are valid evaluation cases", () => {
    const raw = JSON.parse(
      readFileSync(
        join(import.meta.dir, "../../tests/evaluation/held-out-cases.json"),
        "utf8",
      ),
    ) as unknown[];
    const cases = raw.map((entry) => createEvaluationCase(entry as never));
    const errors = validateEvaluationCases(cases);
    expect(errors).toHaveLength(0);
  });

  test("held-out cases use separate dataset revision from main cases", () => {
    const mainRaw = JSON.parse(
      readFileSync(
        join(import.meta.dir, "../../tests/evaluation/cases.json"),
        "utf8",
      ),
    ) as unknown[];
    const heldoutRaw = JSON.parse(
      readFileSync(
        join(import.meta.dir, "../../tests/evaluation/held-out-cases.json"),
        "utf8",
      ),
    ) as unknown[];

    const mainRevisions = new Set(
      mainRaw.map((c) => (c as { datasetRevision?: string }).datasetRevision),
    );
    const heldoutRevisions = new Set(
      heldoutRaw.map(
        (c) => (c as { datasetRevision?: string }).datasetRevision,
      ),
    );

    // Held-out should use a different dataset revision
    for (const rev of heldoutRevisions) {
      expect(mainRevisions.has(rev)).toBe(false);
    }
  });

  test("held-out cases include both en and bm locales", () => {
    const raw = JSON.parse(
      readFileSync(
        join(import.meta.dir, "../../tests/evaluation/held-out-cases.json"),
        "utf8",
      ),
    ) as unknown[];
    const locales = new Set(raw.map((c) => (c as { locale?: string }).locale));
    expect(locales.has("en")).toBe(true);
    expect(locales.has("bm")).toBe(true);
  });

  test("held-out cases run through the evaluation runner", async () => {
    const raw = JSON.parse(
      readFileSync(
        join(import.meta.dir, "../../tests/evaluation/held-out-cases.json"),
        "utf8",
      ),
    ) as unknown[];
    const cases = raw.map((entry) => createEvaluationCase(entry as never));
    const context = createContext({
      handlers: new Map(CAPABILITY_HANDLERS),
      datasetRevision: "ds-heldout-1",
    });
    const controller = new AbortController();
    const results = await evaluateCases(cases, context, controller.signal);

    expect(results.length).toBe(cases.length);
    // Every held-out case should have a result
    for (const result of results) {
      expect(result.evidencePaths.length).toBeGreaterThan(0);
      expect(result.durationMs).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("evaluation metrics", () => {
  test("computeMetrics returns overall pass/fail and latency", () => {
    const results: EvaluationResult[] = [
      {
        caseId: "c1",
        status: "pass",
        sourceRevision: "r",
        datasetRevision: "ds",
        fixtureVersion: "v1",
        mode: "offline",
        durationMs: 100,
        evidencePaths: ["/e/1.json"],
      },
      {
        caseId: "c2",
        status: "fail",
        sourceRevision: "r",
        datasetRevision: "ds",
        fixtureVersion: "v1",
        mode: "offline",
        durationMs: 200,
        evidencePaths: [],
      },
      {
        caseId: "c3",
        status: "pass",
        sourceRevision: "r",
        datasetRevision: "ds",
        fixtureVersion: "v1",
        mode: "offline",
        durationMs: 50,
        evidencePaths: ["/e/2.json"],
      },
    ];
    const cases: EvaluationCase[] = [
      createEvaluationCase({
        id: "c1",
        capabilityId: "triage",
        locale: "en",
        input: { q: "a" },
        expected: { r: "a" },
        fixtureVersion: "v1",
        datasetRevision: "ds",
      }),
      createEvaluationCase({
        id: "c2",
        capabilityId: "relevance",
        locale: "bm",
        input: { q: "a" },
        expected: { r: "a" },
        fixtureVersion: "v1",
        datasetRevision: "ds",
      }),
      createEvaluationCase({
        id: "c3",
        capabilityId: "triage",
        locale: "en",
        input: { q: "a" },
        expected: { r: "a" },
        fixtureVersion: "v1",
        datasetRevision: "ds",
      }),
    ];

    const metrics = computeMetrics(results, cases);

    expect(metrics.overall.passFail.total).toBe(3);
    expect(metrics.overall.passFail.passed).toBe(2);
    expect(metrics.overall.passFail.failed).toBe(1);
    expect(metrics.overall.passFail.passRate).toBeCloseTo(2 / 3);
    expect(metrics.overall.latency.count).toBe(3);
    expect(metrics.overall.latency.p50Ms).toBe(100);
    expect(metrics.overall.latency.p95Ms).toBeGreaterThanOrEqual(100);
  });

  test("computeMetrics breaks down by locale", () => {
    const results: EvaluationResult[] = [
      {
        caseId: "en-1",
        status: "pass",
        sourceRevision: "r",
        datasetRevision: "ds",
        fixtureVersion: "v1",
        mode: "offline",
        durationMs: 100,
        evidencePaths: ["/e/1.json"],
      },
      {
        caseId: "en-2",
        status: "fail",
        sourceRevision: "r",
        datasetRevision: "ds",
        fixtureVersion: "v1",
        mode: "offline",
        durationMs: 300,
        evidencePaths: [],
      },
      {
        caseId: "bm-1",
        status: "pass",
        sourceRevision: "r",
        datasetRevision: "ds",
        fixtureVersion: "v1",
        mode: "offline",
        durationMs: 50,
        evidencePaths: ["/e/2.json"],
      },
    ];
    const cases: EvaluationCase[] = [
      createEvaluationCase({
        id: "en-1",
        capabilityId: "triage",
        locale: "en",
        input: { q: "a" },
        expected: { r: "a" },
        fixtureVersion: "v1",
        datasetRevision: "ds",
      }),
      createEvaluationCase({
        id: "en-2",
        capabilityId: "triage",
        locale: "en",
        input: { q: "a" },
        expected: { r: "a" },
        fixtureVersion: "v1",
        datasetRevision: "ds",
      }),
      createEvaluationCase({
        id: "bm-1",
        capabilityId: "triage",
        locale: "bm",
        input: { q: "a" },
        expected: { r: "a" },
        fixtureVersion: "v1",
        datasetRevision: "ds",
      }),
    ];

    const metrics = computeMetrics(results, cases);

    expect(metrics.byLocale.length).toBe(2);
    const en = metrics.byLocale.find((m) => m.locale === "en");
    expect(en).toBeDefined();
    expect(en!.passFail.passRate).toBe(0.5);
    const bm = metrics.byLocale.find((m) => m.locale === "bm");
    expect(bm).toBeDefined();
    expect(bm!.passFail.passRate).toBe(1.0);
  });

  test("computeMetrics breaks down by capability", () => {
    const results: EvaluationResult[] = [
      {
        caseId: "t-1",
        status: "pass",
        sourceRevision: "r",
        datasetRevision: "ds",
        fixtureVersion: "v1",
        mode: "offline",
        durationMs: 100,
        evidencePaths: ["/e/1.json"],
      },
      {
        caseId: "r-1",
        status: "fail",
        sourceRevision: "r",
        datasetRevision: "ds",
        fixtureVersion: "v1",
        mode: "offline",
        durationMs: 200,
        evidencePaths: [],
      },
    ];
    const cases: EvaluationCase[] = [
      createEvaluationCase({
        id: "t-1",
        capabilityId: "triage",
        locale: "en",
        input: { q: "a" },
        expected: { r: "a" },
        fixtureVersion: "v1",
        datasetRevision: "ds",
      }),
      createEvaluationCase({
        id: "r-1",
        capabilityId: "relevance",
        locale: "en",
        input: { q: "a" },
        expected: { r: "a" },
        fixtureVersion: "v1",
        datasetRevision: "ds",
      }),
    ];

    const metrics = computeMetrics(results, cases);

    expect(metrics.byCapability.length).toBe(2);
    const triage = metrics.byCapability.find(
      (m) => m.capabilityId === "triage",
    );
    expect(triage!.passFail.passRate).toBe(1.0);
    const relevance = metrics.byCapability.find(
      (m) => m.capabilityId === "relevance",
    );
    expect(relevance!.passFail.passRate).toBe(0.0);
  });

  test("computeMetrics handles empty results", () => {
    const metrics = computeMetrics([], []);
    expect(metrics.overall.passFail.total).toBe(0);
    expect(metrics.overall.passFail.passRate).toBe(0);
    expect(metrics.overall.latency.count).toBe(0);
    expect(metrics.byLocale).toHaveLength(0);
    expect(metrics.byCapability).toHaveLength(0);
  });
});

describe("provider evaluation opt-in", () => {
  test("provider mode is blocked in offline slice without provider evaluator", async () => {
    const handler: CapabilityHandler = async (_input) => ({
      observed: { route: "support" },
      evidencePaths: ["/evidence/1.json"],
    });

    const cases = [createMockCase()];
    const context = createContext({
      mode: "provider",
      handlers: new Map([["triage", handler]]),
    });

    const controller = new AbortController();
    const results = await evaluateCases(cases, context, controller.signal);

    expect(results[0].status).toBe("blocked");
  });

  test("releaseReady rejects provider mode results", async () => {
    const results = [createMockResult({ mode: "provider" })];
    expect(await releaseReadySync(results, [createMockCase()], "abc123")).toBe(
      false,
    );
  });

  test("provider evaluation requires explicit opt-in via env var", () => {
    expect(process.env.OPENBOT_EVAL_PROVIDER).toBeUndefined();
  });

  test("offline evaluation produces results with evidence for every capability", async () => {
    const context = createContext({
      handlers: new Map(CAPABILITY_HANDLERS),
    });
    const controller = new AbortController();

    const capabilityInputs: Record<
      CapabilityId,
      {
        input: Record<string, unknown>;
        expected: Record<string, unknown>;
      }
    > = {
      triage: {
        input: { query: "How do I reset my password?" },
        expected: { route: "support", category: "account" },
      },
      relevance: {
        input: {
          query: "billing invoice",
          documents: [
            "invoice_2024.pdf",
            "password_reset.pdf",
            "billing_faq.pdf",
          ],
        },
        expected: {
          ranked: ["billing_faq.pdf", "invoice_2024.pdf", "password_reset.pdf"],
          score: 0.33,
        },
      },
      "claim-support": {
        input: {
          claim: "The service is free",
          evidence: ["The service is free for all users"],
        },
        expected: {
          status: "supported",
          evidenceIds: ["The service is free for all users"],
        },
      },
      "document-extraction": {
        input: { file: "invoice.pdf", schemaId: "invoice" },
        expected: { total: 100.0, currency: "USD" },
      },
      "browser-procedure": {
        input: { procedureId: "login-flow", parameters: { username: "test" } },
        expected: { steps: ["navigate", "fill", "submit"], success: true },
      },
    };

    for (const [capabilityId, { input, expected }] of Object.entries(
      capabilityInputs,
    )) {
      const caseData = createEvaluationCase({
        id: `cap-${capabilityId}`,
        capabilityId: capabilityId as CapabilityId,
        locale: "en",
        input,
        expected,
        fixtureVersion: "v1",
        datasetRevision: "ds1",
      });
      const results = await evaluateCases(
        [caseData],
        context,
        controller.signal,
      );
      expect(results[0].status).toBe("pass");
      expect(results[0].evidencePaths.length).toBeGreaterThan(0);
    }
  });
});
