import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  createEvaluationCase,
  validateEvaluationCases,
} from "../server/src/evaluation/cases.js";
import {
  evaluateCases,
  releaseReady,
} from "../server/src/evaluation/runner.js";
import { generateReceipt } from "../server/src/evaluation/results.js";
import { computeMetrics } from "../server/src/evaluation/metrics.js";
import { CAPABILITY_HANDLERS } from "../server/src/evaluation/handlers.js";
import type {
  EvaluationCase,
  EvaluationContext,
} from "../server/src/evaluation/types.js";

const CASES_PATH = join(import.meta.dir, "../tests/evaluation/cases.json");
const HELDOUT_PATH = join(
  import.meta.dir,
  "../tests/evaluation/held-out-cases.json",
);

function loadCases(path: string): EvaluationCase[] {
  const raw = JSON.parse(readFileSync(path, "utf8")) as unknown[];
  return raw.map((entry) => createEvaluationCase(entry as never));
}

function buildContext(
  sourceRevision: string,
  datasetRevision: string,
): EvaluationContext {
  return {
    sourceRevision,
    datasetRevision,
    mode: "offline",
    timeoutMs: 5000,
    handlers: new Map(CAPABILITY_HANDLERS),
  };
}

function providerConfigured(): boolean {
  return process.env.OPENBOT_EVAL_PROVIDER === "1";
}

function providerBudget(): {
  maxCases: number;
  maxDurationMs: number;
} | null {
  if (!providerConfigured()) return null;
  const maxCases = Number(process.env.OPENBOT_EVAL_PROVIDER_MAX_CASES ?? "0");
  const maxDurationMs = Number(
    process.env.OPENBOT_EVAL_PROVIDER_MAX_DURATION_MS ?? "300000",
  );
  if (!Number.isInteger(maxCases) || maxCases < 1) return null;
  return { maxCases, maxDurationMs };
}

async function main(): Promise<number> {
  const sourceRevision = process.env.OPENBOT_SOURCE_REVISION ?? "unknown";
  const datasetRevision = process.env.OPENBOT_DATASET_REVISION ?? "ds1";

  const cases = loadCases(CASES_PATH);
  const heldoutCases = loadCases(HELDOUT_PATH);

  const validationErrors = validateEvaluationCases(cases);
  if (validationErrors.length > 0) {
    console.error("Invalid evaluation cases:");
    for (const err of validationErrors) {
      console.error(`  - ${err}`);
    }
    return 1;
  }

  const context = buildContext(sourceRevision, datasetRevision);
  const controller = new AbortController();

  console.log(
    `Running offline evaluation: ${cases.length} cases, dataset=${datasetRevision}`,
  );
  const results = await evaluateCases(cases, context, controller.signal);

  const metrics = computeMetrics(results, cases);

  const allPass = results.every((r) => r.status === "pass");
  const releaseOk = await releaseReady(results, cases, sourceRevision);

  if (!releaseOk) {
    console.error("Release gate NOT met: not all cases passed with evidence.");
  } else {
    console.log("Release gate met: all cases passed with verified evidence.");
  }

  console.log("");
  console.log(
    `Overall pass rate: ${(metrics.overall.passFail.passRate * 100).toFixed(2)}%`,
  );
  console.log(
    `Latency p50: ${metrics.overall.latency.p50Ms.toFixed(0)}ms, p95: ${metrics.overall.latency.p95Ms.toFixed(0)}ms`,
  );
  console.log("");
  for (const m of metrics.byLocale) {
    console.log(
      `Locale ${m.locale}: pass rate ${(m.passFail.passRate * 100).toFixed(2)}%, p50 ${m.latency.p50Ms.toFixed(0)}ms, p95 ${m.latency.p95Ms.toFixed(0)}ms (${m.passFail.total} cases)`,
    );
  }
  console.log("");
  for (const m of metrics.byCapability) {
    console.log(
      `Capability ${m.capabilityId}: pass rate ${(m.passFail.passRate * 100).toFixed(2)}%, p50 ${m.latency.p50Ms.toFixed(0)}ms, p95 ${m.latency.p95Ms.toFixed(0)}ms (${m.passFail.total} cases)`,
    );
  }

  const receipt = generateReceipt(results, {
    sourceRevision,
    testCommand: "bun run scripts/evaluate-capabilities.ts",
    cwd: process.cwd(),
    skippedCases: [],
    changeset: sourceRevision,
    providerConfigIdentity: providerConfigured()
      ? "provider-opt-in"
      : "offline",
    metrics,
  });
  console.log("");
  console.log(receipt);

  // Held-out validation: run held-out cases separately, do not tune on them
  console.log("");
  console.log(
    `Held-out validation: ${heldoutCases.length} cases (not used for threshold tuning)`,
  );
  const heldoutResults = await evaluateCases(
    heldoutCases,
    context,
    controller.signal,
  );
  const heldoutMetrics = computeMetrics(heldoutResults, heldoutCases);
  console.log(
    `Held-out pass rate: ${(heldoutMetrics.overall.passFail.passRate * 100).toFixed(2)}%`,
  );
  console.log(
    `Held-out latency p50: ${heldoutMetrics.overall.latency.p50Ms.toFixed(0)}ms, p95: ${heldoutMetrics.overall.latency.p95Ms.toFixed(0)}ms`,
  );

  // Provider evaluation is opt-in only
  if (providerConfigured()) {
    const budget = providerBudget();
    if (!budget) {
      console.error(
        "Provider mode requested but OPENBOT_EVAL_PROVIDER_MAX_CASES is not set or invalid.",
      );
      return 1;
    }
    console.log("");
    console.log(
      `Provider evaluation (opt-in): maxCases=${budget.maxCases}, maxDurationMs=${budget.maxDurationMs}`,
    );
    // Provider mode requires explicit configured budget and test-data scope.
    // The runner returns "blocked" for provider mode in the offline slice;
    // provider execution happens through a separately configured evaluator.
    console.log(
      "Provider evaluation requires a configured provider evaluator; not executed in this slice.",
    );
  } else {
    console.log("");
    console.log(
      "Provider evaluation skipped (opt-in: set OPENBOT_EVAL_PROVIDER=1).",
    );
  }

  return allPass && releaseOk ? 0 : 1;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
