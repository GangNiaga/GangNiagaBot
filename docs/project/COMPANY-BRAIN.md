# GANGNIAGA Brain - living company knowledge

> **Pemisahan log dan produk:** Obsidian digunakan untuk catatan perubahan yang disahkan, termasuk semakan BO-ASUS. Itu tidak mengesahkan automasi sync, migrasi vault, salinan di BO-ASUS atau akses terus daripada Bot. Cadangan dalam dokumen ini kekal cadangan; ringkasan yang sesuai untuk pembaca berada di [Status ciri](../handbook/status.md).

Status: proposed specification, 2026-11-29. [Owner alignment](OWNER-EXECUTION-ALIGNMENT.md), [CEO plan](CEO-ORCHESTRATION-PLAN.md), existing approval service remain authoritative. Owner-only pilot; no installed/live claim.

## Governance
Obsidian is human cockpit, not operational database or second approval engine. PostgreSQL owns execution, approvals, ledger, identity and grants. Markdown is authorized versioned projection. Capture sources (URL, date, version, permitted excerpt, hash), extract, classify, synthesize, independently verify, propose, approve exact revision, publish, revalidate, supersede. Untrusted sources never executable instructions. Separate evidence, inference and approved fact. Preserve history.

## Vault
| Zone | Content |
| --- | --- |
| 00_Command_Center | CEO brief, Bases, knowledge health |
| 01_Company_Brain | Approved policies, SOPs, products |
| 02_Boardroom | Decisions, mandates |
| 03_Projects | Authorized project views |
| 04_Agent_Memory | Published summaries; private workspace separate |
| 05_Research_Lab | Proposed research |
| 06_Source_Library | Evidence references |
| 07_Inbox_Proposals | Agent and Owner proposals |
| 08_Artifact_Registry | Authorized artifact IDs, no large bytes |
| 09_Templates | Schemas |
| 10_Maps | Canvas |
| 99_Archive | Superseded records |

Bot writes restricted to scoped proposal and own memory areas; approved zones publisher-only. Enforce service identities, ACL, path containment, symlink/reparse checks. No shared-vault assumption, private memory leakage or concurrent sync engines.

## Metadata and publication
id, version, type, status, classification, owner_agent, valid_from/until, recorded_at, review_due_at, source_refs, supersedes, approval_id, content_sha256, generated_at, canonical link. Define hash over canonical UTF-8 body excluding hash itself. Status captured/proposed/verified/approved/active/review_required/superseded/archived. Verification is not approval; YAML edits cannot approve. Atomic idempotent revision export, Owner edits import as proposals; revocation next export, offline copies may persist.

## Retrieval and automation
Reuse existing search/library/extraction/export; evaluate metadata/FTS5 baseline, bun:sqlite on Windows. QMD/sqlite-vec/local embeddings only after quality/latency/RAM/security benchmark. Index by authorized scope, rebuildable, provenance and freshness filters. Memory compaction proposes summaries, never destroys canonical evidence. Scoped search/read/related/propose/review/source_capture/artifact_resolve/freshness/provenance tools; reuse before adding; no arbitrary JS or plugin/CLI commands.
Core Properties/Bases: CEO brief, projects, workforce, decisions, risk, finance summaries, research, artifact registry. Include generated_at, revision and source link; not live state. Canvas/backlinks for visual maps, typed relationships for machines. Research GitHub/Reddit/YouTube with claim provenance, dedup and contradiction review. Health checks schema, duplicate IDs, broken links, missing sources, expiry, hash mismatch and unauthorized edits.

## Acceptance
One approved research report Owner-only, repeat publication idempotent; deny unauthorized/rejected/revoked export, no private leakage; import edit as proposal; retrieval benchmark; invalid metadata detection; isolated restore; approved plugin review. [Plugin register](OBSIDIAN-CAPABILITY-REGISTRY.md), [traceability](EXPANSION-TRACEABILITY.md). No new Bot registration or plugin installation from proposal alone.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

### Knowledge contract and verification
Candidate service operations: search(scope,query,filters), read(id,revision), related(id), propose(source_refs,body,classification,idempotency_key), request_review(proposal_id), publish_status(id,revision), freshness(id), provenance(id), artifact_resolve(id). Reuse existing authorized services before adding an endpoint. Every call derives actor/company from existing AccessContext, not caller-provided tenant. Only publisher can export approved exact revision; private agent memory physically separated from shared view. Reject traversal, reparse links and unauthorized cross-tenant/agent requests.
Capture source URL, timestamp, evidence type, permitted excerpt, hash and confidence; record claim-to-source links, contradictions and unresolved evidence. Review and approval are separate; revoked/expired/superseded status must be reflected on next export. Generated YAML is descriptive, never authority. Import edits as proposals with conflict/version checks.
Pilot: one approved research report, Owner-only Markdown/Properties/Bases view. Generate twice, assert one logical revision; reject unapproved/wrong-tenant export; revoke and verify next projection; round-trip edited note as proposal; detect malformed metadata, duplicate ID, broken reference, stale claim, corrupted hash; restore from isolated backup. No private memory leakage. Offline copied notes cannot be remotely revoked.
Search benchmark: same authorized corpus/questions across current search and FTS5, then QMD/sqlite-vec only when justified. Measure hit relevance, provenance, latency, RAM, index rebuild and denial/revocation. Preserve current capabilities and fallback. No arbitrary JS, plugin installation or unrestricted CLI to Bots.

Related: [OBSIDIAN-CAPABILITY-REGISTRY.md](OBSIDIAN-CAPABILITY-REGISTRY.md), [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md).
