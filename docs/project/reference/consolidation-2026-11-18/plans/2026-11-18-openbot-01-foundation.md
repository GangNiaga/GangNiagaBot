# Foundation and UI Consolidation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make current UI truthful and consistent, then add shared search, Library organization, provider controls and localization.

**Architecture:** Reuse existing UI/services and scoped authority; add derived search and file metadata rather than a new chat/file backend. Provider settings feed the current router.

**Tech Stack:** Existing React/Vite/Hono/Bun/Drizzle; no additional framework.

**Spec:** [Design specification](../specs/2026-11-18-openbot-capability-consolidation.md), [master and shared contracts](2026-11-18-openbot-consolidation-master.md).

## Global Constraints

Master protocol and spec apply. Brand `#ff7a00`, light/dark, keyboard/mobile and EN/BM are mandatory. Search pages <=50; folders <=10 levels. Existing changes must be preserved. New files below are proposed paths; Modify paths exist in the inspected tree.

## Review Focus

- F01 tests disconnected runtime and failed checklist without fake completion.
- F02 tests direct/group sources, revoked membership, tampered cursor and unavailable history.
- F03 tests staged expiry, channel cascade, changed computer files and conflicting undo.
- F04 tests concurrent budget reservations and unknown outcome after model failover.
- F05 tests missing translation keys, interpolation and server-switch locale isolation.

## F01 — Consolidate current surfaces and establish access contracts

**Files:** Modify `app/src/components/studio/studio-canvas.tsx`, `app/src/components/studio/studio-stage.tsx`, `app/src/components/app-sidebar/app-sidebar.tsx`, `app/src/components/admin/feature-readiness.tsx`, `app/src/lib/admin/feature-readiness.ts`, `app/src/brand.css`, `desktop/src/styles.css`, `desktop/src-tauri/src/main.rs`, `app/PRODUCT.md`, `server/src/config.ts`. Reuse `app/src/components/computer/computer-panel.tsx`, `server/src/setup/checklist.ts`, existing chat components and setup query hooks. Create `server/src/access/context.ts`, `shared/resource-ref.ts`, `docs/feature-ownership.md`. Tests: extend `app/tests/admin-and-studio-ui.test.tsx`, `app/tests/gangniaga-brand.test.tsx`, `server/tests/config.test.ts`; create `server/tests/access-context.test.ts`, `app/tests/navigation-consolidation.test.tsx`.

**Interfaces:** Produce master `AccessContext`, `resolveAccessContext(actor, requestedScope)` and `ResourceRef`. `requestedScope` has the same discriminated personal/company shape, but its contents are untrusted. Trace `server/src/auth/organization.ts`, `organization-store.ts`, `server/src/organizations/identity.ts` and `server/src/config.ts`: template identity and email reconciliation do not establish ledger company access. Add a validated server-configured binding between the single pinned organization authority and ledger company ID, using verified authority identity/roles; personal mode has no company scope. Modify config and its tests for this binding. No new general role service or automatic multi-company membership is implied. UI consumes existing real run/computer/checklist state; readiness is loading/ready/needs_setup/unavailable, not a stored success flag.

- [ ] Record dirty baseline, current app/server/desktop checks and installed browser test tooling. Establish the authority/company binding and add tests: personal user cannot request another owner; wrong company or unverified authority rejected; same email from another authority rejected; revocation checked again at action. `expect(nonmemberRequest.status).toBe(403)`. If a deployment needs multiple companies under one authority, that capability stays unavailable until a verified membership contract is implemented; do not infer it from a role or template ID.
- [ ] Add failing UI cases: unavailable computer shows no terminal success; failed checklist shows unavailable; old links still resolve; gallery/Playground retain draft/publish; global/Bot routines share implementation with scoped filters. Run `bun test app/tests/admin-and-studio-ui.test.tsx app/tests/navigation-consolidation.test.tsx server/tests/access-context.test.ts`.
- [ ] Replace simulated Studio behavior with existing chat/computer components and real IDs. Keep layout-only code; remove canned operational completion from the live path. Group navigation using canonical links while preserving admin/personal/Bot scopes and legacy redirects. Implement shared contracts only after tracing existing guards.
- [ ] Resolve orange token contrast including OpenDuet badge and native title-bar colours; verify text/background pairs >=4.5:1 for normal text and controls >=3:1 where applicable. Run `bun test app/tests/gangniaga-brand.test.tsx app/tests/skins.test.ts app/tests/theme-preference.test.ts`; use actual browser keyboard/mobile/light-dark checks, then task protocol.
- [ ] Update ownership map with canonical route/service, consumers, ACL and deprecation/redirect policy. Review and prepare `refactor: consolidate workspace surfaces and brand tokens` with only task-owned hunks.

### F01 verification checklist — 2026-11-18 11:11 MYT

Status: **PARTIAL — implementation and focused tests verified; full acceptance remains open.** Original five aggregate steps above remain open because each includes unverified requirements (baseline/review, original red-green proof, full navigation consolidation or browser acceptance). The granular ticks below record only work independently confirmed now. Evidence: [current task audit](2026-11-18-openbot-checklist-audit.md).

- [x] AccessContext resolver, pinned company configuration and authority verification exist; personal/company denial, membership and revocation cases pass focused tests.
- [x] All four ResourceRef variants and validation/key helpers exist; four focused tests pass.
- [x] Studio source uses ChannelChat, ConversationApprovals, ComputerViewPanel and ComputerTerminal; simulated operational chat/terminal/screen paths have been replaced in the inspected source.
- [x] Studio disconnected/unreachable states and readiness failure mapping pass focused component tests.
- [x] Navigation grouping, role/edition visibility, legacy redirects and global/Bot routine filters pass focused tests.
- [x] Light/dark skin accent contrast and native titlebar palette assertions pass focused tests.
- [x] Canonical route/service/ACL ownership map exists in `docs/feature-ownership.md`; its existence is verified, not every documented claim.
- [ ] Production company action wiring: access-context resolver/middleware currently has no external callers under `server/src`; helper tests do not certify application-wide enforcement.
- [ ] Authenticated Studio chat -> real model -> governed tool -> persisted result -> reopen verification.
- [ ] Actual browser keyboard/mobile/light-dark and native desktop acceptance.
- [ ] Full gallery/Playground, connections and Automation consolidation acceptance; passing selected navigation tests does not establish all of it.
- [x] Server typecheck passed freshly: `bun run --filter server typecheck` (exit0).
- [ ] Complete app/desktop typecheck and required security/language review: desktop missing type definitions; app check interrupted without output. See audit.
- [ ] Original failing-test evidence and task-owned reviewed commit preparation; this audit does not reconstruct TDD history or create a commit.

## F02 — Unified authorized history search (G02)

**Files:** Read `server/src/copilot.ts`, `server/src/channels/summary.ts`, `server/src/channels/group.ts`, `server/src/channels/thread-identity.ts`, `server/src/intelligence-client.ts`. Create `server/src/search/{types,sources,store,service,routes}.ts`, `server/src/db/schema/search.ts`, `app/src/lib/search/queries.ts`, `app/src/components/search/search-dialog.tsx`, `server/tests/search.test.ts`, `server/tests/search.integration.test.ts`, `app/tests/search-dialog.test.tsx`. Modify `server/src/app.ts`, schema exports and sidebar search entry.

**Interfaces:** `search(ctx: AccessContext, input: {query:string; cursor?:string; limit:number; kinds:readonly ("message"|"file")[]}, signal:AbortSignal): Promise<SearchPage>`. `SearchPage={hits:SearchHit[];nextCursor:string|null;unavailableSources:string[];indexAsOf:string|null}`; `SearchHit={ref:ResourceRef;title:string;snippet:string;sourceRevision:string}`. Direct Intelligence and local group transcript are separate source adapters. No claim of a nonexistent Intelligence search API.

- [ ] Capability spike: inspect installed Intelligence history/export/pagination/deletion interfaces and record findings in `docs/search-sources.md`. Implement source contract tests before depending on an API. Choose source-native search if documented; otherwise use a disposable index with checkpointed ingestion/backfill. Missing deletion/change capability blocks claiming complete history coverage; live source revalidation still required.
- [ ] Add fixtures for direct and group messages, identical ranking ties, revoked user, deletions and unavailable Intelligence. Assert `expect(page.hits.some(h => h.snippet.includes(secretText))).toBe(false)` and unavailable source is explicit. Cursor from another query/scope is rejected. Run `bun test server/tests/search.test.ts app/tests/search-dialog.test.tsx` to see intended failures.
- [ ] Implement ACL-filtered retrieval before ranking, pagination and counts; reauthorize snippets/open links. Index only authorized canonical sources using dedupe by source identity/revision, bounded backfill and deletion tombstones; never fetch all transcripts on each query. Preserve tenant/user separation in caches.
- [ ] Run focused tests plus `bun test server/tests/search.integration.test.ts` on disposable PostgreSQL. Test revoke/delete during indexing and between pages; measure spec p95 target on 100k-document fixture with environment recorded. Open both original message types through authenticated UI.
- [ ] Document source coverage, retention, rebuild procedure and partial results; review and prepare `feat: add authorized conversation and file search`.

### F02 incremental verification — 2026-11-18

The bounded source slice below is accepted locally; original full-F02 steps remain open. Evidence: `.superpowers/sdd/2026-11-18-openbot-consolidation-master/primary-search-test.log` and `F02-slice-report.md` (local working artifacts).

- [x] Added typed source contracts using real AccessContext/ResourceRef and parameterized group-message adapter with active-channel membership filtering and final membership recheck.
- [x] Explicitly reports direct-history search unavailable; no full-history scan per query, fabricated message IDs or index freshness.
- [x] Bounded group results expose truncation and unsupported pagination; cancellation checks cover phase boundaries and honestly state in-flight SQL is not cancelled.
- [x] Fresh focused source tests: 25 pass, 0 fail, 105 assertions.
- [x] Focused source typecheck passed using `tsconfig.search.json`; independent code review approved bounded slice with no outstanding HIGH.
- [ ] Production search route/UI, indexed ingestion, file search, query/scope-bound pagination, disposable-DB integration and authenticated source reopen/performance acceptance.

## F03 — Library over existing file authorities (G03)

**Files:** Reuse `server/src/channels/attachments.ts`, `server/src/computer/routes.ts`, `server/src/computer/gateway.ts`, `app/src/lib/channels/attachments.ts`. Create `server/src/library/{types,store,service,routes}.ts`, `server/src/db/schema/library.ts`, `app/src/components/library/library-page.tsx`, `app/src/lib/library/{queries,mutations}.ts`, `app/src/routes/_authed/_app/library.tsx`, `server/tests/library.integration.test.ts`, `app/tests/library.test.tsx`. Wire routes/schema via master protocol.

**Interfaces:** `moveLibraryEntry(ctx, {entryId,parentId,expectedRevision}): Promise<{revision:number;undoToken:string}>`; `undoLibraryMove(ctx, {undoToken}): Promise<{revision:number}>`; `openLibraryResource(ctx, ref:ResourceRef, intent:"read"|"download", signal): Promise<Response>`. Folder metadata holds ResourceRef, owner scope and revision; favorites/recent are per-user metadata. No universal fileId assumption.

- [ ] Add failing tests for folder cycles/depth 11, membership loss, staging sweep, channel deletion, changed computer identity/path, and intervening move. A stale undo must return conflict: `expect(staleUndo.status).toBe(409)`. Run `bun test app/tests/library.test.tsx server/tests/library.integration.test.ts` with test DB configured.
- [ ] Implement folders, move, favourites, recent, pagination and revision-checked metadata undo. Route attachment reads through membership loader and computer reads/downloads through their distinct governed actions. A folder grants no file access. Dangling/deleted references show unavailable, not downloadable.
- [ ] Add explicit retain-copy action only when needed: authorize source read and destination write, show ownership/storage effect, create a normal attachment/artifact with provenance. Folder moves must not silently copy bytes or retain staged files.
- [ ] Rerun tests and browser journey upload -> organize -> reopen -> revoke. Verify read grant does not imply download/export, and undo cannot resurrect bytes. Register Library metadata with F02's index lifecycle without indexing secrets.
- [ ] Document lifecycle and recovery; review and prepare `feat: organize governed files in Library`.

## F04 — Provider accounts, fallback order and budgets (G08, X06)

**Files:** Modify `server/src/credentials.ts`, `server/src/provider-oauth.ts`, `server/src/routing/model.ts`, `server/src/routing/resilient-router.ts`, `server/src/agents/profile-store.ts`, `app/src/components/admin/controls/model-sections.tsx`, `app/src/components/channels/composer/model-picker.tsx`. Create `server/src/routing/{model-policy,budget}.ts`, `server/src/db/schema/model-policy.ts`, `server/tests/model-policy.test.ts`, `server/tests/model-budget.integration.test.ts`, `app/tests/model-policy.test.tsx`.

**Interfaces:** `ModelChoice={accountId:string;modelId:string}`; `AgentModelPolicy={primary:ModelChoice;fallbacks:ModelChoice[];allowPaidFallback:boolean;maxRunCostMinor:number;currency:string}`. `chooseAllowedModel(ctx, policy, failedChoices): Promise<ModelChoice|null>` feeds existing router. `reserveRunBudget(ctx,{runId,maximumMinor,currency}):Promise<{reservationId:string}>`; `settleRunBudget(ctx,{reservationId,actualMinor:number|null}):Promise<void>`. Null cost remains unknown/reserved pending reconciliation, not zero. Never expose account secrets.

- [ ] Add failed-case tests: only authorized accounts; max8 distinct backups; forbidden paid escalation; 429 pre-dispatch fallback; failure after external effect blocks automatic replay. Race two reservations against cap100, requests80 each: `expect(accepted.length).toBe(1)`. Run `bun test server/tests/model-policy.test.ts app/tests/model-policy.test.tsx`.
- [ ] Implement persisted per-agent policy and multiple credential references in existing provider surfaces. Enforce capability/context compatibility; model availability/prices need provenance and freshness. Do not treat hardcoded benchmark scores, `Date.now()` or advertised free tiers as verified data.
- [ ] Implement atomic budget reservations and reconciliation shared by runtime/tool costs, no separate payment ledger. Unknown price requires an explicit configured maximum or manual decision. Expired reservation release must check dispatch/outcome; concurrent retries must reuse reservation identity.
- [ ] Run focused tests and `bun test server/tests/model-budget.integration.test.ts server/tests/resilient-router.test.ts`; verify user sees fallback reason/account, cancellation propagates, reconnect preserves policy and a quota failure does not duplicate effects.
- [ ] Document costs/unknowns and configuration; review and prepare `feat: configure governed model fallback and run budgets`.

## F05 — EN/BM localization across the consolidated product (G15)

**Files:** Create `app/src/lib/i18n/{messages,locale}.ts`, `app/src/lib/i18n/{en,bm}.json`, `app/tests/i18n.test.ts`, `desktop/src/locale.test.ts`; modify existing settings/profile, sidebar, task-owned components and `desktop/src/App.tsx`. Extract strings in vertical slices, tracking every source route in `docs/localization-coverage.md`; never edit a generated route tree to translate labels.

**Interfaces:** `Locale="en"|"bm"`; `translate(locale:Locale,key:MessageKey,values?:Record<string,string|number>):string`; `MessageKey` derives from English dictionary. Persist preference through existing per-user settings; use locale formatting for dates/currency but retain raw integer units and stored schedule zone.

- [ ] Create tests asserting dictionary key parity, unknown interpolation rejected by development validation, English fallback visible in diagnostics and no HTML injection. `expect(Object.keys(bm).sort()).toEqual(Object.keys(en).sort())`. Run `bun test app/tests/i18n.test.ts` for intended failure.
- [ ] Inventory all route-owned text and extract by domain; cover errors, empty/loading states, approval prompts and desktop UI. Reuse an existing locale facility if found during implementation instead of adding the proposed helper alongside it.
- [ ] Wire language preference, retain it after reload/server switch per account, and keep user-generated content unmodified. Add new keys as other task surfaces arrive; incomplete routes remain tracked, not labelled fully localized.
- [ ] Verify Malay/English keyboard/mobile layouts, long text, dates and MYR display. Run key parity tests plus relevant domain tests and existing desktop runner after checking `desktop/package.json`.
- [ ] Review coverage inventory and prepare `feat: localize workspace journeys in English and Bahasa Malaysia` only when its declared surface scope is complete.
