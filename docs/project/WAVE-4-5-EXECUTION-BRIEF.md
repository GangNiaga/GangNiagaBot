# GANGNIAGA — Wave 4 & Wave 5 Master Execution Brief (Kilo Code / Claude Code)

Date: 2026-12-02 19:15 MYT
Authority: Execution supplement to [START-HERE.md](START-HERE.md), [CURRENT-PRODUCT-CONCEPT.md](CURRENT-PRODUCT-CONCEPT.md), [CONCEPT-ACCEPTANCE-CROSSWALK.md](CONCEPT-ACCEPTANCE-CROSSWALK.md), and the canonical 178-card `kanban.json` (merged to GitHub `main` at **`38881a8c0134005219471c945611e54fc4f66b10`**).
This file is **not** a second Kanban, ADR, or release sign-off. It gives Claude Code and Kilo Code exact, disjoint, non-overlapping instructions to complete all remaining approved tasks through `REL-01`.

---

## 1. Verified Baseline (As of 2026-12-02 19:15 MYT — Do NOT Redo)

| Item | Verified Status | Evidence |
| --- | --- | --- |
| **PR #2 (`ADR 0008`, 178-card board)** | **MERGED to `main`** (`38881a8c`) | `project-contract`, `build`, `migrations`, `startup`, `chart (*)`, `Vercel` PASS |
| **`RET-01` (Creative Studio Retirement)** | **410 Gone live on `:3001`** | `server/src/library/routes.ts` + `ret-01-creative-studio-retirement.test.ts` (`24/24` pass); live `/api/library/folders` `200`, `/timelines`, `/projects`, `/scenes/test`, `/transcripts/test` all `410` |
| **`PIX-01` (Original Character Master)** | **Installed & verified (`3/3`)** | `docs/project/assets/the-gang-series-001-master.png` (`WEBP_VP8L 1122x1402`, SHA `ca7b1696...`), 6 RGBA masters in `docs/project/assets/living-masters/`, real RGBA `boss-working.png` (`20e718d6...`) |
| **`CEO-01` (P0 Live Two-Bot Handoff)** | **Proven LIVE roundtrip** | `channel_25675274-...` (`run-4a77b7cb`): approval `44d4ad4c` -> retry -> `agent.handoff_delivered` both ways (`general-assistant <-> knowledge`) in `/api/admin/audit-events` |
| **`LIVE-01` (Hermes Bridge)** | **Recovered & stream observed** | Bridge `127.0.0.1:18643` (PID `34120`, `/health` `200`), `localRuntimeActive: true` observed and released cleanly |
| **Sibling Repo Fixes** | **Committed cleanly** | `PILOTKIT` `8973496` (`16/16` pass), `GangNiaga-OpenMuse` `79a7f00` (`8/8` pass) |
| **NIAGA-HUB Live Preview Stack** | **ACTIVE (6 ports OPEN)** | PG `:55439` (`gn_local_preview`), Agent-Computer `:4100`, Bot API `:3001` (`200`), Bot Web App `:3010`, Hermes `:8642`, Hermes Bridge `:18643` |

---

## 2. Hard Guardrails (Applies to Every Agent & Subagent)

1. **Mandatory Bootstrap:** Read `START-HERE.md`, `CURRENT-PRODUCT-CONCEPT.md`, `HANDOVER.md`, and this file before editing.
2. **Never Revive Creative Studio (`ADR 0006`):** Do not reopen `MCR-01`, `MCR-01.4`, `MCR-01.5`, or `F94–F99`. Preserve shared Library, Slides, Browser, Terminal, and Developer Studio.
3. **Never Seed or Kill Active Stack:** `gn_local_preview` holds real Owner data (11 Bots). Never run seed, reset DB, or terminate listeners you did not start. If restart is required, use `start-local-stack.ps1 -UseLocalPreviewDb -SkipSeed`.
4. **RM0 & Model Policy:** Use existing NVIDIA free models (`nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` implementer, fallback `nvidia/minimaxai/minimax-m3.1-flash`; reviewer `nemotron-3.5-lightning`, fallback `mistral-large`). Never trigger paid APIs or paid image generation without explicit Owner approval.
5. **NIAGA-HUB Memory & Concurrency Cap:** Max **3 concurrent workers**, strictly **disjoint write scopes**. Serialize heavy builds (Vite production build, Tauri/Rust build, full test shards) — commit headroom is ~10.9 GB (set `GOMAXPROCS=2`, `GOMEMLIMIT=768MiB`, `--max-old-space-size=3072`).
6. **Privacy & Git Hygiene:** Zero personal Windows profile paths in any `.md`/code/receipt. No `git push`, `git merge` to `main`, production DB migration, or release signing without explicit Owner authorization. Never self-approve or mark a card `done` without deterministic tests + independent review.

---

## 3. Recommended Execution Order (Wave 4 -> Wave 5)

Why this order? **Unblock dependencies first, parallelize disjoint light lanes, keep heavy builds & owner visual QA serialized, and close `REL-01` only when every prerequisite has fresh exact-revision proof.**

```mermaid
flowchart TB
    T0["Step 0: Local Git Sync & Checkpoint\nReconcile primary checkout with merged main (38881a8c)\n+ commit RET-01 & PIX-01 cleanly + update 6 legacy MCR tests"]
    T0 --> T4A["Tier 4A — Parallel Light Lanes (WIP 3, Disjoint Scopes)\n• Lane 1: LIVE-01 (Finish Hermes transcript, 2-actor isolation, cancel/restart)\n• Lane 2: PIX-03 (NIAGA/PIXEL all-surface audit + deduplicate brand.css)\n• Lane 3: OPR-01 (THE OPERATOR live authorized workflows + negative tests)"]
    T4A --> T4B["Tier 4B — Core Product & Artwork (2 Lanes)\n• Lane 4: CEO-01 (P1–P6: Mandate, Project Room collab, Proposal/Workbook, Boardroom, RM0 YouTube pilot)\n• Lane 5: PIX-02 (6 full 1536x1872 Petdex atlases = 342 frames from living-masters/ + Owner Visual QA)"]
    T4B --> T4C["Tier 4C — Desktop & Virtual Office (Serialized Heavy)\n• Lane 6: LIVE-03 (Virtual Office & Project Room live character presentation)\n• Lane 7: LIVE-02 (Native Tauri Desktop Pet, idle roaming, quick composer — Rust build serialized)"]
    T4C --> W5["Wave 5 — Release Acceptance Gate (REL-01)\n• Fix F60/F60.01 anchors & PILOTKIT/LICENSE\n• Full exact-revision CI, security/tenant audit, disposable DB recovery\n• Signed desktop build, rollback plan & explicit Owner go-live sign-off"]
```

---

## 4. Card-by-Card Execution Contracts

### Step 0 — Local Sync & Clean Checkpoint (Prerequisite before Wave 4)
- **Goal:** Bring primary `GangNiagaBot/` working tree in sync with merged `origin/main` (`38881a8c`, 178 cards) without losing local Wave 1–3 edits (`PIX-01` assets, `RET-01` `410 Gone` + test, `HANDOVER.md`, evidence receipts).
- **Also close remaining `RET-01` cleanup:** Update the 6 legacy MCR test files (`server/tests/library-{projects,scenes,subtitles,timelines,transcripts}.test.ts`, `app/tests/studio-projects.test.tsx`) so they assert `410 Gone` / retirement instead of expecting active Creative Studio routes, and remove/quarantine the 3 unmounted `app/src/components/studio/studio-{projects,scenes,transcripts}-pane.tsx` files.
- **Verify:** `node docs/project/check-project.mjs --self-test` (`24/24` PASS), `bun test server/tests/ret-01-creative-studio-retirement.test.ts server/tests/slides.test.ts server/tests/library-open-resource.test.ts`, `bun run --filter server typecheck`.

### Tier 4A — Parallel Light Lanes (Max 3 Concurrent, Disjoint Write Scopes)

1. **`LIVE-01` — Complete Scoped Living Agent Runtime & Providers**
   - **Deps:** `AGT-01.05`, `AGT-01.06`, `AGT-01.08` (all `done`).
   - **Allowed Paths:** `server/src/agents/**`, `server/src/channels/**`, `server/tests/**`, `app/src/lib/living-agent-state.ts`, `app/src/lib/bot-lifecycle/**`, `app/src/components/agents/**`, `app/tests/**`, `docs/project/**`.
   - **Remaining Scope:** Fix/verify Hermes transcript persistence (`lastMessageAt` remained `null` on `channel_b6d00cf6-...`), verify two-actor & two-thread isolation, concurrent runs, cancel/disconnect/restart cleanup, unavailable fallback, and add capacity-limit warning log in `server/src/agents/runtime-activity.ts` (`capacity = 2048`).
   - **Verify:** Live probes on `:3001` + `:18643` + focused `bun test` + evidence receipt.

2. **`PIX-03` — NIAGA/PIXEL Cross-App Visual & Accessibility Acceptance**
   - **Deps:** `UX-01.55` (`done`).
   - **Allowed Paths:** `app/src/brand.css`, `app/src/components/edition/**`, `app/src/components/layout/**`, `app/src/routes/**`, `app/src/assets/brand/pixel/**`, `app/tests/**`, `docs/project/**`.
   - **Remaining Scope:** Deduplicate overridden legacy rules in `app/src/brand.css` (`--radius`, `.gangniaga-home-brand`, `.gangniaga-version-pill`, `.gangniaga-eyebrow`), verify every route in `UI-SURFACE-ALIGNMENT.md` across light/dark themes and desktop (`1440px`) / mobile (`390px`), verify EN/BM, keyboard focus, reduced motion, and zero fake metrics.
   - **Verify:** Playwright screenshots (desktop/mobile, light/dark) + `bun test app/tests/niaga-pixel.test.tsx` + `bun run --filter app typecheck`.

3. **`OPR-01` — Computer Use Specialist (`THE OPERATOR`) Live Verification**
   - **Deps:** `CMP-01.12`, `CMP-01.17`, `CMP-01.20` (all `done`).
   - **Allowed Paths:** `server/src/agents/**`, `server/src/computer/**`, `server/src/browser/**`, `agent-computer/**`, `server/tests/**`, `docs/project/**`.
   - **Remaining Scope:** Verify `NIAGA Computer Operator` (`agent_262376d8-...`) against authorized PC/browser workflows (Stitch AI, Google AI Studio, Flow, NotebookLM, Gemini Web, ChatGPT/Codex Web) using existing sessions; record real outputs + denied/cancel/error recovery (and add diagnostic comments/logging to silent `catch {}` blocks in `server/src/computer/desktop-uia.ts`). No credential extraction, payment, publication, or blanket grants.

### Tier 4B — Core Product & Artwork (2 Lanes)

4. **`CEO-01` — Autonomous CEO P1–P6 Acceptance** *(starts after `LIVE-01` closes)*
   - **Deps:** `LIVE-01`, `AGT-01.08`, `MAD-01.4`.
   - **Allowed Paths:** `server/src/agents/**`, `server/src/channels/**`, `server/src/tasks/**`, `server/src/approvals/**`, `server/tests/**`, `app/src/components/channels/**`, `app/tests/**`, `docs/project/**`.
   - **Remaining Scope (per `CEO-ORCHESTRATION-PLAN.md`):**
     - **P0 UI reopen:** Confirm rendered SOP citation in browser reload on `channel_25675274-...`.
     - **P1:** Durable CEO mandate intake (goal, RM0 budget cap, plan vs execute scope, owner).
     - **P2:** Project Room collaboration layer reusing `server/src/tasks/projects/` + `channels` (one room & one logical task per mandate, idempotent dispatch/retry/cancel, non-member denial).
     - **P3:** Evidence-backed Proposal + formula-driven Cash Forecast workbook (`shared/ceo-cash-forecast.ts`) with Finance & Risk challenge pass.
     - **P4:** Version-bound Boardroom approval (approve/amend/defer/reject, expiry, replay rejection).
     - **P5–P6:** End-to-end RM0 YouTube pilot A/B comparison (General Assistant solo vs CEO workforce) + conditional expansion gate.

5. **`PIX-02` — Six Complete Reviewed Petdex Sprite Atlases (342 Active Frames)** *(Owner Visual QA Required)*
   - **Deps:** `PIX-01` (verified).
   - **Allowed Paths:** `app/src/assets/brand/pixel/living/**`, `app/src/lib/living-agent-atlas.ts`, `app/src/components/agents/living-gang.tsx`, `app/src/components/agents/living-gang.css`, `app/tests/living-agent-atlas.test.ts`, `docs/project/**`.
   - **Remaining Scope:** Derive 6 transparent `1536 x 1872` PNG atlases (`8 col x 9 row`, `192 x 208` cell, `57` active frames each: `6, 8, 8, 4, 5, 8, 6, 6, 6`) strictly from the verified high-res RGBA masters in `docs/project/assets/living-masters/{boss,operator,broker,engineer,archivist,runner}-master.png`. **Never** use procedural boxes/polygons or unapproved paid generation. Pause for **Owner visual QA checkpoint** per character before acceptance.

### Tier 4C — Virtual Office & Native Desktop Pet (Serialized Heavy Build)

6. **`LIVE-03` — Virtual Office & Project Room Character Presentation** *(after `LIVE-01` + `PIX-02`)*
   - **Allowed Paths:** `app/src/components/agents/**`, `app/src/components/channels/**`, `app/src/routes/**`, `app/tests/**`, `docs/project/**`.
   - **Scope:** Render real authorized room roster, task membership, and scoped live status using existing APIs (`living-gang.tsx`, `tasks/projects`, `channels`); verify unauthorized denial, stale fallback, and actual room/task navigation.

7. **`LIVE-02` — Native Tauri Desktop Pet & Authorized Interactions** *(after `PIX-02` + `LIVE-01`; serialize Rust/Tauri build)*
   - **Allowed Paths:** `desktop/**`, `app/src/components/desktop/**`, `app/src/components/agents/**`, `app/src/lib/living-agent-state.ts`, `app/src/lib/living-agent-atlas.ts`, `app/src/routes/**`, `app/tests/**`, `docs/project/**`.
   - **Scope:** Opt-in native Tauri floating window with idle-only roaming, drag/resize/hide/restore, quick composer, speech/status bubble, safe focus, close, reduced motion, and scoped authorized chat. A browser-only overlay does **not** satisfy `LIVE-02`.

---

## 5. Wave 5 — Full Release Acceptance Gate (`REL-01`)

Do **not** mark `REL-01` ready or done until all 9 prerequisite cards (`RET-01`, `PIX-01..03`, `LIVE-01..03`, `CEO-01`, `OPR-01`) are verified and accepted.

1. **Metadata & Compliance Fixes:**
   - Fix `F60` / `F60.01` anchor drift in `feature-registry.json` via change control (`resources/app-update.yml` -> `desktop/src-tauri/tauri.updater.conf.json` + `desktop/src-tauri/src/app_update.rs` + `docs/desktop-updates.md`).
   - Add explicit `LICENSE` disposition for `PILOTKIT/` and review upstream licenses (OpenBot PolyForm-Noncommercial-1.0.0, OpenMuse MIT, Departure Mono OFL).
   - Record Manus Studio `2.1.7.0` drift (`.rea-audit/manus-2.1.7.0/REPORT-PART-1-VERSION-DRIFT.md`) via owner-reviewed change control (`manus-cue-share`, `manus-kkday`, 15 unsupported).
2. **Exact-Revision CI & Cross-Repo Verification:**
   - Fix pre-existing CI failures on `main` (`format, lint, types`, `types (agent-computer)`, `computer (real browser)`, `tests shards 1/2/4/5`, `python harness regressions`).
   - Run full `GangNiagaBot` typecheck + serialized production Vite build (`GOMAXPROCS=2`, `GOMEMLIMIT=768MiB`, `--max-old-space-size=3072`), `GangNiaga-OpenMuse` (`pnpm test && pnpm typecheck && pnpm lint && pnpm build:server`), and `PILOTKIT` (`bun run --cwd stripe-billing test`, `stack-doctor.mjs`, `verify-stack.ps1 -Check -Strict`).
3. **Database, Security & Desktop Release Proof:**
   - Disposable PostgreSQL migration & rollback/recovery rehearsal (`0089`–`0092` + `drizzle-kit check` from `GangNiagaBot/server/`).
   - Multi-tenant & security isolation verification (OAuth/session auth, SSRF/egress, approval boundaries, zero secret/PII leakage).
   - Signed desktop release build (`docs/windows-signing.md`, `docs/desktop-updates.md`, `RELEASE-CHECKLIST.md`) + independent review + **explicit Owner go-live approval**.

---

## 6. Copy-Paste Execution Prompts

### A. Prompt for Claude Code (VS Code — Coordinator / Direct Execution)
```text
Execute GANGNIAGA Wave 4 & Wave 5 starting from the verified Wave 3 baseline.

MANDATORY READ ORDER (do not re-audit from scratch):
1. D:\ChatGPT\GangNiaga\GangNiagaBot\docs\project\START-HERE.md
2. D:\ChatGPT\GangNiaga\GangNiagaBot\docs\project\CURRENT-PRODUCT-CONCEPT.md
3. D:\ChatGPT\GangNiaga\GangNiagaBot\docs\project\HANDOVER.md
4. D:\ChatGPT\GangNiaga\GangNiagaBot\docs\project\WAVE-4-5-EXECUTION-BRIEF.md

CONFIRMED STATE (DO NOT REDO):
- PR #2 (ADR 0008, 178 cards) is MERGED to main at 38881a8c0134005219471c945611e54fc4f66b10.
- RET-01 410 Gone is live on :3001 (24/24 tests PASS, Library/Slides preserved).
- PIX-01 master (1122x1402 WebP VP8L) + 6 RGBA living-masters + real RGBA boss-working.png are installed.
- CEO-01 P0 live two-Bot roundtrip (general-assistant <-> knowledge) is proven in /api/admin/audit-events.
- NIAGA-HUB stack is LIVE (:55439, :4100, :3001, :3010, :8642, :18643). NEVER seed DB or kill active listeners.

EXECUTION ORDER:
1. Run Step 0: safely sync/checkpoint primary working tree with merged 38881a8c, update the 6 legacy MCR test files to assert 410 Gone, and run check-project.mjs --self-test.
2. Execute Tier 4A in parallel (max 3 disjoint lanes): LIVE-01 (finish Hermes transcript/isolation/cancel/restart), PIX-03 (deduplicate brand.css + all-surface Playwright light/dark desktop/mobile audit), and OPR-01 (live Operator verification).
3. Proceed to Tier 4B (CEO-01 P1–P6 + PIX-02 6 atlases with Owner visual QA pause), Tier 4C (LIVE-03 + LIVE-02 serialized Rust build), and Wave 5 (REL-01).

HARD RULES: Never revive Creative Studio (ADR 0006), never use paid APIs (RM0), never commit personal Windows paths, never push/merge to main or sign release without explicit Owner approval. Report exact commands, exit codes, diffs, and honest gaps after each tier.
```

### B. Prompt Template for Kilo Code CLI (`kilo run` — Per-Lane Isolated Worker)
```powershell
# Run from D:\ChatGPT\GangNiaga (replace <CARD_ID> and <ALLOWED_PATHS> per lane from Section 4)
# Model policy: nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b (fallback: nvidia/minimaxai/minimax-m3.1-flash)
kilo run --model nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b "Read GangNiagaBot/docs/project/START-HERE.md, CURRENT-PRODUCT-CONCEPT.md, HANDOVER.md, and WAVE-4-5-EXECUTION-BRIEF.md. Execute ONLY card <CARD_ID> within allowedPaths: <ALLOWED_PATHS>. Everything outside allowedPaths is OFF-LIMITS. Respect ADR 0006 (Creative Studio retired), ADR 0007 (NIAGA/PIXEL), RM0 policy, and active NIAGA-HUB services (do NOT seed DB or kill listeners). Write/run focused positive and negative tests first, verify typecheck/lint, write a sanitized evidence receipt (zero personal Windows paths), and stop without git push or self-approving board status."
```
