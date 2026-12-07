# GANGNIAGA Engineering OS — Start here

> **Mulakan dengan rujukan yang betul.** [Handbook pembaca](../handbook/README.md) menerangkan cara guna produk; [Status ciri](../handbook/status.md) menerangkan apa yang disahkan. Untuk kerja kejuruteraan, teruskan di sini dan [HANDOVER](HANDOVER.md). Keutamaan kerja datang daripada [board](kanban.json) serta penugasan yang sah, bukan contoh dalam handbook.

**Current mandatory concept:** Read [CURRENT-PRODUCT-CONCEPT.md](CURRENT-PRODUCT-CONCEPT.md), [ADR 0006](adr/0006-remove-creative-studio.md), [ADR 0007](adr/0007-niaga-pixel-identity.md), [acceptance crosswalk](CONCEPT-ACCEPTANCE-CROSSWALK.md), and applicable character, UI and Living Agent specs. Read [ADR 0008](adr/0008-current-concept-contract-reconciliation.md) for scope reconciliation and release gates. A recorded decision is not evidence that every feature is live.

**Current owner execution interpretation (29 November 2026):** Read [Owner execution alignment](OWNER-EXECUTION-ALIGNMENT.md) for the CEO, Company Brain, Data Fabric, Kilo and runtime crosswalk. It supplements, not replaces, locked contracts and the live board.

For the Owner workspace, check [runtime identity](../configuration.md) before following the [CEO workforce and knowledge pilot](CEO-ORCHESTRATION-PLAN.md). Release work follows the [canonical board](kanban.json).

> **Historical READY status.** The 20 November READY instruction in the locked Manus plan is historical. Use the [live board](kanban.json) and [current handover](HANDOVER.md) when selecting a card.

**Alignment update (20 Nov):** Read [WORKSPACE-MAP](WORKSPACE-MAP.md) and [ALIGNMENT](ALIGNMENT.md) before other plans. The full Kilo audit and original 24 workstreams are mapped in legacy-requirements.json. PARITY:F01 through F109 are canonical feature IDs (F01-F60: OpenBot baseline; F61-F109: Manus expansion). LEGACY:F01-F05 and original A/B/C/R/I IDs belong to a separate namespace for the 24 inherited workstreams. All original acceptance remains binding. Ignore historical execution queues; use only kanban.json for active parity state. The 79-, 95-, 146-, 154-, 158-, 164- and 167-card totals are historical snapshots. Read kanban.json for the current count. Read MANUS-EXPANSION.md and ADR 0002 (owner-approved expansion). The original PARITY:F01-F60 are retained; PARITY:F61-F109 add owner-approved Manus capability families. No feature ID may be silently removed or renumbered. MEX-01 is scoped discovery after REA-02; MEX-02 is `done` on the live board and no longer gates implementation.
Scope: GangNiagaBot, with explicit sibling contracts. This is the ACTIVE entry point; dated board/handover values are historical observations, not live task state.

**New agent: follow an explicit owner/coordinator-assigned card first; otherwise use the coordinator's live Kanban selection procedure. Read the applicable contract and make a bounded, testable code/evidence change only after authorization and scope confirmation. Never substitute your own task, create a new roadmap, or stop solely because zero cards are READY.** This directory is the canonical project control plane for Full Parity. It complements the existing workspace AGENTS.md, app/PRODUCT.md, docs/architecture.md, and docs/feature-ownership.md; it does not supersede their safety constraints. Product owner instructions in the current task take precedence; material changes still require a recorded decision.

## Required reading order (no internet research needed to begin)
1. [PROJECT-CONSTITUTION](PROJECT-CONSTITUTION.md) — mission, scope, immutable constraints.
2. [ARCHITECTURE](ARCHITECTURE.md) — approved baseline and adapter boundaries.
3. [ROADMAP](ROADMAP.md) and [KANBAN](KANBAN.md) — dependency order; machine status in kanban.json only.
4. [HANDOVER](HANDOVER.md) — current baseline and exact next task.
5. [FEATURE-PARITY](FEATURE-PARITY.md) — feature IDs and acceptance; canonical registry feature-registry.json.
6. [ENGINEERING-PLAYBOOK](ENGINEERING-PLAYBOOK.md), [VERIFICATION](VERIFICATION.md), [SECURITY](SECURITY.md).
7. [TOOLS](TOOLS.md): only task-specific skills/tools. Read nearest repo/subdirectory AGENTS.md.
8. For UI only read [DESIGN-SYSTEM](DESIGN-SYSTEM.md); for changes to boundaries [CHANGE-CONTROL](CHANGE-CONTROL.md).

## Bootstrap

**Fast execution path:** read workspace/repository AGENTS.md, SESSION-PROMPT.md, the live kanban.json and HANDOVER.md; inspect the selected task and exact source/tests; verify guard and working tree; obtain coordinator ownership, then implement. Read additional docs as relevant; constitution, architecture and safety gates remain binding. If no READY card, inspect dependency-satisfied P0 backlog and coordinate safe promotion according to SESSION-PROMPT.md. Never self-promote or bypass dependencies.

From GangNiagaBot:
- Run git status --short, git branch --show-current, git rev-parse HEAD, git log -5 --oneline.
- Run node docs/project/check-project.mjs. Inspect any discrepancy; do not repair by changing requirements.
- Compare actual worktree with HANDOVER and evidence. Inspect scripts in package.json before running anything.
- If the owner/coordinator assigned an exact card ID, validate and handle that card first; do not switch tasks silently. Otherwise pick the highest-priority eligible READY card. Read acceptance, dependencies, allowed paths and prohibited changes. If there is no READY card, follow SESSION-PROMPT.md section 2: inspect dependency-satisfied P0 backlog candidates, confirm scope with coordinator and promote only through the established review procedure; otherwise perform a bounded read-only unblock step. Never invent work or bypass approvals.
- Do not hardcode BASE-01 as the first task: it was marked done in the 21 November snapshot. Recheck live Kanban and Git before work. Do not create worktrees from HEAD until inherited changes are preserved and reviewed. Never reset, stash, mass-stage or clean inherited work.
- Claim one card with owner + branch + worktree + base SHA + time before modifications. Coordinator serializes edits to kanban.json.
- Test first where practical; verify; update handoff + card; do not claim merge/deploy from local success.

## Source of truth
Constitution = product requirements; ADRs = architectural decisions; feature-registry.json = capability inventory and evidence status; kanban.json = parity task state; HANDOVER.md = current entry/resume pointer; evidence/ = redacted reproducible results. Markdown views explain, not independently track status. Historical .kilo/kanban/board.json remains legacy work tracking; do not duplicate parity status there. Source code establishes implementation, fresh tests establish behavior. Disagreement triggers a blocker, not silent rewrite.

Use [SESSION-PROMPT](SESSION-PROMPT.md) when starting a different agent. No agent may self-authorize a product pivot, remove acceptance, or certify its own work without evidence.


## Contract lock and bootstrap
Use BOOTSTRAP.ps1 for a read-only Windows preflight. contract-lock.json records hashes of locked project documents and initial feature titles/acceptance; check-project.mjs rejects accidental changes. Update only by owner-reviewed ADR and independent review, never by an agent to silence the guard. A protected GitHub branch and protected lock/guard/workflow are needed for real enforcement. RELEASE-CHECKLIST.md is the final release gate.

## Post-Manus contract guard
Run the self-test when changing governance: node docs/project/check-project.mjs --self-test. Minimum task acceptance, dependencies, feature mappings and task identity are locked for the 154 baseline task minima; live `kanban.json` holds the current card count and `feature-registry.json` the current feature records — derive both from the JSON or run `node docs/project/check-project.mjs --board` rather than copying a number. Read WORKSPACE-MAP.md and MANUS-EXPANSION.md; original and expansion scope remain in the same board. A structural pass does not replace real testing, independent review or branch protection.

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

The document coverage register distinguishes active, protected, historical and proposed records. Protected instructions already route here. Candidate specs do not change security, scope, runtime or acceptance.

Related: [OWNER-EXECUTION-ALIGNMENT.md](OWNER-EXECUTION-ALIGNMENT.md), [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md), [DOCUMENTATION-COVERAGE.md](DOCUMENTATION-COVERAGE.md).
