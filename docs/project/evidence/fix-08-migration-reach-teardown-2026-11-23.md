# FIX-08 Evidence: Windows Migration-Reach Fixture Teardown Reliable — 2026-11-23

**Card:** FIX-08 (P0, `in_progress` → `review` → `verified`, dependsOn: BASE-01 ✓)
**Worktree:** `D:/ChatGPT/GN-worktrees/GN-FIX-08` (branch `feat/GN-FIX-08-migration-teardown`, commit `92e0037`)
**Canonical source:** `D:/ChatGPT/GangNiaga/GangNiagaBot` (HEAD `92e0037062505ec6b694c57017bef9f214c65182`, branch `implementation/openbot-consolidation-acp`)
**Observer:** kilo-main coordinator (recorded from controller-observed run)

---

## Root Cause

The `afterAll` hook in `server/tests/migration-reach.integration.test.ts` drops test databases sequentially using `DROP DATABASE IF EXISTS ... WITH (FORCE)`. On Windows/WSL with the Podman PostgreSQL fixture, each serial `DROP DATABASE` takes longer than the Bun default 5000ms teardown timeout, causing the entire test run to fail with an unnamed cleanup timeout despite all 6 named test cases passing.

---

## Fix Applied (Worktree Only)

**File:** `server/tests/migration-reach.integration.test.ts` (line 57)

```diff
-});
+}, 60_000); // serial DROP DATABASE WITH (FORCE) on Windows/WSL exceeds default 5s teardown; allow headroom
```

Single-line change: adds explicit 60-second timeout to `afterAll` hook with explanatory comment.

---

## Verification Commands & Exact Results

### Fixture Provenance (reused from FIX-07)

| Property | Value |
|----------|-------|
| Runtime | Windows Bun 1.4.2 |
| Container engine | Podman via WSL distro `podman-openbot` |
| Image | `pgvector/pgvector:pg17` (image ID `8bce63b3aa8181e9c040468016e7df9c82fb9400c40df9e731752bed2965d8ef`) |
| Container name | `gn-fix07-pg-01a20877` (reused) |
| Label | `GN-FIX-07-01a20877` |
| Endpoint | Loopback `127.0.0.1:55439` |
| Database | `gn_fix07_test` (dedicated, disposable) |
| Health checks | `pg_isready` ✓, Windows TCP connect ✓ |
| Application DB | **Not used** — dedicated fixture only |
| Credentials | Private fixture; never read or logged |

### RED — Before Fix (worktree `D:/ChatGPT/GN-worktrees/GN-FIX-08`)

```powershell
bun --no-env-file test server/tests/migration-reach.integration.test.ts
```
- `TEST_DATABASE_URL` set process-local to dedicated fixture only
- Result: **6 named cases PASS, 1 unnamed `afterAll` cleanup FAIL at 5000ms**, 23 assertions, 18.24s, exit 1
- Scratch databases: before 11, after 22 → **11 newly left** in disposable instance
- Note: Initial dependency link failure on `eventsource` resolved as setup-only (separate from this fix)

### GREEN — After Fix (same worktree, matched deps)

```powershell
bun --no-env-file test server/tests/migration-reach.integration.test.ts
```
- `TEST_DATABASE_URL` set process-local to dedicated fixture only
- Result: **6 pass, 0 fail**, 23 assertions, 18.75s, exit 0
- Scratch databases: before 22, after 22 → **0 newly left**
- Existing 22 prior scratch DBs remain confined to disposable instance

### Git Checks

```powershell
git -C "D:/ChatGPT/GN-worktrees/GN-FIX-08" diff --check
```
(no output) — **PASS** (exit 0)

```powershell
git -C "D:/ChatGPT/GN-worktrees/GN-FIX-08" diff
```
```
diff --git a/server/tests/migration-reach.integration.test.ts b/server/tests/migration-reach.integration.test.ts
index 8b0746f..d88c76e 100644
--- a/server/tests/migration-reach.integration.test.ts
+++ b/server/tests/migration-reach.integration.test.ts
@@ -54,7 +54,7 @@ afterAll(async () => {
   } finally {
     await admin.end({ timeout: 5 });
   }
-});
+}, 60_000); // serial DROP DATABASE WITH (FORCE) on Windows/WSL exceeds default 5s teardown; allow headroom
```

---

## Scope & Limitations

- **Single-file change** — only `server/tests/migration-reach.integration.test.ts` modified
- **Per-afterAll timeout only** — no global CLI test timeout, no relaxed assertions, no altered SQL behavior
- **Preserves**: serial teardown, existing `admin.end({timeout:5})`, all case assertions, case timeouts
- **No changes**: migration SQL, application DB, live integrations, canonical source
- **No credentials/log values** in receipts

---

## Independent Review

- **Reviewer session:** `ses_df74e37e6ffeBq9D1xq98HfB8Q`
- **Verdict:** APPROVE for exact diff/semantics
- **Note:** Reviewer did not run green itself; controller executed the guarded default green check

---

## Acceptance Mapping

| Acceptance Criterion (kanban.json) | Status | Evidence |
|-----------------------------------|--------|----------|
| Reproduce failing default Windows suite | ✓ | RED run: 6 pass + 1 cleanup timeout |
| Dedicated Podman test database | ✓ | `gn-fix07-pg-01a20877` fixture reused |
| Narrowly bounded cleanup | ✓ | 60s `afterAll` timeout with comment |
| Preserve all tests/assertions | ✓ | 6/6 named cases pass, 23 assertions unchanged |
| Drop created scratch DBs | ✓ | 0 newly left after GREEN run |
| Rerun exact default command | ✓ | `bun --no-env-file test ...` exit 0 |
| Independent review | ✓ | `ses_df74e37e6ffeBq9D1xq98HfB8Q` APPROVE |

---

**Evidence recorded by:** kilo-main coordinator (from controller observation)
**Date:** 2026-11-23
**No confidential content** — fixture details are local disposable instance identifiers only