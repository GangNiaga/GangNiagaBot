# Evidence receipt — BASE-02 reverify baseline and gate configuration — 2026-11-21

Status: PASS for focused typechecks, regression checks, and prerequisite validation; owner review and independent review still required. This is not product verification.

## Identity and scope

- Repo/worktree: `D:/ChatGPT/GangNiaga/GangNiagaBot` (the only registered worktree for this repository).
- Branch/base SHA: `implementation/openbot-consolidation-acp` at `92e0037062505ec6b694c57017bef9f214c65182`.
- Snapshot before edits: 93 modified tracked, 227 untracked expanded entries, 0 staged, 0 unmerged, total 320.
- Commands executed from `D:/ChatGPT/GangNiaga/GangNiagaBot` unless stated otherwise.

## OBSERVED_SOURCE evidence (recorded on 2026-11-21)

| Command | Result |
|---|---|
| `git status --short`; `git branch --show-current`; `git rev-parse HEAD`; `git log -5 --oneline` | Branch/SHA above; inherited dirty tree captured. |
| `git status --porcelain=v1 -uall` | 93 modified + 227 untracked expanded entries. Cross-checked against `git ls-files --others --exclude-standard`; both report 227 untracked files. |
| `git diff --stat`; `git diff --numstat` | 93 tracked files; +5,585/−778. |
| `git diff --check` | FAIL on pre-existing `examples/fintech/brand.yaml:5` blank line at EOF; CRLF warning for `desktop/src/styles.css`. Left unchanged for scoped hygiene review. |
| `bun run --filter '*' typecheck` | PASS for shared, toolkit, worker, recorder-extension, server, app (all exit 0). |
| `bun run --filter app typecheck` | PASS |
| `bun run --filter server typecheck` | PASS |
| `bun run --filter worker typecheck` | PASS |
| `bun test server/tests/config.test.ts server/tests/api-safety.test.ts server/tests/diagnostics.test.ts server/tests/network-members-batch.test.ts server/tests/agent-callback-token.test.ts server/tests/migration-journal.test.ts` | 223 pass, 0 fail, 664 expect calls, 6 files. |
| `bun run typecheck:tests` | exit 0; server/tests type-check clean against the baseline (221 known error(s)). This is baseline-clean, NOT zero-error. |
| From server/: `bun test migration-journal.test.ts` | 7 pass, 0 fail, 8 expects. |
| From server/: `bun node_modules/drizzle-kit/bin.cjs check --config=drizzle.config.ts` with a synthetic offline DATABASE_URL | PASS (`Everything's fine`). This is journal/schema consistency only, not migration application. |
| `node docs/project/check-project.mjs --self-test` | PASS; 15 negative self-tests; structure 109 features / 154 cards; explicitly not product verification. |
| `node docs/project/check-project.mjs --board` | structure PASS; before the card transition BASE-01 done, BASE-02 in_progress, REA-01 blocked. |
| Standalone desktop `bun run typecheck` | BLOCKED/FAIL before type analysis with TS2688 missing type definition files `bun-types` and `vite/client`. Desktop is not a root workspace. desktop/package.json declares @types/bun and vite; desktop/bun.lock contains both; desktop/node_modules is absent. Classify accurately as dependency-topology/install prerequisite, not proof of source regression. Do not install. |
| DB prerequisites: TEST_DATABASE_URL absent; PGLITE_MODULE_PATH absent; Docker server unavailable in the latest check. `server/tests/support/database.ts` requires a dedicated TEST_DATABASE_URL and explicitly refuses live DB fallback. Therefore live disposable PostgreSQL/migration rehearsal is NOT_RUN, not passed. |
| Remote read-only checks against GangNiaga/GangNiagaBot: `gh api repos/GangNiaga/GangNiagaBot/branches/main/protection` returned HTTP 404 `Branch not protected`. `gh api repos/GangNiaga/GangNiagaBot/rulesets --paginate` returned `[]`. Remote CODEOWNERS exactly matches local and contains 7 usernames: davidmckayv, guidovizoso, tylerslaton, MikeRyanDev, mxmzb, dustywusty, samjulien. Each named account resolves and has repository permission `read` via collaborator permission API. Direct collaborators list contains only GangNiaga with admin/maintain/write/triage/read. The CODEOWNERS comment claims approval/landing power, but current remote branch rules do not substantiate that promise. Remote has 13 workflows; local has 14. Local-only workflow is `.github/workflows/project-contract.yml`; remote workflow names do not include Project contract. Exact SHA CI run 43675051567 at HEAD succeeded, including verify, migrations, image, format/lint/types, tests, build, deployable/image jobs: https://github.com/GangNiaga/GangNiagaBot/actions/runs/43675051567. Exact SHA scheduled Zizmor run 43939874999 failed with 46 findings (6 medium actionable; 39 suppressed; 1 ignored) and exit 13: https://github.com/GangNiaga/GangNiagaBot/actions/runs/43939874999. Representative medium findings: ref-version-mismatch for dtolnay/rust-toolchain pinned hash labelled `master` in desktop-build.yml, desktop-macos-signing.yml, desktop-shell-updates.yml, desktop-signing.yml, desktop.yml, publish-release.yml. Do not claim remote security is green. |
| CI/source references: `.github/workflows/ci.yml` already has `verify` job intended as one required check and `migrations` job using pgvector/pgvector:pg17 + dedicated openbot_test + `bun scripts/migrate.ts`; local `.github/workflows/project-contract.yml` runs only `bun docs/project/check-project.mjs --self-test`. These are evidence for a proposal, not proof the remote branch requires them. |
| REA latest attempt facts (2026-11-21): extraction ID `ev_afd164d8d8c8dee0c938aabf0d061a8e18383b4514aee200364e2046e2c9b580`; `wakaru` remained unavailable; trimmed-tree analyses stopped in the semantic phase without a new bundle. Keep REA-01 blocked. Do not invent outputs, timings, file counts, or artifact paths that are not evidenced. |

## EXECUTED_COMMAND evidence

All focused typecheck and test commands ran from the inherited dirty worktree at `92e0037062505ec6b694c57017bef9f214c65182` on branch `implementation/openbot-consolidation-acp`. No code changes were made to source files, migrations, or configuration. Only documentation evidence files were created/appended.

## NOT_RUN evidence

- Live disposable PostgreSQL/migration rehearsal: NOT_RUN (TEST_DATABASE_URL absent, PGLITE_MODULE_PATH absent, Docker server unavailable).
- Remote CI `verify`, `migrations`, and `Zizmor` jobs: not executed locally; remote findings documented for proposal only.
- `bun run format:check`: FAIL 115 formatting errors (inherited, not fixed).
- `bun run lint`: FAIL 220 errors / 440 warnings / 59 infos (inherited, not fixed).
- Standalone desktop `bun run typecheck`: BLOCKED (missing `bun-types` and `vite/client` type definitions).
- Full end-to-end integration: NOT_RUN (no TEST_DATABASE_URL, no Docker).

## CI gate proposal (concrete and minimal, NOT implemented)

This card proposes gates only; it does not modify CI or branch protection.

1. **Publish/execute Project contract workflow on remote**, with both self-test and a diff-based project-contract scope check using a clean isolated worktree + exact reviewed base SHA/card ID so unrelated dirty changes cannot leak.
2. **Require CI `verify`, Project contract, and Zizmor only after Zizmor findings are remediated**.
3. **Require one verified write-capable CODEOWNER review** with stale approvals dismissed and no bypass, without claiming current accounts have that power.
4. **Retain disposable pgvector/TEST_DATABASE_URL migration rehearsal**, never reuse application DB.
5. **Document scope-checksum and branch-rule exception/waiver process**.

## BLOCKED evidence

- TEST_DATABASE_URL absent; PGLITE_MODULE_PATH absent; Docker server unavailable in the latest check.
- `bun run format:check`: 115 formatting errors (inherited, not fixed).
- `bun run lint`: 220 errors, 440 warnings, 59 infos (inherited, not fixed).
- Standalone desktop `bun run typecheck`: BLOCKED (missing `bun-types` and `vite/client` type definitions).
- Live disposable PostgreSQL/migration rehearsal: NOT_RUN (prerequisites unavailable).
- Remote branch not protected; CODEOWNERS approval power unproven remotely.

## Next exact action

Independent reviewer `ses_e01c7cd2affeNH94owj2r4tEzL` completed a read-only review with SPEC COMPLIANCE PASS / QUALITY APPROVED; all prior Critical/Important findings addressed and no new Critical/Important issue. BASE-02 is `verified` with acceptance evidence linked. Transition to `done` still requires merge or explicit owner acceptance, neither of which has occurred. No commit/push/merge/deploy and no claim of `done` or product/release acceptance.

## Forbidden follow-ups

No commit, push, merge, deploy, or claiming done/verified before independent review + owner acceptance/merge. No resetting, stashing, or cleaning the inherited dirty workspace. No modifying source, config, CI, CODEOWNERS, or databases.