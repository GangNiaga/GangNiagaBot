# Automation Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expand routines/responsibilities into versioned, inspectable workflows with safe controls, dry-runs and reusable business templates.

**Architecture:** Immutable graph definitions compile into existing durable work and approval operations. Status is projected from canonical work/receipts/approvals. Media and templates are ordinary tool-backed steps.

**Tech Stack:** Existing queue, worker, Hono, React and Drizzle. Canvas dependency is selected only after verifying accessibility and bundle impact; a graph library must not bring its own executor.

**Spec:** [Specification](../specs/2026-11-18-openbot-capability-consolidation.md) and [master](2026-11-18-openbot-consolidation-master.md).

## Global Constraints

F01/F04 precede execution. Initial graphs are DAGs, <=100 nodes/200 edges. One queue, task status derived, one approval authority; no workflow-level `approved=true`. Existing schedule zones, routine triggers, goals and check-ins remain distinct semantics under one navigation area.

## Review Focus

- A01: graph changed while its earlier version runs.
- A02: crash or lease loss after provider accepted a mutation.
- A02: approval valid yesterday, grant revoked at resume.
- A03: a dry-run adapter accidentally dispatches a real write.
- A04/A05: cancelled provider job completes late or business record changes before approval.

## A01 — Versioned workflow definitions and canvas (G01)

**Files:** Create `shared/workflows.ts`, `server/src/automation/{graph,store,routes}.ts`, `server/src/db/schema/automation.ts`, `app/src/components/automation/{automation-page,workflow-editor}.tsx`, `app/src/lib/automation/{queries,mutations}.ts`, `app/src/routes/_authed/_app/automation.tsx`, `server/tests/workflow-graph.test.ts`, `server/tests/workflow-versions.integration.test.ts`, `app/tests/workflow-editor.test.tsx`. Modify existing routines/responsibilities navigation; wire schema/routes per master.

**Interfaces:** `WorkflowNode={id:string;kind:"tool"|"condition"|"approval"|"delay";config:Record<string,unknown>;outputSchema:Record<string,unknown>}`; kind-specific validation narrows config. `WorkflowGraph={nodes:WorkflowNode[];edges:{from:string;to:string;branch?:string}[]}`. `saveWorkflowRevision(ctx,{workflowId,expectedRevision,graph}):Promise<{versionId:string;revision:number}>`; `validateGraph(graph):{ok:boolean;errors:{nodeId?:string;code:string}[]}`. Restore creates a new version referencing an old one, never mutates an existing version.

- [ ] Write failing cycle/missing-node/invalid-binding/schema/limit/concurrent-edit tests and accessible editor test. Assert `expect(validateGraph(cycle).errors.map(e=>e.code)).toContain("CYCLE")`; competing edit returns409. Run `bun test server/tests/workflow-graph.test.ts app/tests/workflow-editor.test.tsx`.
- [ ] Implement schema, revision compare-and-set, typed node config and previewed data bindings. Derive selectable tools from existing factories plus current grants. Secrets are connection references; never literal node config. Existing routines/responsibilities bind a version through their own triggers.
- [ ] Implement list/editor/version history/restore with keyboard-accessible list mode alongside canvas. Include input/output previews, validation errors, unsaved changes and narrow-screen flow. Do not represent a draft as runnable.
- [ ] Run focused tests and `bun test server/tests/workflow-versions.integration.test.ts`; open two editors, save conflict, restore older revision, verify unchanged in-flight version ID.
- [ ] Update automation docs, review and prepare `feat: add versioned workflow definitions and editor`.

## A02 — Queue-backed execution, per-step control and recovery (G01)

**Files:** Create `server/src/automation/{executor,receipts,projector}.ts`, `server/tests/workflow-execution.integration.test.ts`, `server/tests/workflow-controls.test.ts`, `app/src/components/automation/workflow-run.tsx`. Modify `server/src/work/loop.ts`, `worker/src/index.ts`, `server/src/tasks/state.ts` only for composition, and existing approval integration at its supported boundary. Read `server/src/work/queue.ts`, `server/src/channels/group.ts`, `server/src/approvals/execute.ts` before editing.

**Interfaces:** `startWorkflow(ctx,{workflowId,versionId,input:Record<string,unknown>,idempotencyKey:string}):Promise<{runId:string}>`; `controlWorkflow(ctx,{runId,stepId?:string,action:"cancel"|"retry"|"reconcile"}):Promise<{accepted:boolean;reason?:string}>`; `projectWorkflowRun(ctx,runId)` returns immutable step views derived from queue/receipts/approval waits. Persist graph input/version/step-to-work identity, output references and external receipts, not a duplicate mutable task status.

- [ ] Add failing tests for duplicate start, parallel workers, step dependency ordering, branch outputs, revision pinning and revoked approval. Crash transport after remote acceptance: `expect(secondDispatchCount).toBe(0)` until reconciliation proves safe retry. Run `bun test server/tests/workflow-controls.test.ts`.
- [ ] Classify each step effect as read-only, externally idempotent or potentially unknown mutation. Use existing `(kind,key)` queue identity mapped to run+step; store dispatch intent and provider idempotency key before external call. Reconcile receipts after restart; do not claim exactly-once from leases.
- [ ] Implement governed dispatch, delays through durable scheduling, explicit approval/input waits, bounded concurrency and real AbortSignal propagation. Block new children after cancellation; late results are reconciled and visible, not silently discarded. Resume rechecks grants and original credential actor. Retrying changed input creates a new request/approval.
- [ ] Run integration tests with two workers and disposable DB. Exercise stop/retry/approve/revoke while viewing Task and Workflow pages; derived statuses must agree. Unknown mutation offers reconciliation and keeps evidence.
- [ ] Document each effect class and recovery control, review security/concurrency, prepare `feat: execute workflows through existing durable work`.

## A03 — Dry-run and trace replay (X05)

**Files:** Create `server/src/automation/{simulation,replay}.ts`, `server/tests/workflow-simulation.test.ts`, `app/src/components/automation/workflow-simulation.tsx`; extend existing automation routes/hooks. Reuse existing policy evaluator and audit formats.

**Interfaces:** `simulateWorkflow(ctx,{versionId,fixtures:Record<string,unknown>}):Promise<{steps:{stepId:string;outcome:"would_run"|"would_ask"|"denied"|"unknown";reason:string}[]}>`; `replayWorkflowTrace(ctx,runId)` reads receipts for visualization only. Simulated read outputs require fixtures; missing fixtures yield unknown.

- [ ] Add test transport that throws if touched; expected `expect(dispatchCalls).toBe(0)` for every simulated node, including media/send/publish. Test permission changes and missing fixture. Run `bun test server/tests/workflow-simulation.test.ts`.
- [ ] Evaluate graph/policy against fixtures using execution decision logic but no live transport access. Show anticipated effects, required approvals and missing inputs. Separate historical replay from a separately authorized new run.
- [ ] Integrate dry-run beside version editor and trace playback beside run history; show simulated label and source/version at every step, including exported report.
- [ ] Rerun tests and verify no network mutation in browser/network evidence. Baseline comparison includes expected actions and cost bounds without inventing token-cost precision.
- [ ] Document guarantees/limits, review and prepare `feat: preview workflows without dispatching effects`.

## A04 — Media generation nodes (G13)

**Files:** Create `server/src/automation/media.ts`, `server/tests/workflow-media.test.ts`, `app/src/components/automation/media-step.tsx`; extend existing plugin factories, A01 node config and F03 artifact handling. Reuse connection credentials and F04 reservations.

**Interfaces:** `MediaJobAdapter` exposes `start({requestId,input,signal})`, `inspect(providerJobId,signal)`, `cancel(providerJobId,signal)` returning `{providerJobId,state:"queued"|"running"|"succeeded"|"failed"|"cancelled"|"unknown",artifacts?:ResourceRef[]}`. Provider contract is implemented only against its actual documented API, not inferred from OpenBot's provider name.

- [ ] Test queued->complete, cancel/late completion, download timeout, expired link and repeated callback; assert one artifact reference per provider output identity. Run `bun test server/tests/workflow-media.test.ts` for failing cases.
- [ ] Implement image generation first using an already configured compatible plugin; add video/audio adapters only when their credentials and contract are available. Each remains disabled independently until accepted. Bound bytes/duration, validate MIME and enforce safe remote download/SSRF rules.
- [ ] Add node configuration, output preview/provenance and Library link; never store expiring external URL as the sole durable artifact. Reconcile provider charges even on cancellation.
- [ ] Rerun tests; perform controlled provider pilot only with configured budget and authorization. Capture create->wait->persist->reopen and cancel race evidence per adapter.
- [ ] Document provider matrix and failed/unavailable states; review and prepare `feat: add governed media workflow steps`.

## A05 — Expand templates into real business journeys

**Files:** Extend `shared/organization-templates.ts`, `server/src/tenant-package.ts`; create `shared/workflow-templates.ts`, `server/tests/workflow-templates.test.ts`, `app/tests/workflow-template-install.test.tsx`; use existing template-install UI. Depends on B01, C01 and I02 for all examples.

**Interfaces:** `WorkflowTemplate={id:string;version:number;name:{en:string;bm:string};requiredCapabilities:string[];graph:WorkflowGraph}`. `previewTemplateInstall(ctx,{templateId,bindings:Record<string,string>}):Promise<{missing:string[];changes:string[]}>`; apply through existing tenant installer with revision/idempotency protections and schedules initially disabled.

- [ ] Add fixtures for lead follow-up, invoice document review and weekly evidence-backed research summary. Missing connection must prevent enablement; `expect(installed.scheduleEnabled).toBe(false)`. Run `bun test server/tests/workflow-templates.test.ts app/tests/workflow-template-install.test.tsx`.
- [ ] Bind workflows to existing Bots/skills/connections/approvals and available capability schemas; do not create duplicate finance/customer/channel backends. Changes to invoice/payment facts after draft invalidate stale approval input.
- [ ] Show install preview, missing setup and explicit schedule activation using existing Setup checklist. Expose template workflows under Automation with links to their Bot/customer/artifacts.
- [ ] Run each full journey in a disposable tenant, including duplicate event, revoked connection and user correction. Outbound messages require task-specific authorization and test recipients; fixtures are clearly labelled.
- [ ] Document prerequisites and real proof per template; review and prepare `feat: expand organization templates with verified workflows`.
