import type { EvaluationResult } from "./types.js";
import type { EvaluationMetrics } from "./metrics.js";

export interface TraceMetadata {
  caseId: string;
  capabilityId: string;
  locale: string;
  fixtureVersion: string;
  datasetRevision: string;
  sourceRevision: string;
  mode: "offline" | "provider";
  status: EvaluationResult["status"];
  durationMs: number;
  evidenceCount: number;
  timestamp: string;
}

export function createTraceMetadata(
  result: EvaluationResult,
  caseInfo: {
    capabilityId: string;
    locale: string;
  },
): TraceMetadata {
  return {
    caseId: result.caseId,
    capabilityId: caseInfo.capabilityId,
    locale: caseInfo.locale,
    fixtureVersion: result.fixtureVersion,
    datasetRevision: result.datasetRevision,
    sourceRevision: result.sourceRevision,
    mode: result.mode,
    status: result.status,
    durationMs: result.durationMs,
    evidenceCount: result.evidencePaths.length,
    timestamp: new Date().toISOString(),
  };
}

export function generateReceipt(
  results: EvaluationResult[],
  context: {
    sourceRevision: string;
    testCommand: string;
    cwd: string;
    skippedCases: string[];
    changeset: string;
    providerConfigIdentity?: string;
    metrics?: EvaluationMetrics;
  },
): string {
  const lines = [
    "# Evaluation Receipt",
    "",
    `**Source Revision:** ${context.sourceRevision}`,
    `**Test Command:** ${context.testCommand}`,
    `**Working Directory:** ${context.cwd}`,
    `**Changeset:** ${context.changeset}`,
    `**Provider Config:** ${context.providerConfigIdentity ?? "offline"}`,
    `**Timestamp:** ${new Date().toISOString()}`,
    "",
    "## Results Summary",
    "",
    "| Case ID | Status | Duration (ms) | Evidence Count |",
    "|---------|--------|---------------|----------------|",
  ];

  for (const result of results) {
    lines.push(
      `| ${result.caseId} | ${result.status} | ${result.durationMs} | ${result.evidencePaths.length} |`,
    );
  }

  lines.push("", "## Overall Metrics", "");
  const { passFail, latency } = context.metrics?.overall ?? {
    passFail: {
      total: 0,
      passed: 0,
      failed: 0,
      blocked: 0,
      skipped: 0,
      passRate: 0,
    },
    latency: { count: 0, minMs: 0, maxMs: 0, meanMs: 0, p50Ms: 0, p95Ms: 0 },
  };
  lines.push(`- Total cases: ${passFail.total}`);
  lines.push(`- Passed: ${passFail.passed}`);
  lines.push(`- Failed: ${passFail.failed}`);
  lines.push(`- Blocked: ${passFail.blocked}`);
  lines.push(`- Skipped: ${passFail.skipped}`);
  lines.push(`- Pass rate: ${(passFail.passRate * 100).toFixed(2)}%`);
  lines.push(`- Latency p50: ${latency.p50Ms.toFixed(0)}ms`);
  lines.push(`- Latency p95: ${latency.p95Ms.toFixed(0)}ms`);
  lines.push(`- Latency mean: ${latency.meanMs.toFixed(0)}ms`);

  if (context.metrics?.byLocale.length) {
    lines.push("", "## Metrics by Locale", "");
    lines.push("| Locale | Pass Rate | p50 (ms) | p95 (ms) | Cases |");
    lines.push("|--------|-----------|----------|----------|-------|");
    for (const m of context.metrics.byLocale) {
      lines.push(
        `| ${m.locale} | ${(m.passFail.passRate * 100).toFixed(2)}% | ${m.latency.p50Ms.toFixed(0)} | ${m.latency.p95Ms.toFixed(0)} | ${m.passFail.total} |`,
      );
    }
  }

  if (context.metrics?.byCapability.length) {
    lines.push("", "## Metrics by Capability", "");
    lines.push("| Capability | Pass Rate | p50 (ms) | p95 (ms) | Cases |");
    lines.push("|------------|-----------|----------|----------|-------|");
    for (const m of context.metrics.byCapability) {
      lines.push(
        `| ${m.capabilityId} | ${(m.passFail.passRate * 100).toFixed(2)}% | ${m.latency.p50Ms.toFixed(0)} | ${m.latency.p95Ms.toFixed(0)} | ${m.passFail.total} |`,
      );
    }
  }

  lines.push("", "## Skipped Cases", "");
  for (const skipped of context.skippedCases) {
    lines.push(`- ${skipped}`);
  }

  return lines.join("\n");
}
