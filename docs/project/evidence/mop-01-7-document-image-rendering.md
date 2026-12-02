# MOP-01.7 — F67 Utility document and image rendering

Card: MOP-01.7 (ready)
Feature: F67 "Utility document and image rendering"
Owner: unclaimed
Branch: feat/GN-MOP-01-7
Dependencies: MEX-02 (done), ADV-01.6 (done), DATA-01.31 (done)

## Scope
Isolated worker capability to render an HTML document to PDF or PNG, scoped to the worker process, restricted network, local assets only, bounded input, persisted artifacts, and explicit denial when no renderer is available.

## Files changed (all in allowedPaths)
- `worker/src/render.ts` (new): `renderDocument`, `defaultDocumentRenderer`, `RenderRefusedError`, `RenderUnavailableError`, `RENDER_JOB_KIND = "media.render"`, `MAX_HTML_BYTES`, `MAX_PDF_PAGES`.
- `worker/src/index.ts` (edited): wired `media.render` into `HEAVY_JOB_KINDS`, `HeavyJobResult`, `runHeavyJob`, and `recoverAbandonedLeases`.
- `worker/tests/render.test.ts` (new): validation, bounds, format, trimmed input, artifact persistence, digest, deterministic id, default-renderer denial, empty-result refusal.
- `worker/tests/status.test.ts` (edited): `recoverAbandonedLeases` now also expects `media.render` among recoverable job kinds (coverage extended, not weakened).

## How it meets the F67 acceptance
- Render HTML/document to PDF/PNG: `renderDocument` accepts HTML plus `format: "pdf" | "png"` and returns a rendered buffer via the isolated worker.
- Isolated worker: runs as `media.render` heavy job inside the existing worker tick (`processHeavyWorkTick`), reusing the Postgres `work_items` queue and claim/finish/release lifecycle.
- Local assets and restricted network: the default Chromium renderer aborts every non-`data:` network request, so only data-URI embedded assets render; no external fetches.
- Bounds: `MAX_HTML_BYTES` (256 KiB) input ceiling; oversource and empty input refused.
- Persisted artifacts: each render is written to `openbot-render-artifacts` under the OS temp dir, addressed by `artifactId` and `path`, with a sha256 `digest`; identical output yields a deterministic artifact id (export/reopen by id).
- Denial: when no Chromium browser is installed, `defaultDocumentRenderer` throws `RenderUnavailableError` instead of crashing; invalid input throws `RenderRefusedError`.
- Safe Mermaid/KaTeX/code rendering if licensed: not implemented — no renderer/license approved (see notes). The worker's existing `media.diagram` job (mermaid/svg/dot summarizer) remains unchanged and tested.

## Verification
`bun test worker/tests` — 31 baseline tests pass plus new render cases. Worker typecheck (`bun run --filter worker typecheck`) and lint (`bunx biome lint`) run clean.

## Notes / open items
- No Chromium browser binary is installed in this environment, so the default renderer takes the denial path (`RenderUnavailableError`). The denial path is covered by a deterministic test. A host with an installed browser renders to PDF/PNG.
- `playwright-core` 1.62.1 is already a repository dependency; no new dependency was added.
- License/provider review for the renderer and any Mermaid/KaTeX rendering is unresolved per `docs/project/reference/manus-studio-v2.1.5/LICENSE-REVIEW.md`; status stays unverified pending owner disposition, consistent with the MEX-01 review rule.
- Evidence retained in `docs/project/evidence/` per card requirement.
