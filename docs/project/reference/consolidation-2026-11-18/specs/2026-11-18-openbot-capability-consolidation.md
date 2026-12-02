# GangNiagaBot capability consolidation — design specification

Date: 2026-11-18. Status: proposed design for implementation planning; no product delivery is claimed.

## 1. Outcome and scope

GangNiagaBot remains the company platform. Expand its existing agents, channels, computers, tasks, routines, connections, memory, approvals and audit. Add a domain only when its data and user journey cannot reasonably belong to an existing one. Preserve the existing orange `#ff7a00` brand, neutral light/dark surfaces and English/Bahasa Malaysia. Semantic success/error/warning colours remain meaningful.

This specification covers all G01–G16 in the [source comparison](../../../../research/OPENBOT-GANGNIAGABOT-COMPARISON-2026-11-18.md), the earlier consolidation findings, and X01–X10 advanced extensions below. Priorities and numerical limits below are proposed product decisions, not measured current performance or upstream defaults.

OpenBot here means the installed `nightly-labs/openbot` 0.72.0 Electron/SolidJS application, not the CopilotKit/OpenBot lineage of GangNiagaBot. Its ASAR SHA-256 is `c5f8de2befabe75a4c146337709b86f25fb58f02e5fa30921cf3a17f150e3e70`. REA parent evidence is `ev_cab953f9e4008159c6e08fe246356a648f1cb9f82c0b845f608585aa605180f4`; selected graph coverage is partial. Static evidence is sufficient for capability planning, not proof of live equivalence.

## 2. Implementation approach

Chosen: implement capability equivalents in the existing React/Hono/Bun application using existing services. Direct code/assets transplant from the packaged OpenBot is excluded until a documented licensing basis exists. The tagged [OpenBot licence](https://raw.githubusercontent.com/nightly-labs/openbot/v0.72.0/LICENSE) is PolyForm Noncommercial 1.0.0 and identifies a commercial licensing contact. Functional planning does not resolve rights to reuse code; this plan makes no legal clearance claim.

Alternatives considered: embedding the Electron application would introduce another UI, identity, persistence and execution system; wholesale runtime replacement would discard existing governance contracts. Both conflict with the user's expand/merge-first direction. Optional server federation is a later connection capability, not a database merge.

OpenMuse keeps personal/mobile job ownership. PILOTKIT keeps billing/webhook responsibilities. This programme does not silently join their identities or change either repository. Any future cross-repository change needs a versioned contract and a separately scoped task.

## 3. Product information architecture

| Destination | Owns | Reuses / consolidates |
| --- | --- | --- |
| Chat / Work | Conversations, tasks, real run progress, search shortcut | Existing channels/tasks; Studio becomes a contextual work view |
| Bots | Profiles, models, runtime choice, templates/import, capabilities | Existing registration, grants and agent harnesses |
| Automation | Routines, event responsibilities, goals/check-ins, workflows, run history | Existing trigger semantics, queue and approvals; separate tabs, one execution truth |
| Library | Files, folders, recent/favourites, extraction, generated artifacts, publishing | Existing attachment identity and authorized computer files |
| Customers | Leads/customers, pipeline, activity and payment references | A justified new CRM domain; finance ledger remains canonical |
| Connections | Apps, channel adapters, credentials and saved logins | Shared connection views; preserve personal/admin and secret boundaries |
| Capabilities | Skills, memory/knowledge, structured data and component tools | Existing capabilities and gallery/Playground lifecycle |
| Settings / Admin | Providers, usage, policy, audit, locale and desktop preferences | Existing scope-specific settings; no new admin superuser shortcut |

Navigation may group existing routes without moving all URLs. Keep old links and scoped views. Search is a command/sidebar affordance, not another inbox. Advanced tools are actions or tabs in these areas, not ten new top-level pages.

## 4. Canonical ownership

| Datum / effect | Authority | Required invariant |
| --- | --- | --- |
| Actor and company context | Existing authenticated authority plus an explicit server-side authority-to-company binding established in F01 | Current actor type does not prove ledger company membership. Client-supplied company ID never grants membership; personal scope never becomes a company by email matching |
| Thread/message history | Intelligence for direct conversations; local `group_messages` for shared group transcript | Search index is a disposable projection; failures are not empty history; per-Bot group threads do not replace the shared transcript |
| Attachment bytes | Existing attachment/computer storage | Library metadata does not grant access or duplicate bytes; computer references include computer identity |
| Work execution | Existing work queue and executor | Graph orchestration references queue work; no second competing task status ledger |
| Approvals | Existing approval service | Bind decisions to actor/resource, arguments and workflow revision; reauthorize at dispatch |
| Money | Existing payment ledger + billing integration | CRM references money; no duplicate Stripe ingestion or derived entitlement grants |
| Secrets | Existing secret/password stores | Neither passwords nor OTPs reach prompts, transcripts, exported packages or logs |
| Remote server | That server's authority | Namespaced resources and per-user revocable credentials; no global administrator token |

## 5. Advanced extensions

| ID | Proposed tool | Destination and existing foundation | Value / boundaries |
| --- | --- | --- | --- |
| X01 | Evidence-ranked search | Search + memory | Lexical retrieval first; optional semantic reranking over authorized candidates, citations open original source |
| X02 | Typed triage and skill selection | Routing service + skill catalogue | TypeSafe optional Choice/Score/Noul judgments; uncertain/no-match returns to user; policy remains code |
| X03 | Citation/claim verification | Library + knowledge responses | Check claim against retrieved evidence; report supported/unsupported/uncertain with source spans |
| X04 | Document extraction with review | Library + computer file tools | OCR adapter for scans, typed fields and page locations; totals validated in code; human confirms finance writes |
| X05 | Workflow dry-run and replay | Automation + queue/audit | Fixture inputs, predicted actions and policy outcomes; no external writes; replay is not re-execution |
| X06 | Run budgets and cost preview | Existing provider settings/usage + executor | Reserve a configured cap atomically, reconcile known costs; unknown pricing is shown, not treated as free |
| X07 | Reusable browser procedures | Recorder + skills + computer gateway | Parameterized existing recordings, preconditions and stop-on-drift; no second browser executor |
| X08 | Evaluation and release evidence | Existing tests/telemetry/admin | Versioned cases, baseline comparison, masked traces and per-flow release receipts |
| X09 | Duplicate customer detection | Customers + search | Deterministic matches first, optional semantic suggestions; reversible merge proposal with provenance |
| X10 | Preview/staged artifact publishing | Components + Library + site provider | Preview, explicit promotion, revisions and rollback pointer; independent hosted provider required |

TypeSafe is an optional server-side semantic dependency. A model judgment is neither authorization nor verified truth. Current [primitives](https://docs.typesafe.ai/primitives.md) distinguish Choice, Score and Noul; [confidence guidance](https://docs.typesafe.ai/confidence) distinguishes probability from confidence. No TypeSafe inference was run for this plan. Exact SDK compatibility must be checked at implementation; no package is added by this document.

## 6. Shared limits and behaviour

- All new HTTP boundaries use existing session guards, origin/CSRF strategy, rate limiting, typed validation and safe errors. Existing webhook/agent signature authentication stays distinct.
- Authenticated actions must recheck the current actor, company where applicable, Bot, thread and resource. Cancelling aborts the real transport/worker; uncertain dispatch is recorded as unknown and reconciled before retry.
- Search: queries 1–512 trimmed characters, pages 1–50, opaque query/scope-bound cursor, no unauthorized counts/snippets; relevance then stable source ID for ties. First useful results target p95 <= 2 seconds at 100k indexed documents in a documented test environment.
- Library: folder depth <= 10, names 1–120 characters, move uses revision check; reject cycles. Undo restores organization metadata only if revision still matches; it never restores an expired secret or deleted bytes.
- Workflow: maximum 100 nodes/200 edges per revision, directed acyclic graph for initial release, explicit bounded iteration can be added later. Branches must name output schema. Time zone stored per schedule; display Asia/Kuala_Lumpur for the default workspace while retaining existing schedules' zones.
- Packages: initial import cap 25 MiB compressed, 100 MiB expanded, 1,000 entries, depth 10; reject traversal, links, executables and embedded secrets. Explicit preview/remapping; imported automations disabled.
- Data queries: typed filter/sort/projection AST, maximum 1,000 returned rows and 5-second statement budget; no arbitrary application SQL. Export sanitizes spreadsheet formulas.
- Semantic requests: <= 20 candidates / 32 KiB text per request, 10-second abortable budget, one retry only for pre-dispatch transient failure; no retry after ambiguous response without checking request state. Tenant-scoped caching includes model, prompt version, source revision and ACL context.
- Optional integrations default disabled. Disabled/unconfigured/degraded are distinct from healthy. No invented completion, canned operational replies or fake readiness.
- Required proof per feature: user -> identity -> model or deterministic handler -> authorized tool -> approval when needed -> persisted result -> correct user reopens it. Tests alone do not certify production.

## 7. User journeys that define acceptance

1. Employee searches a historical message, opens its file, moves the file into a folder and reopens it. Removing their channel membership removes search/snippet/download access.
2. Owner configures a scheduled customer follow-up workflow. The run checks customer and ledger state, drafts the message, requests approval and sends once through the chosen configured channel. A duplicate webhook/restart does not send again.
3. Staff imports a Bot package, reviews permissions, maps model/connection choices and runs a task. No imported owner identity, secret or enabled schedule is trusted.
4. A model quota failure selects an authorized configured backup. If an external effect might already have happened, the UI offers reconciliation rather than blind replay.
5. A scanned invoice yields suggested fields with source locations. The person corrects one amount; deterministic totals recalculate. Nothing is marked paid from an OCR/model guess.
6. An administrator switches remote servers and returns. Chats, tokens, search results and notifications remain isolated by server; unsupported capabilities are visibly unavailable.

## 8. Delivery exclusions and decisions

No additional agent framework, second queue, second credential vault, generic plugin marketplace, autonomous financial approval, global raw-SQL tool, cross-company identity merge or rebranded copy of OpenBot is required. These are architecture boundaries, not missing tasks. Existing remote screen/terminal should be reused; streaming-engine replacement needs separate measured evidence.

Later conditional options remain written in the plan: multiserver federation, external site hosting, desktop dock/backdrop, extra provider media integrations. Their implementation can be complete only with a real configured provider/platform and corresponding acceptance. Shipping the core programme does not mark these optional gates passed.
