# Alignment and Kilo audit crosswalk — 2026-11-20

> **HISTORICAL SNAPSHOT** — angka/status di dalam ini basi berbanding kanban.json/feature-registry.json semasa. Rujuk [kanban.json](kanban.json) untuk state terkini. Disposition: HISTORY.

**Current interpretation:** [Owner execution alignment](OWNER-EXECUTION-ALIGNMENT.md) reconciles the later owner direction with the existing registry. The audit below remains a dated source record, not an active queue.
## Decision
Keep the original product constitution and architecture unchanged. Reconcile existing detailed 0.72.0 consolidation plans with 0.73.0 superset goal; do not create competing active plans. Canonical task state = kanban.json. Canonical parity status = feature-registry.json. legacy-requirements.json retains original task IDs, detailed source anchor, dated audit classification and mapped card IDs. All original subplan acceptance applies; don't weaken it using shorter new criteria. If conflict arises, record blocker and owner-reviewed ADR.

## Evidence
Kilo report read in full (275 lines) and preserved as reference/consolidation-2026-11-18/KILO-AUDIT-2026-11-20.md. Kilo reported 10 partial, 3 scaffold, 11 not-started; 0/24 E2E. These are report statuses, not independently repeated suite results. Reported HEAD 92e0037a8bd0964c31909ada69d3b9f4a74f1725 is not a resolvable Git object here; actual HEAD 92e0037062505ec6b694c57017bef9f214c65182. Inherited 91 tracked modifications; 116 untracked entries before alignment (including earlier governance writes). Do not substitute SHA into original report. Reverify from exact working-tree identity before using test results.
 
Independent source corroboration: server/src/app.ts 2096/2100 mounts library/customer routes without trusted resolver; /api/access-context returns nested accessContext while app/src/lib/use-access-context.ts expects root scope and starts with default-company. Library service 245–260 lacks revision in conditional update and transaction across writes; 399–454 returns 403 for all ResourceRef variants. Customer service 138–142 explicitly refuses merge; recorder procedure 60 and 138 explicitly refuses executable steps; worker index 211–212 discards heavy job result before marking queue finished. These are static observations, not fresh runtime probes. ACP, missing producers, search coverage, workflow and full test claims require targeted verification in their cards.

## Priorities
- **Historical observation from 20 November only:** BASE-01 and REA-01 were once the only READY cards. This is NOT current task-selection guidance. In the 23 November recheck, BASE-01 was done, BASE-02 verified, REA-01 blocked and no cards were READY. Read live kanban.json for actual status. An assigned card takes precedence; otherwise the coordinator can review a dependency-satisfied P0 backlog candidate (then formally promote/claim it) without weakening any gate. BASE-02 records failed or unavailable gates as such, not forced green.
- FIX-01 (company access), FIX-02 (resource open), FIX-03 (atomic move), FIX-04 (Windows path), FIX-05 (frontend suite), FIX-06 (lint/format), FIX-07 (isolated test prerequisites).
- SEC-01 and CORE-01 after critical prerequisites, without weakening original security/privacy boundaries. Company A/B tests reflect current pinned-company scope; independent multi-company deployment expansion requires owner-reviewed ADR.
- Reuse existing parity cards for findings 4–11 and original G requirements. A02 actual executor precedes replay and media. ADV-01 retains advanced scope that otherwise would be lost: evidence ranking, dry-run/replay, real templates, portable package export, typed triage/citations, document extraction/OCR producer, executable browser procedures, evaluation/release evidence. Never implement a duplicate feature under legacy and parity IDs.
- REL-01 depends on quality and advanced work, plus all prior parity epics; actual release still requires existing independent verification gates.

## Legacy labels and Kilo issues
| Legacy ID | Current canonical cards (read JSON for full links) | Audit observation |
|---|---|---|
| LEGACY:F01 | FIX-01, FIX-02, CORE-01, UX-01.57 | Partial |
| LEGACY:F02 | DATA-01.29, ADV-01.1 | Partial |
| LEGACY:F03 | FIX-01/02/03, DATA-01.30/31/32 | Partial |
| LEGACY:F04 | SEC-01, MOD-01.09/10/11 | Partial |
| LEGACY:F05 | UX-01.56 | Partial |
| LEGACY:A01 | AUT-01.22/23 | Partial |
| LEGACY:A02 | AUT-01.24/25/26/27 | Not started |
| LEGACY:A03 | ADV-01.2 | Not started |
| LEGACY:A04 | PUB-01.59 | Scaffold |
| LEGACY:A05 | ADV-01.3 | Not started |
| LEGACY:B01 | FIX-01, CRM-01.33/34 | Partial |
| LEGACY:B02 | DATA-01.28 | Not started |
| LEGACY:B03 | AGT-01.02/03/06/07, ADV-01.4 | Not started |
| LEGACY:C01 | MSG-01.46/47/48 | Not started |
| LEGACY:C02 | CRM-01.35/36/37 | Partial |
| LEGACY:R01 | AGT-01.04/05, AUT-01.20/21 | Scaffold |
| LEGACY:R02 | UX-01.52/53 | Not started |
| LEGACY:R03 | SRV-01.49/50/51 | Not started |
| LEGACY:R04 | PUB-01.43, UX-01.58 | Not started |
| LEGACY:R05 | UX-01.54/55 | Not started |
| LEGACY:I01 | ADV-01.1/5 | Not started |
| LEGACY:I02 | ADV-01.6 | Partial |
| LEGACY:I03 | ADV-01.7 | Scaffold |
| LEGACY:I04 | ADV-01.8 | Partial |

The old SDD task queue also has misleading entries: B02 reports password progress (C02 responsibility), R04 reports routing/model policy (F04 responsibility). Do not correct historical output retroactively or use it as current state; map to proper scope and verify. Previous Kilo board contains seven ecosystem review cards from 13 November, unrelated to the 24 workstreams. Preserve those separate responsibilities, review at current revision before using them.

## Remaining uncertainty
Raw REA coverage still partial; 60 capability domains not exhaustive. All verified statuses remain unverified. Kilo reported failed frontend suite, format/lint gates, Windows migration-reach, unavailable Docker/TEST_DATABASE_URL, desktop/mobile dependencies. No source repairs, new app tests, runtime or deployment in this alignment step. No process terminated, Git commit/push, or production change.

## Subsequent Manus scope addition
The 95-card alignment result above is historical. ADR 0002 expanded the initial board to 154 baseline cards; the live board now holds **169 cards** after scoped `FIX-05.*`/`FIX-06.*`/`FIX-08` tasks and later cards, with `109` domain families (`207` total feature records after `REA-02` atomic subfeatures). `MEX-02`, `REA-01` and `REA-02` are now `done`. Original 24 legacy mappings and 15 findings remain intact. See MANUS-EXPANSION.md for gates; no architecture change.

<!-- gn-alignment-20261129-v2 -->
## Current execution alignment (29 November 2026)

Retain dated Kilo audit as evidence. Data Fabric and Company Brain refine candidate gaps, not original parity or legacy acceptance. Verify code before registration.

Related: [OWNER-EXECUTION-ALIGNMENT.md](OWNER-EXECUTION-ALIGNMENT.md), [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md), [DATA-FABRIC.md](DATA-FABRIC.md), [COMPANY-BRAIN.md](COMPANY-BRAIN.md).
