# Expansion traceability and acceptance candidates

Status: proposed crosswalk, 2026-11-29. Not a second task queue. [kanban.json](kanban.json) and [feature-registry.json](feature-registry.json) retain canonical authority. Prior recorded Done is not proof of new acceptance. No new IDs or status changes until scope and change control accepted.

| Requirement | Existing overlap (verify actual code/evidence) | Disposition candidate | Acceptance gate |
| --- | --- | --- | --- |
| Runtime identity / profile separation | SEC-01, FIX-01, AGT-01.01 | EXTEND | Fail-closed identity, authenticated restart, preserved roster/grants |
| Real CEO handoff | AGT-01.01, SEC-01, MOD-01.10 | EXTEND | Real model GA -> Knowledge -> GA, cited SOP, reopened audit |
| Project Room / Boardroom | AGT-01.08, MAD-01.4, AUT-01.24, MWF-01.3, ADV-01.4 | EXTEND | Idempotent room/task, scoped approval revision, denial/retry |
| Artifact storage | DATA-01.30, DATA-01.32 | REUSE/EXTEND | Inspect service, authorized reference, integrity and recovery |
| DB efficiency/queue | DATA-01.28, SEC-01, AUT-01 | EXTEND | Baseline, no stale auth, durable retry and measured savings |
| Backup/restore | DATA-01.28, ADV-01.4 | GAP TO VERIFY | Consistent encrypted restore, recovery manifest |
| Analytics/telemetry | DATA-01.28, ADV-01.4 | GAP TO VERIFY | Redacted projection and equivalent totals |
| Approved knowledge | DATA-01.29/30/32, ADV-01.1/4/6 | REUSE/EXTEND | Owner-only revisioned export, revocation and ACL tests |
| Obsidian advanced plugins | Existing search/library/export | DEFER until pilot | Pinned security/license/runtime review and measured benefit |
| Workforce expansion | AGT-01.01/08, SEC-01, AUT-01.26 | CONDITIONAL | Repeated need, capability/grant tests |
| Optional host/runtime providers | Existing WSL/Podman and launchers | DEFER | Benchmark and approved change/rollback |

Sequence: audit identity, recovery and real delegation first; independent specification/forensic work may run in parallel. Existing release dependency chain remains authoritative. For each confirmed gap record actual source/evidence, approved requirement, exact paths, dependencies, acceptance commands and reviewer before canonical registration. No silent reopen, title repair, lock regeneration, production change or paid escalation.

Specifications: [Data Fabric](DATA-FABRIC.md), [Company Brain](COMPANY-BRAIN.md), [Obsidian registry](OBSIDIAN-CAPABILITY-REGISTRY.md), [NIAGA-HUB](NIAGA-HUB-INFRASTRUCTURE.md), [CEO](CEO-ORCHESTRATION-PLAN.md).
