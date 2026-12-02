# Canonical project Kanban — Manus expansion, 20 November 2026

**Current board:** Read kanban.json and [Owner execution alignment](OWNER-EXECUTION-ALIGNMENT.md). All printed totals and status rows below are historical; current counts must be derived from JSON.

**HISTORICAL STATUS SNAPSHOT (20 November 2026). Do not select or reject tasks based on the READY/status column below.** On 23 November the live board had BASE-01 done, BASE-02 verified, REA-01 blocked and FIX-04/FIX-07 as dependency-satisfied P0 backlog candidates; always recheck. The live `kanban.json` now holds **169 cards** and **207 feature records**, while the table below remains a preserved 20 November 154-card snapshot. `MEX-02`, `REA-01` and `REA-02` are now `done`. Historical pre-ADR-0006 chain (retired; do not dispatch): MCR-01.3 / .4 / .5 / MCR-01. Current release retirement dependency follows ADR 0008 review, not reactivation. If none is READY, follow [SESSION-PROMPT.md](SESSION-PROMPT.md) and coordinator promotion.

Only kanban.json is authoritative; this is a dated human-readable snapshot. Read START-HERE.md, ALIGNMENT.md and MANUS-EXPANSION.md. Run node docs/project/check-project.mjs --board for live state.

154 records (38 top-level, 116 child tickets); 95 original + 59 Manus additions. 109 capability records: 60 OpenBot baseline + 49 Manus expansion. All full acceptance unverified. 24 original legacy workstreams and 15 Kilo findings remain mapped. At the 20 November snapshot BASE-01 and REA-01 were READY; this is historical and NOT task-selection guidance. Use live kanban.json or the --board command.

| Card | Scope | Priority | Historical state (20 Nov; NOT LIVE) | Depends on |
|---|---|---|---|---|
| BASE-01 | Preserve inherited working tree | P0 | ready | — |
| REA-01 | Complete v0.73.0 evidence discovery | P0 | ready | — |
| BASE-02 | Reverify baseline and gate configuration | P0 | backlog | BASE-01 |
| REA-02 | Cross-map every capability and atomic subfeature | P0 | backlog | REA-01, BASE-01 |
| SEC-01 | Enforce authorization, model costs and isolation | P0 | backlog | BASE-02, FIX-01, FIX-07 |
| CORE-01 | Canonical multi-engine descriptor and selector contract | P0 | backlog | SEC-01, REA-02, FIX-02, FIX-03, FIX-04 |
| AGT-01 | Agent management and portability | P1 | backlog | CORE-01 |
| MOD-01 | Model selection and real analytics | P1 | backlog | CORE-01 |
| CON-01 | Versioned plugin and MCP catalog | P1 | backlog | CORE-01 |
| SKL-01 | Versioned reusable skill library | P1 | backlog | CORE-01 |
| AUT-01 | Workflow and local script vertical slice | P1 | backlog | CORE-01 |
| DATA-01 | Agent data and library/search | P1 | backlog | CORE-01 |
| CRM-01 | Customers, ledger and vault | P1 | backlog | CORE-01 |
| CMP-01 | Browser and native computer alternatives | P2 | backlog | CORE-01 |
| VCE-01 | Local voice alternatives | P2 | backlog | CORE-01 |
| MSG-01 | Messaging adapters | P2 | backlog | CORE-01 |
| SRV-01 | Server federation options | P2 | backlog | CORE-01 |
| UX-01 | Resilience, UI and optional desktop experience | P2 | backlog | CORE-01 |
| PUB-01 | Site hosting and media | P2 | backlog | CORE-01, AUT-01, CON-01 |
| REL-01 | Regression, signed desktop and release acceptance | P3 | backlog | AGT-01, MOD-01, CON-01, SKL-01, AUT-01, DATA-01, CRM-01, CMP-01, VCE-01, MSG-01, SRV-01, UX-01, PUB-01, FIX-05, FIX-06, ADV-01, FIX-07, MOP-01, MBR-01, MWF-01, MAD-01, MDV-01, MCR-01, MOB-01, MBS-01, MEX-02 |
| FIX-01 | Company access contract and Customers/Library wiring | P0 | backlog | BASE-02, FIX-07 |
| FIX-02 | Library resource open through existing authorized gateway | P0 | backlog | FIX-01 |
| FIX-03 | Atomic Library move and undo | P0 | backlog | FIX-01 |
| FIX-04 | Repair Windows migration path portability | P0 | backlog | BASE-01 |
| FIX-05 | Reconcile failing frontend expectations and regression gates | P0 | backlog | BASE-02 |
| FIX-06 | Scoped lint/format debt and CI baseline | P0 | backlog | BASE-02 |
| FIX-07 | Provision disposable integration prerequisites | P0 | backlog | BASE-01 |
| ADV-01 | Retained advanced capability workstream | P1 | backlog | CORE-01 |
| MEX-01 | Manus evidence trace, scope and provider/license dispositions | P1 | backlog | REA-02 |
| MEX-02 | OpenBot foundation acceptance before Manus implementation | P1 | backlog | MEX-01, CORE-01, AGT-01, MOD-01, CON-01, SKL-01, AUT-01, DATA-01, CRM-01, CMP-01, VCE-01, MSG-01, SRV-01, UX-01, PUB-01, FIX-05, FIX-06, ADV-01, FIX-07 |
| MOP-01 | Local operator and Action Runtime | P2 | backlog | MEX-02 |
| MBR-01 | Four-layer browser and protected inputs | P2 | backlog | MEX-02 |
| MWF-01 | Deterministic automation and Data APIs | P2 | backlog | MEX-02 |
| MAD-01 | Managed capability SDK and workspace services | P2 | backlog | MEX-02 |
| MDV-01 | Developer Studio | P2 | backlog | MEX-02 |
| MCR-01 | Creative Studio and presentations | P2 | backlog | MEX-02 |
| MOB-01 | Desktop, mobile and native experience | P2 | backlog | MEX-02 |
| MBS-01 | Optional business connectors and unsupported add-on assessment | P2 | backlog | MEX-02 |

## Child tickets

Each ticket has exact acceptance in kanban.json; draft scope requires confirmed owning paths and dependencies before promotion.

- AGT-01: AGT-01.01, AGT-01.02, AGT-01.03, AGT-01.04, AGT-01.05, AGT-01.06, AGT-01.07, AGT-01.08
- MOD-01: MOD-01.09, MOD-01.10, MOD-01.11
- CON-01: CON-01.38, CON-01.39, CON-01.40
- SKL-01: SKL-01.41, SKL-01.42
- AUT-01: AUT-01.20, AUT-01.21, AUT-01.22, AUT-01.23, AUT-01.24, AUT-01.25, AUT-01.26, AUT-01.27
- DATA-01: DATA-01.28, DATA-01.29, DATA-01.30, DATA-01.31, DATA-01.32
- CRM-01: CRM-01.33, CRM-01.34, CRM-01.35, CRM-01.36, CRM-01.37
- CMP-01: CMP-01.12, CMP-01.13, CMP-01.14, CMP-01.15, CMP-01.16, CMP-01.17, CMP-01.18, CMP-01.19
- VCE-01: VCE-01.44, VCE-01.45
- MSG-01: MSG-01.46, MSG-01.47, MSG-01.48
- SRV-01: SRV-01.49, SRV-01.50, SRV-01.51
- UX-01: UX-01.52, UX-01.53, UX-01.54, UX-01.55, UX-01.56, UX-01.57, UX-01.58
- PUB-01: PUB-01.43, PUB-01.59
- FIX-05: Split into exact scoped tasks before work
- FIX-06: Split into exact scoped tasks before work
- ADV-01: ADV-01.1, ADV-01.2, ADV-01.3, ADV-01.4, ADV-01.5, ADV-01.6, ADV-01.7, ADV-01.8
- MOP-01: MOP-01.1, MOP-01.2, MOP-01.3, MOP-01.4, MOP-01.5, MOP-01.6, MOP-01.7, MOP-01.8, MOP-01.9
- MBR-01: MBR-01.1, MBR-01.2, MBR-01.3, MBR-01.4, MBR-01.5, MBR-01.6, MBR-01.7
- MWF-01: MWF-01.1, MWF-01.2, MWF-01.3, MWF-01.4, MWF-01.5, MWF-01.6
- MAD-01: MAD-01.1, MAD-01.2, MAD-01.3, MAD-01.4, MAD-01.5
- MDV-01: MDV-01.1, MDV-01.2, MDV-01.3, MDV-01.4, MDV-01.5, MDV-01.6
- MCR-01: MCR-01.1, MCR-01.2, MCR-01.3, MCR-01.4, MCR-01.5, MCR-01.6
- MOB-01: MOB-01.1, MOB-01.2, MOB-01.3, MOB-01.4, MOB-01.5, MOB-01.6
- MBS-01: MBS-01.1, MBS-01.2, MBS-01.3, MBS-01.4

Transitions: backlog → ready (dependencies done, scope confirmed) → in_progress (owner, branch, worktree, SHA and claim time) → review (focused checks and handoff) → verified (independent review and acceptance evidence) → done (merge or explicit owner acceptance). Blocked requires reason and next step. Reopen on regression. Done does not mean deployed. Coordinator serializes board updates; maximum three active in_progress/review combined. Epics are not implementable. MEX-01 read-only discovery after REA-02; MEX-02 requires original baseline acceptance before Manus implementation. REL-01 requires all expansion workstreams. Historical Kilo board is not a second execution queue.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

Use live kanban.json for current state. The Data Fabric and Company Brain candidates do not create independent task IDs, reopen verified cards or change existing dependencies.

Related: [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md).
