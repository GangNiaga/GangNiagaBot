# GANGNIAGA Data Fabric v2.1

Status: proposed specification, 2026-11-29. [Owner alignment](OWNER-EXECUTION-ALIGNMENT.md) and [change control](CHANGE-CONTROL.md) govern adoption; no claim of implementation or new board.

## Architecture
PostgreSQL + Drizzle remain authoritative for identities, grants, tasks, approvals, finance, audit and artifact metadata. Bun + WSL2 + Podman remain baseline. Use existing durable queue and library services. One write authority per record; no dual-primary cloud/local sync. Preserve OpenBot parity, Manus expansion and all legacy acceptance.

| Plane | Candidate |
| --- | --- |
| Operational | PostgreSQL, existing queue |
| Knowledge | [Company Brain](COMPANY-BRAIN.md), scoped Markdown and rebuildable search |
| Artifacts | Existing file service, Bun.file; optional Bun.s3 for S3 only |
| Diagnostic analytics | Redacted rotated JSONL -> Parquet -> DuckDB CLI |
| Archive | Owner-reported Google Drive 5 TB, quota/access not verified |
| Recovery | Database-native snapshots + encrypted tested backup |

## Implementation gates
- DF-A (P0): inventory table/index/TOAST sizes, query frequency, response bytes, polling, queue, artifact storage and Supabase service-specific egress. Historical 51.43 GB is Owner-reported, not measured now. Compare equivalent workloads; no guaranteed savings.
- DF-B (P0): fail-closed environment identity before start, seed, migration or worker. Owner gn_local_preview (3010/3001/4100), proposed dev gn_dev_preview (3020/3002/4101, verify ports), disposable tests, separately authorized Supabase production. Validate actual DB host/name/instance, actor/company and process ownership. Separate startup and seed; no auth bypass, reseed, remote fallback or deletion. Prove restart/reopen preserves IDs/grants/rooms.
- DF-C (P0): pg_dump/pg_restore, consistent SQLite backup API, artifact manifest; evaluate Restic/Rclone vs Kopia supported versions. Encryption, distinct backup credentials, retention (candidate 14 daily/8 weekly/12 monthly), verified isolated restore and measured RPO/RTO. Never sync live PGDATA, SQLite/WAL or VHDX. Do not delete required financial/audit evidence.
- DF-D (P1): reuse artifact metadata; stable ID, scope, classification, owner, version, hash, size, storage reference and lifecycle. Authorize every read, reject traversal/reparse points, stage/verify/atomic publish, retry idempotence, recover orphans. No unnecessary custom crypto or new schema.
- DF-E (P1): keep authoritative audit in DB; redact diagnostic traces; rotate JSONL, validate schema/count/hash, convert Parquet, query read-only DuckDB. Verify before cleanup; preserve watermark/provenance. No raw secrets or private prompts by default.
- DF-F (P1): Drive zones 01_COMPANY_VAULT, 02_COLD_ARCHIVE, 99_SYSTEM_BACKUPS. Distinct permissions/credentials; verify API/MCP quota, retry/backoff. Revisioned authorized export, no duplicate sync engines or hot delivery. Revocation applies next export; offline copies may persist. No cloud writes without scope authorization.
- DF-G (P1): profile queries, paginate/narrow projections, lazy details, evidence-based indexes, scoped cache (not stale auth), adaptive polling and SSE. Existing queue first; assess LISTEN/NOTIFY with compatible connection and durable fallback. Test restart/reconnect/idempotence and revocation.

## Deferred
pg-boss, Kiri, R2, Garage, OpenDAL, ElectricSQL/PowerSync, Graphiti, Neon/D1, semantic retrieval beyond baseline require measured gap, review and approval. Preserve OpenMuse PGlite. See [traceability](EXPANSION-TRACEABILITY.md); DF labels are not Kanban IDs.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

### Interface and phased delivery
Phase A is an isolated identity/recovery proof: use exact local instance and database identifier; reject production or Owner target in dev/test, test no-write mismatch, restart then compare actor, organization and roster, verify pg_restore in scratch. The coordinator may not mark existing runtime safe solely from HTTP status.
Phase B uses current query/queue/artifact profiling. Record baseline workload, time window, pg_stat_statements availability, connection/pool mode, total response bytes, polling and queue backlog. Measure p50/p95, query count, egress and CPU/RAM. Test authorization before caching; key by tenant and permission revision, invalidate on revocation; no cross-tenant cache reuse. Session-only LISTEN/NOTIFY needs compatible pooling and polling fallback. Reuse the existing queue and leases.
Phase C proposes artifact and telemetry adapters with staged immutable writes, metadata transaction/outbox if required by measured failure modes, idempotency key, checksum and orphan reconciliation. Fault-inject interrupted upload, duplicate event, corrupted content, unauthorized read and deletion failure. Preserve canonical audit. Compare DuckDB output against scoped DB totals; lineage includes query, watermark, schema version and hash.
Phase D requires a verified Drive account and distinct scoped identities for Vault/Archive/Backup. Validate quota/limits from official current sources. Evaluate one backup engine, benchmark restore before replacement, document encryption key custody, schedule/retention, restore drill, measured RPO/RTO, and rollback to retained prior path. No live-volume sync or duplicate primary.
Every phase needs an accepted scoped card and exact gate receipts; no cloud/storage subscription, migration, deletion or export inferred from this candidate.

Related: [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md), [NIAGA-HUB-INFRASTRUCTURE.md](NIAGA-HUB-INFRASTRUCTURE.md).
