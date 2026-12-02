# Wave 3 Verification & Live Evidence Receipt — 2 December 2026 (MYT)

Date: 2026-12-02 18:43 MYT.
Scope: Scoped commits in sibling repos (`PILOTKIT`, `GangNiaga-OpenMuse`), PR #2 CI inspection, `PIX-01` positive/negative verification, `RET-01` deep route/UI/test audit, `LIVE-01` Hermes bridge recovery & live runtime activity observation, and `CEO-01 (P0)` real two-Bot roundtrip SOP handoff on NIAGA-HUB local preview (`gn_local_preview`).
Governance boundary: Records observed local/CI facts only. Does **not** mutate `kanban.json`, `feature-registry.json`, or `contract-lock.json`, and does **not** merge PR #2 or certify `REL-01`.

## 1. Sibling Repo Scoped Commits (Completed)
- **`PILOTKIT`** (`master` -> commit **`8973496`**): `fix(billing): skip customer lookup on ignored checkout events and use charge.created for refund paidAt` (`stripe-billing/webhooks.ts`, `stripe-billing/webhooks.unit.test.ts`; `16/16` tests pass).
- **`GangNiaga-OpenMuse`** (`main` -> commit **`79a7f00`**): `fix(security): prevent OPENAI_API_KEY fallback leak and enforce http/https on openbot navigate` (`apps/server/src/engine/tanstack-agent.ts`, `apps/server/src/openbot.ts`, `tests/model-provider.test.ts`, `tests/openbot-bridge.test.ts`; `8/8` tests pass).

## 2. PR #2 (`review/current-concept-alignment-20261202`, `ba18f3a`) CI Summary
- GitHub PR #2 (`DRAFT`, `MERGEABLE`, `440` files, `+18,357 / -48`, protected diffs limited to `+2` lines each on `AGENTS.md`, `ARCHITECTURE.md`, `DESIGN-SYSTEM.md` plus guard/lock updates).
- Passed on GitHub Actions: **`project-contract`**, `build`, `migrations`, `startup (macos-latest & windows-latest)`, all `chart (*)`, `types (supervisor)`, `native types`, and `Vercel Preview`.
- Pre-existing baseline failures from `origin/main` (`d1b8237`): `format, lint, types`, `types (agent-computer)`, `computer (real browser)`, `tests (shards 1, 2, 4, 5)`, `python harness regressions`.
- Status: Awaits explicit Owner merge authorization for `ADR 0008`.

## 3. PIX-01 — Original Character Master Positive & Negative Verification (PASS)
- Positive (idempotent re-import): `python scripts/import-the-gang-master.py THE_GANG_Original_Master_Recovery.zip` -> `RC=0` (`VERIFIED ORIGINAL MASTER (WEBP_VP8L 1122x1402)`, SHA-256 `ca7b1696...`).
- Negative #1 (wrong size/fake PNG): -> `RC=1` (`Unexpected source size`).
- Negative #2 (exact `1,336,890` byte ZIP entry with forged bytes): -> `RC=1` (`Original master verification failed`).

## 4. RET-01 — Dedicated Creative Studio Retirement Audit (GAP IDENTIFIED — NOT CLOSED)
- Verified absent: `0` source hits for `creative-studio`, `CreativeStudio`, `video-editor`, `StudioTemplatesPane`, `createCreativeTemplateRoutes`; live `GET /api/creative-studio` and `GET /api/studio/templates` return `404`; `/studio` route mounts Developer Studio tabs only (`browser`, `dock`, `files`, `assets`, `tweak`, `side-chat`, `preview`, `terminal`, `diff`, `vision`).
- Shared capabilities preserved: `server/src/library/{pptx,slides,service,document-fields}.ts`, `server/src/computer/`, `agent-computer/src/live-shell.ts`.
- **Open retirement gap (prevents closing `RET-01` yet):**
  - `server/src/library/routes.ts` still mounts legacy MCR endpoints under `/api/library`: `/timelines` (`L676–930`, live probe `HTTP 400`), `/projects` + `/media` (`L1181–1361`, live probe `HTTP 200`), `/transcripts` + `/subtitles` + `/scenes` (`L1378–1721`), backed by `timeline.ts`, `scenes.ts`, `subtitles.ts`, `transcripts.ts`.
  - Three unmounted UI component files remain in `app/src/components/studio/`: `studio-projects-pane.tsx`, `studio-scenes-pane.tsx`, `studio-transcripts-pane.tsx`.
  - Six existing test files (`server/tests/library-{projects,scenes,subtitles,timelines,transcripts}.test.ts` and `app/tests/studio-projects.test.tsx`) assert those legacy endpoints/panes. Closing `RET-01` requires retiring those routes cleanly while converting/updating those tests to negative assertions (`404`/`410`) without breaking shared Library or Slides.

## 5. CEO-01 (P0) — Live Two-Bot Roundtrip Handoff Evidence (PROVEN LIVE)
- Channel created: `channel_25675274-756d-4f52-a4ed-e5dd4e443c31` (`threadId: 020d24f9-fd15-8f25-bc18-5397e052e1fa`), model gateway default `minimaxai/minimax-m3.1-flash` (RM0).
- Live run `run-4a77b7cb` (`general-assistant`) formulated a structured `bot/message_bot` delegation to `Pusat Ilmu Syarikat` (`knowledge`) requesting active SOP summary with official citations and no hallucination.
- Router `429` triggered **fail-closed** human approval (`approval:44d4ad4c-2d5e-4f83-894a-118954afda87`, status `waiting for you`).
- Owner decision (`POST /api/approvals/44d4ad4c-.../decision`, `allow_once`) -> `HTTP 200`; observed full persisted PostgreSQL audit trail (`/api/admin/audit-events`):
  1. `2026-12-02T10:36:19.990Z` — `approval.person_decided` (`44d4ad4c`, `allow_once`, `decidedBy: person`).
  2. `2026-12-02T10:36:21.345Z` — `agent.handoff_offered` (`general-assistant -> knowledge`, `depth: 1`, `run: run-4a77b7cb`).
  3. `2026-12-02T10:37:54.592Z` — `agent.handoff_failed` (attempt `1`, provider rate limit after `93,206 ms`).
  4. `2026-12-02T10:38:54.718Z` — `agent.handoff_retried` (attempt `2` automatic backoff retry).
  5. `2026-12-02T10:42:05.863Z` — **`agent.handoff_delivered`** (`general-assistant -> knowledge`, `ms: 191,139`); `GET /api/bots/knowledge/activity` shows completed handoff `status: "delivered"`.
  6. `2026-12-02T10:42:08.437Z` — **`agent.handoff_delivered`** (`knowledge -> general-assistant`, `ms: 2,548`); `GET /api/channels/channel_25675274-...` updated `lastMessageAt: "2026-12-02T10:42:07.998Z"`, `work: []`.
- Remaining for full `CEO-01`: inspect rendered transcript/SOP citations in UI after browser reload (P0 UI reopen) and implement P1–P6 (mandate, Project Room collaboration, proposal/workbook, Boardroom approval, RM0 YouTube pilot).

## 6. LIVE-01 — Hermes Bridge Recovery & Live Runtime Observation (PARTIAL PASS)
- Root cause identified: Hermes Agent profile pointed to `http://127.0.0.1:18643/ag-ui` while `hermes-bridge.mjs` was stopped (core Hermes gateway `:8642` v`0.22.5` was healthy).
- Recovered via `pwsh -NoProfile -File GangNiagaBot/scripts/start-hermes-bridge.ps1` -> `RC=0` (PID `34120`, `GET :18643/health` -> `200 {"status":"ok"}`, `0` bytes stderr).
- Dispatched live run `run-hermes-live-b8a28f` on UUID channel `channel_b6d00cf6-c33e-431a-a031-49239bdc3ebf` (`threadId: 020d24f9-fd15-8083-acd5-ad389f34a85a`) -> `HTTP 200`.
- Observed `GET /api/bots/agent_38f681d5-.../activity` transition from **`localRuntimeActive: true`** during execution (`10:37Z`) back to clean idle (`localRuntimeActive` cleared after completion at `10:42Z`), proving real AG-UI stream observation & cleanup.
- Remaining for full `LIVE-01`: verify Hermes message transcript visibility in UI (`lastMessageAt` stayed `null`), two-actor/two-thread isolation, cancel/disconnect/restart cases, and latency baseline.
