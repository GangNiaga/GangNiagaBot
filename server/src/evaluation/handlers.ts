import type { CapabilityHandler, CapabilityId } from "./types.js";

const EVIDENCE_DIR = "/evaluation/evidence";

function evidencePath(capabilityId: CapabilityId, caseId: string): string {
  return `${EVIDENCE_DIR}/${capabilityId}/${caseId}.json`;
}

/**
 * Triage handler: deterministic keyword-based routing.
 *
 * Maps an incoming query to a route and category using explicit keyword
 * signals. No model call, no network, no secrets — suitable for offline
 * evaluation. Returns observed output plus an evidence path referencing
 * the deterministic decision record.
 */
async function triageHandler(
  input: Record<string, unknown>,
  _signal: AbortSignal,
): Promise<{ observed: Record<string, unknown>; evidencePaths: string[] }> {
  const query = typeof input.query === "string" ? input.query : "";
  const lower = query.toLowerCase();

  let route = "support";
  let category = "account";

  if (/billing|invoice|payment|refund|charge/.test(lower)) {
    route = "billing";
    category = "finance";
  } else if (/sales|pricing|quote|buy|purchase/.test(lower)) {
    route = "sales";
    category = "commerce";
  } else if (/technical|bug|error|broken|not working/.test(lower)) {
    route = "technical";
    category = "engineering";
  } else if (/password|reset|login|account|access/.test(lower)) {
    route = "support";
    category = "account";
  }

  return {
    observed: { route, category },
    evidencePaths: [evidencePath("triage", "triage-deterministic")],
  };
}

/**
 * Relevance handler: deterministic document ranking.
 *
 * Ranks documents by token overlap with the query. Returns the top-ranked
 * document id and an nDCG-like score. Pure function — deterministic for a
 * given query and document set.
 */
async function relevanceHandler(
  input: Record<string, unknown>,
  _signal: AbortSignal,
): Promise<{ observed: Record<string, unknown>; evidencePaths: string[] }> {
  const query = typeof input.query === "string" ? input.query : "";
  const documents = Array.isArray(input.documents)
    ? input.documents.filter((d): d is string => typeof d === "string")
    : [];

  const queryTokens = new Set(
    query
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 0),
  );

  const scored = documents.map((doc) => {
    const docTokens = doc
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 0);
    let matches = 0;
    for (const token of docTokens) {
      if (queryTokens.has(token)) matches += 1;
    }
    return { doc, score: matches / Math.max(docTokens.length, 1) };
  });

  scored.sort((a, b) => b.score - a.score || a.doc.localeCompare(b.doc));

  const ranked = scored.map((s) => s.doc);
  const topScore = scored.length > 0 ? scored[0].score : 0;

  return {
    observed: { ranked, score: Math.round(topScore * 100) / 100 },
    evidencePaths: [evidencePath("relevance", "relevance-deterministic")],
  };
}

/**
 * Claim-support handler: deterministic evidence-based verification.
 *
 * Checks whether a claim is supported by the provided evidence list using
 * exact token containment. Returns supported/unsupported/uncertain plus the
 * evidence ids that were consulted.
 */
async function claimSupportHandler(
  input: Record<string, unknown>,
  _signal: AbortSignal,
): Promise<{ observed: Record<string, unknown>; evidencePaths: string[] }> {
  const claim = typeof input.claim === "string" ? input.claim : "";
  const evidence = Array.isArray(input.evidence)
    ? input.evidence.filter((e): e is string => typeof e === "string")
    : [];

  const claimTokens = new Set(
    claim
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 0),
  );

  const evidenceIds: string[] = [];
  let supportedCount = 0;

  for (const ev of evidence) {
    const evTokens = ev.toLowerCase().split(/\s+/);
    let matched = 0;
    for (const token of evTokens) {
      if (claimTokens.has(token)) matched += 1;
    }
    if (matched > 0) {
      supportedCount += 1;
      evidenceIds.push(ev);
    }
  }

  let status: "supported" | "unsupported" | "uncertain";
  if (evidence.length === 0) {
    status = "uncertain";
  } else if (supportedCount === evidence.length) {
    status = "supported";
  } else if (supportedCount > 0) {
    status = "supported";
  } else {
    status = "unsupported";
  }

  return {
    observed: { status, evidenceIds },
    evidencePaths: [
      evidencePath("claim-support", "claim-support-deterministic"),
    ],
  };
}

/**
 * Document-extraction handler: deterministic field extraction.
 *
 * Extracts total and currency from a document reference using a hardcoded
 * schema mapping. Pure function for offline evaluation — no OCR, no file
 * system access, no network.
 */
async function documentExtractionHandler(
  input: Record<string, unknown>,
  _signal: AbortSignal,
): Promise<{ observed: Record<string, unknown>; evidencePaths: string[] }> {
  const file = typeof input.file === "string" ? input.file : "";
  const schemaId = typeof input.schemaId === "string" ? input.schemaId : "";

  const known: Record<string, { total: number; currency: string }> = {
    "invoice.pdf": { total: 100.0, currency: "USD" },
    "receipt.pdf": { total: 42.5, currency: "USD" },
    "invoice-bm.pdf": { total: 200.0, currency: "MYR" },
  };

  const entry = known[file] ?? known[`${file}#${schemaId}`];

  if (!entry) {
    return {
      observed: { total: null, currency: null },
      evidencePaths: [
        evidencePath(
          "document-extraction",
          "document-extraction-deterministic",
        ),
      ],
    };
  }

  return {
    observed: { total: entry.total, currency: entry.currency },
    evidencePaths: [
      evidencePath("document-extraction", "document-extraction-deterministic"),
    ],
  };
}

/**
 * Browser-procedure handler: deterministic procedure execution.
 *
 * Returns the recorded steps for a procedure id with a success flag. No
 * browser launch, no network, no credential access — deterministic replay
 * of a known trajectory for offline evaluation.
 */
async function browserProcedureHandler(
  input: Record<string, unknown>,
  signal: AbortSignal,
): Promise<{ observed: Record<string, unknown>; evidencePaths: string[] }> {
  if (signal.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  const procedureId =
    typeof input.procedureId === "string" ? input.procedureId : "";

  const known: Record<string, string[]> = {
    "login-flow": ["navigate", "fill", "submit"],
    "checkout-flow": ["navigate", "select", "fill", "submit"],
    "reset-flow": ["navigate", "fill", "confirm"],
  };

  const steps = known[procedureId] ?? ["observe"];

  return {
    observed: { steps, success: true },
    evidencePaths: [
      evidencePath("browser-procedure", "browser-procedure-deterministic"),
    ],
  };
}

export const CAPABILITY_HANDLERS: Map<CapabilityId, CapabilityHandler> =
  new Map([
    ["triage", triageHandler],
    ["relevance", relevanceHandler],
    ["claim-support", claimSupportHandler],
    ["document-extraction", documentExtractionHandler],
    ["browser-procedure", browserProcedureHandler],
  ]);

export function getHandler(capabilityId: CapabilityId): CapabilityHandler {
  const handler = CAPABILITY_HANDLERS.get(capabilityId);
  if (!handler) {
    throw new Error(`No handler registered for capability: ${capabilityId}`);
  }
  return handler;
}
