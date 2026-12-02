# ADR 0008 — Current concept contract reconciliation

**Exact candidate, 2 December 2026:** This draft branch applies the three repository contract pointers and corresponding normalized digests, records ADR 0006 exclusions, and proposes RET-01 as the narrow substitute for MCR-01 in REL-01. All original requirements and MCR historical records remain; all nine new scoped tasks are backlog. No active checkout, release, or independent review changed. Workspace AGENTS candidate remains local. Merge only after independent review and complete exact-revision CI. The clean main baseline is missing the locked reference manifest and 333 referenced evidence/handoff files; draft alone cannot remedy that baseline.

Date: 2026-12-02 MYT.
Status: **Proposed protected-file reconciliation; independent review and exact-diff approval pending.** Existing owner-approved NIAGA/PIXEL, THE GANG and ADR 0006/0007 remain effective; this record does not grant new authority.
Owner direction: latest conversation requests finish remaining alignment so agents do not misunderstand the changes.

## Context
Protected AGENTS.md, DESIGN-SYSTEM.md and ARCHITECTURE.md predate the current concept. They are still valid for identity, security, architecture and acceptance; old visual references and unqualified parity wording need explicit precedence. Workspace AGENTS.md also retains historic expansion language. Existing bootstrap, CURRENT-PRODUCT-CONCEPT.md and task-specific supplements are already active.

## Decision proposed
Add concise current concept precedence and pointers to the four instruction/contract files, preserving existing content, skins, permissions, architecture, source topology and locked acceptance. Candidate review package is located in the workspace Master-Execution-Tracker/current-concept-protected-review-20261202 directory, with exact before/after hashes and unified diff. This is not an applied contract or self-relock. Existing Claude, Gemini and Copilot entries already point to AGENTS/START-HERE; no duplicate specification needed.

## Exact candidate dependency and acceptance reconciliation
The old MCR-01 edge is replaced only for the exact six owner-excluded F94–F99 records with RET-01. RET-01 must complete technical retirement verification independently. REL-01 retains every other dependency and original acceptance hash and gains explicit backlog gates PIX-01–03, LIVE-01–03, CEO-01 and OPR-01. These map existing features, create no new feature IDs and cannot be treated as accepted or automatically dispatched before review. The candidate guard verifies the exact owner approval, all seven retired cards, and the replacement dependency; regression tests reject missing/reintroduced/incorrectly approved retirement and unrelated missing parent gates. No waiver of actual evidence, CI, release or permissions.

## Alternatives and consequences
Retain only indirect START-HERE pointer (less explicit); replace entire contract (unnecessary and unsafe); additive explicit references (preferred). No runtime migration, dependency changes, paid provider, production operation or scope expansion. F94–F99 retired dedicated Studio; preserve shared capabilities. New approved outcomes overlap existing cards per CONCEPT-ACCEPTANCE-CROSSWALK.md, but their additional acceptance needs exact reviewed mapping before canonical mutations. REL-01 remains gated.

## Verification and rollback
Review exact diff against owner decisions and existing protections. Review all changed document digests using guard's newline-normalized SHA-256; only update corresponding lock entries in separate owner-reviewed ADR PR after review. Preserve every other lock, requirement, mapping and dependency. Do not edit the guard or fabricate a signature. Recheck diff, guard self-test, board, entry prompts and actual isolated agent reading. Rollback candidate by leaving active protected files untouched. No production deployment or push authorized by this ADR.

## Review follow-up — 2 December 2026

Baseline documentation recovered in commit 51b4cf13b219bbdbe275f2bc28384d1a799b8c8c (344 files; clean checkout project guard PASS; GitHub Project contract workflow success). Independent read-only Codex focused review returned CHANGES_REQUIRED: require the retirement replacement dependency exclusively and preserve exact historical card status. Both findings corrected in the candidate guard; four additional negative tests pass. A fresh independent verdict is required for this revision. Full CI reports format, agent-computer typecheck and test-shard failures in the application baseline; do not merge while failing. No production readiness claim. Original artwork bytes remain pending transfer.
