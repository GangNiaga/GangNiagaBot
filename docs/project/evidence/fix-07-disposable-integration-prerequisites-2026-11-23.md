# FIX-07 Evidence: Disposable Integration Prerequisites — 2026-11-23

**Card:** FIX-07 (P0, `backlog` → `ready`/`in_progress`, dependsOn: BASE-01 ✓)
**Canonical source:** `D:/ChatGPT/GangNiaga/GangNiagaBot` (HEAD `92e0037062505ec6b694c57017bef9f214c65182`, branch `implementation/openbot-consolidation-acp`)
**Fixture:** Isolated WSL distro `podman-openbot` — locally owned, no production or real billing access
**Observer:** kilo-main coordinator (recorded from controller-observed run)

---

## Fixture Provenance

| Property | Value |
|----------|-------|
| Runtime | Windows Bun 1.4.2 |
| Container engine | Podman via WSL distro `podman-openbot` |
| Image | `pgvector/pgvector:pg17` (image ID `8bce63b3aa8181e9c040468016e7df9c82fb9400c40df9e731752bed2965d8ef`) |
| Container name | `gn-fix07-pg-01a20877` |
| Label | `GN-FIX-07-01a20877` |
| Endpoint | Loopback `127.0.0.1:55439` |
| Database | `gn_fix07_test` (dedicated, disposable) |
| Health checks | `pg_isready` ✓, Windows TCP connect ✓ |
| Application DB | **Not used** — dedicated fixture only |
| Credentials | Private fixture; never read or logged |

---

## Migration Chain Rehearsal (Canonical `GangNiagaBot/server`)

```powershell
bun --no-env-file scripts/migrate.ts
```
- Run 1: Exit 0 — migrations-applied status ok
- Run 2: Exit 0 — migrations-applied status ok (idempotent)
- `DATABASE_URL` set process-local to dedicated fixture only; application `DATABASE_URL` not used

---

## Integration Test — `migration-reach.integration.test.ts` (Canonical Root)

```powershell
bun --no-env-file test server/tests/migration-reach.integration.test.ts
```
- `TEST_DATABASE_URL` set process-local to dedicated fixture only; application `DATABASE_URL` rejected by harness
- **Default run (5000ms teardown timeout):** 6 named cases PASS, 1 teardown FAIL (timeout), 23 assertions, exit 1, 11 scratch DBs left in disposable instance
- **Diagnostics retry (`--timeout 30000`):** 6/6 PASS, 23 assertions, exit 0, 20.47s
- **Default failure preserved** — no test code or defaults changed

---

## Backup & Restore Verification

```bash
# Custom pg_dump from gn_fix07_test
# pg_restore --no-owner --exit-on-error into gn_fix07_restore_test
```
- Journal rows copied: 93 (source vs restore) — **match**
- Schema-only normalized SHA-256: `3819917a514a476021df3b3c872aa433562b03f06445083a27a8df4b0395c751` — **match**

---

## Vector Extension Check

- Initial ad hoc expectation check: exit 1 (migration `0010` intentionally drops vector)
- Final schemas/extensions compared: **match** — comparison exit 0
- Vector is not a prerequisite for FIX-07 acceptance

---

## Out of Scope (Separate Cards)

- Native desktop/mobile build prerequisites → **REL-01**
- Application test suite beyond `migration-reach.integration.test.ts` → not required for FIX-07

---

## Independent Review

- **Pending:** Session `ses_df777b352ffesRvLFCfUGjc3N4` (read-only FIX-07 verdict)
- This evidence records controller-observed execution; reviewer verdict will be recorded in handoff/kanban when available

---

## Acceptance Mapping

| Acceptance Criterion (kanban.json) | Status | Evidence |
|-----------------------------------|--------|----------|
| Verify disposable real PostgreSQL prerequisite | ✓ | Podman fixture `gn-fix07-pg-01a20877`, health checks pass |
| Dedicated `TEST_DATABASE_URL`, reject application `DATABASE_URL` | ✓ | Process-local only; harness rejects `DATABASE_URL` |
| Rehearse migration chain/recovery | ✓ | `scripts/migrate.ts` ×2 (exit 0), pg_dump/pg_restore (93 rows, schema SHA-256 match) |
| Record targeted integration results | ✓ | 6/6 named cases PASS (with `--timeout 30000`); default teardown timeout documented |
| No production or real billing | ✓ | Isolated WSL distro, local container, loopback only |
| Desktop/mobile missing deps recorded separately | ✓ | Noted as REL-01 scope |

---

**Evidence recorded by:** kilo-main coordinator (from controller observation)
**Date:** 2026-11-23
**No confidential content** — fixture details are local disposable instance identifiers only