# Runtime, Recovery, Federation and Publishing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand supported agent runtimes and recovery, then add optional multiserver, hosted publishing and desktop conveniences.

**Architecture:** Adapt protocols to existing registration and governance. Remote servers retain their own authority. Publishing uses owned provider credentials and Library revisions; desktop surfaces display existing state.

**Tech Stack:** Existing AG-UI harness, TypeScript, Hono and Tauri/Rust. ACP and hosting dependencies selected against actual compatible protocol/provider docs before implementing adapters.

**Spec:** [Specification](../specs/2026-11-18-openbot-capability-consolidation.md) and [master](2026-11-18-openbot-consolidation-master.md).

## Global Constraints

F01/F03/F04 required. No second registry, shared admin token, automatic execution of discovered programs or bundled OpenBot runtime. ACP adapter is a protocol bridge, not proof of tool governance. Unsupported capabilities remain unavailable. Optional R03–R05 can ship independently after their prerequisites and remain visibly deferred until accepted.

## Review Focus

- R01: runtime claims tool support but executes privileged native operations outside the gateway.
- R02: unreachable history is mistaken for missing history and silently recreated.
- R03: switching server reuses another server's token, cache or approval notification.
- R04: publish response times out after activation; delete/retry causes another deployment.
- R05: dock approval bypasses existing authentication or displays stale private content after sign-out.

## R01 — ACP and configured custom CLI adapters (G07)

**Files:** Read/extend `server/src/agents/runtime-agents.ts` and existing `agent-*` harness patterns. Create `server/src/agents/acp/{capabilities,adapter,process}.ts`, `server/tests/acp-adapter.test.ts`, `server/tests/acp-process.integration.test.ts`, `app/src/components/bot-profile/runtime-settings.tsx`, `app/tests/runtime-settings.test.tsx`. Native helper changes, if required, stay in `desktop/src-tauri/src/main.rs` or focused modules registered there, reviewed by Rust reviewer.

**Interfaces:** `RuntimeCapabilities={stream:boolean;cancel:boolean;resume:boolean;governedTools:boolean;protocolVersion:string}`; `inspectConfiguredRuntime(ctx,{executablePath,args:string[]}):Promise<RuntimeCapabilities>` is a deliberate authenticated configuration action. Adapter consumes existing agent run input and emits existing AG-UI lifecycle events. `startConfiguredRuntime(ctx,{runtimeId,runId,threadId},signal):Promise<{sessionId:string}>`; never invent an alternative agent ID system.

- [ ] Validate current official ACP protocol/SDK, version negotiation and chosen CLI license/support. Produce compatibility tests against a minimal protocol fixture before installing a dependency. Test unsupported version/permission requests, invalid frames, stdout noise, child exit and cancellation. Run `bun test server/tests/acp-adapter.test.ts app/tests/runtime-settings.test.tsx` to confirm failures.
- [ ] Implement capability negotiation and explicit user-configured executable allowlist. Discovery lists metadata only. Use argv without shell concatenation, minimal environment, bounded stdout/stderr, process-tree cancellation and configured workspace isolation. A host process is not a sandbox.
- [ ] Bridge every tool/effect through existing policy/approval/audit with signed actor/run assertions. A runtime that cannot yield tool control is labelled ungoverned and refused for governed company execution; do not silently allow its native file/browser/shell tools.
- [ ] Run process integration fixtures and one compatible real CLI in a disposable workspace: streaming, tool approval, denied tool, stop, timeout, crash, stale callback. Confirm registered agent identity and original actor survive resume/handoff.
- [ ] Publish tested-runtime matrix and restrictions; security/code/Rust review as applicable, prepare `feat: support governed ACP runtime adapters`.

## R02 — Session and context recovery (G14)

**Files:** Extend `server/src/channels/thread-routes.ts`, `server/src/channels/thread-status.ts`, `server/src/copilot.ts`, `app/src/lib/copilot/bot-thread.ts`, `app/src/lib/copilot/join-thread.ts`; create `server/src/agents/session-recovery.ts`, `server/tests/session-recovery.test.ts`, `app/tests/session-recovery.test.tsx`. Reuse history/message/attachment loaders and task/queue receipts.

**Interfaces:** `RecoveryDecision={kind:"resume"|"rebuild"|"wait"|"reconcile";reason:string;sourceThreadId:string;sourceRevision:string|null}`. `planSessionRecovery(ctx,{agentId,threadId,runId},signal):Promise<RecoveryDecision>`; `applySessionRecovery(ctx,{decision,expectedSourceRevision},signal):Promise<{threadId:string;receiptId:string}>`. Return a typed retryable error on dependency failure; it must never masquerade as definitive unknown thread.

- [ ] Test known thread, confirmed404/missing, timeout/5xx, context-too-large, removed attachments, stale permission and unknown external effect. `expect(timeoutDecision.kind).toBe("wait")`; unknown mutation requires reconcile, not rebuild-and-retry. Run `bun test server/tests/session-recovery.test.ts app/tests/session-recovery.test.tsx`.
- [ ] Resume known sessions through current runtime. For confirmed loss create a linked recovery thread only with accessible persisted messages/artifacts; show source gaps explicitly. Context compaction records source message/revision coverage and retained pending approvals; never pretend a summary is original history.
- [ ] Revalidate current user/Bot/attachment rights and provider capability before replaying context. Replay historical tool output as context only, never re-execute old tool calls. Link old/new run IDs for inspection. F04 fallback selection remains separate from replay permission.
- [ ] Run existing `thread-routes.test.ts`, `thread-status.test.ts`, `app/tests/bot-thread.test.ts`, plus recovery tests; perform disconnect/restart/reopen on configured runtime. Verify old history remains accessible when dependency recovers.
- [ ] Document resume/rebuild/reconcile UI and evidence limits; review and prepare `feat: recover agent sessions without replaying effects`.

## R03 — Explicit multiserver connections (G11)

**Files:** Extend `desktop/src/App.tsx`, `desktop/src/ProviderPicker.tsx`, existing desktop secure configuration and native commands after tracing their callers. Create `desktop/src/serverConnections.ts`, `desktop/src/ServerConnections.tsx`, `desktop/src/serverConnections.test.ts`, `server/src/connections/capabilities.ts`, `server/tests/server-capabilities.test.ts`. The first file owns connection state/namespace logic and the second its view; adapt existing connection helpers rather than replicate them. Update desktop-web connection contract documentation.

**Interfaces:** `ServerConnection={id:string;origin:string;displayName:string;credentialRef:string;protocolVersion:string;capabilities:string[]}`. `connectServer(input:{origin:string},signal):Promise<ServerConnection>` performs explicit sign-in to that authority; `selectServer(serverId:string):Promise<void>` aborts old requests, disposes listeners and selects server-keyed storage. Capability response is authenticated and versioned, not a bearer permission.

- [ ] Add failing tests for same user/resource ID on different servers, token cross-send, late response after switch, removed account and unsupported capability. Assert `expect(requestB.headers.authorization).not.toBe(tokenA)`. Run `bun test desktop/src/serverConnections.test.ts server/tests/server-capabilities.test.ts` from repo root using existing Bun/Happy DOM conventions. Native commands need separate Tauri verification.
- [ ] Store revocable per-user credentials through existing secure platform store, bind to exact configured origin and refuse credential forwarding across redirects. Sign-in/out is server-specific. Server-origin validation follows existing network policy; do not introduce SSRF bypasses for convenience.
- [ ] Namespace caches, notifications, downloads and resource refs at the connection layer by server ID; do not rewrite inner Bot IDs or merge databases. Recheck capabilities on reconnect; UI hides/labels unsupported CRM/workflow actions.
- [ ] Verify two disposable servers with different identities/capabilities, switch during stream/approval/download, restart desktop and revoke one session. No private content from A may render in B's view, including dock/notifications.
- [ ] Document per-server auth, compatibility and reconnect; security/native review, prepare `feat: connect desktop to isolated server accounts`.

## R04 — Hosted artifacts and staged static site publishing (G12, X10)

**Files:** Extend `server/src/components/sandboxed.ts`, `sandboxed-routes.ts`, F03 Library actions and existing Playground UI. Create `server/src/publishing/{types,service,provider,routes}.ts`, `server/src/db/schema/publishing.ts`, `app/src/components/library/publish-dialog.tsx`, `server/tests/publishing.test.ts`, `server/tests/publishing.integration.test.ts`, `app/tests/publish-dialog.test.tsx`.

**Interfaces:** `SiteProvider` has `stage({requestId,artifact:ResourceRef,signal}) -> Promise<{deploymentId:string;previewUrl:string}>`, `activate({deploymentId,expectedActiveRevision,signal})`, `inspect(deploymentId,signal)` and `remove(deploymentId,signal)`. `publishArtifact(ctx,{artifact,revision,mode:"preview"|"promote",idempotencyKey},signal):Promise<{siteId:string;deploymentId:string;state:"pending"|"active"|"failed"|"unknown"}>`; `rollbackSite(ctx,{siteId,targetRevision,expectedActiveRevision},signal)` promotes a known retained revision.

- [ ] Select an authorized existing hosting provider after checking current API, account limits and budget; record adapter decision. Do not hardcode OpenBot-hosted domains/services. Test lost activate response, duplicate publish, stale revision, unauthorized domain and malicious artifact content. Run `bun test server/tests/publishing.test.ts app/tests/publish-dialog.test.tsx` for intended failure.
- [ ] Stage bounded static artifacts with safe paths/content types, hash manifest and immutable revision. Preserve component sandbox and use an isolated preview origin; never run preview scripts on authenticated app origin. Reject exposed secrets/internal URLs before publication; private artifacts require explicit publish scope.
- [ ] Add preview->review->promote plus list/replace/delete/rollback controls. Bind approval to artifact hash/revision, target and account; changing content invalidates it. Reconcile provider status after ambiguous response before retry. Costs use F04 reservation.
- [ ] Run disposable DB tests and provider staging pilot, verify published URL independently and rollback to exact old hash. Deletion should respect active revision and retention rules; no production deploy is implied by implementing this feature.
- [ ] Document required provider, sandbox/domain isolation, retained revisions and recovery; review and prepare `feat: publish reviewed static artifacts with rollback`.

## R05 — Optional desktop dock and backdrop (G16)

**Files:** Extend `desktop/src/{App,StatusWindow}.tsx`, `desktop/src/styles.css`, desktop native window commands; create `desktop/src/{AgentDock,AgentDock.test}.tsx`. Reuse existing notification/approval/chat URLs and F05 locale, not a new embedded chat runtime.

**Interfaces:** `DockItem={serverId:string;agentId:string;kind:"running"|"approval"|"question"|"error";resourceId:string}` is a derived view of existing notifications. `openDockItem(item):Promise<void>` opens the authenticated canonical surface; approval dispatch still uses existing service. Backdrop is a saved reduced-motion-aware preference using existing brand tokens.

- [ ] Add failing tests for sign-out clearing, server switch, stale approval, multiple Bots and reduced-motion preference. `expect(dockItemsAfterSignOut).toHaveLength(0)`. Run `bun test desktop/src/AgentDock.test.tsx` from repo root with existing Bun/Happy DOM conventions.
- [ ] Implement opt-in compact dock, keyboard focus/escape, screen-reader names, notification grouping and explicit hide. Keep server context visible. On unsupported OS capabilities fall back to ordinary app window; do not claim native Dynamic Island support.
- [ ] Add optional backdrop respecting light/dark and reduced-motion, disabled by default. Reuse real screen/terminal streaming; no duplicate viewer engine.
- [ ] Verify focus restoration, multi-monitor placement, keyboard shortcuts, restart and empty/disconnected states on supported OS targets. Record idle CPU/memory against baseline; no idle polling loop for animation/state.
- [ ] Document OS support and optional status, review and prepare `feat: add optional desktop agent dock`.
