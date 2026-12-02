# ADV-01.7 audit remediation execution contract — 27 November 2026

Owner authorization: current user requested implementation of the reviewed fixes. This is a bounded execution contract within the existing canonical board, not a new roadmap or board. Branch: `implementation/openbot-consolidation-acp`; base HEAD: `92e0037062505ec6b694c57017bef9f214c65182`. Existing dirty source and stopped fleet are preserved. No production changes, preview seeding, remote push or deployment.

## Scope and ownership

- Replay worker: recorder procedure/routes/wiring, production app dependencies and focused recorder integration tests. Fix procedure ownership/revision update, selected Bot/computer authorization, actor-scoped credential resolution/preflight, in-flight cancellation/deadline, origin validation before dispatch, and input-sensitive HTTP fixtures.
- Shared database worker: `shared/agent-database.ts` and focused shared/server agent-database tests. Serialize revision/quota/write/delete across independent instances/processes without changing public semantics; preserve data and error behavior.
- Coordinator worker: `.autopilot/fleet_state.py`, `.autopilot/fleet_daemon.py` and focused coordinator tests. Preserve conflicting/deleted/unowned worktree data, protect active worktrees before preparation, and retain mandatory card tests alongside changed tests.
- Primary Codex: integration, baseline snapshots, safe test-database configuration, final verification, independent review and canonical evidence/handover. Workers share the workspace and must not revert inherited or other workers' edits.

## First action and acceptance

1. Snapshot owned files and write focused regression tests; record the expected failure before changing implementation.
2. Implement fixes using existing guards/services, preserving authorization, approvals, auditing, cancellation and resource ownership.
3. Run narrow suites first, then replay integration against the existing dedicated `127.0.0.1:55439/gn_fix07_test` fixture. Never fall back to the application database and never print credentials. No schema migration or preview seed is part of this task.
4. Verify shared-database simultaneous quota/revision cases and coordinator conflicting/deleted/unowned worktree cases on temporary fixtures. Test mandatory suite retention and exclusive run ownership.
5. Run current server/app/test typechecks and changed-file lint, project guard and appropriate regressions. Obtain independent TypeScript/security/Python review; resolve material findings.
6. Update evidence and canonical handover only to the proof obtained. Authenticated Recorder/browser acceptance and result reopen require their own runtime proof. Do not silently certify MEX-02, resume the fleet, or count all Manus tasks ready.

## Initial state

- `ADV-01.7`: review; `MEX-02`: backlog; all Manus implementation cards held.
- No live `fleet_daemon.py` process observed at task start.
- Recorder focused integration baseline previously passed 8 tests on current source, but security and acceptance gaps remain.
- Shared database `maxEntries=1` probe currently permits two simultaneous inserted records.
- Coordinator refresh currently discards same-path conflicts/deletions; test selector can omit curated suites when a test changes.

## Verification ledger

Implementation and final evidence pending. Each worker must report red/green results and files changed; primary verifies integration and review before completion claims.

## Owner steering and resumed delegation

The owner subsequently stopped additional test execution and then explicitly requested fast delegated implementation. The resumed workers implement source repairs and obtain independent source review without running test suites or broad typechecks. This supersedes the execution steps above for this attempt; unrun gates remain NOT_RUN and no feature is certified from static review alone.

| Owner | Exclusive write scope | State |
|---|---|---|
| replay_security_fix | Recorder, gateway/client, scoped password/approval seams and recorder app mount | Implementing |
| database_concurrency_fix | shared/agent-database.ts | Implementing |
| coordinator_safety_fix | .autopilot/fleet_state.py, fleet_daemon.py and lock helper if necessary | Implementing |
| Primary Codex | agent-computer navigation/network receiver; integration, evidence and handover | Implementing |

Ruling: preserve the dirty canonical checkout with per-file baseline snapshots rather than reconstructing an overlay worktree with the refresh code currently under repair. No worker may rewrite canonical board state or another worker's files. The primary remains the single board coordinator. Manus implementation remains dependent on MEX-02; no dependency or acceptance criterion is removed.
