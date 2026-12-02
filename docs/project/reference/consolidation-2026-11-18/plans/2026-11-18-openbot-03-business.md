# Customers, Structured Data and Package Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the missing customer/data domains and expand Bot templates into safe portable packages.

**Architecture:** Customers own customer identity and sales activity, not payment truth. Structured data uses a restricted query model. Imports propose changes to existing Bots/templates with explicit remapping.

**Tech Stack:** Existing TypeScript/Hono/Drizzle/React, existing crypto and file infrastructure. Database guidance/review required before SQL/schema work.

**Spec:** [Specification](../specs/2026-11-18-openbot-capability-consolidation.md) and [master](2026-11-18-openbot-consolidation-master.md).

## Global Constraints

F01 access context, F03 ResourceRef and existing tenant services are prerequisites. Company-scoped writes cannot be authorized solely by a caller's companyId. CRM never ingests the same Stripe money through another webhook. Imports: 25 MiB compressed, 100 MiB expanded, 1,000 entries, depth10, disabled schedules.

## Review Focus

- B01: same customer email/provider identifier in two companies.
- B01: legacy ledger amountUnit is major rather than minor; platform subscription is not a customer's sales payment.
- B02: authorized table query containing malicious column/filter or excessive data.
- B03: archive traversal, symlink, secret material or decompression bomb.
- B01/B03: rollback after another user has edited imported/merged records.

## B01 — Native Customers with ledger references and duplicate review (G04, X09)

**Files:** Create `server/src/customers/{types,store,service,routes,duplicates}.ts`, `server/src/db/schema/customers.ts`, `app/src/components/customers/{customers-page,customer-detail,merge-preview}.tsx`, `app/src/lib/customers/{queries,mutations}.ts`, `app/src/routes/_authed/_app/customers.tsx`, `server/tests/customers.test.ts`, `server/tests/customers.integration.test.ts`, `app/tests/customers.test.tsx`. Reuse `server/src/db/schema/payment.ts`, `server/src/plugins/builtin-finance.ts`, existing organization grants and audit. Register tools through existing plugin factories.

**Interfaces:** `CustomerInput={name:string;statusId:string;tags:string[];ownerAgentId:string|null;email:string|null}`; IDs scoped by AccessContext, not input. `createCustomer(ctx,input):Promise<{customerId:string;revision:number}>`; `linkCustomerPayment(ctx,{customerId,transactionId,expectedRevision}):Promise<void>`; `proposeCustomerMerge(ctx,{sourceId,targetId}):Promise<{proposalId:string;conflicts:string[]}>`; `applyCustomerMerge(ctx,{proposalId,expectedRevisions:Record<string,number>}):Promise<{undoToken:string}>`. Merge proposal never authorizes its own execution.

- [ ] Add failing tests: equal email across companies stays separate; same gateway customer ID scoped by account/company; disallowed Bot cannot own customer; ambiguous historical payment rows require review. Display MYR100 `major` and MYR10000 `minor` identically. Assert `expect(newPaymentRows).toBe(0)` after CRM payment link. Run `bun test server/tests/customers.test.ts app/tests/customers.test.tsx`.
- [ ] Implement customers/leads, custom statuses, tags, plans, owner assignment and activity timeline. Provider-customer mappings include tenant, connected provider account and external ID. Separate platform subscription billing from customer's sales transactions; no automatic email-based ledger join. Read scoped ledger rows with explicit amountUnit/currency conversion and existing status vocabulary.
- [ ] Add proposal/approval for bulk updates, provider reconciliation and customer merges. Deterministic duplicates suggest only; optional I01 semantic matching must preserve source evidence and never merge automatically. Merge preserves references and lineage; undo requires unchanged target revisions and otherwise offers reviewed reconciliation.
- [ ] Run `bun test server/tests/customers.integration.test.ts` with disposable PostgreSQL; test cross-tenant lookup, concurrent merge, stale proposal, paid/refunded stability and duplicate/reordered billing notifications through existing billing tests if that boundary changes. CRM UI must show unavailable sync rather than fabricate payment data.
- [ ] Document experimental-to-pilot acceptance, permissions and migration/reconciliation; database/security/code review, prepare `feat: add tenant-scoped customer management`.

## B02 — Governed structured tables (G05)

**Files:** Create `server/src/data/{types,query,store,tools,routes}.ts`, `server/src/db/schema/data.ts`, `app/src/components/data/data-page.tsx`, `app/src/lib/data/{queries,mutations}.ts`, `app/src/routes/_authed/_app/capabilities.data.tsx`, `server/tests/data-query.test.ts`, `server/tests/data-access.integration.test.ts`, `app/tests/data-page.test.tsx`. Reuse existing grants/plugin factories and approval gateway. Add forward migrations and schema exports.

**Interfaces:** `DataValue=string|number|boolean|null`; `TableQuery={tableId:string;columns:string[];filters:{column:string;op:"eq"|"lt"|"gt"|"contains";value:DataValue}[];sort:{column:string;direction:"asc"|"desc"}[];limit:number;cursor?:string}`. `queryData(ctx,query,signal):Promise<{rows:Record<string,DataValue>[];nextCursor:string|null}>`; `proposeDataWrite(ctx,{tableId,operation:"insert"|"update"|"delete",rows:Record<string,DataValue>[],expectedRevision:number}):Promise<{proposalId:string}>`. Tools are `list_tables`, `query_data`, `propose_data_write`; no raw SQL tool named execute_data.

- [ ] Add failing tests for unknown columns/operators, injection payloads, another tenant's table, limit1001 and timeout. `expect(compileQuery(unregisteredColumn)).toThrow()` before any DB call. Run `bun test server/tests/data-query.test.ts app/tests/data-page.test.tsx`.
- [ ] Use metadata-defined typed columns and scoped row storage; compile validated AST to parameterized SQL. Enforce table/row visibility before pagination, max1000 rows, five-second statement timeout and cancellation. Separate DDL/table-owner privileges from row edit grants. Existing application tables are not exposed.
- [ ] Implement table view, filtered export and reviewed writes with expected revision and batch atomicity. Agents submit proposals through normal approvals, then the server rechecks row scope at execution. CSV exports neutralize formula prefixes and include format/unit metadata.
- [ ] Run `bun test server/tests/data-access.integration.test.ts`; test revoke-after-preview, concurrent edits, large filters, cancellation and transaction rollback. Record row/query bounds and performance under test dataset rather than claiming unrestricted SQL capability.
- [ ] Update capability docs, security/database review and prepare `feat: expose scoped structured data tools`.

## B03 — Portable Bot package export/import and Hermes adapter (G10)

**Files:** Extend `server/src/tenant-package.ts` and existing template-install flow. Create `server/src/agent-packages/{manifest,archive,import,export,hermes}.ts`, `shared/agent-package.ts`, `app/src/components/bot-profile/package-import.tsx`, `server/tests/agent-package.test.ts`, `server/tests/agent-package.integration.test.ts`, `app/tests/agent-package-import.test.tsx`.

**Interfaces:** `AgentPackageManifest={formatVersion:1;name:string;instructions:string;skills:string[];connectionRequirements:string[];workflowVersions:string[];files:{path:string;sha256:string;size:number}[]}`. `inspectAgentPackage(ctx,bytes:Uint8Array):Promise<{previewId:string;manifest:AgentPackageManifest;warnings:string[];requiredMappings:string[]}>`; `applyAgentPackage(ctx,{previewId,mappings:Record<string,string>,idempotencyKey:string}):Promise<{agentId:string;receiptId:string}>`; `exportAgentPackage(ctx,agentId):Promise<Uint8Array>`. Hermes input is translated into this manifest; unsupported fields are reported, never executed.

- [ ] Write failing archive tests for `../`, absolute/UNC paths, mixed separators, Windows device names, links, expanded-limit breach, duplicate normalized paths and secret-bearing entries. Assert `expect(installCalls).toBe(0)` for each rejected archive. Run `bun test server/tests/agent-package.test.ts app/tests/agent-package-import.test.tsx`.
- [ ] Stage in a task-owned temporary location, validate before extraction/application, hash entries and expire previews. Export allowlisted configuration only; exclude credentials, transcripts, user IDs, sessions, approval state and runtime binaries. Read Hermes's documented format or supplied fixture before implementing its adapter; pin tested format versions.
- [ ] Show permissions/conflicts and connection/owner/model remapping. Recheck current permissions at apply; commit atomically or produce an explicit partial-state receipt where external provisioning cannot be atomic. Imported schedules disabled and capabilities ungranted until configured.
- [ ] Run integration tests for import twice, stale preview, rollback with intervening edits, version unsupported and export->fresh user import. Validate resulting Bot in a new authorized conversation, not only archive round-trip.
- [ ] Document manifest/adapter compatibility and rollback; review and prepare `feat: import and export reviewed Bot packages`.
