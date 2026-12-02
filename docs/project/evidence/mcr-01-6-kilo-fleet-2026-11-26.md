# Evidence receipt — MCR-01.6 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MCR-01-6` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_ddcae2ac1ffejp4QiptWZKcxCO`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_ddcab4203ffeRyPKFmg3bDpze7`), run `mcr-01-6-d1a44e74`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/slides.test.ts worker/tests/slides.test.ts`: exit `0` (`31 pass, 0 skip`)
- `(cd app && bun --no-env-file test tests/studio-slides.test.tsx)`: exit `0` (`16 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `bun run --filter app typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on 7 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `app/src/components/studio/studio-slides.tsx`: `544ff00b1173f7d682aace89cded7468c36b8e47b0990200117f2fb1e72adf92`
- `app/tests/studio-slides.test.tsx`: `dc1e09ab992224a3245f5a1bf65f5b11d9fbfe1095fd0b185d4b8b8fd61ce3ae`
- `docs/project/evidence/mcr-01-6-slide-package-2026-11-27.md`: `b4add17c139dc33ebee97950318c87d45c3fe409e8294aefabb687df5b371c07`
- `docs/project/evidence/mcr-01-6-slides-2026-11-27.md`: `1110154d46e077dd643581a537bf57b1dc2b6a82382c2c6a037c6776217dcc88`
- `docs/project/evidence/mcr-01-6-slides-app-tests-2026-11-29.md`: `ca9dc7524968a29bea5f000ca8a681930b458aa5fd18409f3b66a548914fcc7e`
- `docs/project/handoffs/MCR-01.6-2026-11-27.md`: `336fcc6923a79f4622ab0634b6103395b3e5f252d54a41b893c84d1babaaca27`
- `server/src/library/pptx.ts`: `fde835a35c9abd0127bb0acf0ae4a073760fdf24ec01c49a6170e1b8cb5b9262`
- `server/src/library/routes.ts`: `af498b8eee4290281f2f7895edd461063cd1dd0f11da4e498cc5f0b335b6eaaa`
- `server/src/library/slides.ts`: `1e6de8b7b47ec7ff7d9a9ba17c72782c021de42c6597408803914f0a4a385735`
- `server/tests/slides.test.ts`: `ca261de92cc3aee7ca47d934d57f54d738617044dd4d4dd1380bce5a8f6b2839`
- `worker/src/slides.ts`: `a81bda72f869847c56a70ee38ce1c928ab7f402f9a474357ad3d2727e6532048`
- `worker/tests/slides.test.ts`: `33b2ce2dce4b9105f4638309750e8370f6ef29c5fe9d76d7fa3b449ebd9999cf`

## Independent Review Excerpt
```text
Looking at the provided evidence:

**All automated deterministic gates pass:**
- `bun --no-env-file test server/tests/slides.test.ts worker/tests/slides.test.ts`: exit 0 (31 pass, 0 skip)
- `(cd app && bun --no-env-file test tests/studio-slides.test.tsx)`: exit 0 (16 pass, 0 skip)
- `bun run --filter server typecheck`: exit 0
- `bun run --filter app typecheck`: exit 0
- `biome lint --diagnostic-level=error` on 7 new file(s): exit 0

**Acceptance criteria satisfied:**
- Templates/init/arrange slides: `SlideDeck` component renders slides with title/body/notes/imageUrl
- Images: `imageUrl` field in Slide type, PPTX generator with image media entries
- Speaker notes: `notes` field, presenter view toggle, speaker notes pane
- Presenter view: `presenterView` state, toggle functionality
- Editable PPTX export: `onExport` callback, `/api/library/slides/export` endpoint
- Attach Library: `onAttachToLibrary` callback with folderId/artifactId/name
- Test text overflow: `a:normAutofit` for text overflow protection
- Accessible reading order: `role="slide"`, `aria-label` in component
- Real open/export: Independent test runs that inflate and recompute CRC on every ZIP entry

**Evidence is independent and complete:**
- Root cause analyzed (zero CRC32, missing slide ID list, wrong image relationship, non-numeric shape IDs)
- Worker now writes actual CRC32 checksums, complete content types, slide/master/layout/notes-master relationships, separate notes-slide parts, per-slide image relationships, numeric shape IDs in source order
- Evidence receipt provides source/license/readiness context
- All 5 test command groups pass with exit 0

The scoped changes inspect existing owning services, reuse/extend only missing behavior, and all existing behavior remains tested.

**VERDICT: APPROVE**
```

## What this proves
Scoped implementation/verification for `MCR-01.6` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_ddcab4203ffeRyPKFmg3bDpze7` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-29T02:05:17+08:00, `MCR-01.6`
