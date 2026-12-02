# Evidence Receipt — RET-01 — Dedicated Creative Studio Retirement Verification (ADR 0006)

- **Card ID:** `RET-01`
- **Date:** `2026-12-03 01:51 MYT`
- **Integration Branch / Revision:** `feat/reconcile-wave1-4-20261202` at `ffc731c3b5a50ea8805463162971f7f30610636b` (with 12 preserved inherited test edits in working tree)
- **Verification Scope:** Dedicated Creative Studio (`F94`–`F99`) retirement under `ADR 0006`, preservation of shared Library, Slides, Browser, Terminal, and Developer Studio, read-only database audit on `gn_ci_test` (zero destructive cleanup, `gn_local_preview` untouched), and canonical governance preservation.

## 1. Route, API, UI, and Worker Dispatch Inspection

### Retired Dedicated Creative Studio Surfaces (Verified Inactive / HTTP 410 Gone)
- **API retirement (`server/src/library/routes.ts:206-228`):**
  - `router.all` returns HTTP `410 Gone` with `{ error: "Dedicated Creative Studio endpoints are retired under ADR 0006.", code: "creative_studio_retired", adr: "0006" }` for `/timelines`, `/timelines/*`, `/projects`, `/projects/*`, `/media/:entryId`, `/transcripts/*`, and `/scenes/*`.
- **UI retirement (`app/src/components/studio/studio-launcher.tsx:16-28`, `app/src/components/studio/studio-stage.tsx`):**
  - `STUDIO_VIEWS` exposes only `new`, `browser`, `files`, `side-chat`, `terminal`, `preview`, `diff`, `vision`, `dock`, `assets`, and `tweak`.
  - No active route under `app/src/routes/` or `StudioStage`/`StudioCanvas` imports `studio-projects-pane`, `studio-scenes-pane`, `studio-transcripts-pane`, or `StudioTemplatesPane`.
  - Note (transparent residual): Unmounted historical files `app/src/components/studio/studio-{projects,scenes,transcripts}-pane.tsx` and their direct component test `app/tests/studio-projects.test.tsx` remain on disk outside `RET-01`'s `docs/project/**` scope; none are mounted in any active UI route.
- **Worker dispatch retirement (`server/src/**`, `worker/src/index.ts`):**
  - Ripgrep audit across `server/src/` confirms zero active server routes or services enqueue `media.diagram`, `media.process`, `media.render`, `media.transcribe`, or creative template jobs for Creative Studio.
  - `worker/src/index.ts` retains static job kind definitions only; no active Creative Studio API can dispatch new media/template jobs.

### Preserved Shared Capabilities (Verified Intact)
- **Shared Library:** `/api/library/folders` (`server/src/library/routes.ts:233`), `openLibraryResource` attachment and computer-file delegation with 403 refusal on forbidden resource kinds.
- **Slides:** `/api/library/slides/export`, `/register`, `/open`, OPC ZIP PPTX generation and artifact storage.
- **Browser, Terminal & Developer Studio:** `StudioBrowserPane`, `BrowserDock`, `ComputerTerminal`, `StudioCanvas`, `StudioStage` mounted via `/studio` (`app/src/routes/_authed/_app/studio.tsx`).

## 2. Read-Only Database & Governance Audit

- **Database audit (`gn_ci_test` only, idle preflight verified via `pg_stat_activity`, zero destructive changes):**
  - `library_favorites`: `0` rows
  - `library_folder_entries`: `0` rows
  - `library_folders`: `0` rows
  - `library_recent`: `0` rows
  - Existing live preview database (`gn_local_preview`) was not accessed or modified.
- **Governance & Exclusions (`docs/project/kanban.json`, `docs/project/feature-registry.json`):**
  - Historical cards `MCR-01`, `MCR-01.4`, and `MCR-01.5` remain `blocked` (never marked `done` merely to satisfy release).
  - All six owner exclusions `F94`, `F95`, `F96`, `F97`, `F98`, `F99` remain `excluded` in `feature-registry.json`.
  - `node docs/project/check-project.mjs --board` passed (`RC=0`).

## 3. Focused Positive & Negative Test Results

All commands executed from integration worktree at `ffc731c3b5a50ea8805463162971f7f30610636b`:

1. **In-memory retirement, slides, and shared library delegation:**
   - Command: `bun --no-env-file test server/tests/ret-01-creative-studio-retirement.test.ts server/tests/slides.test.ts server/tests/library-open-resource.test.ts`
   - Result: `RC=0` — **24 pass, 0 fail, 101 expect() calls** across 3 files.
2. **Retired Creative Studio route suites against disposable `gn_ci_test`:**
   - `server/tests/library-projects.test.ts`: `RC=0` — **11 pass, 0 fail, 30 expect() calls**
   - `server/tests/library-scenes.test.ts`: `RC=0` — **10 pass, 0 fail, 42 expect() calls**
   - `server/tests/library-subtitles.test.ts`: `RC=0` — **5 pass, 0 fail, 22 expect() calls**
   - `server/tests/library-timelines.test.ts`: `RC=0` — **30 pass, 0 fail, 76 expect() calls**
   - `server/tests/library-transcripts.test.ts`: `RC=0` — **14 pass, 0 fail, 38 expect() calls**
- **Aggregate focused scope:** **94 pass, 0 fail, 309 expect() calls across 8 test files**.

## 4. Scope Boundaries & Honest Limitations

- Passing tests certify the tested retirement routes (`410 Gone`), preserved shared Library/Slides routes, and static `StudioStage` import boundaries at `ffc731c3b5a50ea8805463162971f7f30610636b`.
- Live runtime HTTP probes against `gn_local_preview` / port `:3001` were intentionally excluded per owner live-service isolation restriction.
- Independent review verdict is recorded separately upon completion of read-only reviewer verification.
