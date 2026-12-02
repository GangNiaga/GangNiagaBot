# Evidence receipt — PIX-03 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-PIX-03` integrated to `D:/ChatGPT/GN-worktrees/GN-RECONCILE-20261202` @ base `bae48d71b25548b3c9ced332862ee7e4b33b64ed`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b (kilo-coordinator local execution)` (`kilo-coordinator-pix-03-2859702e`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b (independent task reviewer)` (`ses_dc821b9e6ffepAoKHtim6yHXqL`), run `pix-03-2859702e`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test app/tests/niaga-pixel.test.tsx`: exit `0` (3 pass, 0 fail, 67 expect calls)
- `bun run --filter app typecheck`: exit `0`
- `app/src/brand.css` dedupe audit: `--radius`, `.gangniaga-home-brand`, `.gangniaga-version-pill`, `.gangniaga-eyebrow` each occur once; no duplicate legacy rule blocks; zero source delta
- NIAGA/PIXEL single light/dark layer verified (#ff7a00/#0a0a0a/#f5f5f5, dark card #161616, Departure Mono + Schibsted Grotesk, --niaga-pixel-radius: 2px, prefers-reduced-motion + forced-colors blocks); surface coverage vs docs/project/UI-SURFACE-ALIGNMENT.md; Creative Studio absent (ADR 0006)

## Artifact path + SHA-256 checksums
- `docs/project/evidence/pix-03-kilo-fleet-2026-12-02.md`: `c40eb221d8be7428541ad30d684d65c64adeffff3fa30d7920a44231da0f5e56`

## Independent Review Excerpt
```text
VERDICT: APPROVE — zero source delta; brand.css layer, dedupe audit, icon registry, typecheck re-confirmed read-only; ADR 0006/0007 intact; RM0 respected.
```

## What this proves
Scoped implementation/verification for `PIX-03` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_dc821b9e6ffepAoKHtim6yHXqL` (`nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b (independent task reviewer)`), 2026-12-03T02:31:43+08:00, `PIX-03`
