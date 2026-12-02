# Evidence receipt — BASE-01 inherited working tree — 2026-11-20

Status: PASS for read-only inventory and checkpoint proposal; owner review/commit acceptance PENDING.
Evidence type: OBSERVED_SOURCE plus independent read-only proposal review. This is not product verification.

## Identity and scope

- Repo/worktree: `D:/ChatGPT/GangNiaga/GangNiagaBot` (the only registered worktree for this repository).
- Branch/base SHA: `implementation/openbot-consolidation-acp` at `92e0037062505ec6b694c57017bef9f214c65182`.
- Snapshot: 93 modified tracked files and 223 untracked files (316 expanded file entries), 0 staged files, 0 unmerged files. Default short status groups the untracked files into 116 directory/file entries.
- Tracked diff: 5,585 insertions and 778 deletions across 93 files. Untracked content is not included in that line count.
- No product source, dependency, database, process, staging, commit, reset, stash, clean, push or deployment action was performed.
- Ten processes with Kilo/Codex names were observed. Process existence does not establish authorship or which files are being edited; no process was stopped. Author attribution for uncommitted files remains unresolved. Historical handoffs provide domain leads only.

## Commands and observed results

All commands ran from `D:/ChatGPT/GangNiaga/GangNiagaBot` unless stated otherwise.

| Command | Result |
|---|---|
| `git status --short`; `git branch --show-current`; `git rev-parse HEAD`; `git log -5 --oneline` | Branch/SHA above; inherited dirty tree captured. |
| `git status --porcelain=v1 -uall` | 93 modified + 223 untracked expanded entries. Cross-checked against `git ls-files --others --exclude-standard`; both report 223 untracked files. |
| `git diff --stat`; `git diff --numstat` | 93 tracked files; +5,585/−778. |
| `git diff --cached --name-only`; `git diff --name-only --diff-filter=U`; `git worktree list --porcelain` | 0 staged, 0 unmerged, one worktree. |
| `git diff --check` | FAIL: `examples/fintech/brand.yaml:5: new blank line at EOF`. Git also warns that `desktop/src/styles.css` CRLF will be replaced by LF when next touched. Left unchanged for later scoped hygiene review. |
| `node docs/project/check-project.mjs` | PASS: 109 feature records, 154 cards; structural only. |
| `node docs/project/check-project.mjs --board` | Before this card update: only BASE-01 and REA-01 READY. |
| `Get-Process` filtered to Kilo/Codex names | 10 matching processes; no file-ownership inference made. |

Historical evidence read: `docs/HANDOFF-CODEX-SIDE-PANE-2026-11-18.md`, `docs/HANDOFF-OPENBOT-IMPLEMENTATION-2026-11-18.md`, and `docs/GANGNIAGA-REVIEW-2026-11-18.md`. Their tests and ownership statements are dated leads, not fresh proof.

## Proposed owner-reviewed checkpoint sequence

These are semantic ownership groups, not claims about who authored the edits. Exact files must be re-enumerated immediately before any separately authorized staging operation. Do not mass-stage path families blindly.

1. **Governance/control plane, one lock-coherent checkpoint:** `README.md`, `docs/README.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.github/workflows/project-contract.yml`, and `docs/project/**`. Protected documents, guard, lock, registry, ADRs and workflow require human/owner review together. Run the project guard and self-test; remote CI/branch protection remains unproved.
2. **Historical handoff/review documents:** `docs/GANGNIAGA-REVIEW-2026-11-18.md`, both `docs/HANDOFF-*.md`, and `docs/feature-ownership.md`. Move `docs/search-sources.md` to the search slice below.
3. **Brand/package/examples:** root `package.json` (verified name-only diff), `app/PRODUCT.md`, `app/index.html`, `app/src/assets/brand/**`, `app/src/brand.css`, `app/src/components/edition/{openbot-logo.tsx,gangniaga-brand.tsx}`, `app/src/styles.css`, `examples/{fintech,personal}/brand.yaml`, `examples/gangniaga/**`, and `app/tests/gangniaga-brand.test.tsx`. Resolve the recorded whitespace finding only in a separately reviewed hygiene change.
4. **Database schema/migration preservation checkpoint, before domain code:** `server/src/db/schema/{index,automation,browser-procedures,customers,document-extraction,library,model-policy,search}.ts`, `server/drizzle.config.ts`, `server/drizzle/0092_openbot_consolidation.sql`, and `server/drizzle/meta/{_journal.json,0092_snapshot.json}`. Migration 0092 is cross-domain and must be reviewed against all consumers. Journal presence does not prove application; no live migration is authorized here.
5. **Identity/access/organizations:** `server/src/access/**`, `server/src/auth/organization.ts`, `server/src/organizations/**`, `server/src/agents/profile-store.ts`, `shared/organization-templates*`, `server/tests/support/organization-database.ts`, organization/access/recorder integration tests, `app/src/lib/{use-access-context.ts,organizations/**,people/mutations.ts}`, `app/src/routes/_authed/admin/{organization,people}.tsx`, and related app/server tests.
6. **Automation/worker/evaluation:** `server/src/automation/**`, `shared/workflows.ts`, `app/src/{components,lib}/automation/**`, `app/src/routes/_authed/_app/automation.tsx`, workflow app/server tests, changed `worker/src/index.ts` + `worker/tests/status.test.ts`, `server/src/evaluation/**`, `server/tests/evaluation.test.ts`, and `tests/evaluation/cases.json`.
7. **Search/Library/document procedures:** `server/src/{search,library}/**`, `server/src/recorder/procedure.ts`, `shared/resource-ref*`, `app/src/{components,lib}/{search,library}/**`, `app/src/library/**`, Library/Search routes and tests, `docs/search-sources.md`, and related search/library/document/browser-procedure server tests.
8. **Customers/vault:** `server/src/customers/**`, `server/src/passwords/{service,import,totp}.ts`, `app/src/{components,lib}/customers/**`, Customers route/tests, and customers/password server tests. Keep all built-in plugins in group 10 rather than splitting their catalogue/default tests.
9. **Model/ACP/computer runtime:** `server/src/agents/acp/**`, `server/src/routing/{model,routes,budget,model-policy,resilient-router}.ts`, `server/src/computer/{desktop-uia,headless-tools}.ts`, `app/src/components/bot-profile/runtime-settings.tsx`, `app/src/routes/_authed/_app/bots.$agentId.setup.tsx`, and related runtime/model/ACP/UI tests.
10. **Plugins/connections/credentials:** all changed `server/src/plugins/*` including built-in commerce/finance, `server/src/credentials.ts`, `server/src/tenant-package.ts`, their server tests, changed `app/src/components/manage/*`, `app/src/lib/{connections,credentials,plugins}/*`, and credential/composio/plugin/tenant-package tests.
11. **Remaining runtime fixes as separately reviewable sub-slices:** voice/dictation, telemetry, learning/memory, sandboxed components, approvals/audit/channels, `server/src/{index,config}.ts`, `app/src/components/channels/composer/composer.tsx`, and their paired tests. Keep `shared/tool-name.ts`, `shared/tool-name-words.ts`, and `shared/audit-words.ts` together because of their import chain. This group should be split by domain at staging review if independent tests permit; do not use it as an unreviewed miscellaneous commit.
12. **Frontend shell/dashboard/Studio:** remaining assigned shell components (`admin-sidebar`, `app-sidebar`, `settings-sidebar`, `routines-list`, admin feature-readiness, dashboard, Studio), `app/src/lib/{navigation.ts,admin/**}`, non-domain routes (`index`, `admin/index`, `admin/playground`, `channel/$channelId`), and their app tests. Exclude `app/src/routeTree.gen.ts` until final wiring.
13. **Desktop:** all current `desktop/src/**` and `desktop/src-tauri/src/main.rs` changes with paired tests. CRLF normalization must not be swept in accidentally. Desktop typecheck/build evidence remains separate.
14. **Final composition wiring:** `server/src/app.ts` and `app/src/routeTree.gen.ts` only after groups 4–13. `app.ts` imports/mounts multiple domains; `routeTree.gen.ts` imports routes across groups. Splitting either into an early group creates broken or misleading checkpoints.
15. **Leave `landing/**` uncommitted and untouched:** it is outside the current BASE/parity scope and includes `.backup/**` plus generated assets. It needs a separate owner-scoped card and verification; exclusion is not deletion or rejection.

## Verification plan after owner selects the checkpoints

- Re-run status/diff immediately before each explicitly authorized checkpoint; stage only the reviewed exact files, never a whole dirty tree.
- Check each checkpoint with its paired focused tests and relevant `bun run --filter app|server|worker typecheck`, then `bun run typecheck:tests` for affected test contracts.
- From `server/`, run the offline Drizzle consistency check with a synthetic non-application `DATABASE_URL`; do not equate it with migration application.
- Re-run the full affected aggregate after final `app.ts`/`routeTree.gen.ts` wiring. Earlier domain commits may support direct route/unit tests but cannot prove mounted end-to-end behavior before final wiring.
- Use disposable `TEST_DATABASE_URL` for integration/migration tests only after FIX-07 prerequisites; no fallback to application `DATABASE_URL`.
- Independent review and owner acceptance are required before BASE-01 can become verified/done. No commit, push, merge or deployment is implied by this proposal.

## Review and limitations

Independent read-only reviewer `ses_e06e78e51ffexPQ1Fd08xk0jR9` returned REQUEST_CHANGES on the initial grouping. Its valid findings are incorporated: schema precedes domains; `app.ts` and `routeTree.gen.ts` move to final wiring; shared tool-name imports stay together; all plugins stay together; shared organization test fixture and previously omitted runtime paths are assigned. A separate exploratory response containing unchanged paths was rejected and is not evidence. The reviewer's 222-file subtotal was arithmetically wrong; direct Git enumeration and path-family totals both confirm 223.

What this proves: current branch/base, expanded change inventory, lack of staged/conflicted state, structural guard result, and a reviewed non-destructive checkpoint proposal.

What this does not prove: individual authorship, stable quiescence of active external sessions, product behavior, test/typecheck/build success, migration application, remote CI, or release readiness.

## Owner disposition

On 2026-11-21 the owner instructed the session to proceed after being shown this proposal. This is recorded as owner acceptance of the BASE-01 inventory and checkpoint sequence and authorization to continue with BASE-02. It does **not** authorize committing, pushing, merging, deploying, or accepting any product feature. Actual checkpoint commits still require a separate explicit request and staged-diff review.
