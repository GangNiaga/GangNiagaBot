# Wave 1–2 Execution Checkpoint & Evidence Receipt — 2 December 2026 (MYT)

Date: 2026-12-02 18:10 MYT.
Scope: Bounded local verification, asset installation, security/billing fixes across the three workspace repos, PR #2 baseline completion, and local preview stack recovery on NIAGA-HUB.
Governance boundary: This receipt records executed local work and observed test/runtime results. It does **not** mutate `kanban.json`, `feature-registry.json`, or `contract-lock.json`, does **not** approve `ADR 0008` or `REL-01`, and does **not** claim production readiness.

## 1. Wave 1 — Assets, Cross-Repo Fixes & Root Markdown Alignment (Completed)

### A. THE GANG Master & Living Agent Assets (`GangNiagaBot/`)
- Updated `scripts/import-the-gang-master.py` with `detect_image_dimensions()` to validate both PNG and lossless WebP (`RIFF/WEBP/VP8L` header dimensions `1122x1402`) while keeping exact SHA-256 (`ca7b1696...`), byte-length (`1,336,890`), and non-overwrite guards intact.
- Executed `python scripts/import-the-gang-master.py THE_GANG_Original_Master_Recovery.zip` (`exit 0`) -> installed `docs/project/assets/the-gang-series-001-master.png` (`WEBP_VP8L 1122x1402`, SHA-256 `ca7b169651ead1c53f7fcfbfd4841b812ee2a64ff22965c561769da5a8bf54ff`).
- Replaced the blank white palette placeholder (`86f71cd6...`) at `app/src/assets/brand/pixel/living/boss-working.png` with the real RGBA 6-frame pilot (`1152x208`, `151,663` bytes, SHA-256 `20e718d62b2d4b0181731a3bbeebd6186dacf06c9e436350bf6c42f1940b4998`) from `THE_GANG_Living_Agent_Assets_v0.1.zip`.
- Extracted the 6 high-resolution RGBA character masters (~308–340 x 548–576) plus `manifest.json` to `docs/project/assets/living-masters/`.
- Archived `THE_BOSS_Working_Preview.gif` (`358x347`, 12 frames, SHA-256 `dd60c420...`) to `docs/project/assets/references/` as preview reference only (Petdex 8x9 contract unchanged) and removed byte-identical duplicate `The Boss Typing Loop.gif`.
- Updated `docs/project/BRAND-ASSET-REGISTRY.json`, `docs/project/ASSET-MASTER-SOURCE.md`, and `docs/project/HANDOVER.md`.

### B. Security, Validation & Billing Fixes (Cross-Repo)
- `GangNiaga-OpenMuse/apps/server/src/engine/tanstack-agent.ts`: Added `requireProviderApiKey()` so `groq`, `kilo`/`kilo-auto`, `nvidia`/`nim`, and `openrouter` fail closed instead of leaking `OPENAI_API_KEY`. Regression test added in `GangNiaga-OpenMuse/tests/model-provider.test.ts`.
- `GangNiaga-OpenMuse/apps/server/src/openbot.ts`: Added `navigateUrlSchema` (`http:`/`https:` URL validation) on both `POST /api/openbot/computers/:botId/navigate` and `openbot_computer_navigate`. Regression test added in `GangNiaga-OpenMuse/tests/openbot-bridge.test.ts` (asserts HTTP `422` for malformed/non-http URLs).
- `PILOTKIT/stripe-billing/webhooks.ts`: Skipped `resolveCustomerCompanyId` for intentionally ignored `checkout.session.completed` events (`subscription`, invoice-owned, `no_payment_required`) and invoice-owned `payment_intent.*` events; used Stripe `charge.created * 1000` for `charge.refunded` `paidAt` when present; removed unreachable switch branch and `null as never` cast. Two regression tests added in `PILOTKIT/stripe-billing/webhooks.unit.test.ts`.

### C. Root Entrypoint Markdown Alignment (Workspace Root)
- Updated `README.md`, `Master-Execution-Tracker/README.md`, `GANGNIAGA-ACP-AUTOPILOT.md`, and `GANGNIAGA-ACP-EXECUTION.md` to point to `CURRENT-PRODUCT-CONCEPT.md`, `CONCEPT-ACCEPTANCE-CROSSWALK.md`, `ADR 0006` (Creative Studio retired — never reopen `MCR-01`/`MCR-01.3`/`MCR-01.4`/`MCR-01.5`), and `ADR 0007` (`NIAGA/PIXEL`).

### D. Fresh Focused Verification Results (48/48 Passed, 0 Failed)
- `PILOTKIT/stripe-billing`: `bun test webhooks.unit.test.ts persistence.unit.test.ts` -> **16 pass, 0 fail** (47 assertions, `6.4s`).
- `GangNiaga-OpenMuse`: `node --import tsx --test tests/model-provider.test.ts tests/openbot-bridge.test.ts` -> **8 pass, 0 fail** (`26.8s`).
- `GangNiagaBot` (guard): `node docs/project/check-project.mjs --self-test` -> **15/15 SELF-TEST PASS** + `PROJECT STRUCTURE PASS` (`207` features, `169` cards).
- `GangNiagaBot` (UI/Living): `bun test app/tests/niaga-pixel.test.tsx app/tests/living-agent-state.test.ts` -> **9 pass, 0 fail** (101 assertions, `1.5s`).

## 2. Wave 2 — PR #2 Baseline Completion & Local Stack Recovery (Completed)

### A. GitHub PR #2 (`review/current-concept-alignment-20261202`)
- Worktree: `GN-CONCEPT-REVIEW-20261202` (branch `review/current-concept-alignment-20261202`, draft PR #2 against `main`).
- Restored 63 remaining local-only files in `docs/project/{evidence,handoffs,reference}` (excluded temp file `tmpjuawigqk`), scrubbed all 6 personal Windows profile path occurrences (`0` remaining in worktree `.md`), and updated worktree `HANDOVER.md` counts to match the review branch (`178` cards: `165 done`, `3 blocked`, `10 backlog`; `207` features: `199 verified`, `6 excluded`, `2 unverified`).
- Both `node docs/project/check-project.mjs --self-test` and `node docs/project/check-project.mjs` exited `0` in the PR worktree.
- Committed & pushed as **`ba18f3a6f03042070e99ab7b09188bbc9cf42f2f`** (`67 files changed, 3410 insertions(+), 5 deletions(-)`).

### B. NIAGA-HUB Local Preview Stack (Observed Live at 17:49 MYT)
- Started stopped Podman PostgreSQL container `gn-fix07-pg-01a20877` (`127.0.0.1:55439`, database `gn_local_preview`) and launched stack via `start-local-stack.ps1 -UseLocalPreviewDb -SkipSeed` (preserving existing Owner data; **do NOT run seed or kill active listeners**).
- Observed ports & live probes:
  - `55439` (Podman PG `gn_local_preview`): `OPEN`
  - `4100` (Agent-Computer, PID `25960`): `OPEN`
  - `3001` (Bot API, PID `15172`): `OPEN` — `GET /api/health` -> HTTP `200` (`database: true`); `GET /api/me` -> HTTP `200` (`Bo (GangNiaga Owner)`); `GET /api/agents` -> HTTP `200` (**11 Bot profiles** intact); `GET /api/agents/general-assistant/handoff` -> HTTP `200` (`enabled: true`, `reachable: ["knowledge"]`, `canGrant: true`).
  - `3010` (Bot Web App Vite, PID `23860`): `OPEN` — `GET /welcome` -> HTTP `200`; `GET /src/assets/brand/pixel/living/boss-working.png` -> HTTP `200` (`151,663` bytes, SHA-256 `20e718d6...` RGBA verified).
  - `8642` (Hermes Bridge): `OPEN`.
- Local preview caveats (honest boundaries): no OAuth provider configured locally (`dev@openbot.local`), `intelligence-memory-unavailable: not entitled` logged at startup; this is local preview only, not production verification.

## 3. Next Executable Scope (Wave 3 -> Wave 5 — Mapped to Canonical Cards)

- **Wave 3 (Governance Closure & First Live Proof — Immediate Next):**
  1. Finalize independent review & owner merge decision for **PR #2** (`ba18f3a`, `ADR 0008`) so primary checkout and GitHub converge on the 178-card board (`RET-01` replacing `MCR-01` on `REL-01`).
  2. Create scoped, clean local checkpoint commits across `GangNiagaBot`, `GangNiaga-OpenMuse`, and `PILOTKIT` (plus add `PILOTKIT/LICENSE` disposition and resolve `F60` anchor `resources/app-update.yml` -> `desktop/src-tauri/tauri.updater.conf.json`).
  3. Execute & capture evidence for **RET-01** (Creative Studio retirement verification), **PIX-01** (verify installed master receipt), **CEO-01 (P0)** (live authenticated `general-assistant -> knowledge -> general-assistant` SOP handoff with persisted audit trail), and **LIVE-01** (real Hermes/ACP runtime verification).
- **Wave 4 (Core Product Implementation):** `PIX-02` (6 full 1536x1872 Petdex atlases = 342 active frames with owner visual QA), `PIX-03` (NIAGA/PIXEL cross-app visual/a11y acceptance + `brand.css` deduplication), `CEO-01` (P1–P6) & `LIVE-03` (Project Room collaboration layer & Virtual Office), `OPR-01` (live THE OPERATOR workflows), `LIVE-02` (native Tauri Desktop Pet — serialize Rust builds due to ~10.9 GB commit headroom).
- **Wave 5 (Release Gate):** `REL-01` (`F60`, `F60.01`, full exact-revision CI, security/tenant audit, disposable DB recovery rehearsal, signed desktop build, and explicit owner go-live approval).
