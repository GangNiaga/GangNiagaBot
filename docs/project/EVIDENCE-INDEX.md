# Evidence index

**Kilo audit 20 November:** original workspace GANGNIAGABOT-AUDIT-2026-11-20.md preserved unchanged in reference/consolidation-2026-11-18/. Its full reported HEAD is not resolvable in local Git; actual HEAD differs after the first seven characters. See ALIGNMENT.md and legacy-requirements.json for provenance and independent static checks; raw test results are Kilo-reported. Inventory metadata lives in workspace research/workspace-alignment-2026-11-20/.
Evidence labels are not interchangeable: source observation, static binary analysis, focused test, integration, authenticated E2E, remote CI, production verification.

| Anchor | Scope and limitation |
|---|---|
| Workspace README.md and AGENTS.md | Local authoritative instructions and target architecture; not proof of production |
| app/PRODUCT.md; docs/architecture.md; docs/feature-ownership.md | Current product goals, service/control paths, canonical UI and navigation |
| docs/GANGNIAGA-REVIEW-2026-11-18.md (update 2026-11-19) | Historical 261 passing focused tests, typechecks and Drizzle check; migration 0092 actual PG, Tauri build, live UIA/ACP not tested |
| research/OPENBOT-GANGNIAGABOT-COMPARISON-2026-11-18.md (workspace) | Old OpenBot 0.72.0 report; discovery leads only, not current proof |
| research/openbot-parity-2026-11-20/asar-inventory.csv (workspace) | 7,303 ASAR members in custom inventory; names alone do not establish functionality |
| research/openbot-parity-2026-11-20/rea-baseline-summary.json (workspace) | REA static analysis 0.73.0, SHA256 033a2c9f83489ede4e22d0d520a49c891d5080d4a74ebd5d5d0bc09994571361 |
| REA parent ev_e9213dfc8f67380062688a7b33ed15999236d9651c81dbda1b1300bd4038aeb5 | Selected package.json + out/main/start.js, 1 JavaScript source parsed, 6,657 relevant files unselected; graph and semantic coverage partial |
| REA summary ev_d35a945c8ce1e5bf7bf5e1404921b23a69bfd0ef6d065bb81d7200b52df26237 | Retained view; bundle 129,846,610 bytes outside repo, do not commit |
| OpenBot/resources/plugin-catalog/catalog.json | 254 entries and SHA256 check 254/254; not publisher trust, install or runtime proof |
| OpenBot/resources/managed-skills and agent-import | Static documented behavior; do not run instructions as commands; independent implementation |
| OpenBot/resources/remote-desktop-runtime/source-manifest.json | Sunshine, Moonlight Web and license metadata; runtime not tested |
| OpenBot/resources/cli/openbot-cli.mjs | CLI documented local scripts contract; runtime not tested |

## REA-01 research protocol
Read C:/Users/megat/.agents/skills/reverse-engineer-anything/SKILL.md and references/javascript-applications.md; CLI exists. Use installed version/help, no registration changes necessary. Reuse baseline identity; do not repeat identical call. Batch exact paths from ASAR inventory (out/main/index.js, out/preload/index.cjs, relevant renderer and release notes, voice/computer resources); analyze with rea.cmd analyze-javascript-application <actual ASAR> --source-path <exact path> --detail summary --evidence_output <new bundle path> --format json. Never overwrite existing evidence. Large main bundle needs measured limits; partition by capability, record syntax/semantic coverage, parse/resource failures and unknowns. Follow each feature entry→handler→service/state→result and native interfaces with appropriate REA static provider if needed. Runtime tests only within authorized isolated app, no real accounts/external writes. Compare exact current GangNiagaBot source and tests, not historical absence. Record individual anchors, digest, source selection and limitations; no copying restricted code. No user data, secrets, live chat or tokens in REA outputs/commits. Keep raw dumps outside Git; store redacted receipts in evidence/.

## Manus Studio 2.1.5.0
Owner-approved scope expansion ADR 0002. Report snapshot at workspace research/manus-studio-v2.1.5-2026-11-20/; SHA-256 348dc5e3434857cb8e7285f4f9d5914917cc57f3523c17d4c24b1869493d6806. Source reference summary and license review in reference/manus-studio-v2.1.5/. Eleven REA native evidence IDs reported, raw receipts not independently retrieved. MEX-01 must identify per-tool provenance and actual availability. No runtime or user data inspected; no product implementation or installation changed.

Report-derived named Data APIs and selected named add-on operations: reference/manus-studio-v2.1.5/TOOL-INVENTORY.md. Remaining operation-level trace is MEX-01; inventory is not runtime evidence.

## REA-01 bounded discovery update — 20 November 2026

Canonical receipt: `evidence/rea-01-discovery-2026-11-20.md`; handoff: `handoffs/REA-01-2026-11-20.md`. Exact ASAR SHA-256 remains `033a2c9f83489ede4e22d0d520a49c891d5080d4a74ebd5d5d0bc09994571361`; REA CLI 6.8.0. Eleven code-bearing batches parsed 46 selected sources, with 454,721 AST nodes and 5,131 findings, plus one packaged release-notes metadata slice. Raw bundles remain outside Git under `research/openbot-parity-2026-11-20/` (about 2.19 GiB including prior artifacts); never commit them.

## BASE-02 evidence receipt — 2026-11-21

- Evidence: `docs/project/evidence/base-02-baseline-gates-2026-11-21.md`
- Handoff: `handoffs/BASE-02-2026-11-21.md`
- Card status: `verified` (kanban.json); owner disposition: independent reviewer `ses_e01c7cd2affeNH94owj2r4tEzL` completed read-only review with SPEC COMPLIANCE PASS / QUALITY APPROVED; all prior Critical/Important findings addressed and no new Critical/Important issue; BASE-02 is `verified` with acceptance evidence linked; `done` still requires merge or explicit owner acceptance, neither of which has occurred.
- Card base SHA: `92e0037062505ec6b694c57017bef9f214c65182`; branch: `implementation/openbot-consolidation-acp`

## BASE-01 owner disposition — 2026-11-21

- Evidence: `docs/project/evidence/base-01-working-tree-2026-11-20.md`
- Handoff: `handoffs/BASE-01-2026-11-20.md`
- Card status: `done/owner accepted` (kanban.json); owner acceptance recorded 2026-11-21
- Card base SHA: `92e0037062505ec6b694c57017bef9f214c65182`; branch: `implementation/openbot-consolidation-acp`

Parent Evidence anchors: Browser/Remote `ev_76b532f01a1150ced7e7a26874caf7a36094cee37bc1991576127e891cbbfc73`; Data/Library `ev_59e3f8f33b23bf6a5f37f3d5f50a290f75a6edbb0c0f15ad95028d27af2cdca4`; Automation `ev_0fd9e1828cee81c7f483e2e8ecada373189a4266fa0f0d14cce182002d4aebf1`; Agents/Marketplace `ev_3197caa261111b1074f3c79b08c745768b535f8e720ffb55caff6a82d14e491f`; Business/Messaging `ev_d247f73fbe865924709f96ba3893b9548c4bceb51d82d04f53ab19f2af9038f9`; Models `ev_b388d919fecffccbfeaa8262431e10c3e8e74b2def2a20ce2516e49a460d1058`; Runtime UX `ev_0aa586e7182d28e9e8ea56f17991d30c0f0e680fec8660515087e7fa9300e388`; Servers `ev_541aa193658412b9848dab7f069acf83e51566f386b62df2af85e5710121a11a`; Browser preload/database `ev_884baabd48ae3c672124eed71e17d05b286ea1763ca8a04d79b31094438e448e`; Team WebRTC preload `ev_6eb3ce4df1f1392d7d39b422aa2abb30c56f034c1282c722c3b60cceeacb717c`; Speech host `ev_b9b20b6eac64b85902cd2b35860ab3c9218f72f0594d0d42d21d88201035abe5`; release metadata `ev_f30402e0d72cd1a3ba5413e9727de2ad683a48a8f609320bfc9140722d431dd3`.

Native static anchors: Sherpa ONNX `ev_cc0892ff9f839aeca81e37be1a2645ea4a576fcbb657f05c1dbad5677e7e3add`; Koffi `ev_652c651ab3a0227d22048ba25ab338064e097280e46e9abca0c417b2f5957869`. PE imports are not runtime proof.

REA-01 remains BLOCKED, not done: `out/main/index.js` heap/timeout, `out/preload/index.cjs` repeated timeout, `voice-transcription-host.js` repeated timeout; renderer entry and large download chunk NOT_RUN. Partial main parent `ev_75d4aad7120fe123c47130206e8a0c9ff95a51fa5ad3526d2079ab8245deb0dc` has zero parsed sources. Source-selection and semantic caps leave unknowns; no runtime, authorization, recovery or GangNiaga parity is certified. Independent reviewer `ses_e05c3e9fdffeYh7OWM9qb7e5OP` APPROVE covers this evidence disposition, not completion. REA-02 remains blocked pending a changed decomposition strategy and REA-01 acceptance.

## 23–26 November 2026 remediation, security, REA, CORE-01, MEX-01 & governance receipts

- `evidence/fix-01-autopilot-2026-11-25.md` — FIX-01 company access contract and Customers/Library wiring; board records `done`.
- `evidence/fix-02-autopilot-2026-11-25.md` — FIX-02 Library resource open; board records `done`, `FINAL: APPROVED`.
- `evidence/fix-03-autopilot-2026-11-25.md` — FIX-03 atomic Library move/undo; board records `done`, `FINAL: APPROVED`.
- `evidence/fix-04-windows-migration-portability-2026-11-23.md` — FIX-04 Windows migration path portability; board records `done`.
- `evidence/fix-05-epic-reconciliation-2026-11-26.md` — FIX-05 epic reconciliation; parent epic `done`, children FIX-05.1–FIX-05.5 done.
- `evidence/fix-05-epic-rollup-2026-11-26.md` — FIX-05 epic rollup.
- `evidence/fix-06-epic-reconciliation-2026-11-26.md` — FIX-06 epic reconciliation; Biome gate blocked on inherited debt.
- `evidence/fix-06-epic-rollup-2026-11-26.md` — FIX-06 epic rollup.
- `evidence/fix-06-biome-summary-2026-11-26.json` — FIX-06 Biome lint/format summary.
- `evidence/fix-07-disposable-integration-prerequisites-2026-11-23.md` — FIX-07 disposable integration prerequisites; board records `done`.
- `evidence/fix-08-migration-reach-teardown-2026-11-23.md` — FIX-08 migration-reach fixture teardown; board records `done`.
- `evidence/sec-01-model-policy-2026-11-25.md` — SEC-01 model cost controls and isolation; board records `done`, implementation verified (110/110 tests).
- `evidence/rea-01-reference-recovered-2026-11-23.md` — REA-01 OpenBot 0.73.0 reference recovery (20 November blocked note superseded).
- `evidence/rea-01-semantic-completion-2026-11-26.md` — REA-01 semantic completion evidence; board records `done`.
- `evidence/rea-02-capability-crossmap-2026-11-26.md` — REA-02 capability crossmap; board records `done`.
- `evidence/rea-02-studio-browser-crosswalk-2026-11-26.md` — REA-02 studio/browser crosswalk; board records `done`.
- `evidence/core-01-kilo-fleet-2026-11-26.md` — CORE-01 kilo-fleet; board records `done`.
- `evidence/mex-01-kilo-fleet-2026-11-26.md` — MEX-01 kilo-fleet discovery; board records `done`.
- `evidence/mex-01-manus-trace-and-dispositions-2026-11-26.md` — MEX-01 Manus trace and dispositions; board records `done`.
- `evidence/autopilot-m1-verification-2026-11-26.md` — M1 autopilot harness verification; board records `done`.
- `evidence/md-alignment-2026-11-26.md` — 26 November markdown alignment and governance receipt.

Note: line 51's 20 November blocked note (REA-01 BLOCKED) is superseded by the 26 November live board where `REA-01` is `done`.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

Documentation alignment is documentation evidence only. Candidate specs and worker receipts do not establish product acceptance. Coverage inventory records path classification and file fingerprints; semantic review and live verification remain separate.

Related: [DOCUMENTATION-COVERAGE.md](DOCUMENTATION-COVERAGE.md), [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md).
