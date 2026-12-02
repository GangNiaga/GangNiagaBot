# GANGNIAGA — Owner execution alignment

**Current direction:** Read CURRENT-PRODUCT-CONCEPT.md and CONCEPT-ACCEPTANCE-CROSSWALK.md. Owner directs actual scoped implementation, not waiting on workers. Keep CEO and engineering roles separate. Creative Studio retired under ADR 0006; NIAGA/PIXEL under ADR 0007.

**Bring the GANG. We'll handle the NIAGA.**

29 November 2026 · Active navigation and execution interpretation. This document reconciles existing instructions; it is not a new board, ADR approval, product-readiness assertion or replacement for protected acceptance.

## 1. Authority and architecture

- Owner directs product and decisions; coordinator owns engineering sequencing; Kilo Code implements bounded cards. Product Bots are not coding workers. CEO is a role of the existing General Assistant, not a second orchestrator.
- GangNiagaBot is the primary governed AI Business Operating System; OpenMuse is a separate personal workspace; PILOTKIT supplies billing and verification. OpenBot v0.73.0 remains reference/authorized optional runtime. Preserve approved Manus expansion, original legacy acceptance, existing runtime alternatives, and React/Hono/Bun/PostgreSQL/Tauri.
- [Constitution](PROJECT-CONSTITUTION.md), [architecture](ARCHITECTURE.md), [design system](DESIGN-SYSTEM.md), [change control](CHANGE-CONTROL.md) and accepted ADRs remain authoritative. [kanban.json](kanban.json) owns tasks; [feature-registry.json](feature-registry.json) owns feature evidence; [legacy-requirements.json](legacy-requirements.json) preserves original acceptance. Never create a second active queue.
- Owner-directed alignment and local implementation are authorized. New material product/data/security/paid-provider decisions follow change control. Requirements below without an accepted card/ADR are candidate gaps, not silently promoted requirements or completed features.
- Engineering tracker is a live read-only projection plus status proposals, not a task-state authority. Evidence presence and recorded Done do not prove current revision, authenticated runtime or release readiness.

## 2. Execution order and independent lanes

Use the live board, not historical snapshots. Continue the existing Creative Studio dependency chain MCR-01.3 -> MCR-01.4 -> MCR-01.5 -> MCR-01 parent -> REL-01 only as dependencies and acceptance allow. Other read-only audits and approved independent scoped work can run concurrently; do not create artificial dependencies on that chain. Never reopen a verified card just because a broader proposal overlaps it. Inspect existing behavior and evidence first; map genuine gaps through the coordinator and change-control procedure.

| Lane | Existing canonical overlap (not proof of new acceptance) | Next bounded outcome |
| --- | --- | --- |
| Runtime identity / grants | SEC-01, FIX-01, AGT-01.01 | Resolve health/auth 503, match actual preview DB/company/Bot IDs and grants, authenticated restart/reopen; no bypass or reseed. |
| CEO P0/P1 | AGT-01.01, SEC-01, MOD-01.10, MWF-01.3 | Real General Assistant -> Pusat Ilmu -> General Assistant SOP handoff, cited synthesis, persisted audit; then bounded CEO mandate with plan vs execute and budget. |
| Project Rooms P2 | AGT-01.08, MAD-01.4, AUT-01.24 | One room and logical task per mandate, role-scoped members, idempotent retry, cancellation, restart and unauthorized access tests. |
| Proposal P3 / Boardroom P4 | MAD-01.4, MWF-01.3, ADV-01.4 | Versioned evidence-based proposal and formula workbook; independently review assumptions; approval tied to exact revision and scope; rejection, expiry, concurrent decisions, revocation. |
| Pilot P5 / workforce P6 | AGT-01.01, AGT-01.08, SEC-01, AUT-01.26 | Owner brief to CEO, compare single-Bot baseline, approval and audit. Add permanent Bots only when repeated work and permission tests justify them; Hermes canary two users/threads. |
| Company Brain | DATA-01.29, DATA-01.30, DATA-01.32, ADV-01.1, ADV-01.4, ADV-01.6 | Approved research report -> owner-only Markdown briefing; source, revision, approval, idempotence and revocation tests; no private memory leakage. |
| Data Fabric candidate | DATA-01.28, DATA-01.30, SEC-01, ADV-01.4 | Map actual data ownership, retention, lineage, backup and restore; isolated non-production analytical/export prototype only after scope approval. |
| Release | REL-01 | Exact revision, required atomic acceptance, CI, real authenticated E2E, migration rehearsal, signed desktop, licensing, rollback and owner release decision. |

See [CEO plan](CEO-ORCHESTRATION-PLAN.md) for detailed P0-P6 acceptance and business proposal rules. The above crosswalk does not satisfy them.

## 3. NIAGA-HUB runtime

Use [configuration](../configuration.md) for profiles. Local Preview is existing Owner data, not a test fixture. Development is a proposed separate profile; Testing is disposable PostgreSQL; Production is separately authorized. Record only sanitized connection identity and compare organization, eight existing Bot IDs, grants and rooms before restart. Startup and seed must be separate explicit operations; current launcher behavior is a known gap, not permission to edit data. HTTP 200 frontend does not establish API readiness. HTTP 503 on health has two source branches (missing auth or failed session lookup); diagnose separately. Preserve original sign-in, tenant and permission boundaries. Never log keys or disable auth to make a health check green.

## 4. Product workforce and business workflow

Founder -> CEO (existing General Assistant) -> scoped specialist Bots -> independent review -> Owner decision -> authorized execution -> audited result. Keep six existing specialist roles (Finance, Knowledge, Risk, Sales/CRM, Logistics, Engineering) and Hermes external runtime. QA, Market Intelligence and Growth & Content are conditional proposed roles; no automatic registration, grants or paid account. Reuse actual tool factories, skills, routines, temporary workers and membership. A group chat is not by itself a working project room. A generated proposal is not an approval. A payment record is not entitlement.

For the YouTube pilot, RM0 additional spending is a planning constraint and RM5,000/month a target, not a forecast or promise. CEO chooses niche/strategy, uses evidence and explicit assumptions, and produces options, formula-driven estimates, risks and a recommendation. Publishing or spending needs separate authorization.

## 5. Company Brain and Data Fabric — proposed local-first expansion

GangNiagaBot owns tenant/actor authority, canonical execution, audit, approval and transactional state. PostgreSQL remains authoritative for operational and financial OLTP. Obsidian is a human-owned knowledge view/export target, not a second approval engine or database of record. Start owner-only with Markdown properties (stable source ID, revision, approval ID, status, generated_at, source link); import edits as proposals. Use existing search/library/extraction/export services before adding a connector. Test same revision twice, revoked status on next export, no unauthorized export, recovery, and stale detection. Exported copies cannot be assumed remotely revoked.

Candidate Data Fabric topology: Bun on NIAGA-HUB, PostgreSQL OLTP -> authorized revisioned export -> Parquet/DuckDB local analytical OLAP; retain provenance and retention policy, avoid dual writes, never use analytical output as transactional authority. Google Drive 5 TB is a candidate archival/backup tier, not a live database, not guaranteed availability; test encryption/access, restore and integrity. Avoid two sync tools writing the same vault. QMD and Obsidian community plugins require licensing, version pinning, Windows compatibility and access review. Benchmark against existing retrieval before adoption. Start with core Markdown/Properties/Bases; Canvas, QuickAdd, Note Toolbar and Linter are conditional options, not installed/verified. Shared vaults have coarse access and plugins may run arbitrary code; don't export restricted/private material to a broadly shared vault.

No new service, dependency, database, sync provider or recurring spend is authorized merely by this design candidate. Create an owner-reviewed ADR for material boundary changes and exact card contracts for verified gaps.

## 6. Kilo engineering execution

Read the workspace runbook (workspace reference; not bundled) and delegation contract (workspace reference; not bundled). Use existing .autopilot fleet and watchdog; no duplicate daemon. Owner-selected implementer primary nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b, fallback nvidia/minimaxai/minimax-m3.1-flash. Both are in the local catalog; MiniMax standalone inference probe passed. Independent reviewer policy remains separate. No silent paid escalation. Existing active processes may retain old settings until next run. Fresh CLI standalone; attachment is optional. Failed attachment before any execution retries the same model; uncertain write/timeout requires delta inspection, never blind replay. Parallelism uses disjoint write scopes, live dependency graph, WIP and actual memory/commit capacity. Read-only audit is not implementation. Record blocked cases and fill independent eligible slots.

## 7. Branding, verification and handover

Keep exact tagline, #FF7A00 / #0A0A0A / #F5F5F5 and the protected design-system tokens, EN/BM, dark/light, skins and accessibility. New brand specifications are proposed unless approved. No invented readiness badges or dummy production data.

Before any worker writes: card or explicitly authorized bounded audit, actor, exact paths, base and inherited changes, dependencies, acceptance and focused test. Verify G0-G6 as applicable, with PASS/FAIL/BLOCKED/NOT_RUN/NOT_APPLICABLE explanations. Store source revision, diff/fingerprint, real command outputs, reviewer disposition and handover. No test skips promoted to PASS; no promotion from counts or process liveness. Coordinator records transitions using the canonical guard. Preserve immutable historical records and locked docs; correct dated instructions via explicit current pointers rather than silently modifying evidence.

<!-- gn-expansion-navigation-v1 -->
## Current expansion specifications (proposed)

- [DATA-FABRIC.md](DATA-FABRIC.md)
- [COMPANY-BRAIN.md](COMPANY-BRAIN.md)
- [OBSIDIAN-CAPABILITY-REGISTRY.md](OBSIDIAN-CAPABILITY-REGISTRY.md)
- [NIAGA-HUB-INFRASTRUCTURE.md](NIAGA-HUB-INFRASTRUCTURE.md)
- [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md)

These refine Owner alignment; they are not accepted ADRs or implementation evidence. Existing kanban.json, feature-registry.json, protected contracts and release gates remain authoritative. Register only verified approved gaps through change control; do not create another task queue.

<!-- gn-alignment-20261129-v2 -->
## Current execution alignment (29 November 2026)

Use the coverage register for authority and historical handling. Every session begins at the existing START-HERE. No task state is inferred from document coverage.

Related: [DOCUMENTATION-COVERAGE.md](DOCUMENTATION-COVERAGE.md), [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md).
