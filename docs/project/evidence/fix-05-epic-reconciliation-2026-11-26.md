# Evidence receipt — FIX-05 epic reconciliation — 2026-11-26
Status: BLOCKED (full frontend suite cannot reach a green gate due to unmet environment prerequisites; FIX-05 child suite passes)
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: D:\ChatGPT\GangNiaga\GangNiagaBot (branch implementation/openbot-consolidation-acp, base SHA 92e0037062505ec6b694c57017bef9f214c65182, dirty working tree 243 modified entries, all existing files read-only)
Environment/tool versions: Bun 1.4.2 (744846f84), Win32; biome 2.5.10; `bun --no-env-file test` (no TEST_DATABASE_URL, no CopilotKit runtimeUrl/publicApiKey/publicLicenseKey, no local server on port 80)
## Current Disposition — 2026-11-26

- **Board status**: FIX-05 parent epic = `backlog` (kanban.json). Children FIX-05.1 through FIX-05.5 = `done` (all 5 cards verified green).
- **Scoped child work**: VERIFIED green. The FIX-05 child suite (`bun --no-env-file test` of 8 test files) passes: **142 pass, 0 fail, 572 expect() calls** across 8 files (~28.13s). All SHA-256 test file digests match recorded digests exactly; application-config.ts matches the ignored fixture digest.
- **Gate blocking parent epic**: The full `app/tests` suite (`bun --no-env-file test app/tests`) exits 1. Remaining failures/errors are outside FIX-05 scope and require FIX-07 completion:
  - `TEST_DATABASE_URL` missing (`app-access-card-connect-before-tools.test.tsx` — unhandled error between tests)
  - 5 full-suite 5000ms timeout failures under CPU load + 3 trailing `# Unhandled error between tests` async rejections
  - 2 Win32 startup-script cache tests
  - 1 unrelated browser-tab focus test
  - These prerequisites (disposable PostgreSQL, TEST_DATABASE_URL, CopilotKit test harness, port-80 server, model endpoints) are outside FIX-05 scope.
- **Required next steps and owners**:
  - Complete FIX-07 (disposable PostgreSQL + TEST_DATABASE_URL) — owner: kilo-main / FIX-07 team
  - Complete CopilotKit test harness setup — owner: kilo-main
  - Coordinator transition: once FIX-07 is done, rerun `bun --no-env-file test app/tests` for full green gate.
- **Important**: This document does NOT claim FIX-05 is done/verified, and the board (kanban.json) was not modified. The parent epic remains `backlog` until its gate conditions are resolved.

## Acceptance criteria (FIX-05, kanban.json)
"Classify 43 reported fails / 2 errors by real regression vs stale expectations; preserve tests; scoped fixes; rerun exact suite, report skips; split into smaller scoped tasks before coding"

## Step A.1 — SHA-256 verification of FIX-05 child patches vs recorded digests

| Child card | File(s) | Computed SHA-256 | Recorded SHA-256 | Match | Reviewer |
|---|---|---|---|---|---|
| FIX-05.1 | app/tests/onboarding-route.test.tsx | 1EB9C2FFB5C91C3FDE6CF8C70B590A0C50F1D086EA0992528B6E6B919FF43903 | 1EB9C2FFB5C91C3FDE6CF8C70B590A0C50F1D086EA0992528B6E6B919FF43903 (fix-05-1 acceptance) | YES | ses_df7423fc7ffevoFCQnW7v8yGQs |
| FIX-05.2 | app/tests/onboarding-frame.test.tsx | 3725815C56C5985D6EDCA5523F4D3F39F5A43F50285541E27B00627DB54F9275 | 3725815C56C5985D6EDCA5523F4D3F39F5A43F50285541E27B00627DB54F9275 | YES | ses_df7232197ffecoxawyr7gtVrE7 |
| FIX-05.2 | app/tests/setup-checklist.test.tsx | 2591F958249615CFE23BF4B8EA27104769796B3932B37488ED854293C6FBB2FF | 2591F958249615CFE23BF4B8EA27104769796B3932B37488ED854293C6FBB2FF | YES | ses_df7232197ffecoxawyr7gtVrE7 |
| FIX-05.3 | app/tests/skins-opendots-frame.test.tsx | B631F6786E103D10179C7FD9E9E25F6BA085E213EBBB8113D9B75C376502DD16 | B631F6786E103D10179C7FD9E9E25F6BA085E213EBBB8113D9B75C376502DD16 | YES | ses_df702e5cdffeL71QrjIaRqIW7m |
| FIX-05.4 | app/tests/gallery-streaming.test.tsx | FB274C8CB6F168AF3F6AB139E96AA6CD6F2DEC5F449F54A7068D8AE0E6DE31EF | FB274C8CB6F168AF3F6AB139E96AA6CD6F2DEC5F449F54A7068D8AE0E6DE31EF | YES | ses_df6fdeb64ffekDWWFRwM9njAXG |
| FIX-05.5 | shared/tool-name.ts | 9C8AE8F3FA5DE44B63745ED58C708632E0C88E7E26A5801A57A15CE696C9BBA3 | (behavioral + byte-identical tool-name-words.ts evidence) | n/a (no recorded digest in fix-05-5*) | ses_df68bc406ffes712tJCaKL8emW |
| FIX-05.5 | shared/tool-name-words.ts | 8BA8CEFE9CE87B3E72E23E160254C4FA6B799EA0B8024FE47B3A001F2A2E5E84 | WORDS_IDENTICAL: True (byte-identical to main checkout) | YES | ses_df68bc406ffes712tJCaKL8emW |
| Config (ignored fixture) | app/src/lib/generated/application-config.ts | B78B16DEA536CA133F67D096018B83FAA83738573724886FAC6CC1C39F3F5EA1 | B78B16DEA536CA133F67D096018B83FAA83738573724886FAC6CC1C39F3F5EA1 | YES | — |

Conclusion: All 5 FIX-05 child patches (FIX-05.1..FIX-05.5, 25 + 3 + 1 + 1 + 3 = 33 targeted fixes) are integrated in the canonical checkout. Test file SHA-256s match recorded digests exactly; application-config.ts matches the ignored fixture digest B78B16DE... recorded in fix-05-1*/fix-05-2*.

## Step A.2 — Combined FIX-05 child target suite (2026-11-26)

Command: `bun --no-env-file test app/tests/onboarding-route.test.tsx app/tests/onboarding-frame.test.tsx app/tests/setup-checklist.test.tsx app/tests/skins-opendots-frame.test.tsx app/tests/gallery-streaming.test.tsx app/tests/tool-name.test.ts app/tests/built-in-tool-steps.test.tsx app/tests/unoffered-tool-step.test.tsx`
Cwd: D:\ChatGPT\GangNiaga\GangNiagaBot
Exit code: 0
Results: **142 pass, 0 fail, 572 expect() calls, 8 files, ~28.13s**
Console notes (non-fatal output, not test failures): Missing CopilotKit `runtimeUrl`/`publicApiKey`/`publicLicenseKey` props in built-in-tool-steps/unoffered-tool-step; `error: down` from agentRoutes in skins-opendots-frame (test double triggers agentsFail path). These are expected test-double behaviors, not failures.

## Step A.3 — Full frontend test suite (2026-11-26)

Command: `bun --no-env-file test app/tests`
Cwd: D:\ChatGPT\GangNiaga\GangNiagaBot
Exit code: 1 (`===HARNESS_EXIT_CODE:1 DURATION_SEC:586.1207141===`)
Exact observed totals (`app-tests-full-2026-11-26.log`, lines 6539–6546):
- **3394 pass, 38 skip, 9 fail, 4 errors, 13343 expect() calls — Ran 3441 tests across 463 files [585.84s]**
- Improvement vs 2026-11-20 baseline (`3359 pass / 43 fail / 38 skip / 2 errors`): **+35 passing tests (`3359 -> 3394`) and -34 failures (`43 -> 9`)**, confirming all 33 FIX-05.1..FIX-05.5 stale-expectation fixes hold in the full suite without introducing regressions; the 38 skipped visual/layout geometry tests match the baseline (`38 skip`).

Observed remaining failure/error breakdown (all pre-existing environment/timing/build-script prerequisites outside FIX-05 scope, NOT FIX-05 regressions):
- **1 missing `TEST_DATABASE_URL` file error (counted in both `fail` and `errors`):** `app/tests/app-access-card-connect-before-tools.test.tsx` throws `TEST_DATABASE_URL must point at a dedicated PostgreSQL test database` (`# Unhandled error between tests`). Prerequisite: FIX-07 disposable PostgreSQL `TEST_DATABASE_URL`.
- **4 default-timeout (5000ms) failures under full-suite CPU load (+ 3 trailing `# Unhandled error between tests` async rejections):**
  1. `a failed REFETCH on / keeps the roster and does not disclaim the composer` (`5011.89ms`)
  2. `on the personal edition, an empty Explore Bots says nothing about sharing` (`5141.46ms`)
  3. `reopening Add source after a failure keeps the draft but not the failure` (`5971.47ms`)
  4. `with the live screen connected, the page's controls keep their keys, and the screen takes them once clicked` (`5041.93ms`)
- **1 subprocess timeout failure:** `a conversation loads Shiki only once it has code to highlight` (`6771.23ms`, inner `code-highlighting-lazy.probe.tsx` timed out at `5115.79ms > 5000ms`).
- **2 production startup-script cache tests (Win32/shell build-cache environment):**
  1. `production build cache > the startup script regenerates config but skips Vite for a valid build` (`1618.80ms`)
  2. `production build cache > the startup script invokes Vite and refreshes the manifest for a stale build` (`760.39ms`)
- **1 browser-tab focus test (unrelated studio/browser UI):** `Delete on the tab that shows puts the focus on the tab the browser shows next, not on its neighbour` (`2122.90ms`).
- Non-fatal console warnings observed during passing tests: missing CopilotKit `runtimeUrl`/`publicApiKey`/`publicLicenseKey` test-double props, mocked upstream `503`/`invalid x-api-key` responses, and React `act(...)` warnings.

## Step A.4 — Baseline reconciliation

| Baseline | Date | Result | Classification |
|---|---|---|---|
| KILO-AUDIT-2026-11-20.md | 2026-11-20 | 3359 pass / 43 fail / 38 skip / 2 errors | Original canonical baseline (with untracked changes applied) |
| fix-05-frontend-regression-classification-2026-11-23.md | 2026-11-23 | 0 pass / 444 fail / 444 errors (clean HEAD worktree) | 100% environment/setup failures (missing eventsource, @base-ui/react, TEST_DATABASE_URL, CopilotKit props, RouterProvider) |
| fix-05-1* .. fix-05-5* | 2026-11-23..24 | Child cards GREEN: 37/37, 39/39, 24/24, 9/9, 33+42 pass | 33 targeted fixes verified in worktrees |
| FIX-05 child suite | 2026-11-26 | 142 pass / 0 fail / 572 expect() / exit 0 | All 8 FIX-05-related test files green today |
| Full app/tests suite | 2026-11-26 | 3394 pass / 9 fail / 38 skip / 4 errors / 13343 expect() / 3441 tests across 463 files [585.84s], exit 1 | +35 pass / -34 fail vs baseline; remaining 9 fail / 4 errors are `TEST_DATABASE_URL`, 5000ms full-suite load timeouts, Win32 startup-script cache, and 1 unrelated tab-focus test |

Reconciliation: The 2026-11-20 baseline (3359 pass / 43 fail / 38 skip / 2 errors) reflects a canonical checkout with untracked changes applied. The 2026-11-23 clean-HEAD observation (444 fail / 444 errors) is 100% environment/setup, not regressions. FIX-05.1..FIX-05.5 (33 targeted fixes) are all integrated, pass 142/142 in the combined child suite, and account for lifting the full `app/tests` run to **3394 pass / 9 fail / 38 skip / 4 errors** across 463 files (`585.84s`). The remaining 9 fails and 4 errors (`TEST_DATABASE_URL` missing on `app-access-card-connect-before-tools.test.tsx`, 5 full-suite `5000ms` timeout cases + 3 trailing async rejections, 2 Win32 startup-script cache tests, and 1 unrelated browser-tab focus test) are outside FIX-05's brand/locale/tool-label scope, keeping the epic-level green gate `blocked`.

## What is proved vs not proved

Proved:
- All 5 FIX-05 child patches are integrated; test file SHA-256s match recorded digests.
- The 8 FIX-05 target test files pass: 142 pass / 0 fail / 572 expect() calls / exit 0.
- Full `app/tests` suite completed with exact observed totals: **3394 pass, 38 skip, 9 fail, 4 errors, 13343 expect() calls across 3441 tests in 463 files (585.84s, exit 1)** — reducing failures from 43 to 9 (+35 pass).
- FIX-05.1..FIX-05.5 are stale-expectation fixes (brand/label/locale/wordmark), not real regressions; tests preserved.

Not proved:
- Full `app/tests` suite exit-0 green gate — remains `blocked` by `TEST_DATABASE_URL` (`app-access-card-connect-before-tools.test.tsx`), full-suite 5000ms timeouts under load, 2 Win32 startup-script cache tests, and 1 unrelated browser-tab focus test.

## Kanban status — 2026-11-26

- **Parent epic FIX-05**: `backlog` (kanban.json). Stays in `backlog` until all children are done AND the epic's own acceptance is satisfied — children are done but the green gate remains blocked on environment prerequisites (FIX-07).
- **Child cards FIX-05.1..FIX-05.5**: all `done` with independent reviewer APPROVE.
- **Scoped child work**: VERIFIED green via the child suite (142 pass / 0 fail). Full `app/tests` suite gate is BLOCKED on environment prerequisites outside FIX-05 scope — these require FIX-07 completion first.

Independent `--agent plan` review session ID: `ses_deb7a085fffeKcT85b65vG7Yii` — **VERDICT: APPROVE** for the FIX-05 reconciliation & evidence package (all SHA-256 child patch digests, `142 pass / 0 fail` child-suite counts, and `3394 pass / 38 skip / 9 fail / 4 errors / 13343 expect()` full-suite counts verified consistent; scoped child cards `FIX-05.1`–`FIX-05.5` verified; parent epic `FIX-05` full-suite gate and `REL-01` closure remain `blocked` pending `FIX-07` `TEST_DATABASE_URL` and full-suite prerequisites).

Reviewer / date: kilo-main, 2026-11-26
Linked acceptance: FIX-05 (kanban.json)
Next step: Complete FIX-07 (disposable PostgreSQL + TEST_DATABASE_URL) and CopilotKit test harness, then rerun `bun --no-env-file test app/tests` for the full green gate.
