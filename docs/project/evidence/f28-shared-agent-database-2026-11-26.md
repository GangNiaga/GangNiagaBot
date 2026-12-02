# F28 Shared Agent Database — Per-Feature Reference and Target Acceptance Evidence

## Purpose

Independent verification of feature **F28 — Shared agent database** (and sub-feature **F28.01 — Shared agent database — selectable contract, readiness and boundary verification**) against the current source in this worktree. Acceptance item: "Scoped list/query/write; parameterization/ownership/bounds, concurrency, no app DB access."

Status: static verification plus focused unit/integration tests. No runtime behavior claimed beyond the deterministic test files. No shell/git/test commands run by this change. No edits to `kanban.json`, `feature-registry.json`, `legacy-requirements.json`, or `contract-lock.json`.

## Per-feature reference

| Reference | Location | Entry |
|---|---|---|
| Feature registry | `docs/project/feature-registry.json:279` | `F28` — "Shared agent database", classification `gap-candidate`, acceptance "Scoped list/query/write; parameterization/ownership/bounds, concurrency, no app DB access", status `unverified` |
| Feature registry sub-item | `docs/project/feature-registry.json:1644` | `F28.01` (parent `F28`) — "Shared agent database — selectable contract, readiness and boundary verification", status `unverified` |
| Contract lock | `docs/project/contract-lock.json:47` | `F28`: `14c981bfbcac284451840d02a8fcfdac3eb6cd1c2294f649f7ab4ffec1f34a1b`; referenced in `minimumFeatures` at `:344` and `:669` |
| Kanban card | `docs/project/kanban.json:2113` | "F28 ? Shared agent database", features `["F28", "F28.01"]` |
| Feature parity | `docs/project/FEATURE-PARITY.md:35` | `F28 | Shared agent database | gap-candidate | Scoped list/query/write; parameterization/ownership/bounds, concurrency, no app DB access` |
| REA cross-map | `docs/project/evidence/rea-02-source-verification-2026-11-26.md:44` | `F28 Shared agent database` → `resources/managed-skills/openbot-data/SKILL.md` — external OpenBot `resources/` reference, read-only, not in GangNiagaBot |

## Existing implementation verified

Before this change there was **no** shared agent database module in this worktree: no `agentDatabase`, `sharedDatabase`, or F28-named source exists outside `docs/project/`. The REA cross-map anchor for F28 points to an external OpenBot `resources/managed-skills/openbot-data/SKILL.md` reference (not GangNiagaBot source, not copied).

The bounded store is implemented at:

- `shared/agent-database.ts` — `createAgentDatabase(options)` returning `AgentDatabase` with `list`/`get`/`set`/`delete`, plus `isPlainOwnerId`, error classes, `AgentDatabaseScope`, `AgentDatabaseBounds`, `AgentEntry`.
- `shared/agent-database.test.ts` — focused unit tests (positive + denied/failure).
- `server/tests/agent-database.test.ts` — server-side verification importing `@openbot/shared/agent-database`.

## How each acceptance item is satisfied

| Acceptance item | How it is satisfied |
|---|---|
| **Scoped list/query/write** | `list(options?)` returns entries paginated by `cursor`/`limit`; `get(key)` reads one record; `set(input)` writes/creates; `delete(input)` removes. All operations are scoped to one `(scope, ownerId)` directory, so one owner never lists/reads/writes another owner's records. |
| **Parameterization** | Keys are validated (`keyLengthBound`): non-empty, ≤ `maxKeyLength`, no NUL bytes. Values are validated (`isJsonValue` / `validateValue`): JSON-serializable only, ≤ `maxValueBytes`. Inputs use typed `AgentDatabaseSetInput` / `AgentDatabaseDeleteInput` / `AgentDatabaseListOptions`. No `any` or unsafe casts. |
| **Ownership** | Constructor takes `scope: "personal" \| "company"` and `ownerId` (validated plain name ≤ 64 chars). Records live under `<directory>/<scope>-<ownerId>/`. Cross-scope and cross-owner reads return no data (tests assert isolation). |
| **Bounds** | `DEFAULT_BOUNDS`: `maxKeyLength` 200, `maxValueBytes` 64 KiB, `maxEntries` 1000, `maxTotalBytes` 10 MiB. Over-limit writes throw `AgentDatabaseTooLargeError` / `AgentDatabaseBoundExceededError`. Entry overwrite at the limit is allowed. |
| **Concurrency** | Every record carries a `revision`. `set`/`delete` accept `expectedRevision`; a mismatch throws `AgentDatabaseConflictError`. Writes use a temp file + atomic `rename`. Revision is bumped on every successful write. |
| **No app DB access** | The store is file-system only: `mkdir`/`readFile`/`writeFile`/`rename`/`rm` under an owner directory. It never reads `DATABASE_URL`, never imports `drizzle` or the app `Database`, and never touches Postgres. Verified by `server/tests/agent-database.test.ts` which constructs the store with no database configuration. |

## Tests

- `shared/agent-database.test.ts`: write/read/list round-trip, missing key → `null`, owner and scope isolation, revision bump on overwrite, cursor pagination, empty list, empty/over-long key rejection, non-JSON value rejection, over-size value rejection, invalid scope/owner rejection, bounds reporting, stale-revision `set` and `delete` conflicts, delete missing → `AgentDatabaseNotFoundError`, entry-limit enforcement, overwrite-at-limit allowed.
- `server/tests/agent-database.test.ts`: server-scoped write/read/list, owner isolation, personal vs company isolation for the same owner id, stale-revision conflict, delete-missing, bounds rejection, no-DATABASE_URL construction.

## Status and limitations

- `F28` / `F28.01` remain `unverified` in `feature-registry.json` pending coordinator-run deterministic tests and owner acceptance; this change adds the implementation and focused test evidence but does not edit the registry.
- Tests are static/focused unit and server-side tests. Authenticated E2E, production verification, remote CI and cross-replica concurrency are out of scope for this card.
- The store is single-process file-system based; cross-process file locking is not implemented. Concurrent writers within one process are guarded by revision checks; cross-process conflicts surface as revision mismatches on the losing write.
