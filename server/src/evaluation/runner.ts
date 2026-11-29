import { isDeepStrictEqual } from "node:util";
import { validateEvaluationCases } from "./cases.js";
import type {
  CapabilityHandler,
  EvaluationCase,
  EvaluationContext,
  EvaluationResult,
} from "./types.js";

export interface EvidenceResolver {
  verifyEvidence(
    ref: string,
    runIdentity: {
      sourceRevision: string;
      datasetRevision: string;
      mode: "offline" | "provider";
    },
    caseIdentity: { caseId: string; fixtureVersion: string },
    signal: AbortSignal,
  ): Promise<boolean>;
}

export interface DeadlineHandle {
  signal: AbortSignal;
  dispose: () => void;
}

function createDeadlineHandle(
  timeoutMs: number,
  parentSignal: AbortSignal,
): DeadlineHandle {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 60000) {
    throw new Error("timeoutMs must be an integer between 1 and 60000");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  let disposed = false;

  const onParentAbort = () => controller.abort();
  if (parentSignal.aborted) {
    controller.abort();
  } else {
    parentSignal.addEventListener("abort", onParentAbort, { once: true });
  }

  return {
    signal: controller.signal,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      clearTimeout(timeoutId);
      parentSignal.removeEventListener("abort", onParentAbort);
    },
  };
}

function compareResults(
  expected: Record<string, unknown>,
  observed: Record<string, unknown>,
): boolean {
  return isDeepStrictEqual(expected, observed);
}

function snapshotCase(caseData: EvaluationCase): EvaluationCase {
  return structuredClone(caseData);
}

function snapshotContext(context: EvaluationContext): EvaluationContext {
  return {
    sourceRevision: context.sourceRevision,
    datasetRevision: context.datasetRevision,
    mode: context.mode,
    timeoutMs: context.timeoutMs,
    handlers: new Map(context.handlers),
  };
}

export async function evaluateCases(
  cases: EvaluationCase[],
  context: EvaluationContext,
  signal: AbortSignal,
  evidenceResolver?: EvidenceResolver,
): Promise<EvaluationResult[]> {
  const snapshot = snapshotContext(context);
  const validationErrors = validateEvaluationCases(cases);
  if (validationErrors.length > 0) {
    const results: EvaluationResult[] = [];
    for (const testCase of cases) {
      results.push({
        caseId: testCase.id,
        status: "fail",
        sourceRevision: snapshot.sourceRevision,
        datasetRevision: snapshot.datasetRevision,
        fixtureVersion: testCase.fixtureVersion,
        mode: snapshot.mode,
        durationMs: 0,
        evidencePaths: [],
      });
    }
    return results;
  }

  const results: EvaluationResult[] = [];
  const seenIds = new Set<string>();

  for (const testCase of cases) {
    const caseSnapshot = snapshotCase(testCase);

    if (signal.aborted) {
      results.push({
        caseId: caseSnapshot.id,
        status: "fail",
        sourceRevision: snapshot.sourceRevision,
        datasetRevision: snapshot.datasetRevision,
        fixtureVersion: caseSnapshot.fixtureVersion,
        mode: snapshot.mode,
        durationMs: 0,
        evidencePaths: [],
      });
      continue;
    }

    if (seenIds.has(caseSnapshot.id)) {
      results.push({
        caseId: caseSnapshot.id,
        status: "fail",
        sourceRevision: snapshot.sourceRevision,
        datasetRevision: snapshot.datasetRevision,
        fixtureVersion: caseSnapshot.fixtureVersion,
        mode: snapshot.mode,
        durationMs: 0,
        evidencePaths: [],
      });
      continue;
    }
    seenIds.add(caseSnapshot.id);

    if (caseSnapshot.datasetRevision !== snapshot.datasetRevision) {
      results.push({
        caseId: caseSnapshot.id,
        status: "fail",
        sourceRevision: snapshot.sourceRevision,
        datasetRevision: snapshot.datasetRevision,
        fixtureVersion: caseSnapshot.fixtureVersion,
        mode: snapshot.mode,
        durationMs: 0,
        evidencePaths: [],
      });
      continue;
    }

    const handler = snapshot.handlers.get(caseSnapshot.capabilityId);
    if (!handler) {
      results.push({
        caseId: caseSnapshot.id,
        status: "blocked",
        sourceRevision: snapshot.sourceRevision,
        datasetRevision: snapshot.datasetRevision,
        fixtureVersion: caseSnapshot.fixtureVersion,
        mode: snapshot.mode,
        durationMs: 0,
        evidencePaths: [],
      });
      continue;
    }

    if (snapshot.mode === "provider") {
      results.push({
        caseId: caseSnapshot.id,
        status: "blocked",
        sourceRevision: snapshot.sourceRevision,
        datasetRevision: snapshot.datasetRevision,
        fixtureVersion: caseSnapshot.fixtureVersion,
        mode: snapshot.mode,
        durationMs: 0,
        evidencePaths: [],
      });
      continue;
    }

    const deadline = createDeadlineHandle(snapshot.timeoutMs, signal);
    const startTime = performance.now();
    let observed: Record<string, unknown>;
    let evidencePaths: string[];

    try {
      const abortPromise = new Promise<never>((_, reject) => {
        const onAbort = () => reject(new DOMException("Aborted", "AbortError"));
        deadline.signal.addEventListener("abort", onAbort, { once: true });
      });

      const result = await Promise.race([
        handler(structuredClone(caseSnapshot.input), deadline.signal),
        abortPromise,
      ]);
      observed = result.observed;
      evidencePaths = result.evidencePaths;
    } catch (error) {
      const durationMs = Math.round(performance.now() - startTime);
      deadline.dispose();

      if (
        deadline.signal.aborted ||
        (error instanceof DOMException && error.name === "AbortError")
      ) {
        results.push({
          caseId: caseSnapshot.id,
          status: "fail",
          sourceRevision: snapshot.sourceRevision,
          datasetRevision: snapshot.datasetRevision,
          fixtureVersion: caseSnapshot.fixtureVersion,
          mode: snapshot.mode,
          durationMs,
          evidencePaths: [],
        });
        continue;
      }
      results.push({
        caseId: caseSnapshot.id,
        status: "fail",
        sourceRevision: snapshot.sourceRevision,
        datasetRevision: snapshot.datasetRevision,
        fixtureVersion: caseSnapshot.fixtureVersion,
        mode: snapshot.mode,
        durationMs,
        evidencePaths: [],
      });
      continue;
    }

    deadline.dispose();

    if (deadline.signal.aborted) {
      const durationMs = Math.round(performance.now() - startTime);
      results.push({
        caseId: caseSnapshot.id,
        status: "fail",
        sourceRevision: snapshot.sourceRevision,
        datasetRevision: snapshot.datasetRevision,
        fixtureVersion: caseSnapshot.fixtureVersion,
        mode: snapshot.mode,
        durationMs,
        evidencePaths: [],
      });
      continue;
    }

    const durationMs = Math.round(performance.now() - startTime);
    const passed = compareResults(caseSnapshot.expected, observed);

    if (passed && evidencePaths.length === 0) {
      results.push({
        caseId: caseSnapshot.id,
        status: "fail",
        sourceRevision: snapshot.sourceRevision,
        datasetRevision: snapshot.datasetRevision,
        fixtureVersion: caseSnapshot.fixtureVersion,
        mode: snapshot.mode,
        durationMs,
        evidencePaths,
      });
      continue;
    }

    if (passed && evidenceResolver) {
      const runIdentity = {
        sourceRevision: snapshot.sourceRevision,
        datasetRevision: snapshot.datasetRevision,
        mode: snapshot.mode,
      };
      const caseIdentity = {
        caseId: caseSnapshot.id,
        fixtureVersion: caseSnapshot.fixtureVersion,
      };

      let allVerified = true;
      for (const ep of evidencePaths) {
        try {
          const verified = await evidenceResolver.verifyEvidence(
            ep,
            runIdentity,
            caseIdentity,
            signal,
          );
          if (!verified) {
            allVerified = false;
            break;
          }
        } catch {
          allVerified = false;
          break;
        }
      }

      if (!allVerified) {
        results.push({
          caseId: caseSnapshot.id,
          status: "fail",
          sourceRevision: snapshot.sourceRevision,
          datasetRevision: snapshot.datasetRevision,
          fixtureVersion: caseSnapshot.fixtureVersion,
          mode: snapshot.mode,
          durationMs,
          evidencePaths,
        });
        continue;
      }
    }

    results.push({
      caseId: caseSnapshot.id,
      status: passed ? "pass" : "fail",
      sourceRevision: snapshot.sourceRevision,
      datasetRevision: snapshot.datasetRevision,
      fixtureVersion: caseSnapshot.fixtureVersion,
      mode: snapshot.mode,
      durationMs,
      evidencePaths,
    });
  }

  return results;
}

export async function releaseReady(
  results: EvaluationResult[],
  expectedCases: EvaluationCase[],
  sourceRevision: string,
  evidenceResolver?: EvidenceResolver,
): Promise<boolean> {
  if (results.length === 0 || expectedCases.length === 0) {
    return false;
  }

  const expectedSet = new Set(expectedCases.map((c) => c.id));
  if (expectedSet.size !== expectedCases.length) {
    return false;
  }

  const resultMap = new Map<string, EvaluationResult>();
  for (const result of results) {
    if (resultMap.has(result.caseId)) {
      return false;
    }
    resultMap.set(result.caseId, result);
  }

  for (const expectedCase of expectedCases) {
    const result = resultMap.get(expectedCase.id);
    if (!result) {
      return false;
    }
    if (result.sourceRevision !== sourceRevision) {
      return false;
    }
    if (result.datasetRevision !== expectedCase.datasetRevision) {
      return false;
    }
    if (result.fixtureVersion !== expectedCase.fixtureVersion) {
      return false;
    }
    if (result.mode !== "offline") {
      return false;
    }
    if (result.status !== "pass") {
      return false;
    }
    if (result.evidencePaths.length === 0) {
      return false;
    }
    for (const ep of result.evidencePaths) {
      if (!ep || ep.trim() === "") {
        return false;
      }
    }
  }

  const resultCaseIds = new Set(results.map((r) => r.caseId));
  for (const resultId of resultCaseIds) {
    if (!expectedSet.has(resultId)) {
      return false;
    }
  }

  if (!evidenceResolver) {
    return false;
  }

  for (const expectedCase of expectedCases) {
    const result = resultMap.get(expectedCase.id);
    if (!result) return false;

    const runIdentity = {
      sourceRevision: result.sourceRevision,
      datasetRevision: result.datasetRevision,
      mode: result.mode,
    };
    const caseIdentity = {
      caseId: result.caseId,
      fixtureVersion: result.fixtureVersion,
    };

    for (const ep of result.evidencePaths) {
      try {
        const verified = await evidenceResolver.verifyEvidence(
          ep,
          runIdentity,
          caseIdentity,
          new AbortController().signal,
        );
        if (!verified) {
          return false;
        }
      } catch {
        return false;
      }
    }
  }

  return true;
}
