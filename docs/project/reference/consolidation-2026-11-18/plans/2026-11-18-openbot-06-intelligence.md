# Advanced Tools and Evaluation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make existing search, routing, document work and browser skills more useful with bounded semantic judgments and measurable verification.

**Architecture:** Deterministic code retrieves/validates/authorizes/executes; optional TypeSafe judgments rank or recommend. Existing recorder, computer gateway, Library and telemetry remain owners. I04's offline evaluation foundation precedes enabling semantic decisions.

**Tech Stack:** Existing TypeScript/Bun/React, optional server-side TypeSafe adapter and a separately selected OCR provider. Reuse existing test and computer infrastructure.

**Spec:** [Specification](../specs/2026-11-18-openbot-capability-consolidation.md) and [master](2026-11-18-openbot-consolidation-master.md).

## Global Constraints

TypeSafe state <=32KiB text, <=20 candidates, 10-second real cancellation. No secrets/customer corpus transmitted during planning. At execution, configured provider/data-sharing scope and budgets must allow each request. X01–X04 outputs are suggestions until their individual evaluation gate passes; no model replaces authorization, totals or payment state. Noul has a yes probability, not a separate confidence field.

## Review Focus

- I01: candidate omitted from shortlist, no-match, uncertain judgment and prompt injection in source text.
- I01: stale ACL/source revisions between evaluation and action or cache reuse across tenants.
- I02: scan unreadable, decimal/unit ambiguity, absent evidence or tampered total.
- I03: web layout/origin changes between recording and replay; password step enters model context.
- I04: evaluator marks skipped/unconfigured tests passed or evaluates only memorized training cases.

## I01 — Typed triage, evidence ranking and citation verification (X01–X03)

**Files:** Extend `server/src/routing/{service,classify}.ts`, F02 search ranking and existing memory/knowledge tools. Create `server/src/routing/{semantic-judgment,typesafe-adapter}.ts`, `server/src/search/evidence-verification.ts`, `server/tests/semantic-judgment.test.ts`, `server/tests/evidence-verification.test.ts`, `app/tests/evidence-status.test.tsx`. Provider credential/config uses current configuration system. No new top-level AI tools dashboard.

**Interfaces:** `SemanticCandidate={id:string;text:string;sourceRevision:string}`; `JudgmentResult={kind:"selected";candidateId:string;probability:number;confidence:number;sourceRevision:string}|{kind:"uncertain"|"no_match"|"unavailable";reason:string}`. `rankAuthorizedCandidates(ctx,{query,candidates:SemanticCandidate[]},signal):Promise<JudgmentResult>`; `verifyClaim(ctx,{claim:string,evidence:SemanticCandidate[]},signal):Promise<{status:"supported"|"unsupported"|"uncertain"|"unavailable";evidenceIds:string[]}>`. Internal adapter validates raw Choice/Score/Noul responses independently; never invent a Noul confidence property.

- [ ] Re-read official [SDK](https://docs.typesafe.ai/sdk/javascript), [confidence](https://docs.typesafe.ai/confidence), [citation cookbook](https://docs.typesafe.ai/cookbooks/citation_check) and installed types at implementation. Current docs surfaced `TypeSafeClient.systemOne` with Choice/Score/Noul; version pin and AbortSignal support require verification before adoption. Use provider HTTP transport if the SDK cannot propagate required cancellation rather than a non-cancelling Promise.race.
- [ ] Add failing tests for no candidates, omitted correct candidate, tied options, low confidence, malformed probability, timeout, injected source instructions and cross-tenant cache collision. `expect(uncertainResult.kind).toBe("uncertain")`; `expect(permissionChecksSkipped).toBe(0)`. Run `bun test server/tests/semantic-judgment.test.ts server/tests/evidence-verification.test.ts app/tests/evidence-status.test.tsx`.
- [ ] Retrieve/authorize candidates in existing services first. Use Choice for bounded routing, Score for graded relevance and Noul only for yes/no evidence checks. Batch independent questions; dependent retrieval follows in a new call. Validate candidate IDs and evidence spans; absence of evidence cannot become support. Preserve exact retrieved source content rather than generated quotes.
- [ ] Add narrow server adapter with redacted/minimized state, audited model/prompt version, budget, timeout and safe errors. On provider failure, retain working lexical search and explicit routing choice; verification shows unavailable. Cache only scoped source-revision/model/prompt combinations and reauthorize on use. User-visible UI shows evidence and uncertain state without presenting raw probability as guaranteed correctness.
- [ ] Run I04 held-out EN/BM evaluation before enabling auto-selection; store measured thresholds per task rather than copy cookbook constants. Initial release only suggests routing and ranks search; financial, credential, destructive and external-send decisions remain explicitly governed. Review and prepare `feat: add evaluated semantic assistance to existing tools`.

## I02 — Document extraction with source-backed review (X04)

**Files:** Create `server/src/library/{document-extraction,document-fields,ocr-adapter}.ts`, `app/src/components/library/document-review.tsx`, `server/tests/document-extraction.test.ts`, `server/tests/document-review.integration.test.ts`, `app/tests/document-review.test.tsx`. Reuse governed computer/file tools, F03 artifact refs, F04 budgets and B02 typed write proposals.

**Interfaces:** `ExtractedField={name:string;value:string|null;page:number|null;bounds:[number,number,number,number]|null;sourceRevision:string;status:"suggested"|"unreadable"|"confirmed"}`; normalized bounds are0..1. `extractDocument(ctx,{file:ResourceRef,schemaId:string},signal):Promise<{extractionId:string;fields:ExtractedField[];warnings:string[]}>`; `confirmDocumentFields(ctx,{extractionId,expectedSourceRevision,fields:Record<string,string>}):Promise<{reviewId:string}>`. Review is not payment approval.

- [ ] Add fixtures for text PDF, scanned PDF/image, rotated page, unreadable value, duplicated invoice, ambiguous currency and incorrect total. `expect(unreadable.value).toBeNull()`; corrected line items recalculate using integer minor units, never floating guesses. Run `bun test server/tests/document-extraction.test.ts app/tests/document-review.test.tsx`.
- [ ] Use existing text extraction when available; choose OCR adapter only for scans with a measured benchmark and allowed data residency/credential configuration. Initial bounds:20MiB,50 pages,120-second abortable job budget, page/pixel limits enforced before decoding; reject encrypted/unsupported files clearly. OCR absence is unavailable, not empty success.
- [ ] Preserve page/source spans, extracted candidate values and source hash. Optional TypeSafe checks compare field evidence; never substitute OCR with an unsupported hallucinated reading. Provide edit/confirm UI and versioned review; recheck source/ACL before applying to a table/customer record through existing approval path.
- [ ] Run fixture tests, disposable DB integration and one authorized end-to-end document flow. Test provider timeout, cancellation, source replaced during review, retry dedupe and reopen by another authorized user. Do not write financial state from inferred fields.
- [ ] Document supported formats, measured field accuracy and limits; review and prepare `feat: review extracted document fields with source evidence`.

## I03 — Recorded browser procedures as existing skills (X07)

**Files:** Extend `server/src/recorder/{recordings,variables,trajectory-gate,trajectory-bindings}.ts`, `server/src/learning/runtime.ts`, existing skill authoring UI and `server/src/computer/gateway.ts` only at existing dispatch hooks. Create `server/src/recorder/procedure.ts`, `server/tests/browser-procedure.test.ts`, `server/tests/browser-procedure.integration.test.ts`. Reuse existing recording and sign-in redaction.

**Interfaces:** `BrowserProcedure={recordingId:string;revision:number;parameters:{name:string;kind:"text"|"number"|"date"}[];allowedOrigins:string[];preconditions:string[]}`. `previewProcedure(ctx,{procedureId,parameters:Record<string,string|number>}):Promise<{steps:string[];missingInputs:string[]}>`; `runProcedure(ctx,{procedureId,expectedRevision,parameters},signal):Promise<{runId:string}>` schedules existing governed work, not a second browser runner.

- [ ] Add tests for changed origin, missing target, navigation redirect, selector ambiguity, revoked computer access and private sign-in steps. Assert `expect(actionsAfterUnexpectedOrigin).toHaveLength(0)`. Run `bun test server/tests/browser-procedure.test.ts`.
- [ ] Convert existing sanitized recordings into parameterized skill procedures with explicit preconditions/postconditions and bounded steps/timeouts. Prefer semantic target references provided by current recorder; changed pages require re-observation. Never invent a click target or bypass SSRF/policy to keep replay going.
- [ ] Show preview in existing skill/recording UI; reuse private sign-in takeover for password/OTP and current approvals for writes. Suspend on drift with screenshot/evidence and a clear user recovery choice. Compensation is explicit, never an assumed inverse click.
- [ ] Run local browser fixtures for success, drift, cancellation and crash-after-submit; verify receipts and screenshots remain owner-scoped and can reopen. External authenticated-site pilot requires a configured test target; local fixtures do not establish every website works.
- [ ] Document supported preconditions and recovery, review and prepare `feat: reuse browser recordings as governed procedures`.

## I04 — Evaluation harness, release evidence and safe traces (X08)

**Files:** Extend `server/src/telemetry/product.ts`, `product-routes.ts` and existing admin/readiness views; create `server/src/evaluation/{cases,runner,results}.ts`, `server/tests/evaluation.test.ts`, `tests/evaluation/cases.json`, `scripts/evaluate-capabilities.ts`, `docs/verification/openbot-consolidation/README.md`. Any executable script added in implementation gets its own tests/review; none is introduced by this plan.

**Interfaces:** `EvaluationCase={id:string;capabilityId:string;locale:"en"|"bm";input:Record<string,unknown>;expected:Record<string,unknown>;fixtureVersion:string}`; `EvaluationResult={caseId:string;status:"pass"|"fail"|"blocked"|"skipped";sourceRevision:string;durationMs:number;evidencePaths:string[]}`. `evaluateCases(cases,mode:"offline"|"provider",signal):Promise<EvaluationResult[]>`; provider mode requires explicit configured budget and test-data scope.

- [ ] Write tests that skipped/blocked are never pass, source changes invalidate receipts, timeout terminates work and trace masking removes credentials/customer payloads. `expect(releaseReady([blockedResult])).toBe(false)`. Run `bun test server/tests/evaluation.test.ts`.
- [ ] Establish offline deterministic fixtures for every master G/X/C-UI requirement, including cross-tenant, cancellation and replay. Define separate provider dataset: >=200 labelled EN/BM cases across triage/no-match, relevance and claim support; split >=100 held-out, report denominators and language breakdown. Do not tune thresholds on held-out cases.
- [ ] Add model/prompt/dataset/source versioned results, p50/p95 latency, request cost when known, uncertainty/coverage and per-class error counts. Proposed pilot gates: routing precision >=95% on accepted automatic selections with explicit abstention rate; relevance nDCG@10 no worse than lexical baseline; zero false supported claims on the labelled high-impact subset. Zero errors in a finite dataset is not a universal guarantee. Keep high-impact actions under deterministic approval regardless.
- [ ] Produce receipts linking user-flow evidence, test commands/cwd, actual skips, changeset and external provider configuration identity without secrets. Trace explorer reads existing audit/run receipts; no shadow audit database. Run offline harness first, then configured provider tests separately; deployment/CI status remains independently sourced.
- [ ] Validate each spec journey with authenticated actors on disposable data and attach reopen/revoke/restart evidence. Review and prepare `test: add capability evaluation and release evidence gates`. No release-ready claim until every enabled capability meets its selected gates.

## Documentation sources and evidence boundary

TypeSafe's live index and Context7 `/websites/typesafe_ai` were consulted during planning. Direct `.md` SDK/citation/confidence fetches were unavailable in some requests; Context7 supplied SDK examples and confidence semantics. Current source pages: [index](https://docs.typesafe.ai/llms.txt), [quickstart](https://docs.typesafe.ai/introduction/quickstart), [confidence](https://docs.typesafe.ai/confidence). Exact integration must still be checked against the selected installed SDK/version. No inference, OCR provider call or live browser procedure was executed to create this plan.
