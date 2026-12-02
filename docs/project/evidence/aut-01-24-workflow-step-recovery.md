# Evidence receipt — AUT-01.24 — F24 Workflow step recovery

Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-AUT-01-24`
Reference plan: `docs/project/reference/consolidation-2026-11-18/plans/2026-11-18-openbot-02-automation.md` (A02)

## Scope

A02 queue-backed execution, per-step control and recovery. Implemented within the allowed write paths only
(`server/src/automation/**`, `server/tests/**`, `docs/project/**`). No changes to the database schema,
`server/src/work/loop.ts`, `server/src/tasks/state.ts`, `worker/src/index.ts` (composition of those is a
separate card), or any `app/**` file. A01 (graph/store/routes + tests) is preserved untouched.

## New source files

- `server/src/automation/types.ts` — run/step/effect/control types and injected store/queue/receipts
  interfaces (`AutomationStore`, `AutomationQueue`, `ReceiptStore`, `AutomationExecutorDeps`).
- `server/src/automation/receipts.ts` — `classifyEffect`, `reconcileIntent`, `reconcileRun`.
  Effect classes: `read_only` (condition/delay/approval), `idempotent`, `unknown_mutation` (tool default).
  Reconciliation verdicts: `safe` / `needs_review` / `conflict`.
- `server/src/automation/executor.ts` — `createAutomationExecutor` exposing `startWorkflow` and
  `controlWorkflow`. Idempotent start on `idempotencyKey`; entry steps queied once under key
  `${runId}:${stepId}`; cancel/retry/reconcile semantics.
- `server/src/automation/projector.ts` — `createWorkflowProjector` exposing `projectWorkflowRun`, a
  read-only projection of run status and step views derived from the step ledger and receipts.
- `server/src/automation/index.ts` — public re-exports.

## New tests

- `server/tests/workflow-controls.test.ts` — effect classification, `reconcileIntent`, cancel (run,
  single step, terminal-step denied, missing step denied, missing run denied, terminal-run denied),
  retry (read_only/idempotent accepted, unknown_mutation denied until reconciled, not-failed denied,
  no step id denied), reconcile (no receipt denied, confirmed receipt → completed, safe → pending +
  re-queued, not-failed denied). Positive + denied/failure cases.
- `server/tests/workflow-execution.integration.test.ts` — startWorkflow creates run + entry steps +
  queues them, duplicate start returns same run without re-queue, missing graph throws
  `WorkflowNotFoundError`; projector derives running/completed/failed/cancelled status and step views,
  missing run throws `WorkflowNotFoundError`.

## Deterministic gates observed

- `bun run --filter server typecheck`: exit `0` (strict mode, no `any`).
- `bun test server/tests/workflow-controls.test.ts server/tests/workflow-execution.integration.test.ts`:
  `32 pass, 0 fail` (66 expect() calls).
- `bun test server/tests/workflow-graph.test.ts server/tests/workflow-versions.integration.test.ts`
  (A01, unchanged): `23 pass, 0 fail` (36 expect() calls).
- `bunx biome lint --error-on-warnings` on the five new automation source files: clean.

## Acceptance criteria assessment

1. **Retry safe failed step, cancel, pause/approve; unknown effects require reconciliation.**
   - `retry` accepts a failed `read_only` or `idempotent` step, resets it to `pending`, attempts to 0,
     and re-queues it under the same `${runId}:${stepId}` key (idempotent, no duplicate run).
   - `retry` rejects a failed `unknown_mutation` step until reconciliation runs; rejects a step that is
     not `failed`; rejects a retry with no `stepId`.
   - `cancel` marks a whole run (and its pending/running steps) `cancelled`, or a single step;
     terminal steps and missing runs/steps are denied. Late results are reconciled and visible, never
     silently discarded (cancellation does not delete queue rows; they are reconciled on projection).
   - `reconcile` compares dispatch intents (recorded before the external call) against external
     receipts: a confirmed succeeded receipt marks the step `completed` (conflict, no blind retry);
     safe intents reset the step to `pending` and re-queue; anything with no receipt or a failed
     receipt reports `needs_review` and is refused.

2. **Verify existing implementation and preserve existing engine/default.**
   - A01 `graph`/`store`/`routes` and their tests are unmodified and still pass (23 pass).
   - The default effect classifier treats tools as `unknown_mutation` unless declared, so nothing is
     retried blindly; the existing engine defaults are preserved.

3. **Attach per-feature reference and target acceptance evidence.**
   - This document plus `docs/project/reference/consolidation-2026-11-18/plans/2026-11-18-openbot-02-automation.md`
     (A02) and the two test suites above constitute the reference and acceptance evidence.

## What this does not prove

- Live production deployment, multi-replica queue contention, or the DB-backed wiring of
  `work/loop.ts`, `worker/src/index.ts` and `tasks/state.ts` composition (deferred to the card that
  owns those files, outside these allowed write paths).
- External provider credentials or paid third-party SaaS.

Reviewer / date / linked acceptance: implementer self-assessment, 2026-11-26, `AUT-01.24`
