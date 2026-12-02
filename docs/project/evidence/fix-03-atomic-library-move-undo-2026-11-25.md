# FIX-03 Evidence — Atomic Library move and undo

- **Date:** 2026-11-25
- **Base SHA:** `92e0037062505ec6b694c57017bef9f214c65182`
- **Worktree:** `D:/ChatGPT/GangNiaga/GangNiagaBot`
- **Branch:** `implementation/openbot-consolidation-acp`

## Summary

Verified FIX-03 acceptance criteria against existing source at HEAD:
- `server/src/library/service.ts` — `moveLibraryEntry` uses `database.transaction`, enforces owner scope via `(ownerScope, resourceRefId)`, conditional write on `expectedRevision` (optimistic concurrency), cycle prevention via `getAncestors` for folder moves, returns a base64url undo token encoding `fromFolderId`/`toFolderId`/`entryId`/`revision`; `undoLibraryMove` uses `transaction`, decodes the undo token, rejects stale tokens when `entry.revision !== decoded.revision`, restores to the original `fromFolderId`, decrements folder revision.
- `server/src/library/routes.ts` — `POST /api/library/entries/move` and `POST /api/library/undo` map `LibraryConflictError` to HTTP 409 via `libraryErrorStatus`.
- `server/tests/library.integration.test.ts` — untracked test file covering fake-DB unit tests (move/undo round-trip, cycle rejection, route ownership/404) and real PostgreSQL fixture tests on `postgres://test_user:test_password@localhost:55440/gn_fix07_test` (atomic move+undo, revision conflict on concurrent move, stale undo rejection, folder cycle prevention).

## Fresh Checks

- `bun test server/tests/library.integration.test.ts`: exit `0` — 13 pass, 0 fail, 36 expect() calls
- `bun run --filter server typecheck`: exit `0`
- `bunx biome format server/tests/library.integration.test.ts`: clean (no fixes)
- `bunx biome lint server/tests/library.integration.test.ts`: clean (no findings)

## Evidence

```
bun test v1.4.2
 13 pass
 0 fail
 36 expect() calls
 Ran 13 tests across 1 file. [886.00ms]
```

Includes PostgreSQL fixture cases:
- "moveLibraryEntry and undoLibraryMove work atomically with transaction"
- "moveLibraryEntry rejects concurrent modification with revision conflict"
- "undoLibraryMove rejects stale undo token"
- "moveLibraryEntry prevents cycle in folder hierarchy"

## What this proves

Atomic library move/undo with owner-scoped conditional write, revision-based optimistic concurrency, conflict 409 mapping, cycle prevention, and stale-undo rejection, verified against a real disposable PostgreSQL fixture from FIX-07.

## What this does not prove

Independent review, owner acceptance, or `done`/`verified` status transition in kanban.json. HTTP route-level 409 behavior is covered by unit route tests with a fake DB, not a live server against PostgreSQL.

## Reviewer / date / linked acceptance / next step

Reviewer: pending. Date: 2026-11-25. Linked acceptance: FIX-03 acceptance (transaction with owner/revision conditional write; concurrent moves/undo and cycle prevention; conflict 409; actual PostgreSQL fixture). Next step: coordinator review and status transition per guard/review procedure.
