import type {
  CapabilityId,
  EvaluationCase,
  EvaluationResult,
} from "./types.js";

export interface LatencyMetrics {
  count: number;
  minMs: number;
  maxMs: number;
  meanMs: number;
  p50Ms: number;
  p95Ms: number;
}

export interface PassFailMetrics {
  total: number;
  passed: number;
  failed: number;
  blocked: number;
  skipped: number;
  passRate: number;
}

export interface LocaleMetrics {
  locale: string;
  passFail: PassFailMetrics;
  latency: LatencyMetrics;
}

export interface CapabilityMetrics {
  capabilityId: CapabilityId;
  passFail: PassFailMetrics;
  latency: LatencyMetrics;
}

export interface EvaluationMetrics {
  overall: {
    passFail: PassFailMetrics;
    latency: LatencyMetrics;
  };
  byLocale: LocaleMetrics[];
  byCapability: CapabilityMetrics[];
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const rank = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(rank);
  const upper = Math.ceil(rank);
  if (lower === upper) return sorted[lower];
  const fraction = rank - lower;
  return sorted[lower] * (1 - fraction) + sorted[upper] * fraction;
}

function computeLatency(durations: number[]): LatencyMetrics {
  const count = durations.length;
  if (count === 0) {
    return { count: 0, minMs: 0, maxMs: 0, meanMs: 0, p50Ms: 0, p95Ms: 0 };
  }
  const sorted = [...durations].sort((a, b) => a - b);
  const minMs = sorted[0];
  const maxMs = sorted[count - 1];
  const meanMs = sorted.reduce((sum, d) => sum + d, 0) / count;
  return {
    count,
    minMs,
    maxMs,
    meanMs,
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
  };
}

function computePassFail(results: EvaluationResult[]): PassFailMetrics {
  const total = results.length;
  let passed = 0;
  let failed = 0;
  let blocked = 0;
  let skipped = 0;
  for (const r of results) {
    switch (r.status) {
      case "pass":
        passed += 1;
        break;
      case "fail":
        failed += 1;
        break;
      case "blocked":
        blocked += 1;
        break;
      case "skipped":
        skipped += 1;
        break;
    }
  }
  return {
    total,
    passed,
    failed,
    blocked,
    skipped,
    passRate: total > 0 ? passed / total : 0,
  };
}

export function computeMetrics(
  results: EvaluationResult[],
  cases: EvaluationCase[],
): EvaluationMetrics {
  const caseMap = new Map(cases.map((c) => [c.id, c]));

  const overallPassFail = computePassFail(results);
  const overallLatency = computeLatency(results.map((r) => r.durationMs));

  const byLocaleMap = new Map<string, EvaluationResult[]>();
  const byCapabilityMap = new Map<CapabilityId, EvaluationResult[]>();

  for (const result of results) {
    const caseInfo = caseMap.get(result.caseId);
    if (!caseInfo) continue;

    const localeResults = byLocaleMap.get(caseInfo.locale) ?? [];
    localeResults.push(result);
    byLocaleMap.set(caseInfo.locale, localeResults);

    const capResults = byCapabilityMap.get(caseInfo.capabilityId) ?? [];
    capResults.push(result);
    byCapabilityMap.set(caseInfo.capabilityId, capResults);
  }

  const byLocale: LocaleMetrics[] = [];
  for (const [locale, localeResults] of byLocaleMap) {
    byLocale.push({
      locale,
      passFail: computePassFail(localeResults),
      latency: computeLatency(localeResults.map((r) => r.durationMs)),
    });
  }
  byLocale.sort((a, b) => a.locale.localeCompare(b.locale));

  const byCapability: CapabilityMetrics[] = [];
  for (const [capabilityId, capResults] of byCapabilityMap) {
    byCapability.push({
      capabilityId,
      passFail: computePassFail(capResults),
      latency: computeLatency(capResults.map((r) => r.durationMs)),
    });
  }
  byCapability.sort((a, b) => a.capabilityId.localeCompare(b.capabilityId));

  return {
    overall: {
      passFail: overallPassFail,
      latency: overallLatency,
    },
    byLocale,
    byCapability,
  };
}
