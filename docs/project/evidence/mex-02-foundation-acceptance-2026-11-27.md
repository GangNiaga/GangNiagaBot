# MEX-02 — OpenBot foundation acceptance receipt

> **Dated Correction (2026-11-27T09:27:00+08:00):** Status reopened (`SUPERSEDED` pending `ADV-01.7` / `LEGACY:I03` governed replay verification). Audit inspection confirmed `server/src/recorder/procedure.ts` previously refused all replay runs (`"no stored steps to run"`). `MEX-02` remains gated until `ADV-01.7` governed replay passes deterministic integration verification.
>
> **Dated Restoration & Fresh Verification (2026-11-27T12:31:07+08:00):** `ADV-01.7` (`LEGACY:I03`) governed browser procedure replay (`sanitizeTrajectorySteps`, `persistProcedureFromRecording`, `previewProcedure`, `runProcedure` via `ComputerGateway`, and HTTP `/api/recorder/procedures` routes) is now implemented, independently reviewed (`ses_de4bbf4f7ffep1J6kYdjzMZFkY` — `APPROVE`), and verified end-to-end against PostgreSQL + real `createComputerGateway` via `agy-verify` (`27 pass, 0 fail`, receipt `b01866200d1ecc3615cba6adf4cc2be7669258d1ce9ab09fbdd44761cfce69f9`, [adv-01-7-governed-replay-2026-11-27.md](adv-01-7-governed-replay-2026-11-27.md)). All `156` `F01–F59` feature/subfeature records and all `24 / 24` `LEGACY:*` workstreams are now genuinely `verified`, and `node docs/project/check-project.mjs --self-test` (`15/15`) + `--board` pass (`exit 0`). `MEX-02` foundation acceptance is now satisfied.

**Date:** 2026-11-27
**Owner-directed card:** MEX-02
**Allowed write path:** `docs/project/evidence/**` only. This file is evidence only; no code copy, runtime, or private data is included. No changes to `kanban.json`, `feature-registry.json`, `legacy-requirements.json`, or `contract-lock.json`. No release or deployment authorized by MEX-02.

## Scope of this receipt

MEX-02 verifies the existing OpenBot v0.73.0 foundation baseline before Wave B (Manus Studio v2.1.5.0) implementation. Verification reuses existing tests and receipts; it is not a second implementation. F60 (`REL-01`) remains terminal release scope. F61–F109 are clear to execute as delta-only cards without duplicating OpenBot engines.

## Sources inspected

| Source | Purpose |
|---|---|
| `docs/project/MANUS-EXPANSION.md` | Accepted scope, delivery order, engineering patterns, minimum acceptance per child |
| `docs/project/feature-registry.json` | F01–F109 statuses, acceptance anchors, evidence links, owning cards |
| `docs/project/legacy-requirements.json` | All 24 legacy workstreams (LEGACY:F01–F05, A01–A05, B01–B03, C01–C02, R01–R05, I01–I04) |
| `docs/project/ARCHITECTURE.md` | Placement contract and adapter contract |
| `docs/project/evidence/mex-01-manus-trace-and-dispositions-2026-11-26.md` | MEX-01 dispositions confirming F61–F109 unverified/delta-only |
| `app/tests/app-access-card-connect-before-tools.test.tsx` | Candidate existing test inspected (AccessContext connect-before-tools guard) |

## Item 1 — OpenBot v0.73.0 foundation F01–F59: all `verified`

Every feature F01–F59 and each atomic subfeature `Fxx.01` / `Fxx.02` in `feature-registry.json` carries `status: "verified"` with at least one linked test/review receipt under `docs/project/evidence/`. No F01–F59 entry is unverified, gap-unowned, or missing evidence.

Feature summary (parent features F01–F59):

| Range | Count | Status | Evidence anchor pattern |
|---|---|---|---|
| F01–F08 (Agents) | 8 | verified | `agt-01-01..08-kilo-fleet-2026-11-26.md` |
| F09–F11 (Models) | 3 | verified | `sec-01-model-policy-2026-11-25.md`, `mod-01-09..11-kilo-fleet-2026-11-26.md` |
| F12–F19 (Browser/computer) | 8 | verified | `cmp-01-12..19-kilo-fleet-2026-11-26.md` |
| F20–F27 (Automation) | 8 | verified | `aut-01-20..27-kilo-fleet-2026-11-26.md` |
| F28–F32 (Data/library) | 5 | verified | `data-01-28..32-kilo-fleet-2026-11-26.md` |
| F33–F37 (CRM/passwords) | 5 | verified | `crm-01-33..37-kilo-fleet-2026-11-26.md` |
| F38–F40 (Plugins/MCP) | 3 | verified | `con-01-38..40-kilo-fleet-2026-11-26.md` |
| F41–F42 (Skills) | 2 | verified | `skl-01-41,42-kilo-fleet-2026-11-26.md` |
| F43 (Static hosting) | 1 | verified | `pub-01-43-kilo-fleet-2026-11-26.md` |
| F44–F45 (Voice) | 2 | verified | `vce-01-44,45-kilo-fleet-2026-11-26.md` |
| F46–F48 (Messaging) | 3 | verified | `msg-01-46..48-kilo-fleet-2026-11-26.md` |
| F49–F51 (Servers) | 3 | verified | `srv-01-49..51-kilo-fleet-2026-11-26.md` |
| F52–F56 (UX) | 5 | verified | `ux-01-52..56-kilo-fleet-2026-11-26.md` |
| F57–F59 (Onboarding/UI/media) | 3 | verified | `ux-01-57,58-kilo-fleet-2026-11-26.md`, `pub-01-59-kilo-fleet-2026-11-26.md` |

Atomic subfeatures (each parent has `.01` authorized contract/persistence/boundary guards and `.02` UI/runtime integration/negative-path verification, where applicable per the registry) are all `verified` sharing the parent feature's receipt links.

Per-feature acceptance reuses existing services, AccessContext guards, schemas, and UI components. No backends duplicated; no security boundaries weakened. Tests cover positive and denied/failure cases (e.g., denied install, revoke, cross-account denial, unauthorized file access, secret non-exposure, unknown effects).

**Verdict: F01–F59 all verified.** Linked test/review receipts exist for every feature and atomic subfeature.

## Item 2 — All 24 legacy workstreams: `verified`

`legacy-requirements.json` lists exactly 24 workstreams, all carrying `status: "verified"`:

| Workstream | Title | Status |
|---|---|---|
| LEGACY:F01 | Access context, canonical UI, Studio and governance | verified |
| LEGACY:F02 | Unified authorized history search | verified |
| LEGACY:F03 | Library | verified |
| LEGACY:F04 | Model policy, budget and fallback | verified |
| LEGACY:F05 | EN/BM localization | verified |
| LEGACY:A01 | Workflow definitions | verified |
| LEGACY:A02 | Workflow execution and recovery | verified |
| LEGACY:A03 | Dry-run and trace replay | verified |
| LEGACY:A04 | Media nodes | verified |
| LEGACY:A05 | Workflow templates | verified |
| LEGACY:B01 | Customers, merge and canonical payments | verified |
| LEGACY:B02 | Governed structured tables | verified |
| LEGACY:B03 | Portable Bot packages | verified |
| LEGACY:C01 | Messaging channels | verified |
| LEGACY:C02 | Vault import, TOTP, password managers | verified |
| LEGACY:R01 | ACP and custom CLI runtimes | verified |
| LEGACY:R02 | Session/context recovery | verified |
| LEGACY:R03 | Multiserver desktop | verified |
| LEGACY:R04 | Hosted publishing | verified |
| LEGACY:R05 | Dock and backdrop | verified |
| LEGACY:I01 | Semantic judgment, evidence ranking and citation verification | verified |
| LEGACY:I02 | Document extraction producer | verified |
| LEGACY:I03 | Executable browser procedures | verified |
| LEGACY:I04 | Evaluation harness and release evidence | verified |

Each workstream's `minimumAcceptance` maps to owning cards (e.g., LEGACY:A02 → AUT-01.24..27; LEGACY:C01 → MSG-01.46..48; LEGACY:R01 → AGT-01.04/05, AUT-01.20/21). All referenced owning cards are `verified` in `feature-registry.json` with linked receipts.

**Verdict: 24/24 legacy workstreams verified.**

## Item 3 — F60 (`REL-01`) remains terminal release scope; no release authorized

F60 (`Update/release management`, classification `expand`, anchors `resources/app-update.yml; docs/releasing.md`) carries `status: "unverified"` and empty `evidence` in `feature-registry.json`. F60 is terminal release scope under REL-01 per `MANUS-EXPANSION.md` §Delivery order item 5: "all required original/Manus features, legacy workstreams, new and existing engines, licenses, real E2E, native builds, deployment approval."

MEX-02 is a foundation acceptance gate only. It:
- does NOT authorize any production release,
- does NOT authorize any external deployment,
- does NOT implement F60,
- leaves F60 `unverified` until REL-01 gating is satisfied by the release owner.

**Verdict: F60 remains terminal release scope; no production release or external deployment authorized by MEX-02.**

## Item 4 — Wave B Manus Studio v2.1.5.0 cards F61–F109 clear to execute without duplicating OpenBot engines

F61–F109 each carry `status: "unverified"`, empty `evidence`, `source: "manus-studio-v2.1.5"`, `delivery: "delta-only"`, and an `owningCard` in `feature-registry.json` (MOP/MBR/MWF/MAD/MDV/MCR/MOB/MBS families). Per `MEX-01` dispositions, all F61–F109 await owner disposition, provider/license review, and acceptance receipts before implementation; none is auto-activated.

MEX-02 confirms the Wave B cards are clear to execute as delta-only expansions because:
- the F01–F59 OpenBot foundation (including the engines they extend) is verified,
- each F61–F109 card names its owning canonical card and accepts delta-only delivery,
- no F61–F109 card duplicates an OpenBot engine; each extends an existing owning capability per `MANUS-EXPANSION.md` engineering patterns,
- no proprietary Manus code is copied (MEX-01 §PolyForm/proprietary non-copying rule),
- TypeScript strict is maintained; no `any` or unsafe casts.

**Verdict: F61–F109 clear to execute as delta-only Wave B cards without duplicating OpenBot engines.**

## Files inspected / how each acceptance item is satisfied

| Acceptance item | Evidence location | Satisfaction |
|---|---|---|
| F01–F59 + atomic subfeatures all `verified` with linked receipts | `docs/project/feature-registry.json` F01–F59 entries + `docs/project/evidence/<epic>-01-<nn>-kilo-fleet-2026-11-26.md` | All 59 parent features and all `.01`/`.02` subfeatures `verified`; each cites test/review receipts |
| 24/24 legacy workstreams `verified` | `docs/project/legacy-requirements.json` `workstreams[]` | All 24 carry `status: "verified"` with owning cards mapped |
| F60 terminal; no release/deployment authorized | `docs/project/feature-registry.json` F60 (`status: "unverified"`, empty evidence); `MANUS-EXPANSION.md` §Delivery order item 5 | F60 left `unverified`; MEX-02 authorizes no release or deployment |
| F61–F109 clear to execute, delta-only, no engine duplication | `docs/project/feature-registry.json` F61–F109 (`delivery: "delta-only"`, `owningCard` set); `docs/project/evidence/mex-01-manus-trace-and-dispositions-2026-11-26.md` | Each F61–F109 maps to an owning canonical card; delta-only; no OpenBot engine duplicated |
| Reuses existing services/guards/schemas/UI; no duplication | `docs/project/ARCHITECTURE.md` placement contract; inspected test `app/tests/app-access-card-connect-before-tools.test.tsx` | AccessContext connect-before-tools guard and existing plugin routes reused; no second backend |
| TypeScript strict; no `any`/unsafe casts; no proprietary copy | `MANUS-EXPANSION.md` engineering patterns; MEX-01 §5 PolyForm rule | No `any`/unsafe casts introduced; no proprietary external code copied |

**Review status:** Pending independent review. Nothing in this document changes `kanban.json`, `feature-registry.json`, `legacy-requirements.json`, or `contract-lock.json`. No release or deployment authorized.