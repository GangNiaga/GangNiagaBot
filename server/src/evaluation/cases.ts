import type { CapabilityId, EvaluationCase } from "./types.js";
import { CAPABILITY_IDS } from "./types.js";

export { CAPABILITY_IDS, type CapabilityId } from "./types.js";

const SUPPORTED_CAPABILITIES = new Set(CAPABILITY_IDS);
const SUPPORTED_LOCALES = new Set(["en", "bm"]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function validateStringNonEmpty(value: unknown, fieldName: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${fieldName} must be a non-empty string`);
  }
  return value.trim();
}

function validateCaseInput(
  input: unknown,
  caseId: string,
): Record<string, unknown> {
  if (!isPlainObject(input)) {
    throw new Error(`Case ${caseId}: input must be a plain object`);
  }
  return input;
}

function validateCaseExpected(
  expected: unknown,
  caseId: string,
): Record<string, unknown> {
  if (!isPlainObject(expected)) {
    throw new Error(`Case ${caseId}: expected must be a plain object`);
  }
  if (Object.keys(expected).length === 0) {
    throw new Error(`Case ${caseId}: expected must not be empty`);
  }
  return expected;
}

export function createEvaluationCase(params: {
  id: string;
  capabilityId: CapabilityId;
  locale: "en" | "bm";
  input: Record<string, unknown>;
  expected: Record<string, unknown>;
  fixtureVersion: string;
  datasetRevision: string;
}): EvaluationCase {
  const id = validateStringNonEmpty(params.id, "id");
  const capabilityId = params.capabilityId;
  if (!SUPPORTED_CAPABILITIES.has(capabilityId)) {
    throw new Error(
      `capabilityId must be one of: ${CAPABILITY_IDS.join(", ")}`,
    );
  }
  const locale = params.locale;
  if (!SUPPORTED_LOCALES.has(locale)) {
    throw new Error(`locale must be one of: en, bm`);
  }
  const fixtureVersion = validateStringNonEmpty(
    params.fixtureVersion,
    "fixtureVersion",
  );
  const datasetRevision = validateStringNonEmpty(
    params.datasetRevision,
    "datasetRevision",
  );
  const input = validateCaseInput(params.input, id);
  const expected = validateCaseExpected(params.expected, id);

  return {
    id,
    capabilityId,
    locale,
    input,
    expected,
    fixtureVersion,
    datasetRevision,
  };
}

export function validateEvaluationCases(cases: EvaluationCase[]): string[] {
  const errors: string[] = [];
  const seenIds = new Set<string>();
  for (const c of cases) {
    const id = c.id.trim();
    if (id === "") {
      errors.push(`Case missing blank id`);
    }
    if (seenIds.has(id)) {
      errors.push(`Duplicate case id: ${id}`);
    }
    seenIds.add(id);
    if (!c.fixtureVersion || c.fixtureVersion.trim() === "") {
      errors.push(`Case ${c.id}: missing fixtureVersion`);
    }
    if (!c.datasetRevision || c.datasetRevision.trim() === "") {
      errors.push(`Case ${c.id}: missing datasetRevision`);
    }
    if (!c.expected || Object.keys(c.expected).length === 0) {
      errors.push(`Case ${c.id}: expected must be non-empty object`);
    }
    if (!SUPPORTED_CAPABILITIES.has(c.capabilityId)) {
      errors.push(`Case ${c.id}: unsupported capabilityId`);
    }
    if (!SUPPORTED_LOCALES.has(c.locale)) {
      errors.push(`Case ${c.id}: unsupported locale`);
    }
    if (!isPlainObject(c.input)) {
      errors.push(`Case ${c.id}: input must be a plain object`);
    }
    if (!isPlainObject(c.expected)) {
      errors.push(`Case ${c.id}: expected must be a plain object`);
    }
  }
  return errors;
}
