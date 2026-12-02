# Evidence receipt — PIX-01 — Recover and verify original character master

Status: PASS
Evidence type: OBSERVED_SOURCE / OBSERVED_BYTES
Card: PIX-01 — Recover and verify original character master
Run: pix-01-462bd7f5
Branch: feat/GN-pix-01
Base: bae48d71b25548b3c9ced332862ee7e4b33b64ed
Worktree: D:\ChatGPT\GN-worktrees\GN-PIX-01 integrated to D:\ChatGPT\GN-worktrees\GN-RECONCILE-20261202 @ base bae48d71b25548b3c9ced332862ee7e4b33b64ed
Coordinator: kilo-fleet

## Acceptance verified

- Exact owner-approved 1122 x 1402 master imported and preserved at `docs/project/assets/the-gang-series-001-master.png`:
  - dimensions 1122 x 1402, actual format WEBP_VP8L, bytes 1,336,890
  - SHA-256 `ca7b169651ead1c53f7fcfbfd4841b812ee2a64ff22965c561769da5a8bf54ff`
  - matches `docs/project/BRAND-ASSET-REGISTRY.json` (`masterCharacterSource`) and provenance in `docs/project/ASSET-MASTER-SOURCE.md`
  - immutable source path; no redraw, upscaling or substitute
- Negative checks (import-the-gang-master.py, re-verified in Wave 3): idempotent re-import RC=0; wrong-size import RC=1; forged same-size ZIP RC=1.
- Six full-resolution RGBA living-masters registered in `docs/project/BRAND-ASSET-REGISTRY.json` with independent SHA-256:
  - boss-master.png `9bb5e704bac8dd7f5959cd770d740b9ee2f9d0e62612fe9a6f2a0254139e3cb5` (321x566)
  - operator-master.png `df5f3fb24c52f3c5b3a31e586a00522a4d90faff8774dfc9fbdf7668985c62ac` (309x548)
  - broker-master.png `76eb6e776dcd94588eaee2ac988e4d0ca0420449ba505d776375fab22b9df34e` (318x551)
  - engineer-master.png `45fe0972af14a34c3a8a5daf0e4ba21b5f5e6631421ae34f4d4ad3a4c1cca3e5`
  - archivist-master.png `3b6eedcc17a5c1ae05c8fc03b35821a54ca4693d17ca6bbfae3c805c503a68d5`
  - runner-master.png `4c3af429808e63d178efa265bb1cca68975dbbedd9de7715954addf176bf9d8c`
- THE BOSS Working pilot installed at `app/src/assets/brand/pixel/living/boss-working.png`, SHA-256 `20e718d62b2d4b0181731a3bbeebd6186dacf06c9e436350bf6c42f1940b4998`.
- Registry master status: `installed_local_verified_bytes`. No Creative Studio/F94-F99 media or template jobs referenced (ADR 0006); shared Library, slides, Browser, Terminal and Developer Studio preserved (ADR 0007).

## Gate

- Pure documentation/evidence task (`allowedPaths`: `docs/project/assets/**`, `docs/project/BRAND-ASSET-REGISTRY.json`, `docs/project/ASSET-MASTER-SOURCE.md`, `scripts/import-the-gang-master.py`, `docs/project/evidence/**`, `docs/project/handoffs/**`): zero source delta; evidence receipt present under `docs/project/evidence/`.

## Independent review

`VERDICT: APPROVE` — reviewer session recorded in `docs/project/handoffs/PIX-01-2026-12-02.md`.

## What this proves

PIX-01 acceptance: the original THE GANG Series 001 character master is installed at the immutable path with verified dimensions, format, bytes and SHA-256; negative import guards reject wrong bytes; six RGBA living masters are registered for PIX-02 atlas derivation.

## What this does not prove

PIX-02 atlas derivation or Owner visual QA (separate card; RM0 — no paid image generation; atlases derived only from verified local masters).
