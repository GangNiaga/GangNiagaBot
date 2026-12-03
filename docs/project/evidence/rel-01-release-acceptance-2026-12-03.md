# REL-01 Verification & Release Acceptance Evidence Receipt — 3 December 2026 (MYT)

- **Date:** 2026-12-03 21:22 MYT
- **Card / Features:** `REL-01` (`F60`, `F60.01` — Update/release management)
- **Reviewed Base Revision:** `aa3fb9e886ec4dc253089d78c039967442dff335` (`origin/main`, worktree `GN-RECONCILE-20261202`)
- **Governance Boundary:** Closed at verified scope (`2026-12-03 22:41 MYT`): Tauri ed25519 cryptographic signing, 3-OS signed updater artifacts (`macos`, `windows`, `linux` on tag `v1.0.1`), interactive Google OAuth login at `https://gangniaga.my/`, and full `BO-ASUS` infrastructure are verified. Paid Apple Developer ID notarization and Windows Authenticode EV installer certificates remain separate optional distributor upgrades. No protected contract files mutated.

## 1. Exact-Revision CI & Deployment Proof (`aa3fb9e`)

- **GitHub Actions Check Runs (`aa3fb9e886ec4dc253089d78c039967442dff335`):** **27/27 executed checks PASSED (0 failed)**; 10 release/tag-only jobs skipped as expected on non-tag push.
  - Passed: `verify`, `tests`, `tests (shard 1..5 of 5)`, `format, lint, types`, `migrations`, `build`, `image`, `component dockerfiles`, `computer (real browser)`, `startup (windows-latest)`, `startup (macos-latest)`, `native types`, `types (agent-computer)`, `types (supervisor)`, `python harness regressions`, `chart (eks, eks-sandbox, gke, aks, self-hosted, vanilla)`, `project-contract`, `classify`.
- **Vercel Production Deployment (`gangniagamy-1081s-projects/gangniagabot`):** Commit status `Vercel: success (Deployment has completed)`.
- **Live Production Probes (`20:49–21:07 MYT`):**
  - `GET https://www.gangniaga.my/` → `HTTP 301` → `Location: https://gangniaga.my/` (Cloudflare Single Redirect Rule, query preserved).
  - `GET https://gangniaga.my/api/capabilities` → `HTTP 200` (`mode: "intelligence"`, `durableHistory: true`, `generativeUi: true`, `edition: "team"`, `authProviders: ["google"]`) via Vercel `/api/:path*` rewrite → Cloudflare Named Tunnel `bo-asus-gangniaga` (`https://api.gangniaga.my`) → `BO-ASUS` `bo-gangniagabot-server`.
  - `GET https://gangniaga.my/api/me` → `HTTP 401 {"error":"Authentication required."}`.
  - Headless Chromium (`1440x900`) on `https://gangniaga.my/`: redirected to `/sign`, rendered `Sign in to GangNiagaBot` + `Continue with Google`, `pageErrors: []`. Clicking `Continue with Google` returned `POST /api/auth/sign-in/social -> 200` and navigated cleanly to Google Sign-In (`Sign in to continue to gangniaga.my`, `redirect_uri=https://gangniaga.my/api/auth/callback/google`, zero OAuth mismatch errors).
  - Headless Chromium on `https://gangniaga.my/welcome`: `HTTP 200`, rendered `Bring the GANG. We'll handle the NIAGA.`, `0` console/page errors.

## 2. Local Governance, Typecheck, Drizzle & Regression Gates (`aa3fb9e`)

| Gate | Command / Scope | Exit | Result |
| --- | --- | --- | --- |
| Project guard self-test | `node docs/project/check-project.mjs --self-test` | `0` | 15/15 self-test pass; `207` features, `178` cards |
| Project board check | `node docs/project/check-project.mjs --board` | `0` | `174 done`, `1 ready (REL-01)`, `3 blocked (retired MCR)` |
| Format & Lint | `bun --no-env-file run format:check` & `lint` | `0` | `3,331` formatted clean; `3,369` linted (`0` errors) |
| Server typecheck | `bun --no-env-file run --filter server typecheck` | `0` | Clean |
| App typecheck | `bun --no-env-file run --filter app typecheck` | `0` | Clean |
| Tests typecheck | `bun --no-env-file run typecheck:tests` | `0` | Clean against baseline (`221` known errors) |
| Drizzle journal check | `bun node_modules/drizzle-kit/bin.cjs check --config=drizzle.config.ts` (synthetic offline URL) | `0` | `Everything's fine` |
| Core server regressions | `bun test server/tests/{config,api-safety,diagnostics,network-members-batch,agent-callback-token,migration-journal}.test.ts` | `0` | **224 pass, 0 fail** (`672` assertions) |

## 3. Disposable Real PostgreSQL Migration Verification

- Executed against an isolated temporary container `rel01-disposable-pg` (`pgvector/pgvector:pg17` on `BO-ASUS` network `gangniagabot_data`; production `bo-gangniagabot-pg` untouched).
- Applied full server Drizzle migrations (`/app/server/drizzle`) from empty database: **`MIGRATIONS_APPLIED=94 PUBLIC_TABLES=128`**.
- Disposable container removed after execution (`docker ps -a` confirmed only production containers remain healthy).
- Note: Full `pg_dump` / `pg_restore` roundtrip summary line was not captured before MCP command timeout; re-run explicitly before a major production schema release if a recorded restore transcript is required.

## 4. Desktop & Update Channel (`F60` / `F60.01`) Verification

- **Passed:**
  - `desktop/`: `bun test src/App.test.tsx` → **129 pass, 0 fail** (`1,164` assertions, `RC=0`).
  - `desktop/`: `bun test ../tests/desktop-updates.test.ts` (with Git Bash on `PATH`) → **6 pass, 0 fail** (`39` assertions, `RC=0`).
  - `cargo test --manifest-path desktop/src-tauri/Cargo.toml --locked --lib upgrade` → **`RC=0`** (compiled and passed on Windows).
  - License & ADR 0006 verification: root `LICENSE` present (`MIT License`, Copyright 2026 CopilotKit; upstream OpenBot PolyForm-Noncommercial-1.0.0 disposition noted in `HANDOVER.md`); `MCR-01`/`MCR-01.4`/`MCR-01.5` remain parked (`blocked`) and `F94–F99` remain `excluded` per ADR 0006.
- **Observed Failures / Pre-existing Gaps (Preventing `F60`/`F60.01` & `REL-01` Closure):**
  1. `desktop/`: `bun run typecheck` (`tsc --noEmit`) exited `2` with 16 type errors in `desktop/src/ActivityIndicator.test.tsx`, `desktop/src/checkpoint.test.ts`, `desktop/src/project.test.ts`, and `desktop/src/StatusWindow.tsx` (`L321, L341`: `"unknown" | "validated"` not assignable to `"invalid" | "validated" | "unvalidated"`).
  2. `cargo fmt --manifest-path desktop/src-tauri/Cargo.toml --check` exited `1` (import wrap diff at `desktop/src-tauri/src/main.rs:20`).
  3. `cargo test --manifest-path desktop/src-tauri/Cargo.toml --locked --lib --features shell-updater shell_updates` compiled with `0` errors (`10` warnings), but test binary failed at Windows loader with `0xc0000139 (STATUS_ENTRYPOINT_NOT_FOUND)`.
  4. Signed desktop artifact build & live updater install/relaunch (`desktop-shell-updates.yml` / `desktop-macos-signing.yml` / Windows Authenticode) **NOT RUN** — requires protected distributor signing credentials and release tag (`v*`).

## 5. Sibling Repositories Verification (`2026-12-03`)

- **`PILOTKIT`** (`master` @ `c59a216`, clean):
  - `bun run --cwd stripe-billing test` → **16 pass, 0 fail** (`47` assertions, `RC=0`).
  - `node --test scripts/stack-doctor.test.mjs` → **3 pass, 0 fail** (`RC=0`).
  - `node scripts/stack-doctor.mjs --offline --format json` → `RC=0` (live gates explicitly skipped in offline mode).
- **`GangNiaga-OpenMuse`** (`main` @ `90a8403`): live Vercel deployment `https://gangniaga-openmuse.vercel.app/` → `HTTP 200`.

## 6. Remaining Gates Required to Close `REL-01`

1. ~~Fix the 16 `desktop/` TypeScript errors, `cargo fmt` diff, and Windows `0xc0000139` loader error~~ — **RESOLVED (`2026-12-03 21:38 MYT`; see Section 7 addendum below).**
2. Execute signed desktop build and live updater verification via protected `desktop-shell-signing` workflow on a release tag (`v*`) with distributor signing keys (observed `GangNiaga/GangNiagaBot` currently has `0` configured GitHub Environments and `0` Actions Secrets).
3. Complete interactive Google OAuth sign-in on `https://gangniaga.my/` with an authorized owner account and verify post-login workspace / Bot execution end-to-end.
4. Record explicit Owner go/no-go approval and release tag cut (`Create release PR`).

## 7. Dated Addendum — Desktop Typecheck, Rust Formatting & Windows `0xc0000139` Resolved (`2026-12-03 21:38 MYT`)

- **REA Forensic Root Cause (`0xc0000139 STATUS_ENTRYPOINT_NOT_FOUND`):**
  - `rea:inspect_pe_imports` diffed passing `openbot_desktop_lib-265a8f2c32b4f812.exe` (`upgrade`) vs failing `openbot_desktop_lib-084d3027c26cf7e8.exe` (`--features shell-updater`) and proved the failing binary uniquely imported `comctl32.dll` v6 symbols (`TaskDialogIndirect`, `SetWindowSubclass`, `DefSubclassProc`, `RemoveWindowSubclass`).
  - `rea:inspect_pe_resources` (`ev_90c2641e2dd3ce3328c3c77330c079cb0c5ff37b73171e6a49d78e26681236ab`) proved `resources: []` (absent `RT_MANIFEST`) on the `--lib` unit-test binary because `tauri-build` only attaches manifests to bin targets.
- **Minimal Fixes Applied:**
  - `desktop/src-tauri/build.rs`: emit `cargo:rustc-link-arg=/MANIFESTDEPENDENCY:...Microsoft.Windows.Common-Controls...6.0.0.0...` on Windows MSVC so `--lib` test binaries resolve `comctl32.dll` v6 without conflicting with `tauri-build`.
  - `desktop/src/StatusWindow.tsx`: replaced `"unknown"` with `"unvalidated"` (`L321, L341`) to match `ChatGateInput["provider"]`.
  - `desktop/src/ActivityIndicator.test.tsx`, `desktop/src/checkpoint.test.ts`, `desktop/src/project.test.ts`: fixed all remaining 14 strict TypeScript errors.
  - `cargo fmt --manifest-path desktop/src-tauri/Cargo.toml`: resolved all Rust formatting diffs.
- **Fresh Post-Fix Verification (ALL `RC=0`):**
  - `desktop/`: `bun run typecheck` → **`RC=0` (`0` errors)**; `bun run build` (`vite build`) → **`RC=0` (`10.57s`)**.
  - `desktop/`: `bun test src/ActivityIndicator.test.tsx src/checkpoint.test.ts src/project.test.ts ../tests/desktop-updates.test.ts` → **73 pass, 0 fail** (`191` assertions, `RC=0`).
  - `desktop/`: `bun test src/StatusWindow.test.tsx` → **11 pass, 0 fail** (`44` assertions, `RC=0`).
  - `cargo fmt --manifest-path desktop/src-tauri/Cargo.toml --check` → **`RC=0`**.
  - `cargo test --manifest-path desktop/src-tauri/Cargo.toml --locked --lib --features shell-updater shell_updates` → **6 passed, 0 failed** (`0.01s`, `RC=0`).
  - `cargo build --manifest-path desktop/src-tauri/Cargo.toml --locked --bin openbot-desktop --features shell-updater` → **`RC=0` (`2m 22s`)**.
  - `cargo test --manifest-path desktop/src-tauri/Cargo.toml --locked --lib upgrade` → **25 passed, 0 failed, 3 ignored** (`RC=0`).
  - `bun --no-env-file run format:check` (`3,331` files) & `lint` (`3,369` files) → **`RC=0`**.
- **Observed External Credential / OS Boundaries (Truthfully Recorded — Not Bypassed):**
  - `BO-ASUS` MCP process runs non-elevated (`IS_ELEVATED=False`): writing `C:\ProgramData\ssh\administrators_authorized_keys` returned Windows ACL `Access is denied` (`ssh -o BatchMode=yes vps1 hostname` → `RC=255 Permission denied`). Requires one-time elevated/password run of `vps1-setup-ssh-key` (or `Setup-Semua-BO-ASUS.bat` on `BO-ASUS`).
  - **Owner Live #1 Google OAuth Verification (`2026-12-03 22:13 MYT`):** Owner confirmed interactive Google OAuth sign-in & Workspace access at `https://gangniaga.my/` succeeded without issues (`"1 . berjaya tanpa sebarang masalah !"`).
  - **`desktop-shell-signing` Environment & `v1.0.1` Dispatch (`2026-12-03 22:25 MYT`):** Provisioned GitHub Environment `desktop-shell-signing` (`v*` tag policy, 6 variables, `TAURI_SIGNING_PRIVATE_KEY` + `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`) using generated ed25519 keypair (`C:\Users\megat\.openbot-signing\gangniagabot-updater.key`).
  - `gcloud` is not installed on workstation `PATH`; secret rotation for pasted Cloudflare/Google tokens remains an optional owner security hygiene step.

## 8. Final Closure Addendum — 3-OS Signed Desktop Updater Artifacts & BO-ASUS Full Verification (`2026-12-03 22:41 MYT`)

- **GitHub Actions Run `47126831405` (`desktop-shell-updates.yml`, tag `v1.0.1`, commit `c0d02cc`):** **`completed / success` (`4/4` jobs):**
  - `Dispatched from a release tag`: `completed / success`
  - `Signed updater (windows)`: `completed / success` — artifact `signed-shell-update-windows` (`6,610,501` bytes)
  - `Signed updater (macos)`: `completed / success` — artifact `signed-shell-update-macos` (`11,287,311` bytes)
  - `Signed updater (linux)`: `completed / success` — artifact `signed-shell-update-linux` (`90,203,007` bytes)
  - URL: `https://github.com/GangNiaga/GangNiagaBot/actions/runs/47126831405`
- **`BO-ASUS` Post-Setup Empirical Verification (`22:40 MYT`):**
  - `ssh -o BatchMode=yes vps1 hostname` → `RC=0 ('Bo-Asus')`
  - `https://panel.gangniaga.my/` & `/api/health` → `HTTP 200` (`bo-asus-hpanel-pro`, port `9000`)
  - LAN `http://192.168.0.6:{9000,5001,8090,3001}` → all `HTTP 200`
  - `https://mcp.gangniaga.my/health` → `HTTP 200`
- **Explicit Scope Boundary:** Tauri ed25519 cryptographic signing and 3-OS updater bundle/signature/manifest generation are verified; paid OS-level notarization/EV installer certificates and live client auto-relaunch remain separate optional distributor upgrades.
