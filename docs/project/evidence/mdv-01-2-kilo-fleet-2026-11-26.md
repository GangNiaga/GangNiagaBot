# Evidence receipt — MDV-01.2 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MDV-01-2` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_ddf572fd5ffeUXqOGbOaeibW4g`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_ddf4ea635ffegGLdaDqrfIy9Zr`), run `mdv-01-2-01e03dbd`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test desktop/src/checkpoint.test.ts`: exit `0` (`23 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on 2 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `desktop/src/checkpoint.test.ts`: `a472d4f0aef0a8208098ddfdf172379e0388025edabd6621f44202781ce69db7`
- `desktop/src/checkpoint.ts`: `3a590467ac90ebb11faef1aee24f03d8f9c9b4622a7f5d50ef506299d99bf610`

## Independent Review Excerpt
```text
**VERDICT: APPROVE**

The implementation for card `MDV-01.2` (F89 - Isolated project checkpoints and Git tooling) is complete and correct.

**Evidence summary:**
- All 23 tests pass (`bun --no-env-file test desktop/src/checkpoint.test.ts`: exit 0)
- TypeScript typecheck passes (`bun run --filter server typecheck`: exit 0)
- Biome lint passes with error level (`biome lint --diagnostic-level=error` on 2 new file(s): exit 0)

**Acceptance criteria verified:**
- **Separate checkpoint storage**: `CheckpointStorage = "separate"` is the only accepted value; non-"separate" storage is rejected with a clear error
- **Git protection**: `createCheckpoint` rejects any manifest containing `.git` paths (`.git/config`, `.git/HEAD`, nested `.git` folders)
- **Nested repository detection**: `hasNestedRepository` detects `.git` folders in manifest entries
- **Diff/snapshot/restore/retention/cleanup**: All four functions are fully implemented with proper types and confirmation-required cleanup
- **Tenant boundaries**: `listCheckpoints` and `restoreCheckpoint` filter by `projectId`; cross-project checkpoints are rejected
- **No mutation**: Input manifest is not mutated by `createCheckpoint`
- **Idempotent checkpoint IDs**: Same inputs always yield the same checkpoint ID via deterministic hashing

All existing behavior remains tested, TypeScript types are strict, and independent gate evidence is mandatory and satisfied.
```

## What this proves
Scoped implementation/verification for `MDV-01.2` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_ddf4ea635ffegGLdaDqrfIy9Zr` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-28T13:47:29+08:00, `MDV-01.2`
