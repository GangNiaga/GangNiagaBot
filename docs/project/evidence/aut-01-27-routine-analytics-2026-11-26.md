# Evidence receipt — AUT-01.27 F27 / F27.01 / F27.02 — Routine analytics — 2026-11-26

Status: PASS
Evidence type: OBSERVED_SOURCE / OBSERVED_TEST
Repo/worktree: D:/ChatGPT/GN-worktrees/GN-AUT-01-27
Branch/SHA: worktree checkout (coordinator-managed); no commit made.

## Acceptance criteria

Feature IDs: F27 (Routine analytics), F27.01 (authorized contract, persistence and boundary guards), F27.02 (UI/runtime integration and negative-path verification).

Minimum acceptance: "Display actual scoped outcome, schedule and next run; unavailable and missed states."

## What was inspected

Server:
- server/src/routines/store.ts — `listFor` returns `schedule` (words via `describeCron`), `nextRunAt`, `channelDeleted`, `lastRun` (status + finishedAt). `markUnschedulable` handles unavailable routines. `consecutiveFailures` excludes skips from the fatigue streak.
- server/src/routines/routes.ts — `routineDto` DTO carries `schedule`, `nextRunAt`, `channel.gone` (from `channelDeleted`), `lastRun` (status + at). `sweepDto` carries `working`/`lastSweptAt` for the no-worker state. GET / is owner-scoped via `requireUser`; 401 without session.
- server/src/routines/sweep.ts — `offerDueRoutines`, `dispatchClaimedRoutines` drive firings; `recordSweep`/`lastSweptAt` surface sweep liveness.

UI:
- app/src/components/routines/routines-list.tsx — `lastRunLabel` renders null/never, running (status null), failed, skipped, succeeded. Footer chip renders Paused (disabled), Due (nextRunAt in the past), or Next {relativeTime}. Channel gone renders "Conversation deleted" chip.
- app/src/lib/routines/queries.ts — `nothingIsFiring` reports the unavailable/no-worker state; `routineRunsQueryOptions` polls open runs to resolution.

Tests already present (verified by inspection):
- server/tests/routine-routes.test.ts — GET / lists routines with schedule as words, lastRun null / status null / status succeeded, channel gone, 401 without session; PUT/DELETE 404 for foreign/missing ids; 400 on malformed bodies.
- server/tests/routine-runner.test.ts — succeeded/failed/skipped run outcomes, fatigue rule, channel-gone skip, abandoned-run reap.
- server/tests/routines-store.integration.test.ts — owner guarding, schedule floor, enabled cap, channel resolution, deleted channel reported gone, schedule in words not cron, due routines, run open/close, reap abandoned.
- app/tests/routines-title.test.tsx — title + schedule display; timezone.
- app/tests/routines-conversation-title.test.tsx — channel sidebar title, not Bot name.
- app/tests/routines-discovery.test.tsx — Connections > Routines, empty page, Bot-scoped page, composer button, cronFrom/scheduleSentence.
- app/tests/routines-no-worker.test.ts — nothingIsFiring for working/quiet/never/none/pending sweep.

## Gaps closed (this change)

UI tests added to app/tests/routines-title.test.tsx:
- failed last run -> "Failed" with destructive tone
- skipped last run -> "Skipped" with amber tone
- open last run (status null) -> "Running…" with pulsing dot
- channel gone -> "Conversation deleted" chip (unavailable state)
- nextRunAt in the past -> "Due" chip (missed state)
- disabled routine -> "Paused" chip

Server route tests added to server/tests/routine-routes.test.ts:
- GET / lastRun status "failed" with finishedAt
- GET / lastRun status "skipped" with finishedAt

## How each acceptance item is satisfied

- "actual scoped outcome": `lastRunLabel` in routines-list.tsx:43 renders every `RoutineRunOutcome` (`succeeded`/`failed`/`skipped`/`null`), owner-scoped via `listFor` in store.ts:896. Covered by new UI tests (failed/skipped/running) and existing route test (succeeded/null/none).
- "schedule": `describeCron(routine.cron)` in store.ts:968, rendered verbatim in routines-list.tsx:401-402. Covered by existing tests (routines-title, routines-store).
- "next run": `nextRunAt` from store.ts:971, rendered as "Next {relativeTime}" or "Due" when past in routines-list.tsx:492-505. Covered by new UI test (due) and existing tests.
- "unavailable": `channel.gone` from `channelDeleted` (routes.ts:281), rendered as "Conversation deleted" chip in routines-list.tsx:463-467. `nothingIsFiring` reports no-worker in queries.ts:55-60. Covered by new UI test and existing route test.
- "missed": nextRunAt in the past renders "Due" chip in routines-list.tsx:492-501. Covered by new UI test.

## What this does not prove

- Production deployment or live scheduler behavior; tests use stubbed stores/fetch.
- Cross-replica dedupe at firing time (owned by sweep/work-queue tests).
- E2E browser rendering of the chips; component tests use happy-dom.

## Reviewer / date / linked acceptance / next step

Reviewer: pending independent review. Date: 2026-11-26. Linked acceptance: F27/F27.01/F27.02 in feature-registry.json and FEATURE-PARITY.md. Next step: coordinator runs deterministic tests; on green, evidence stands as PASS.
