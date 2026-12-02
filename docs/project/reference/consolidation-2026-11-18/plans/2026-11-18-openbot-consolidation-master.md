# GangNiagaBot OpenBot Capability Consolidation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver every scoped OpenBot capability and selected advanced tools through coherent existing GangNiagaBot modules, with one execution, identity and financial authority per domain.

**Architecture:** Extend existing React/Hono services and Postgres queue. Create only missing domains and thin provider adapters. Preserve Intelligence history, payment-ledger ownership, per-resource grants and existing personal/admin boundaries.

**Tech Stack:** Existing Bun 1.4.3 workspace, TypeScript, React 19, Vite, Hono, Drizzle/PostgreSQL, AG-UI/CopilotKit and Tauri. Optional TypeSafe server adapter; no new dependency selected without task-specific evidence.

**Spec:** [Capability consolidation specification](../specs/2026-11-18-openbot-capability-consolidation.md); [static comparison](../../../../research/OPENBOT-GANGNIAGABOT-COMPARISON-2026-11-18.md).

## Global Constraints

- Expand or merge existing features first; new domains only for a demonstrably different responsibility.
- Existing orange `#ff7a00`; neutral light/dark; English and Bahasa Malaysia. Preserve semantic status colours.
- All limits and ownership in the linked spec apply to every subplan. Numerical budgets are proposed acceptance targets, not fresh benchmarks.
- Source snapshot: GangNiagaBot HEAD `92e0037` with extensive pre-existing uncommitted work. Reconcile current working-tree contents before implementation; never reset/stash inherited edits.
- Planning only on 2026-11-18. All task checkboxes remain open; no feature, database migration, commit, push or deployment is executed by this plan.
- OpenBot code/assets reuse requires a documented applicable licensing basis. Implement original capability equivalents by default; no bundled binary/decompiled code enters this repository through this plan.

## Review Focus

1. Membership revoked between search and open: F02/F03 must exclude result metadata and refuse stale links.
2. Worker crashes after external dispatch but before receipt: A02/C01 must record unknown, reconcile and avoid duplicate effects.
3. Same email/provider ID in two companies: B01/R03 must preserve tenant/server identity, including caches.
4. Imported archive or changed graph carries different permissions: B03/A01 must require explicit mapping/new approval and reject stale revision.
5. Model/TypeSafe/provider unavailable after partial progress: F04/R02/I01 must preserve history, show unavailable and never invent results or paid escalation.

## Complete requirement-to-task ledger

| Requirement | Destination | Task(s) | Delivery gate |
| --- | --- | --- | --- |
| G01 workflow canvas, history, per-step controls | Automation | A01, A02 | Immutable revision and durable restart tested |
| G02 global message/file search | Chat / Library | F02 | ACL-filtered pagination, original-source reopen |
| G03 folders, favourites, recent, move, undo | Library | F03 | Original file identity and conflicting undo tested |
| G04 CRM, plans, statuses, tags, activity/payment references | Customers | B01 | Tenant isolation and one payment truth |
| G05 agent-accessible structured tables | Capabilities / Data | B02 | Typed bounded queries and write approval |
| G06 CSV login import, TOTP, manager connectors | Connections / Passwords | C02 | Secrets absent from model/log/export paths |
| G07 ACP/custom CLI runtime adapters | Bots | R01 | Governed tools and cancellation contract |
| G08 provider accounts, per-agent backup ordering, limits | Bot / Provider settings | F04 | Authorized fallback and atomic budget tests |
| G09 WhatsApp, Telegram, Discord delivery | Connections / existing channels | C01 | Signed inbound/pairing, dedupe, attachment lifecycle |
| G10 portable agent packages / Hermes | Bots / Templates | B03 | Inspect/remap/apply with disabled schedules |
| G11 multiple servers and negotiation | Desktop connections | R03 | Server-scoped identity and reconnect |
| G12 hosted site publishing lifecycle | Library / Components | R04 | Provider-backed publish/reconcile/rollback |
| G13 media workflow nodes | Automation / Library | A04 | Cancellable provider job + persisted artifact |
| G14 missing session/context recovery | Chat / Bots | R02 | Recover only confirmed loss, no mutation replay |
| G15 complete EN/BM localization | Existing UI | F05 | Key parity, locale persistence, all owned surfaces |
| G16 dock/Dynamic Island-style surface/backdrop | Desktop preferences | R05 | Optional real notifications, reduced motion |
| X01 evidence-ranked search | Search | I01 after F02 | Authorized rerank and original citations |
| X02 typed triage / skill selection | Existing routing | I01 | No-match/uncertain are explicit |
| X03 citation verification | Knowledge / Library | I01 | Evidence links and unsupported/uncertain states |
| X04 document extraction / OCR review | Library | I02 | Source locations, corrected fields, deterministic totals |
| X05 dry-run / trace replay | Automation | A03 | Zero external effects |
| X06 budgets / cost preview | Existing usage + routing | F04 | Concurrent reservations, unknown cost handling |
| X07 browser procedures from recordings | Recorder / Skills | I03 | Drift/credential/approval tests |
| X08 evaluation / release receipts | Tests / Admin telemetry | I04 | Reproducible source-bound evidence |
| X09 duplicate customer suggestions | Customers | B01 | Reviewed merge, lineage and safe undo |
| X10 staged publishing and preview | Library / Components | R04 | Explicit promotion, rollback verified |
| C-UI1 Studio chat / terminal / vision | Existing real chat/computer | F01 | No simulated operational completion |
| C-UI2 readiness vs Setup checklist | Admin / Settings | F01 | One real checklist source |
| C-UI3 integrations/credentials/saved login navigation | Connections | F01, C02 | Shared renderer, scoped authorization |
| C-UI4 routines/goals/check-ins navigation | Automation | F01, A01 | Existing trigger semantics preserved |
| C-UI5 gallery + Playground | Capabilities / Components | F01, R04 | Draft/publish/sandbox retained |
| C-UI6 skills/memory/learning and legacy URLs | Capabilities | F01 | Redirect compatibility |
| C-UI7 admin/personal/Bot approval scopes | Existing approvals | All, especially A02 | Shared view does not merge authority |

## Subplans and execution order

| Wave | Plan | Owned tasks | Prerequisite / release boundary |
| --- | --- | --- | --- |
| 0 | [Foundation](2026-11-18-openbot-01-foundation.md) | F01–F05 | F01 baseline and canonical UI before feature expansion |
| 1 | [Automation](2026-11-18-openbot-02-automation.md) | A01–A05 | F01/F04; A01 graph before A02 execution; A03 before live pilot |
| 2 | [Business data](2026-11-18-openbot-03-business.md) | B01–B03 | F01/F03; B01/B02 independent once scope is resolved |
| 2 | [Connections](2026-11-18-openbot-04-connections.md) | C01–C02 | F01/F03/F04; provider-specific live gates |
| 3 | [Runtime / desktop / publishing](2026-11-18-openbot-05-runtime.md) | R01–R05 | F01/F03/F04; R03 separate identity contract |
| 4 | [Intelligence / advanced tools](2026-11-18-openbot-06-intelligence.md) | I01–I04 | F02/F03/A02; I04 evaluation harness before enabling I01/I02/I03 |

Waves indicate product release order, not a ban on independent work. I04's offline harness and F05 localization can begin early. A05 business templates close after B01/C01/I02 exist. X01–X03 stay optional enhancements over working deterministic paths.

Recommended first deliverable: F01–F04, followed by A01–A03. It makes current screens truthful, organizes files/history and makes automation inspectable before new business integrations are enabled. F05 spans every wave; untranslated new surfaces cannot pass their release gate.

## Shared contracts and wiring

These are proposed internal contracts, not claims about current exported APIs. Define them in each owning task's file, not a new generic framework. Reuse existing `AuthenticatedActor`, `Database`, `DeliveryScope`, `WorkQueue` and approval types.

- A server-side `AccessContext` is defined by F01 in `server/src/access/context.ts`: `{ actor: AuthenticatedActor; scope: {kind: "personal"; ownerUserId: string} | {kind: "company"; companyId: string}; requestId: string }`. `resolveAccessContext(actor, requestedScope): Promise<AccessContext>` is constructed with trusted request authority and an explicit server-side authority-to-ledger-company binding. Existing `AuthenticatedActor` has no companyId, and organization template identity is not membership. F01 must establish this binding before business features. Initial company mode supports one pinned company authority per deployment; multi-company membership within one deployment is a separate identity expansion, not inferred here. Unbound personal deployments cannot access company CRM/ledger. Task services still recheck resource access at dispatch.
- Cross-module `ResourceRef` in `shared/resource-ref.ts`: discriminated union `{kind:"attachment";attachmentId:string}` or `{kind:"computer-file";computerId:string;path:string}` or `{kind:"message";channelId:string|null;threadId:string;messageId:string}` or `{kind:"group-message";channelId:string;messageId:string}`. Direct Bot conversations may have no local channel; group messages may have no Intelligence thread. Resolve each through its own authority. Paths are resolved/authorized by existing computer services, never directly by Library.
- New schemas export through `server/src/db/schema/index.ts`; new guarded routes mount in `server/src/app.ts`; dependency construction stays in the existing composition root. Existing tool factories remain the capability source; do not add a manually duplicated registry.
- New TanStack routes use the existing file-route generator. Do not edit `app/src/routeTree.gen.ts` by hand. Query/mutation hooks live next to their existing domain equivalents.
- New persistence uses forward Drizzle migrations, journal and snapshots generated together. Determine next migration number at execution; never assume 0090 is still latest or apply migration in a planning task.
- Audit records identify request/run/step/revision and safe outcome. Metric attributes exclude raw text, file contents, credentials and high-cardinality customer identifiers. Errors distinguish validation, forbidden/not-found, conflict, dependency unavailable, cancelled and unknown outcome.

## Per-task delivery protocol

Every task below supplies exact owners, proposed interfaces and named assertions. For each task:

1. Read current callers/types and scoped AGENTS instructions; record baseline failures before changes.
2. Add the named regression tests first; run the task's command and confirm the intended assertion/import fails.
3. Implement the described contract across API/schema/UI/callers. Existing tests are retained; a test isn't weakened to pass.
4. Rerun focused tests, relevant app/server typechecks, changed integration/E2E flows and security/language review. Capture actual coverage for changed business/security logic, target >=80% where measured.
5. Record exact command, cwd, commit/working-tree diff identity, skipped prerequisites and results. Prepare a Conventional Commit for task-owned paths only; stage/commit only when implementation workflow authorizes it. Do not sweep inherited edits into commits.

Schema tasks require disposable PostgreSQL `TEST_DATABASE_URL`; no fallback to application `DATABASE_URL`. Database guidance and database review are mandatory at execution. Runtime/security changes also require a security reviewer; TS/JS changes require language/code review, Rust desktop changes require Rust review.

## Verification commands and operating constraints

Run from `GangNiagaBot/` unless noted; recheck scripts before execution:

```powershell
bun run --filter server typecheck
bun run --filter app typecheck
bun run typecheck:tests
bun test server/tests/migration-journal.test.ts
```

The app's pretypecheck/prebuild can generate configuration and load `.env`; inspect first and never print secret values. Task test commands refer to new test files that must be created first; they are not existing passing suites. Backend integration tests need dedicated PostgreSQL. Browser tests need real configured auth/runtime, not fixtures labelled as live.

At the end of each wave run its whole user journey from the spec on a disposable tenant, including restart, revoked access and cancellation. For the eventual release also run repository CI, app build, keyboard/mobile/light-dark checks and remote deployment verification separately. Define browser runner using installed tooling during F01; do not assume a root `test:e2e` script exists.

Earlier reports recorded app/desktop typecheck issues and a brand contrast concern; these are leads, not current results. F01 must reproduce, fix within scope or explicitly assign blockers. No current passing claim is made here.

Plan storage note: existing `.gitignore` excludes `docs/superpowers/`. These eight planning documents are saved locally and have not been committed. Preserve that repository policy for this planning task. If the plan must accompany a future PR, explicitly include the selected documents or relocate them to a tracked documentation directory and update links; do not assume an ordinary `git add` includes them.

## Rollout, migration and recovery

- Each optional integration and new mutation capability stays default-off until its own acceptance evidence exists. Register flags with the existing configuration/readiness system, not a second feature registry.
- Add compatible schema first, backfill in resumable batches with ownership checks, compare counts/references, then enable reads and finally writes for a disposable pilot organization.
- Rollback disables new dispatch, reconciles in-flight external operations and preserves history. Do not cancel an already accepted payment/send by deleting a local row. Old URLs and records remain readable.
- Indexes are rebuildable; rollback removes their use without deleting canonical messages/files. CRM merges retain lineage. Publishing rollback promotes a known revision; it does not assume deleting a deployment is an undo.
- Destructive migration cleanup is a later explicit task after backups/restore rehearsal and retention agreement. No down migration is called safe merely because SQL exists.

## Effort and dependencies

This is a programme, not one patch. Rough planning allowance for one experienced engineer with review/testing support: foundation 2–4 engineer-weeks; Automation 3–5; business 3–5; connections 2–4; runtime/publishing/desktop 4–7; advanced/evaluation 3–5. Total 17–30 engineer-weeks before external onboarding delays. These estimates are not measurements or delivery promises; refine after F01 and the provider/Intelligence capability checks.

Required external decisions at the corresponding implementation boundary: allowed licensing route for any reused code; disposable test infrastructure; actual channel/provider accounts and approved spending caps; selected site-hosting provider; OS targets for dock/ACP. Planning can finish now. Each missing dependency blocks only its affected live gate, never converts into simulated success.

## Completion ledger

- [ ] F01–F05 accepted with fresh evidence.
- [ ] A01–A05 accepted with fresh evidence.
- [ ] B01–B03 accepted with fresh evidence.
- [ ] C01–C02 accepted per enabled provider.
- [ ] R01–R05 accepted per enabled platform/provider, or explicitly deferred without claiming full G01–G16 delivery.
- [ ] I01–I04 accepted; semantic evaluations separate from unit-test pass counts.
- [ ] Every G01–G16, X01–X10 and C-UI1–C-UI7 row has an evidence link or explicit remaining blocker.
- [ ] Remote CI and production acceptance recorded only if release is separately authorized and actually verified.

## Planning verification — 2026-11-18

- Eight documents: this master, one design specification and six subplans. Coverage ledger includes all16 comparison capabilities, all10 proposed advanced extensions and all7 consolidation findings; 24 task definitions carry files, interfaces, checks and review/commit handoff.
- Local Markdown links and required plan headers checked. Source anchors sampled for history ownership, queue/task semantics, attachment lifecycle, provider routing, passwords, payment units and organization authority. Architecture review findings incorporated, including local group transcripts and the absence of company scope on `AuthenticatedActor`.
- Self-review corrected message references for groupless/direct conversations, distinguished file backends and introduced the explicit company-authority prerequisite. No new application test suite was run for this documentation-only task. Historical failures remain historical until F01 rechecks them.
- Advanced services are proposed and conditional. TypeSafe documentation was consulted; no inference or account provisioning was performed. REA evidence from the matching installed artifact was reused; no claim of exhaustive binary analysis or runtime parity is made.

## Current implementation checklist audit — 2026-11-18

See [fresh task audit](2026-11-18-openbot-checklist-audit.md). F01 is partial: eight verified subitems are ticked in the foundation plan. None of the 24 task-level acceptance gates is fully established by this audit. F02–I04 remain open; existing platform foundations do not constitute delivery of the planned expansion. The original planning verification section above is historical and describes the planning turn only.
