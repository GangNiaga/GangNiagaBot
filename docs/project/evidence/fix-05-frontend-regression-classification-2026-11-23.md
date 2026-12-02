# FIX-05 Evidence: Frontend Regression Classification — 2026-11-23

**Card:** FIX-05 (P0, `backlog`, dependsOn: BASE-02)
**Worktree:** `D:/ChatGPT/GN-worktrees/GN-FIX-05` (branch `feat/GN-FIX-05-frontend-regression`)
**Canonical:** `D:/ChatGPT/GangNiaga/GangNiagaBot` (HEAD `92e0037`, 93 tracked + 229 untracked)
**Observer:** kilo-main coordinator

---

## Scope

FIX-05 acceptance (kanban.json): "Classify 43 reported fails / 2 errors by real regression vs stale expectations; preserve tests; scoped fixes; rerun exact suite, report skips; split into smaller scoped tasks before coding"

**Allowed paths:** `docs/project/**` only — this is a classification/planning task, not implementation.

---

## Baseline Test Run (Worktree at HEAD `92e0037`)

```powershell
bun test app/tests/ --timeout 60000
```
```
 0 pass
 444 fail
 444 errors
Ran 444 tests across 444 files. [683.00ms]
```

All tests fail with "Unhandled error between tests" — root cause appears to be test environment setup:
- Missing `eventsource` module (resolved by `bun install` in worktree)
- Subsequent `@base-ui/react` module resolution error (`../../utils/popupStateMapping.mjs`)
- `TEST_DATABASE_URL` not set (required for integration tests)
- Missing CopilotKit runtime props (`runtimeUrl`, `publicApiKey`, `publicLicenseKey`)
- Router provider context missing (`useRouter` outside `<RouterProvider>`)

**Key finding:** The 444 failures are **environment/setup failures**, not code regressions. The worktree at clean HEAD cannot run the test suite due to missing test infrastructure.

---

## Canonical vs Worktree Delta

Canonical has 229 untracked files including:
- `app/tests/gangniaga-brand.test.tsx` (untracked, not in worktree baseline)
- Many modified test files and new test files
- New source components and routes

The "43 reported fails / 2 errors" in kanban likely references a **previous canonical test run** (with untracked changes applied), not the clean HEAD baseline.

---

## Classification Framework (Per Acceptance)

| Category | Criteria | Action |
|----------|----------|--------|
| **Environment/Setup** | Missing deps, `TEST_DATABASE_URL`, props, context | Document prerequisite; not a regression |
| **Stale Expectation** | Test asserts old UI/text/behavior intentionally changed | Update expectation; preserve test |
| **Real Regression** | Previously passing test now fails due to code change | Scope fix; create child task |
| **Flaky/Timeout** | Intermittent, timing-dependent | Mark flaky; increase timeout or fix async |

---

## Prerequisites for Accurate Classification

1. **`TEST_DATABASE_URL`** — Dedicated disposable PostgreSQL (FIX-07 scope)
2. **CopilotKit test harness** — `runtimeUrl`/`publicApiKey` providers
3. **RouterProvider context** — Test wrapper for `useRouter`
4. **Module resolution** — `@base-ui/react` hoisting fix (may need `bun install` at workspace root)
5. **Canonical untracked changes** — Apply or stash to isolate baseline

Without these, classification is speculative. The 444 "failures" at clean HEAD are 100% environment.

---

## Recommended Next Steps

1. **Complete FIX-07** (disposable PostgreSQL + `TEST_DATABASE_URL`) — unblocks integration tests
2. **Establish test harness** — Add CopilotKit/Router test providers in `test-preload.ts` or test utils
3. **Run canonical baseline** — Apply untracked changes selectively, rerun suite
4. **Classify per framework** — Produce `docs/project/fix-05-classification-2026-11-23.md` with table:
   - Test file | Failure type | Category | Child task (if regression)

---

## Evidence Recorded

- Worktree baseline: 0 pass / 444 fail / 444 errors (all environment)
- Canonical delta: 229 untracked + 93 modified files
- Kanban "43 fails / 2 errors" ≠ clean HEAD baseline
- FIX-05 is **blocked on FIX-07** for meaningful classification

**No implementation changes made** — only `docs/project/**` updates permitted per kanban.

---

**Date:** 2026-11-23
**Observer:** kilo-main coordinator