# Workspace map and source authority — 2026-11-20

**Current navigation:** [Owner execution alignment](OWNER-EXECUTION-ALIGNMENT.md) maps later owner requirements to existing authorities. Master-Execution-Tracker is a local projection/proposal console, not a fourth repository or canonical queue.
This is a directory map, not a second plan. Start at START-HERE.md.

**Locked-source clarification (23 November 2026):** MANUS-EXPANSION.md delivery order item 1 retains a superseded 20 November statement that BASE-01 and REA-01 were READY. That line is historical, NOT a current instruction. Current task statuses and allowed execution always come from live kanban.json, SESSION-PROMPT.md and HANDOVER.md. Do not alter protected MANUS-EXPANSION.md or contract-lock.json without the owner-reviewed change-control process. All parity task state lives in kanban.json, and feature status in feature-registry.json. legacy-requirements.json is a crosswalk for retained acceptance and dated audit observations, not a separate board. Use PARITY:F01–F109 for the canonical feature registry: F01–F60 are the original OpenBot baseline, and F61–F109 are the owner-approved Manus expansion. Keep LEGACY:F01–F05/A01–A05/B01–B03/C01–C02/R01–R05/I01–I04 as separate identifiers for the original 24 workstreams; these never replace or renumber PARITY IDs. Never refer to bare F01–F05 across plans.

| Location (workspace-relative) | Role | Handling |
|---|---|---|
| README.md, AGENTS.md | Workspace navigation and cross-repo safety | Read first; point to repo control plane |
| GangNiagaBot/docs/project/ | Active engineering authority | Constitution, architecture, board, handover, scope, verification |
| GangNiagaBot/app/PRODUCT.md; docs/architecture.md; docs/feature-ownership.md | Product and implementation contracts | Remain relevant; current source/verified behavior outranks stale readiness claims |
| GangNiagaBot/docs/project/reference/consolidation-2026-11-18/ | Immutable snapshots of detailed original spec/plans and Kilo audit | Acceptance retained; no independent execution authority, no live status |
| GangNiagaBot/docs/superpowers/ | Local original plans, ignored by Git | Reference only; canonical snapshot manifest points to these originals |
| GangNiagaBot/.superpowers/sdd/ | Historical execution state, logs, process IDs, permission records | Never resume automatically from this queue; may contain sensitive local data; don't commit |
| GangNiagaBot/docs/HANDOFF-* and GANGNIAGA-REVIEW-* | Dated local handoff / audit | Evidence leads only; not current instructions or proof |
| GangNiagaBot/prompt.txt | Upstream OpenBot installation prompt | Not a GANGNIAGA coding prompt; do not follow during parity |
| .kilo/kanban/board.json and old reports | Existing ecosystem work, historical review status | Preserve; separate scope, not parity; pointer README-PARITY.md |
| .kilo config/backup/run-script | Local tooling | Don't treat config backups or previous prompts as project truth; avoid printing credentials |
| .migration/ | Migration logs/verification scripts | Historical infrastructure, not app schema migrations |
| GANGNIAGABOT-AUDIT-2026-11-20.md | Kilo audit report | Current evidence leads, SHA mismatch; mapped into canonical board |
| GANGNIAGA_WORKSPACE_AUDIT_REPORT.md; gangniaga-workflow-diagrams.html | Older ecosystem audit/visualization | Historical proposals/receipts, not current status or separate plan |
| research/ | Research/evidence (including old 0.72.0 and new 0.73.0 REA) | Evidence/version-specific; large raw artifacts outside repo |
| GangNiaga-OpenMuse/ | Separate personal workspace repo | Read own README, ROADMAP, FEATURES, OPENBOT-INTEGRATION; do not merge identity/work state |
| PILOTKIT/ | Separate billing and release verification repo | Read own PROJECT/README and billing contracts; do not create duplicate ledger |
| OpenBot/ | Installed third-party Nightly Labs OpenBot 0.73.0 | Read-only reference installation, not a Git repo or the development tree; GangNiagaBot separately has upstream OpenBot lineage |
| .git, node_modules, build/dist/target, cache, .env files | Repo metadata, dependencies, generated output, private config | Do not treat as active instructions; don't manually clean or read secrets; use targeted tools |

No blanket deletion, movement or archival of inherited work. There are active Kilo/Codex process names observed; process existence doesn't establish which files are being edited. Historical records preserved in place with navigation notices, rather than destructive cleanup. Root inventory receipt: workspace research/workspace-alignment-2026-11-20/workspace-inventory.json (pre-alignment metadata pass: 7,290 entries, 30 generated/dependency subtrees not descended, zero traversal errors). Metadata inventory isn't a full content/security audit.

Additional metadata pass: all 30 skipped generated/dependency subtrees counted (267,392 files, 32,172 subdirectories, 8,880 link entries; zero traversal errors; links not followed). Total initial metadata file count 273,721 (6,329 first pass plus generated files), not a content audit. See workspace research/workspace-alignment-2026-11-20/generated-subtrees-counts.json. Historical PILOTKIT PROJECT.md contained obsolete C: source paths and deployment/migration assumptions; now labeled. Original Superpowers plans labeled in place AFTER exact-byte snapshots; snapshot manifest hashes represent the pre-label sources. Upstream prompt.txt preserved because it is a tracked installation reference; active README/navigation explicitly directs agents away from it.

PILOTKIT/.agents/teamwork/ retains the November 11 remediation handoffs and obsolete C:/G: paths; directory and primary handoff/request are now marked historical. Do not resume them instead of current scoped tasks.

Manus research (20 Nov): root MANUS-STUDIO-DEEP-RESEARCH-2026-11-20.md and exact snapshot in research/manus-studio-v2.1.5-2026-11-20/ are reference evidence only. The new MANUS-EXPANSION.md, ADR 0002 and reference/manus-studio-v2.1.5/ are within the same control plane. Previous 95-card and 154-card alignment receipts remain historical; the live board holds 169 cards and 207 feature records, with `MEX-02` now `done`. Read kanban.json for the current count. No second plan or task queue.

Post-Manus metadata re-audit: research/workspace-alignment-2026-11-20/recheck-after-manus-inventory.json records 273,753 files, 33,140 directories, 8,880 links not followed, 30 generated/dependency subtrees and zero traversal errors. This is metadata enumeration, not per-file content review. Active document-link sample had no broken relative links. See evidence/post-manus-workspace-recheck-2026-11-20.md for observed guard gaps, remediation and remaining limitations.

<!-- gn-alignment-20261129-v2 -->
## Current execution alignment (29 November 2026)

Data Fabric, Company Brain, Obsidian and NIAGA-HUB are candidate designs. OpenMuse and PILOTKIT retain own data/runtime authority. Tracker is a projection of canonical state and separate worker receipts.

Related: [OWNER-EXECUTION-ALIGNMENT.md](OWNER-EXECUTION-ALIGNMENT.md), [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md), [DATA-FABRIC.md](DATA-FABRIC.md), [COMPANY-BRAIN.md](COMPANY-BRAIN.md), [OBSIDIAN-CAPABILITY-REGISTRY.md](OBSIDIAN-CAPABILITY-REGISTRY.md), [NIAGA-HUB-INFRASTRUCTURE.md](NIAGA-HUB-INFRASTRUCTURE.md).
