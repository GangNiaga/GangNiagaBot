# Evidence receipt — DATA-01.28 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-DATA-01-28` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_de65ed52dffewj2ehTbi7jfgvo`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_de65ad78dffe4kLQ43m6z4dl7S`), run `data-01-28-c69eddcc`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/agent-database.test.ts server/tests/organization-install.integration.test.ts shared/agent-database.test.ts`: exit `0` (`35 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on 3 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `docs/project/ALIGNMENT.md`: `c028d81fbb77c6719722957b8fe1bb500a7f12cfc7cbd3ce9d5f3519c28e6137`
- `docs/project/FEATURE-PARITY.md`: `f783ca9e1cb79a9c7c4ad5538dcee958c1cceeb0a8a259938819dc8cbfdcb8c8`
- `docs/project/KANBAN.md`: `82a31ba6c9bb1670e65066f363666e27552097990c5d166ffc2d1d38f9b787cb`
- `docs/project/RELEASE-CHECKLIST.md`: `4519928be479f1cc880421d13848e2cc01b41ccad81a2184b01c94a17e10ba63`
- `docs/project/ROADMAP.md`: `e684ae1df8884cdc63d121bf8383d88c165d5b792bd40b30f587e0e756349a4c`
- `docs/project/START-HERE.md`: `bd533250aacb35b3c2a0f42852cfb9708272111a06a836f6a6b580574ad6acab`
- `docs/project/evidence/f28-shared-agent-database-2026-11-26.md`: `1ec091484782b3a8d85ee9cd93f384a1810324ad9f88c12e5aeee13f41445b33`
- `docs/project/evidence/md-alignment-2026-11-26.md`: `23a42d347088200232fcd30322332f4c64835e245377249edcc2765dea242410`
- `server/tests/agent-database.test.ts`: `2112e8e618481df86fcd54243fe3db33e5a9639b3025e58d0a0432a9b12c6eff`
- `server/tests/organization-install.integration.test.ts`: `78eb8d49efb477465d1d15c63fd0b34c3b689a40222f90afcb02ca549ece6510`
- `shared/agent-database.test.ts`: `90c316401fd1ace645015cdbcf0c2e4ae76143312e1c6aa3a844231a379b7c33`
- `shared/agent-database.ts`: `22538f670099733b707eef36e441ecdd5145af82434818a12344e6c0734076b0`

## Independent Review Excerpt
```text
Now I have a comprehensive understanding of the F28 feature. Let me analyze the evidence and determine the verdict.

**Key findings:**

1. **Implementation**: `shared/agent-database.ts` implements a file-system key-value store (F28 / F28.01 — Shared agent database) with:
   - No `DATABASE_URL`/Postgres access (file-based only)
   - Proper TypeScript types and interfaces
   - Bounds: `maxKeyLength` 200, `maxValueBytes` 64 KiB, `maxEntries` 1000, `maxTotalBytes` 10 MiB
   - Ownership: scoped to `(scope, ownerId)` directories
   - Concurrency: revision-based conflict detection via `expectedRevision`
   - Error classes: `AgentDatabaseError`, `NotFoundError`, `ConflictError`, `ValidationError`, `TooLargeError`, `BoundExceededError`

2. **Tests**: All 35 tests pass across `shared/agent-database.test.ts` and `server/tests/agent-database.test.ts` (0 skip)

3. **Typecheck & Lint**: Both pass (`bun run --filter server typecheck`: exit 0; `biome lint --diagnostic-level=error`: exit 0)

4. **Acceptance criteria satisfied** (per evidence file `f28-shared-agent-database-2026-11-26.md`):
   - **Scoped list/query/write**: `list()`, `get()`, `set()`, `delete()` all scoped to `(scope, ownerId)`
   - **Parameterization**: key/value validation, JSON-serializable only, length/bound checks
   - **Ownership**: constructor takes `scope` + `ownerId`; cross-owner/scope isolation asserted in tests
   - **Bounds**: `DEFAULT_BOUNDS` enforced; over-limit writes throw specific errors
   - **Concurrency**: `expectedRevision` mismatch → `AgentDatabaseConflictError`; atomic write via temp file + rename
   - **No app DB access**: file-system only; verified by server tests constructing store with no database configuration

5. **Documentation**: All changed files (ALIGNMENT.md, FEATURE-PARITY.md, KANBAN.md, RELEASE-CHECKLIST.md, ROADMAP.md) show scope-expansion edits that are orthogonal to F28 — they expand the overall card count from 95→154/167 and add ADR 0002, but do not modify the F28 implementation itself.

The existing engine/default (file-system based agent database) is preserved and fully implemented. All acceptance evidence is attached.

```
VERDICT: APPROVE
```
```

## What this proves
Scoped implementation/verification for `DATA-01.28` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_de65ad78dffe4kLQ43m6z4dl7S` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-27T04:57:12+08:00, `DATA-01.28`
