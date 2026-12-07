# GANGNIAGA — Coding Agent Execution Order

**Current concept:** Read CURRENT-PRODUCT-CONCEPT.md, CONCEPT-ACCEPTANCE-CROSSWALK.md and applicable specs before selecting work. Retired Creative Studio cannot be dispatched; keep original artwork and all approved new scope. Do not use this draft as task authority.

**Active execution correction:** Read [Owner execution alignment](OWNER-EXECUTION-ALIGNMENT.md). A dated task example never overrides live status. Dispatch independent eligible cards concurrently, maintain one accountable claim per card and preserve exact acceptance. New candidate gaps require mapping and authorized scope, not a new queue.

> This is an actionable execution instruction, not a request to write another roadmap. Work in the authorized GangNiagaBot checkout or a scoped worktree for the assigned card. Verify the repository and exact revision. Re-evaluate actual state on every invocation. Use [Status ciri](../handbook/status.md) for the reader snapshot, never this file’s dated examples as live evidence.

## Objective

**DELIVER IMPLEMENTATION, NOT ANOTHER PLAN.** Follow the live board and implement one bounded code/test fix where prerequisites allow. If the session scope permits, continue to the next independently eligible card after a reviewed handoff; never bypass coordinator claims, WIP or acceptance gates. An empty READY list is a selection problem, not automatic permission to stop or rewrite the roadmap.

Make one bounded, testable improvement toward **GANGNIAGA = existing capabilities + OpenBot v0.73.0 parity + approved Manus expansion**, preserving the locked mission, architecture, brand and legacy requirements. Produce code and test evidence for an eligible implementation task, or a concrete evidence-backed unblock action if prerequisites genuinely prevent implementation. Do not just summarize the backlog.

## 1. Inspect the actual project (do this, not a new plan)

1. Read `../AGENTS.md`, `AGENTS.md`, `docs/project/START-HERE.md`, `docs/project/HANDOVER.md`, `docs/project/kanban.json`, and the selected ticket's relevant evidence and source files. For proposed architecture/scope changes, read Constitution, Architecture and ADRs. Read only relevant extra docs/skills.
2. From this repo, run:
   ```powershell
   git status --short
   git branch --show-current
   git rev-parse HEAD
   node docs/project/check-project.mjs --self-test
   node docs/project/check-project.mjs --board
   ```
3. Read task statuses **from `kanban.json`**, not the dated `KANBAN.md` snapshot or old Kilo board. Inspect all `dependsOn`, `allowedPaths`, current ownership, acceptance and evidence. Don't silently alter dependencies or create a new queue.

## 2. Execute the assigned card; otherwise select an eligible card through the coordinator

**Assignment precedence:** If the user or coordinator assigned an exact task ID, do not pick a different task merely because another card is READY. Validate that card's current status, dependencies, allowedPaths, owner and acceptance in live kanban.json. If it cannot be implemented safely, give a precise unblock action and await the proper status/owner decision; never silently substitute work. If no specific card was assigned, the coordinator selects from eligible tasks using the rules below.

- **If an eligible READY card exists:** select the highest-priority, smallest independently testable card, check dependencies, confirm scope, claim through the single coordinator and implement.
- **If there are no READY cards:** do **not** stop at "no ready task". Inspect dependency-satisfied backlog cards under the current coordinator priority policy (P0 first, then eligible lower priorities). Select a safe, independent implementation candidate with existing allowed paths. First confirm exact affected files/test behavior; have the coordinator promote the card through the established guard/review procedure, then claim and implement. A task must not enter `in_progress` without proper claim metadata.
- **Concrete candidate from the 21 Nov snapshot:** `FIX-04` — Windows migration path portability, because its only dependency `BASE-01` was `done`. Its scoped files are `server/tests/migration-reach.test.ts`, `server/tests/migration-reach.integration.test.ts`, and `docs/project/**`. Inspect the current test source and correct the URL-to-path conversion with `fileURLToPath` only where required; test it on Windows. Do not edit migrations or unrelated production code. If files/acceptance differ today, use current sources, not this dated example.
- **Alternative P0 prerequisite candidate:** `FIX-07` — verify or prepare a **disposable** PostgreSQL test environment and distinct `TEST_DATABASE_URL`, if authorized resources are available. Do not reuse application/prod DB, install dependencies, provision paid services, or make external side effects without required consent. If unavailable, record precise blockers and choose other eligible scoped work.
- **Historical REA-01 example (21 November; NOT current status or a startup instruction):** do not rerun failed 1024/4096 MiB REA analysis or identical preload/transcription commands. Inspect `docs/project/evidence/rea-01-discovery-2026-11-20.md` and its handoff, select a different bounded decomposition approach, and demonstrate a small distinct source slice or record an exact owner decision needed. No proprietary source copied into product. The dependency remains binding; inspect live status before any action.
- **`BASE-02` was VERIFIED, not DONE** in the 21 Nov snapshot. Independent review did not authorize self-marking done: merge or explicit owner acceptance is needed. Do not fabricate either. Other independent P0 tasks whose prerequisites are met may proceed according to governance.
- If **every** safe task is genuinely blocked by missing permission/dependencies, provide a concrete unblock proposal with exact target files, executable commands, expected result and who must decide. Do not invent work, statuses or approvals; do not respond with a generic request to "pick a task".

## 3. Implement precisely

For the chosen card, write a short **execution contract** before code:

- `CARD`: id, current status, dependencies satisfied / unsatisfied, expected user-visible or measurable outcome.
- `OWNERSHIP`: repo, exact allowlisted files, current branch/HEAD and inherited edits to preserve.
- `TEST`: exact focused command(s), expected failing condition before fix and acceptance after fix.
- `RISKS`: security, migrations, tenant boundaries, tool access, prerequisites.
- `ACTION`: first concrete edit or read-only unblock step.

Use relevant installed `test-driven-development`, `systematic-debugging`, `using-git-worktrees` (after reviewed baseline), `verification-before-completion` and task-specific skills. Follow the user's actual instruction and existing policy. Prefer focused tests first; do not weaken tests. Do not exceed `allowedPaths`, rewrite the framework, clone proprietary code, create extra authority or silently change runtime defaults. Never `git reset`, `clean`, `stash`, mass-stage, overwrite inherited work or assume an unclean worktree is your own.

For each actual change: inspect existing callers and tests, reproduce failure when practical, apply the smallest correct fix, re-run focused checks, run the project guard, and record observed errors/skips separately. Never claim passing full test suite or product readiness from structural checks.

## 4. End this session with real deliverables

1. Produce the specific permitted code/test or evidence change (or exact read-only unblock report when necessary).
2. Show `git diff -- <scoped paths>` and precise execution results (including exit codes), plus pre-existing failures. Preserve other agents' changes.
3. Record scoped evidence in `docs/project/evidence/` and per-card handoff using existing templates. Coordinator updates only `kanban.json`, `feature-registry.json` (if applicable) and `HANDOVER.md`; no shadow Kanban.
4. Transition task status only if the required evidence, independent review and owner/merge gates are satisfied. `done` is not `deployed`.
5. In the final reply state: **what changed; exact files; test results; task status; remaining blocker; next executable task**. No repeated vision pitch, no invented completion, no generic 154-task roadmap.

## Non-negotiable safety

Current source/verified behavior outranks historical reports. Protect tenant isolation, authorization, approvals, payment ledger, credentials, licensing and cost limits. No production database writes, customer data harvesting, private Manus API calls, paid-provider enablement, production deployments, Git push or merges without the relevant explicit authorization. Manus implementation waits for `MEX-02`; use the same canonical systems and selectable engines. If task requirements conflict, follow change-control/owner review rather than editing the project lock.

<!-- gn-alignment-20261129-v2 -->
## Current execution alignment (29 November 2026)

Follow assigned documentation work if that is the requested scope; do not substitute an unrelated code card. Candidate gaps need change control; approved implementation uses existing claims and review.

Related: [OWNER-EXECUTION-ALIGNMENT.md](OWNER-EXECUTION-ALIGNMENT.md), [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md).
