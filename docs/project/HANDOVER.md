# GangNiagaBot handover

## Sambungan kerja — 7 Disember 2026 (MYT)

Semak [Status ciri](../handbook/status.md) untuk snapshot bertarikh produksi dan calon; semak Git, CI dan deployment sebenar sebelum sebarang promosi. Gunakan [board](kanban.json) untuk tugasan dan [release checklist](RELEASE-CHECKLIST.md) untuk penerimaan. Jangan anggap label Done, CI hijau, atau API sihat sebagai bukti aliran pengguna produksi.

- **Frontend:** pengesahan awam merekodkan PWA, sidebar mobile, sign-in dan Living Agent. Penyelarasan bahasa/Bot dan sasaran sentuhan 44 px diurus dengan bukti berasingan pada revisi sebenar; lihat [skop UI](../handbook/everyday-use.md) dan status semasa sebelum mendakwa live.
- **Backend:** checkout BO-ASUS f1c4727 dikenal pasti; API menjawab 200 dan PostgreSQL sihat pada semakan. SHA checkout bukan identiti imej yang sedang berjalan, dan deploy frontend tidak mengemas kini backend.
- **CEO/Boardroom:** ujian RM0 dengan data contoh menggunakan model tempatan sebenar bagi jawapan; alat/akaun ujian memulakan aliran. Rekod versi lulus dan dibuka semula (37 semakan, 94 migrasi). Semakan angka tambahan hanya dalam harness staging. Ini bukan ujian chat THE BOSS atau Boardroom produksi selepas log masuk.
- **Agent MCP:** klien stdio adalah calon, ujian sementara sudah tamat. Calon HTTP belum dipasang dengan OAuth/endpoint awam; tiada sambungan Gemini Web di Malaysia pada semakan ini. Jangan guna token Owner/cookie sebagai jalan pintas.

## Dated release snapshot — 2026-12-03T22:43:00+08:00 (REL-01 recorded at verified scope on `v1.0.1`)

Canonical counts recorded at this snapshot: **178 cards** (`done`: 175, `in_progress`: 0, `ready`: 0, `blocked`: 3, `backlog`: 0), **207 feature records** (`verified`: 201, `unverified`: 0, `excluded`: 6), **24 legacy workstreams** (`verified`: 24 — LEGACY:F01, LEGACY:F02, LEGACY:F03, LEGACY:F04, LEGACY:F05, LEGACY:A01, LEGACY:A02, LEGACY:A03, LEGACY:A04, LEGACY:A05, LEGACY:B01, LEGACY:B02, LEGACY:B03, LEGACY:C01, LEGACY:C02, LEGACY:R01, LEGACY:R02, LEGACY:R03, LEGACY:R04, LEGACY:R05, LEGACY:I01, LEGACY:I02, LEGACY:I03, LEGACY:I04, `unverified`: 0). Completed epics: `AGT-01`, `MOD-01`, `CON-01`, `SKL-01`, `AUT-01`, `DATA-01`, `CRM-01`, `CMP-01`, `VCE-01`, `MSG-01`, `SRV-01`, `UX-01`, `PUB-01`, `FIX-05`, `FIX-06`, `ADV-01`, `MOP-01`, `MBR-01`, `MWF-01`, `MAD-01`, `MDV-01`, `MOB-01`, `MBS-01`, `REL-01` (`v1.0.1` Run `47126831405`). Active `in_progress`: none. Parked `blocked`: `MCR-01`, `MCR-01.4`, `MCR-01.5`. `MEX-02` status: done.

Current direction: [Current product concept](CURRENT-PRODUCT-CONCEPT.md), [acceptance crosswalk](CONCEPT-ACCEPTANCE-CROSSWALK.md), [original master source](ASSET-MASTER-SOURCE.md), [Owner alignment](OWNER-EXECUTION-ALIGNMENT.md), [documentation coverage](DOCUMENTATION-COVERAGE.md), [expansion traceability](EXPANSION-TRACEABILITY.md), [direct implementation evidence](evidence/direct-implementation-2026-12-01.md). ADR 0006 retires dedicated Creative Studio; historical snapshots below do not authorize redispatch. Full atlas, native desktop, CEO and live runtime acceptance remain open until verified. Candidate designs are not implementation evidence.

<details><summary>Superseded snapshots — earlier 26 November 2026</summary>

## Coordinator update — 26 November 2026 MYT

Supersedes the card statuses in the snapshot below. `REA-01` is `done` after independent re-review and owner acceptance. `REA-02` is `ready` to map that inventory to current source. `FIX-06.3` is claimed `in_progress`; the inherited landing file was hash-matched in an isolated worktree and focused lint reproduced 23 `useButtonType` findings before dispatch. The owner selected direct Kilo CLI for implementation. Check the live board and execution checkpoint (workspace reference; not bundled) before acting. A single dispatched worker does not represent a running fleet.

## Current status as of 26 November 2026, 05:39 MYT

GangNiagaBot is in pre-release integration. The [board](kanban.json) records 162 cards. Of these, 16 are done, 1 is blocked and 145 are in backlog. No cards are ready or verified. The [feature registry](feature-registry.json) lists all 109 capability families as unverified against full acceptance. The [legacy register](legacy-requirements.json) also lists all 24 workstreams as unverified.

| Work | Recorded status | What to carry forward |
|---|---|---|
| Company access, baseline and test fixes | Done | FIX-01 connected Customers and Library to the shared company access checks. BASE-01, BASE-02, FIX-04, FIX-07 and FIX-08 are done. Five frontend fixes (FIX-05.1 through FIX-05.5) and two lint fixes (FIX-06.1 and FIX-06.2) are done. Their parent cards FIX-05 and FIX-06 remain in backlog. FIX-01 receipt (`evidence/fix-01-autopilot-2026-11-25.md`, local/reference path; not included in this draft) |
| SEC-01 | Done | Authorization, model cost controls and isolation enforced. Deny-by-default model allowlist, budget enforcement, and paid fallback controls active. Review: `ses_ded36c56bffeAD5SXhm0ytVphQ — IMPLEMENTATION VERIFIED (110/110 tests, typecheck exit 0, lint+format clean)`. Evidence: sec-01-model-policy-2026-11-25.md (`evidence/sec-01-model-policy-2026-11-25.md`, local/reference path; not included in this draft). Resume if policy or budget configuration changes. |
| FIX-02 and FIX-03 | Done | Both approved `FINAL: APPROVED` on 2026-11-26. Library resource opening (FIX-02) and atomic move/undo (FIX-03) completed without `CHANGES_REQUIRED`. Review decisions recorded in each handoff. FIX-02 review receipt (`evidence/fix-02-autopilot-2026-11-25.md`, local/reference path; not included in this draft) and FIX-03 review receipt (`evidence/fix-03-autopilot-2026-11-25.md`, local/reference path; not included in this draft) |
| REA-01 | Blocked | The OpenBot 0.73.0 reference was recovered and five archive members passed static checks. Semantic completion evidence is complete and submitted for independent review (handoff submitted 2026-11-26). REA-02 remains in backlog pending REA-01 transition to done. Governance transition: `blocked` → `review` → `verified` → `done` requires external action. Reference recovery receipt (`evidence/rea-01-reference-recovered-2026-11-23.md`, local/reference path; not included in this draft) and semantic completion handoff (`handoffs/REA-01-2026-11-26.md`, local/reference path; not included in this draft) |

CORE-01 depends on SEC-01, REA-02, FIX-02, FIX-03, and FIX-04. SEC-01 and FIX-02/FIX-03 are now done; REA-02 is the remaining unmet dependency. Manus implementation remains gated by MEX-02. Consult the live board before claiming work.

**Open blockers at this snapshot.** REA-01 is `blocked` pending independent review and owner acceptance, which gates REA-02 and therefore CORE-01 and MEX-01. The FIX-05 and FIX-06 parent epics remain `backlog` while their child cards are `done`: FIX-05 is gated on disposable integration prerequisites, FIX-06 on inherited repo-wide Biome lint and format debt. Still open from the model-policy area despite SEC-01: cloud model verification timestamps are not live, the default computer policy is permissive with raw socket egress, shared computer isolation is unresolved, and multi-company limitations remain. The historical findings list below is the 21–23 November record and does not reflect these closures.

**Verification scope.** The project guard self-test and board check passed in the local working tree on `implementation/openbot-consolidation-acp`, based on `92e0037062505ec6b694c57017bef9f214c65182`. The checkout contains uncommitted changes. This update checked governance records and review receipts. Application tests, authenticated end-to-end flows, remote CI and deployment were outside this check.

</details>
## Historical snapshots from 21–23 November 2026

<details>
<summary>Earlier board counts, directives and evidence at the time</summary>


Status: planning/governance aligned; product remains pre-release integration. No product source repaired. Canonical board: 154 cards, 109 feature families (60 OpenBot + 49 Manus), 24 retained legacy workstreams, all unverified at full acceptance. BASE-01 done/owner accepted (without implying commit). BASE-02 `verified` with acceptance evidence linked (independent reviewer `ses_e01c7cd2affeNH94owj2r4tEzL` completed read-only review with SPEC COMPLIANCE PASS / QUALITY APPROVED; all prior Critical/Important findings addressed and no new Critical/Important issue). `done` still requires merge or explicit owner acceptance, neither of which has occurred. REA-01 blocked.

Working directory: D:/ChatGPT/GangNiaga/GangNiagaBot. Actual HEAD: 92e0037062505ec6b694c57017bef9f214c65182; branch implementation/openbot-consolidation-acp. Post-edit snapshot: 93 modified tracked + 229 untracked files (322 total), 0 staged, 0 unmerged. Two new evidence/handoff files added: docs/project/evidence/base-02-baseline-gates-2026-11-21.md and docs/project/handoffs/BASE-02-2026-11-21.md. The +2 from 227 to 229 untracked is explained by the two new BASE-02 files. Recompute status every session.

## Execution directive — rechecked 23 November 2026

The live board read on 23 November showed **154 task records**: BASE-01 `done`, BASE-02 `verified`, REA-01 `blocked`, and 151 `backlog`; there were **no READY tasks**. The only P0 backlog cards with all dependencies marked `done` were **FIX-04** (Windows migration URL/path test) and **FIX-07** (disposable integration prerequisites). These are **candidates for coordinator-reviewed promotion**, not permission for unilateral status updates. Recompute Git and board state every session. Follow [SESSION-PROMPT.md](SESSION-PROMPT.md), deliver source/test changes where authorized and do not repeat completed BASE-01 or blocked REA calls. This dated note does not claim any product implementation or readiness.

## Next actions

**Current board state (29 November 2026):** `MEX-02` is `done`. `REA-01` and `REA-02` are `done`. Historical pre-ADR-0006 chain (retired; do not dispatch): MCR-01.3 / .4 / .5 / MCR-01. Current release retirement dependency follows ADR 0008 review, not reactivation. Read [kanban.json](kanban.json) for live status; the counts above are a dated snapshot only.

- **Historical MCR-01.3 note — superseded by ADR 0006.** Dedicated Creative Studio implementation is retired. Preserve prior evidence; do not repair, promote or dispatch this card. Technical retirement review is the only remaining scope.
- **The fleet automation is not running.** `fleet_daemon.py` (PID recorded in `.autopilot/state/fleet.pid`) and the dedicated Kilo server (`kilo_serve.pid`, `127.0.0.1:44096`) are both stopped, and nothing is listening on port 44096. A log tail showing "Fleet pass finished. Completed=0" is a stale artifact of the last loop before exit, not evidence of a running coordinator. Restart deliberately, after reading the workspace runbook (workspace reference; not bundled), and verify the process and port are actually live before assuming continuous dispatch.
- **Owner workspace pilot (P0).** In order: (1) verify the real preview database, company ID and the eight existing Bot IDs, grants and Project Rooms against the running API — Local Preview is existing Owner data, not a fixture; (2) diagnose the health 503 separately from a 401 and fix the cause without disabling auth; (3) separate startup from seed in the launcher and make startup fail on an identity mismatch; (4) prove one real `General Assistant -> Pusat Ilmu -> General Assistant` handoff with an active-SOP citation the Owner can reopen with audit trail. Use [configuration](../configuration.md) for the runtime profiles and [OWNER-EXECUTION-ALIGNMENT.md](OWNER-EXECUTION-ALIGNMENT.md) for the crosswalk.
- **No new product code, engine, dependency or paid provider is authorized by a planning document.** The three specialist roles (Independent QA, Market Intelligence, Growth & Content) remain proposals; do not register Bots or create grants for them before the live handoff and permission tests pass. The target of 11 profiles is a design target, not current headcount.
- **BASE-01 / BASE-02 / REA-01 / REA-02 are all `done`.** No reset, clean, stash, mass staging or commit without separate authorization. Re-enumerate before any approved checkpoint.
- Read ALIGNMENT.md, WORKSPACE-MAP.md and legacy-requirements.json. Never resume old Superpowers SDD queues or historical handoffs; no separate task status there.

## Known blockers / previous findings
Model policy and provider fallback allowlist enforcement, paid default when no policy, cloud model verification timestamps not live, default permissive computer policy / raw socket egress, shared computer isolation, multi-company limitations. Migration docs drift: journal now 0092; migration 0092 not integration-tested per 2026-11-19 historical report. No fresh app runtime/full suite/desktop build/production verification in this documentation session. Earlier 261 tests passed per report only. OpenBot license PolyForm-Noncommercial-1.0.0. 254 catalog checksum matches index but no live connection. No full REA coverage.
Existing .kilo board and handoffs untouched. Existing CODEOWNERS upstream names need owner verification; remote rules checked read-only on 2026-11-21, main found unprotected / rulesets empty. Project docs/guard created locally, not committed or pushed. Two new handoff files added: BASE-02-2026-11-21.md and evidence receipt base-02-baseline-gates-2026-11-21.md.
Per-card handoff: copy templates/HANDOFF-TEMPLATE.md to handoffs/<card>-<date>.md; update this file with exact next action, reviewed base, links and blockers, not chat narrative.

## Evidence
- evidence/md-alignment-2026-11-23.md — 23 November Markdown instruction reconciliation, link scan and contract checks (documentation only; independent review pending).
- evidence/engineering-os-init-2026-11-20.md ? historical initialization receipt.
- evidence/workspace-alignment-2026-11-20.md ? alignment verification (not product tests).
- evidence/manus-expansion-2026-11-20.md ? scope addition and structural verification; no product tests.
- evidence/base-01-working-tree-2026-11-20.md ? expanded inherited-tree inventory, independent proposal review and owner-reviewed checkpoint sequence; no product tests or commits.
- evidence/rea-01-discovery-2026-11-20.md ? bounded static discovery and native evidence; REA-01 blocked for complete acceptance, no runtime or parity proof.
- evidence/base-02-baseline-gates-2026-11-21.md ? BASE-02 evidence receipt, 2026-11-21.
- handoffs/BASE-02-2026-11-21.md ? BASE-02 handoff, 2026-11-21.

## Post-Manus verification update (after BASE-01 acceptance and BASE-02 verification initiated)
Fresh canonical state: 109 capability records and 154 cards; 116 child scopes remain draft; BASE-01 done/owner accepted, BASE-02 `verified` (independent reviewer `ses_e01c7cd2affeNH94owj2r4tEzL` completed read-only review with SPEC COMPLIANCE PASS / QUALITY APPROVED; all prior findings addressed, no new Critical/Important issue), REA-01 blocked. All 109 features and 24 legacy workstreams remain unverified. Actual Bot HEAD remains 92e0037062505ec6b694c57017bef9f214c65182; post-edit working state 93 tracked changes and 229 untracked status entries. New guard checks protect minimum acceptance and dependency edges for all 154 cards and include implicit epic/child completion edges. No app implementation or task acceptance changed. See evidence/post-manus-workspace-recheck-2026-11-20.md. BASE-01 is recorded done; recheck inherited worktree ownership and review before parallel implementation. Do not infer CI/release readiness.

</details>
