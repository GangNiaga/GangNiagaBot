# FIX-03 Evidence — Atomic Library move and undo

- **Date:** 2026-11-25
- **Base SHA:** `92e0037062505ec6b694c57017bef9f214c65182`
- **Independent Kilo Review Session:** `ses_dee52ea8effeD0vpPzugRVCMaL`

## Final Disposition — 2026-11-26

the board now records the card as `done`
the review field now reads `FINAL: APPROVED (no changes required)` and the reconciliation of the earlier `CHANGES_REQUIRED` record
the current verification evidence is in this file: `../evidence/fix-03-autopilot-2026-11-25.md`

the narrative below is the 2026-11-25 record and is superseded by this section for status purposes.

## Summary

Now let me look at FIX-01 (dependency), the library service, existing tests, and git state.

The implementation already appears present in `service.ts` and `routes.ts` at HEAD, with `library.integration.test.ts` untracked. Let me verify the actual state — check package.json scripts, test-db setup, and run the guard/self-test.

Self-test passes. Let me check the board status and whether the test PostgreSQL is available.

Test database is available. FIX-03 is P0 in_progress owned by kilo-autopilot. The implementation exists at HEAD in `service.ts`/`routes.ts`, with `library.integration.test.ts` untracked. Let me run the tests to verify.

All 13 tests pass (including PostgreSQL fixture tests). Let me run typecheck, format check, and lint on the relevant files.

Typecheck passes. Format check shows issues in the new test file (untracked, part of my work) and pre-existing issues in `service.ts` (at HEAD). Lint has 2 pre-existing `noExplicitAny` warnings in `service.ts`. Let me format the new test file since it's part of my scoped work.

Tests pass and format is clean. Now let me check the evidence/handoff templates and create the deliverables.

Test file passes lint cleanly. Now let me create the evidence receipt and handoff.

Let me run a final guard check to confirm everything is still green.

FIX-03 verification complete. Self-test passes; FIX-03 remains P0 `in_progress` on the board.

## Summary

**Finding:** FIX-03 (Atomic Library move and undo) was already implemented at HEAD — no production source change was needed.

**Verified implementation** (`server/src/library/service.ts`, `server/src/library/routes.ts` at HEAD):
- `moveLibraryEntry` — `database.transaction`, owner-scoped `(ownerScope, resourceRefId)` lookup, conditional write on `expectedRevision` (optimistic concurrency), cycle prevention via `getAncestors` for folder moves, base64url undo token encoding `fromFolderId`/`toFolderId`/`entryId`/`revision`
- `undoLibraryMove` — transaction, undo-token decode, s

## Fresh Checks

- `bun --no-env-file test server/tests/library.integration.test.ts`: exit `0`
- `bun run --filter server typecheck`: exit `0`

## Independent Review Verdict

```text
Let me read the key implementation files to perform the read-only code review.

Now let me check the evidence and handoff documents for FIX-03:

# Read-Only Code Review: FIX-03 — Atomic Library move and undo

## Summary

The FIX-03 implementation is **complete and verified** at HEAD. All acceptance criteria are satisfied by existing code — no production source changes are required.

## Implementation Status

| Aspect | Status |
|--------|--------|
| **Service layer** (`server/src/library/service.ts`) | ✅ Complete — `moveLibraryEntry`, `undoLibraryMove`, `encodeUndoToken`, `decodeUndoToken` |
| **API routes** (`server/src/library/routes.ts`) | ✅ Complete — `POST /api/library/entries/move`, `POST /api/library/undo` |
| **Tests** (`server/tests/library.integration.test.ts`) | ✅ 13/13 passing |
| **Typecheck** | ✅ Passes |
| **Lint/Format** | ✅ Clean (Biome) |

## Key Design Decisions (verified in code)

### `moveLibraryEntry` (`service.ts:187-302`)
- **Atomicity**: `database.transaction` with row-level locking
- **Owner scope**: Enforced via `(ownerScope, resourceRefId)` on both entry and target folder
- **Optimistic concurrency**: `expectedRevision` validation (rejects if `entry.revision !== expectedRevision`)
- **Cycle prevention**: `getAncestors()` checks for folder moves only (`entryType === "folder"`)
- **Undo token**: `encodeUndoToken` produces `undo1:{base64url-json}` with `{fromFolderId, toFolderId, entryId, revision}`

### `undoLibraryMove` (`service.ts:340-458`)
- **Atomicity**: `database.transaction` with `FOR UPDATE` row-level locking
- **Token decoding**: Supports both UUID base64url (`undo1:...`) and legacy 4-part (`undo-{folderId}-{entryId}-{revision}`)
- **Stale rejection**: Throws `LibraryConflictError` when `entry.revision !== decoded.revision`
- **Restore**: Moves entry back to `fromFolderId`; decrements folder revision with `Math.max(1, ...)`
- **Row locking**: `FOR UPDATE` on entry and target folder rows prevents concurrent undo

### Routes (`routes.ts:240-295`)
- `POST /api/library/entries/move` → maps `LibraryConflictError` → **HTTP 409**
- `POST /api/library/undo` → maps `LibraryConflictError` + "Stale" errors → **HTTP 409** via `libraryErrorStatus`

### Test Coverage (13 tests)
- Move/undo round-trip with PostgreSQL fixture
- Revision conflict detection on concurrent moves
- Stale undo token rejection
- Folder cycle prevention
- Undo token encoding/decoding (UUID + legacy 4-part)
- Route security (ownership, 404, 400 responses)

## Co
```
