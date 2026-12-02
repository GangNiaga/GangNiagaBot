# Evidence receipt — MCR-01.6 / F99 — 2026-11-27 UTC

Status: PASS (focused source/test gates); NOT_RUN (external presentation-engine open/save); FAIL (whole-tree scope guard on inherited changes)
Evidence type: OBSERVED_SOURCE / OBSERVED_TEST

## Revision and environment

- Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MCR-01-6`
- Branch: `feat/GN-MCR-01-6`
- Reviewed HEAD supplied to the guard: `92e0037062505ec6b694c57017bef9f214c65182`
- Dirty diff: existing inherited worktree plus scoped `worker/src/slides.ts`, `worker/tests/slides.test.ts`, this receipt and the card handoff. The two worker files were already untracked before this session.
- Runtime: Bun 1.4.2 reported by the focused test runs; Windows PowerShell.
- No production data, credentials, provider calls, migrations or external services.

## Root cause and scoped change

The original tests checked only the ZIP signature. The generator wrote zero CRC32 checksums, declared only slide 1, omitted `p:sldIdLst`, embedded notes directly under `p:sld`, related images from the presentation instead of their owning slide, and used arbitrary strings where DrawingML requires numeric non-visual IDs.

The worker now writes actual CRC32 checksums, complete content types, slide/master/layout/notes-master relationships, separate notes-slide parts, per-slide image relationships, numeric shape IDs in source order, and `a:normAutofit` for text overflow. Tests independently inflate every generated ZIP entry and recompute its CRC.

## Commands and observed results

All commands ran from `D:/ChatGPT/GN-worktrees/GN-MCR-01-6`.

1. `bun test worker/tests/slides.test.ts` before implementation:
   - Exit 1; 8 pass, 4 fail.
   - Expected failures observed: zero CRC, missing slide ID list, wrong image relationship ID, non-numeric shape IDs.
2. `bun test worker/tests/slides.test.ts` after implementation and independent-review fixes:
   - Exit 0; 19 pass, 0 fail, 72 assertions, 0 skips.
3. `bun test worker/tests/slides.test.ts server/tests/slides.test.ts app/tests/studio-slides.test.tsx`:
   - Exit 0; 29 pass, 0 fail, 100 assertions, 0 skips.
4. `bun test worker/tests`:
   - Exit 0; 61 pass, 0 fail, 160 assertions, 0 skips.
5. `bun run --filter worker typecheck`:
   - Exit 0.
6. `bunx tsc --noEmit --target ESNext --module ESNext --moduleResolution bundler --types bun --skipLibCheck worker/tests/slides.test.ts`:
   - Exit 0.
7. `bunx biome check --write worker/src/slides.ts worker/tests/slides.test.ts` followed by the focused tests and worker typecheck:
   - Exit 0; two scoped files formatted; all subsequent checks passed.
8. `node docs/project/check-project.mjs --self-test` and `node docs/project/check-project.mjs --board`:
   - Exit 0; structural guard passed 207 feature records and 168 cards. This is not product verification.
9. `node docs/project/check-project.mjs --base 92e0037062505ec6b694c57017bef9f214c65182 --card MCR-01.6`:
   - Exit 1. The card has no claimed base SHA, and the guard enumerated inherited out-of-scope/protected changes. No inherited file was changed or removed by this session.
10. `bun run typecheck:tests`:
    - Exit 1; 167 errors in pre-existing server tests outside this card. No reported error referenced `worker/tests/slides.test.ts`; the changed test passed direct typechecking.
11. Presentation-engine capability checks:
    - `Get-Command soffice,powerpnt`: no executable found.
    - `[type]::GetTypeFromProgID('PowerPoint.Application')`: unavailable.
    - `python -c "import pptx"`: `ModuleNotFoundError`.
12. Independent .NET `System.IO.Compression.ZipFile` open plus `System.Xml.Linq.XDocument` parse of every part after review fixes:
    - Exit 0; `DOTNET_PACKAGE_OPEN_PASS entries=21 xmlParts=21`.
    - Artifact `<TEMP>/openbot-slide-artifacts/9913a632c87b84211e2a2b61.pptx`; independently observed SHA-256 `bf40efc2feebb24959857139d7504a9dc28243afdeea103356eaac76a5e7259d`.

## What this proves

- Real PPTX bytes are generated with independently verified ZIP checksums and the required OOXML package parts/relationships for two slides, notes and an embedded PNG.
- Existing worker, server Library and Studio slide regressions remain green.
- The card now has a concrete in-scope source/test/evidence delta.

## What this does not prove

- No Microsoft PowerPoint, LibreOffice or independent OOXML library opened and re-saved the artifact because none is installed. Application-level open/export remains NOT_RUN, not PASS.
- This does not complete every F99 UI/template/arrange requirement, independent acceptance, owner approval, merge or release.
- The whole-tree card scope guard cannot pass while the inherited out-of-scope changes and missing card claim metadata remain; the coordinator owns that disposition.

## Review and next step

Independent read-only reviewer: `ses_de108463effeh4412pSG05IGjC`. Initial REQUEST CHANGES findings were resolved test-first; re-review returned APPROVE WITH NOTES with no concrete blocker. Next executable gate: run the generated PPTX through an authorized local PowerPoint/LibreOffice open-and-save-copy smoke test in a clean claimed worktree, then have the coordinator rerun the card scope gate on the reviewed scoped diff.
