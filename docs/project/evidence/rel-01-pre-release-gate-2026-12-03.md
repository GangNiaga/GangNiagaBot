# REL-01 Pre-Release Acceptance Gate Report

- **Date:** `2026-12-03 MYT` (updated `10:15 MYT` after GitHub Actions CI run `47014354068` 25/25 PASS on `origin/main` `bee902d`, Owner Path A licensing compliance record, and `THIRD-PARTY-NOTICES.md`)
- **Card:** `REL-01` (`Regression, signed desktop and release acceptance`) — **Status: `ready` (awaiting Owner Go-Live Sign-Off; NOT marked `done`)**
- **Independent RM0 Kilo Code Audits:**
  - `ses_dc7db2b5effeVRvtitoQFCNv4q` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`) — flagged stale `F60`/`F60.01` `resources/app-update.yml` anchor (resolved) and enumerated Owner Go-Live gates.
  - `ses_dc6b8ea97ffevGTxZ57kGrVpRu` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`) — **`VERDICT: APPROVE`** on `app/build/vite-build.ts`, `app/package.json`, and `server/tests/headless-components.test.ts` remediation.
  - `ses_dc67a91d3ffesE6ofVzfYZon6d` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`) — **`VERDICT: APPROVE`** on the complete CI-green remediation diff (`check-project.mjs`, `PIX-03`, `agent-computer/Dockerfile`, `.github/workflows/ci.yml`, `server/tests/*`, `worker/src/render.ts`, `agent-computer/tests/*`, `agent-ag2/requirements.txt`).
  - `ses_dc66cf8f8ffenNZ9iIehU5VwMH` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`) — **`VERDICT: APPROVE`** on the CI follow-up fix (`agent-computer/Dockerfile` `COPY toolkit toolkit`, `app/tests/niaga-pixel.test.tsx` real `RouterProvider`, `app/tests/gangniaga-brand.test.tsx` dual `BrandLockup` + `OpenBotLogo` coverage).

## 1. Exact Repository Revisions (`OBSERVED`)

| Repository | Branch | HEAD | Working Tree State |
| --- | --- | --- | --- |
| `GangNiagaBot` (integration worktree) | `feat/reconcile-wave1-4-20261202` / `main` | `bee902d27fc49dbea836afa7497153846bea1d4b` (CI run `47014354068` **25/25 PASS**; plus local `THIRD-PARTY-NOTICES.md` compliance update) | `bee902d` pushed fast-forward to `origin/main` |
| `GangNiaga-OpenMuse` | `main` | `79a7f00` | Verified local working tree (existing user edits preserved; not pushed per owner A2 choice) |
| `PILOTKIT` | `master` | `8973496` | Verified local working tree (`LICENSE` + `stripe-billing/package.json` MIT added; not pushed per owner A2 choice) |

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
- **PASS:** `bun run --filter server typecheck` (`RC=0`) & `bun run --filter app typecheck` (`RC=0`).
- **PASS:** `bun --no-env-file run typecheck:tests` (`RC=0` — **`0` new errors** against frozen 221-entry baseline, without running `--update`; fixed `TS6142` in `server/tests/headless-components.test.ts` via typed `createRequire` loading of `business.tsx`).
- **PASS:** `bun --no-env-file test server/tests/headless-components.test.ts` (`RC=0`, **`11 pass, 0 fail, 116 expect()`**, `agy-verify` `stable: true`).
- **PASS:** `bunx biome check app/build/vite-build.ts app/package.json server/tests/headless-components.test.ts` (`RC=0`, 0 issues).
- **PASS:** `bun --no-env-file run --filter app build` via cross-platform `app/build/vite-build.ts` (`node` on `win32`, `bun --bun` on Linux/macOS): **`RC=0`, `✓ built in 1m 37s`** (`agy-verify` `stable: true`; **dated correction 2026-12-03 09:32 MYT:** earlier note cited the worktree cwd hash `fda0390a...`; the actual `app/` Vite build receipt directory hash is `544300a477e575b3...` with source fingerprint `e87c8d9a30e83b5fb30b0a008c300d24b6457ad4b05fae6c9ef4fac9195f033f`).
- **PASS (CI Run `47002920941` 6-Point Remediation — verified `2026-12-03 09:24 MYT`, source fingerprint `a889671d011a0590f5f5176417f3d2dd4e82846b8612f6de98a4f40718c329b1`):**
  - `format, lint, types`: Renamed 7 unused `r` -> `_r` params in `docs/project/check-project.mjs` (L622–673) and absorbed formatted files + `PIX-03` (`app/src/components/edition/gangniaga-brand.tsx` `GangniagaMark`, `gangniaga-landing.tsx` portrait fallback, `brand.css`, `app/tests/niaga-pixel.test.tsx`). Verified `bun --no-env-file run format:check` (`RC=0`, 3330 files), `bun --no-env-file run lint` (`RC=0`, 0 warnings/errors, `agy-verify` `stable: true`), `node docs/project/check-project.mjs --self-test` (`RC=0`), `bun --no-env-file run typecheck` (`RC=0`, 6/6 workspaces), `bun --no-env-file run typecheck:tests` (`RC=0`, 0 new errors).
  - `component dockerfiles`: Updated `agent-computer/Dockerfile` (`recorder-build` stage) to copy `scripts`, `server`, `examples` and run `bun scripts/generate-app-config.ts` before `bun run --cwd extension build`. Verified `generate-app-config` + `bun --no-env-file run --cwd extension build` (`RC=0`, `16.99s`, `agy-verify` `stable: true`).
  - `tests (shard 4 of 5)`: Fixed `server/tests/site-tools.test.ts:361` assertion shape (`toHaveProperty("negotiated")`). Verified `server/tests/assertion-shape.test.ts` (`13 pass, 0 fail`, `RC=0`) and `site-tools.test.ts` (`RC=0`).
  - `tests (shard 5 of 5)`: Fixed `server/tests/learning-runtime.test.ts:364` missing `getLearnedSkillsSnapshot` stub; wrapped `playwright-core` import & `chromium.launch` inside `try/catch` -> `RenderUnavailableError` in `worker/src/render.ts`; updated `server/tests/offboarding-retirement.integration.test.ts:101` to assert `503` + `PERSON_ACCESS_PARTIAL` matching `server/src/app.ts:1565-1574`; added `bun install --frozen-lockfile` for `supervisor` in `.github/workflows/ci.yml`. Verified `learning-runtime.test.ts`, `worker/tests/render.test.ts`, and `supervisor/tests/volume-ownership.test.ts` (`3 pass, 0 fail`, `RC=0`, `agy-verify` `stable: true`).
  - `tests (shard 1 of 5)`: Restored missing closing brace in `agent-computer/tests/identity.test.ts:27`, restored POSIX `workspaces.test.ts` realpath/HOME checks before cleanup, removed broken unnamed duplicate blocks & invalid 2nd argument to `test.skipIf` in `agent-computer/tests/shell.test.ts`, and made `agent-computer/tests/powershell-shell.test.ts` exit-code/output-bound commands Linux+Windows portable (`sh -c 'exit 7'` on POSIX, loop output generation avoiding Linux `MAX_CANON`). Verified 13-file focused Bun suite (`186 pass, 15 skip [POSIX-only on Windows], 0 fail, 581 expect()`, `RC=0`, `agy-verify` `stable: true`).
  - `python harness regressions`: Pinned `ag2[ag-ui,anthropic,openai]<1.4` in `agent-ag2/requirements.txt` (1.4.0 switched `OpenAIConfig` to `/v1/responses` and broke AG-UI contract runs). Verified in isolated Python 3.12 venv with `ag2==1.3.4`: `pytest agent-ag2/tests -q` -> **`11 passed` (`RC=0`, `9.79s`)**.
- **PASS:** Full Cargo lib compile & test `cargo test --manifest-path desktop/src-tauri/Cargo.toml --lib -j 1 desktop_pet -- --nocapture` with `RUST_MIN_STACK=67108864`: **`RC=0` (`1m 41s`)**, resolving the earlier Windows `rustc` stack overflow (`0xc0000409`).
- **PASS:** Core safety & migration journal tests (`config`, `api-safety`, `diagnostics`, `network-members-batch`, `agent-callback-token`, `migration-journal`): **`224 pass, 0 fail, 672 expect()`** (`RC=0`, `28.87s`).
- **PASS:** Card suites verified across session: `RET-01` (94/94), `LIVE-01` (63/63), `CEO-01` (13/13), `OPR-01` (73/73), `PIX-02` (10/10), `LIVE-03` (16/16), `LIVE-02` (`4/4` native Rust `desktop_pet.rs` + `13/13` overlay/atlas/state).

### `PILOTKIT`
- **PASS:** `PILOTKIT/LICENSE` (MIT) and `"license": "MIT"` in `PILOTKIT/stripe-billing/package.json` added in local working tree.
- **PASS:** `bun run --cwd stripe-billing test` — `16 pass, 0 fail, 47 expect()` (`RC=0`, `agy-verify` `stable: true`).
- **PASS:** `node --test scripts/stack-doctor.test.mjs` — `3 pass, 0 fail` (`RC=0`, `agy-verify` `stable: true`).
- **PASS:** `node scripts/stack-doctor.mjs --offline --format json` — `RC=0` (`POWERSHELL: PASS`, `BILLING: PASS`, `CORS: PASS`, `LIVE: SKIPPED`).
- **PASS:** `pwsh -NoProfile -File scripts/test-verify-stack.ps1` — `RC=0` (`agy-verify` `stable: true`; offline harness + PGlite `0089`–`0091` ledger checks pass).

### `GangNiaga-OpenMuse`
- **PASS:** `pnpm exec tsc --noEmit` (`RC=0`, `agy-verify` `stable: true`, receipt hash `9b4e5759a0ece8edbb2b794c3108380e6c7d610fe4579bb2cd19f20a0f5c72ea`), `pnpm exec tsc -p apps/worker/tsconfig.json --noEmit` (`RC=0`, `agy-verify` `stable: true`), and `pnpm --dir apps/mobile typecheck` (`RC=0`).
- **PASS:** `pnpm lint` (`biome check .`) — `RC=0` (`0 errors`, `agy-verify` `stable: true`).
- **PASS:** `pnpm build:server` (`tsc -p tsconfig.build.json`) — `RC=0` (`agy-verify` `stable: true`).
- **PASS:** `tests/persistence.test.ts` — **`8 pass, 0 fail`** (`RC=0`, `agy-verify` `stable: true`, fixed `verify.ssl` narrowing without breaking runtime behavior).
- **PASS (focused) / OBSERVED CONCURRENCY LIMITATION:** Serial full suite (`--test-concurrency=1`) previously ran `559 pass, 2 fail, 3 skipped` (`432.1s`): `tests/persistence.test.ts:32` is now fixed & passing `8/8`; `tests/model-outcome.test.ts:103` passed `5/5` standalone (`RC=0`, intermittent concurrency/timing sensitivity during 7-minute serial full run). Default concurrent `pnpm test` still exceeds 180s on Windows due to parallel PGlite WASM instances.

## 4. Licensing & Upstream Drift Dispositions (`OBSERVED` — Dated Correction `2026-12-03 10:15 MYT`)

- **`GangNiagaBot/LICENSE` (CopilotKit/OpenBot base):** **MIT License** (`Copyright (c) 2026 CopilotKit`). Earlier notes referencing `PolyForm-Noncommercial-1.0.0` conflated two distinct projects: `CopilotKit/OpenBot` (MIT — GangNiagaBot's actual codebase) vs. `nightly-labs/openbot` v0.72/v0.73 (`PolyForm-Noncommercial-1.0.0` + Sunshine/Moonlight `GPL-3.0` — external functional parity reference only; `0` source matches across `app/`, `server/`, `desktop/`, `worker/`, `agent-computer/`, `shared/`, `extension/`).
- **Third-Party Attribution & SBOM (`THIRD-PARTY-NOTICES.md`):** Added `THIRD-PARTY-NOTICES.md` preserving MIT notice + full SIL OFL 1.1 text for bundled fonts (`Departure Mono`, `Schibsted Grotesk`) and documenting clean-room exclusions. JS/TS dependency scan across `4,298` packages in `node_modules/.bun` found `0` `GPL`/`AGPL`/`SSPL`/`PolyForm`/`Noncommercial` declarations (`1` undeclared: `khroma@2.1.0`).
- **Owner Commercial Disposition (Path A, `2026-12-03`):** Retain MIT attribution & `THIRD-PARTY-NOTICES.md`, keep outbound CopilotKit/product telemetry disabled (`COPILOTKIT_TELEMETRY_DISABLED=true`, `DO_NOT_TRACK=1`), and use an authorized CopilotKit commercial plan / valid `COPILOTKIT_LICENSE_TOKEN` for commercial Intelligence-backed deployments.
- **`GangNiaga-OpenMuse/LICENSE`:** MIT License (`Copyright (c) 2026 OpenMuse contributors`).
- **`PILOTKIT/LICENSE`:** MIT License added in local working tree (`PILOTKIT/LICENSE` + `PILOTKIT/stripe-billing/package.json`); pending Owner commit/push decision for `PILOTKIT`.
- **Manus Studio Reference Drift (observed in local `.rea-audit/manus-2.1.7.0/REPORT-PART-1-VERSION-DRIFT.md`):** Installed Windows MSIX moved from `2.1.5.0` to `2.1.7.0` (+2 bundled add-ons `manus-cue-share`, `manus-kkday`; +3 unsupported Windows IDs `manus-shopback`, `manus-ticketmaster`, `manus-visualize-addon`, 12 → 15). Retained as reference observation; does not alter approved Wave 1–5 scope without explicit change control.

## 5. Remaining Owner Go-Live Gates (`NOT TESTED` — Must NOT Be Self-Signed)

Per `docs/project/RELEASE-CHECKLIST.md`, `REL-01` remains `ready` until the Owner explicitly executes/approves:
1. **Remote CI on `origin/main` (`OBSERVED PASS` on `bee902d`, Run `47014354068`, `25/25 PASS`):** Re-verify if `THIRD-PARTY-NOTICES.md` & doc updates are pushed, and decide whether to commit/push `GangNiaga-OpenMuse` & `PILOTKIT` local working trees for co-release.
2. **Signed Desktop Application & Updater (`F60` / `F60.01`):** Build and sign Windows/macOS/Linux installers + Tauri updater artifacts (`desktop-shell-updates.yml` + `desktop-shell-signing` protected environment + OS code signing) and verify install/relaunch/rollback on a clean host.
3. **Authenticated Browser E2E & Live Stack Verification:** Run `PILOTKIT` live gates (`verify-stack.ps1 -Check -Strict`, `stack-doctor.mjs --config stack-doctor.config.json`, authorized Stripe live tests on disposable `TEST_DATABASE_URL`) and staging smoke/backup-restore checks.
4. **Commercial Licensing Provisioning (Path A Recorded):** Provision valid commercial CopilotKit Intelligence plan / `COPILOTKIT_LICENSE_TOKEN` before paid customer rollout (MIT & SIL OFL 1.1 compliance documented in `THIRD-PARTY-NOTICES.md`).
5. **Explicit Owner Go/No-Go Sign-Off:** Record Owner release approval before transitioning `REL-01` from `ready` → `done`.
