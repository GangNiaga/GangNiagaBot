# REL-01 Pre-Release Acceptance Gate Report

- **Date:** `2026-12-03 MYT`
- **Card:** `REL-01` (`Regression, signed desktop and release acceptance`) — **Status: `ready` (awaiting Owner Go-Live Sign-Off; NOT marked `done`)**
- **Independent RM0 Kilo Code Audit:** `ses_dc7db2b5effeVRvtitoQFCNv4q` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`) — flagged stale `F60`/`F60.01` `resources/app-update.yml` anchor (resolved below) and enumerated remaining Owner Go-Live gates.

## 1. Exact Repository Revisions (`OBSERVED`)

| Repository | Branch | HEAD | Working Tree State |
| --- | --- | --- | --- |
| `GangNiagaBot` (integration worktree) | `feat/reconcile-wave1-4-20261202` / `main` | `f0fe3310792ecad0e06534c0a84c9294247b0c83` (plus this `LIVE-02` + `REL-01` prep commit) | Pushed fast-forward to `origin/main` |
| `GangNiaga-OpenMuse` | `main` | `79a7f00` | 20 modified/untracked files (not pushed) |
| `PILOTKIT` | `master` | `8973496` | 9 modified/untracked files (not pushed) |

## 2. Canonical Control Plane & Wave 1–5 Card Closure (`OBSERVED`)

- **Board guard:** `node docs/project/check-project.mjs --self-test` (`RC=0`) & `--board` (`RC=0`).
- **Canonical counts (`docs/project/kanban.json`):** **178 cards total** — **`174 done`**, `1 ready` (`REL-01`), `3 blocked` (permanently retired Creative Studio cards `MCR-01`, `MCR-01.4`, `MCR-01.5` per ADR 0006), `0 in_progress`, `0 backlog`.
- **Feature registry (`docs/project/feature-registry.json`):** **207 feature records** — `199 verified`, `2 unverified` (`F60`, `F60.01` — awaiting signed desktop updater & Owner Go-Live), `6 excluded` (`F94`–`F99` Creative Studio retired).
  - **Resolved anchor drift (`F60`, `F60.01`):** Updated stale `resources/app-update.yml; docs/releasing.md` to `desktop/src-tauri/tauri.updater.conf.json; desktop/src-tauri/src/app_update.rs; docs/desktop-updates.md; docs/releasing.md` (all four target files exist in-repo; status intentionally remains `unverified` until signed updater release).
- **Legacy workstreams (`docs/project/legacy-requirements.json`):** `24 / 24 verified`.
- **All ADR 0006/0007/0008 & Wave 4–5 cards closed with independent RM0 Kilo Code `VERDICT: APPROVE`:**
  - `PIX-01` (`ses_dc841dc9dffehNycsg14Yqx3aV`), `PIX-02` (`ses_dc7eea0d6ffe6m0RuZH41eZBnJ` + explicit Owner Visual QA `2026-12-03T02:40:56+08:00`), `PIX-03` (`ses_dc821b9e6ffepAoKHtim6yHXqL`), `RET-01` (`ses_dc81d5d39ffe3E0Tzpix811PJV`), `LIVE-01` (`ses_dc8153df4ffeZ9nFmxOJ10Ko6P`), `LIVE-02` (`ses_dc7d7a458ffe8ndmriG7wo41wK`), `LIVE-03` (`ses_dc7e8f216ffet3uUN7lxsEHOib`), `CEO-01` (`ses_dc7f61e9effeuC5Imz9dCOaVQ0`), `OPR-01` (`ses_dc7f5192dffeZidyU78UrJ81ry`).

## 3. Cross-Repo Automated Verification Summary (`OBSERVED`)

### `GangNiagaBot`
- **PASS:** `drizzle-kit check --config=drizzle.config.ts` (`RC=0`, "Everything's fine").
- **PASS:** `bun run --filter server typecheck` (`RC=0`).
- **PASS:** `bun run --filter app typecheck` (`RC=0`).
- **PASS:** `bun --no-env-file scripts/generate-app-config.ts` (`RC=0`).
- **PASS:** Core safety & migration journal tests (`config`, `api-safety`, `diagnostics`, `network-members-batch`, `agent-callback-token`, `migration-journal`): **`224 pass, 0 fail, 672 expect()`** (`RC=0`, `28.87s`).
- **PASS:** Card suites verified across session: `RET-01` (94/94), `LIVE-01` (63/63), `CEO-01` (13/13), `OPR-01` (73/73), `PIX-02` (10/10), `LIVE-03` (16/16), `LIVE-02` (`4/4` native Rust `desktop_pet.rs` + `13/13` overlay/atlas/state).
- **KNOWN REMAINING / FAILED / TIMEOUT:**
  - `bun --no-env-file run typecheck:tests`: **1 remaining error** (reduced from 77 → 1 via 20 reviewed fixes) — `server/tests/headless-components.test.ts:7` (`TS6142`: `app/src/components/gallery/business.tsx` imported without `--jsx` in `server/tsconfig.tests.json`; baseline intentionally NOT mutated via `--update`).
  - `bun --no-env-file run --filter app build` (with `GOMAXPROCS=2`, `GOMEMLIMIT=768MiB`): **TIMEOUT (>180s)** on workstation; requires dedicated CI build verification on `main`.
  - Full `cargo test --manifest-path desktop/src-tauri/Cargo.toml`: **FAILED (env ceiling)** at `tauri v2.12.5` compilation (`0xc0000409` at host RAM ceiling; `CARGO_PROFILE_DEV_DEBUG=0` hit `rustc 1.97.1` ICE in `parking_lot_core-0.9.12`).

### `PILOTKIT`
- **PASS:** `bun run --cwd stripe-billing test` — `16 pass, 0 fail, 47 expect()` (`RC=0`).
- **PASS:** `node --test scripts/stack-doctor.test.mjs` — `3 pass, 0 fail` (`RC=0`).
- **PASS:** `node scripts/stack-doctor.mjs --offline --format json` — `RC=0` (`POWERSHELL: PASS`, `BILLING: PASS`, `CORS: PASS`, `LIVE: SKIPPED`).
- **PASS:** `pwsh -NoProfile -File scripts/test-verify-stack.ps1` — `RC=0` (offline harness + PGlite `0089`–`0091` ledger checks pass).

### `GangNiaga-OpenMuse`
- **PASS:** `pnpm build:server` (`tsc -p tsconfig.build.json`) — `RC=0`.
- **FAILED (pre-existing):** `pnpm typecheck` (`RC=2`) — `tests/persistence.test.ts(31,66): error TS2339: Property 'rejectUnauthorized' does not exist on type 'never'.`
- **FAILED (pre-existing):** `pnpm lint` (`RC=1`) — Biome formatting drift in `tsconfig.json` and worker file.
- **TIMEOUT:** `pnpm test` exceeded 180s on workstation and was terminated cleanly (`INCOMPLETE`).

## 4. Licensing & Upstream Drift Dispositions (`OBSERVED`)

- **`GangNiagaBot/LICENSE`:** MIT License (`Copyright (c) 2026 CopilotKit`). Upstream OpenBot licensing note in `HANDOVER.md` records `PolyForm-Noncommercial-1.0.0` for commercial disposition review before commercial distribution.
- **`GangNiaga-OpenMuse/LICENSE`:** MIT License (`Copyright (c) 2026 OpenMuse contributors`).
- **`PILOTKIT/LICENSE`:** **Missing** (no `LICENSE` file in `PILOTKIT/` root; `PILOTKIT/stripe-billing/package.json` has no `license` field) — requires Owner disposition before public/commercial release.
- **Manus Studio Reference Drift (observed in local `.rea-audit/manus-2.1.7.0/REPORT-PART-1-VERSION-DRIFT.md`):** Installed Windows MSIX moved from `2.1.5.0` to `2.1.7.0` (+2 bundled add-ons `manus-cue-share`, `manus-kkday`; +3 unsupported Windows IDs `manus-shopback`, `manus-ticketmaster`, `manus-visualize-addon`, 12 → 15). Retained as reference observation; does not alter approved Wave 1–5 scope without explicit change control.

## 5. Remaining Owner Go-Live Gates (`NOT TESTED` — Must NOT Be Self-Signed)

Per `docs/project/RELEASE-CHECKLIST.md`, `REL-01` remains `ready` until the Owner explicitly executes/approves:
1. **Remote CI on exact `main` commit:** Verify GitHub Actions green on pushed `main` revision (including full Vite production build, Rust/Tauri build, and resolving the 1 `TS6142` in `headless-components.test.ts` + OpenMuse `typecheck`/`lint`/`test` if co-released).
2. **Signed Desktop Application & Updater (`F60` / `F60.01`):** Build and sign Windows/macOS/Linux installers + Tauri updater artifacts (`desktop-shell-updates.yml` + `desktop-shell-signing` protected environment + OS code signing) and verify install/relaunch/rollback on a clean host.
3. **Authenticated Browser E2E & Live Stack Verification:** Run `PILOTKIT` live gates (`verify-stack.ps1 -Check -Strict`, `stack-doctor.mjs --config stack-doctor.config.json`, authorized Stripe live tests on disposable `TEST_DATABASE_URL`) and staging smoke/backup-restore checks.
4. **License & Commercial Disposition:** Add `PILOTKIT/LICENSE` and record commercial disposition for upstream OpenBot (`PolyForm-Noncommercial-1.0.0`) before commercial go-live.
5. **Explicit Owner Go/No-Go Sign-Off:** Record Owner release approval before transitioning `REL-01` from `ready` → `done`.
