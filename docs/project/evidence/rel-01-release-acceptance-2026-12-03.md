# REL-01 Verification & Release Acceptance Evidence Receipt — 3 December 2026 (MYT)

- **Date:** 2026-12-03 21:22 MYT
- **Card / Features:** `REL-01` (`F60`, `F60.01` — Update/release management)
- **Reviewed Base Revision:** `aa3fb9e886ec4dc253089d78c039967442dff335` (`origin/main`, worktree `GN-RECONCILE-20261202`)
- **Governance Boundary:** Records observed empirical checks only. Keeps `REL-01` at `ready` and `F60`/`F60.01` at `unverified` because signed desktop installer/updater delivery, interactive authenticated browser E2E, and explicit owner go/no-go release sign-off remain open. No protected contract files mutated.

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

1. Fix the 16 `desktop/` TypeScript errors (`StatusWindow.tsx` & desktop unit tests), the 1 `cargo fmt` diff in `desktop/src-tauri/src/main.rs`, and resolve the Windows `0xc0000139` loader dependency for `--features shell-updater` tests (or verify on CI Linux/Windows desktop workflow).
2. Execute signed desktop build and live updater verification via protected `desktop-shell-signing` workflow on a release tag (`v*`) with distributor signing keys.
3. Complete interactive Google OAuth sign-in on `https://gangniaga.my/` with an authorized owner account and verify post-login workspace / Bot execution end-to-end.
4. Record explicit Owner go/no-go approval and release tag cut (`Create release PR`).
