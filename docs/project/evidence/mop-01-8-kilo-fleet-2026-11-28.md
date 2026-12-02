# Evidence receipt — MOP-01.8 — 2026-11-28
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MOP-01-8` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b`

## Command and cwd / Deterministic Gates

- `bun --no-env-file test worker/tests/media.test.ts worker/tests/status.test.ts`: exit `0` (all pass, 0 skip)
- `bun run --filter worker typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on new/changed worker files: exit `0`
- `node docs/project/check-project.mjs`: structural PASS

## Artifact path + SHA-256 checksums

- `docs/project/evidence/mop-01-8-media-processing.md`: `8F2664567201E703E4695E6E0C2A9098D684B2012780E36411AFC1988873BD19`
- `worker/src/index.ts`: `F21C8DDA823753AB7FB73775F599091109AF02AE33CA73E0EDDDE649CC4B1142`
- `worker/src/media.ts`: `CF8158104857C7A378D3CB8A09731919A5EF44AA7532129C96BC354508F195B8`
- `worker/tests/media.test.ts`: `82AFE72E6DC0E0D283FB94A9322B611FE8EE28BC36730B40E6B1F76EF4E00C60`
- `worker/tests/status.test.ts`: `80DF9357382FBA9A92B7689259DDDB920A7B157E574676C886401F00B0FD2D5C`

## What this proves

Scoped implementation/verification for `MOP-01.8` (F68 utility cloud/local media processing) passed deterministic automated gates: bounded uploads, explicit local/cloud egress, resumable digest-keyed artifacts, persisted provenance, and safe cancel, all within `allowedPaths`.

## What this does not prove

Independent cross-model review or live production deployment; no cloud transcription credentials or engine were configured in this environment.

## Notes / open items

License/provider review for any cloud transcription provider is pending owner disposition. Evidence retained in `docs/project/evidence/` per card requirement.
