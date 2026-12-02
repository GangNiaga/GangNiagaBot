# Evidence Receipt — LIVE-03 — Virtual Office & Project Room Character Presentation

- **Card ID:** `LIVE-03`
- **Date:** `2026-12-03 02:49 MYT`
- **Integration Branch / Base Revision:** `feat/reconcile-wave1-4-20261202` at `ffc731c3b5a50ea8805463162971f7f30610636b`
- **New Focused Component Test:** `app/tests/living-gang-panel.test.tsx` (Biome check `RC=0`)
- **Prerequisites Satisfied:** `LIVE-01` (`done`), `PIX-02` (`done` with Owner Visual QA), `MAD-01.4` (`done`), `AGT-01.08` (`done`).

## 1. Acceptance Criteria Coverage

| Criterion (`kanban.json` `LIVE-03`) | Verified Behavior | Exact Evidence |
| --- | --- | --- |
| Authorized room roster & exact ID/seed mapping | `LivingGangPanel` renders only visible authorized Bots whose `id === seed && avatarSeed === seed && !hidden`, excluding hidden Bots and spoofed seed copies | `app/src/components/agents/living-gang.tsx:189-200`, `app/tests/living-gang-panel.test.tsx` (`test 1`) |
| Task membership & Project Room presentation | `BoardroomWorkspace` renders authorized mandates, Project Rooms (`/api/projects`), task membership (`/api/projects/:id/tasks`), cash forecast, Finance/Risk challenges, and version-bound approval controls | `app/src/components/ceo/boardroom-workspace.tsx`, `app/tests/boardroom-workspace.test.tsx` (`test 1`) |
| Scoped live status & no invented activity / secondary orchestration | Positive `localRuntimeActive` and `approvals` drive scoped states (`Active runtime turn`, `Approval needed`); absent, stale, paused, scheduled, or historical snapshots never become working/online | `app/src/lib/living-agent-state.ts`, `app/tests/living-agent-state.test.ts`, `app/tests/living-gang-panel.test.tsx` (`test 1, 3`) |
| Unauthorized access & stale/unavailable fail-closed | Unauthorized `401`/`403` responses render `Workforce status unavailable.`, `Authentication required.`, `Project Rooms unavailable`, or `Status unavailable` without fabricating rooms or activity | `app/tests/living-gang-panel.test.tsx` (`test 2, 3`), `app/tests/boardroom-workspace.test.tsx` (`test 2`) |
| Actual room & Bot navigation links | Renders real links to `/boardroom`, `/bots`, and `/bots/$agentId` for every authorized mapped Bot | `app/src/components/agents/living-gang.tsx:231-265`, `app/tests/living-gang-panel.test.tsx` (`test 1`) |
| Reviewed 6-atlas asset & reduced-motion integration | `LivingCharacter` resolves all six verified `1536×1872` RGBA atlases (`boss`, `operator`, `broker`, `engineer`, `archivist`, `runner`) and disables sprite animation under `prefers-reduced-motion: reduce` | `app/tests/living-agent-atlas.test.ts` |

## 2. Deterministic Verification Results

- `bun --no-env-file x biome check app/tests/living-gang-panel.test.tsx`: **`RC=0`**
- `bun --no-env-file test app/tests/living-gang-panel.test.tsx app/tests/boardroom-workspace.test.tsx app/tests/living-agent-state.test.ts app/tests/living-agent-atlas.test.ts`:
  - **`RC=0` — 16 pass, 0 fail, 129 `expect()` calls across 4 files** (`living-gang-panel.test.tsx` 3/3, `boardroom-workspace.test.tsx` 3/3, `living-agent-state.test.ts` 6/6, `living-agent-atlas.test.ts` 4/4).

## 3. Scope Boundaries & Honest Limitations

- Verification exercised component rendering, navigation hrefs, authorization/stale fail-closed boundaries, and all six atlas files on disk under Happy DOM with isolated fetch fixtures; live browser session probes against `:3001` / `:3010` / `gn_local_preview` were intentionally excluded under owner live-service restrictions.
