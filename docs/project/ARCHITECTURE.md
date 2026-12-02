# Architecture and placement contract

**Current product interpretation:** The governed CEO is a business-facing role atop existing authorized orchestration, channels, tasks, approvals and audit; not a second engine. Living Agent, native pet and Virtual Office are presentation of actual scoped state via existing UI/desktop/runtime contracts, not authority. Reuse Hermes/ACP/AG-UI per ADR 0005. ADR 0006 retires dedicated Creative Studio, not shared Library, Browser, Terminal, Developer Studio or slide artifacts. Read CURRENT-PRODUCT-CONCEPT.md and CONCEPT-ACCEPTANCE-CROSSWALK.md; retain existing topology and all permission/acceptance rules.
Baseline: app/PRODUCT.md, docs/architecture.md, docs/feature-ownership.md and workspace README. Implementations are not asserted live.

## Keep current topology
| Area | Authority / owner |
|---|---|
| app/ | React/Vite/TanStack routing; canonical UI surfaces, not duplicated screens |
| server/ | Hono/Bun; identity, actor, policy, data, agent orchestration |
| shared/ and toolkit/ | Shared contracts and AG-UI interfaces; compatible types |
| worker/ | Routines/queues, durable state via PostgreSQL |
| agent-computer/, supervisor/ | Isolated runtime and browser/computer lifecycle |
| desktop/ | Tauri; optional local bridge with explicit consent |
| GangNiaga-OpenMuse | Personal conversations/tasks/artifacts via authenticated adapter only |
| PILOTKIT | Billing verification and Stripe adapter; canonical ledger in Bot |
| OpenBot installation | REA evidence and optional external execution; never modify binaries |

## Adapter contract (proposed implementation, not existing interface)
Create narrowly scoped adapters only after locating existing service/factory. Capability descriptor: stable id, kind, version, platform, supported operations, required grants, readiness, data residency, cost tier. Registry lists only configured/authorized engines. Per-user/Bot preference chooses allowed engine; admin policy may restrict it. Explicit engine id + effective actor/tenant + run id + request id + deadline + cancellation + idempotency key. Tool results use validated structured schemas with outcome: completed, failed, needs_approval, unavailable, cancelled, unknown_effect. Record selected engine and receipt; never replay unknown external writes automatically. Fallback must respect account/provider/tenant/cost policy and not duplicate effects. Use canonical gateway for resolve → decide → audit → act. Persist work/retry state outside process; verify replica behavior. Capability discovery isn't authorization.

## Existing paths to extend first
Bots/runtime: server/src/agents, app/src/components/bot-profile; model: server/src/routing; browser/computer: server/src/computer, agent-computer, Studio; automation: server/src/automation, worker, app/src/components/automation; library/search: server/src/library, search; customers: server/src/customers; plugins: server/src/plugins; policy: server/src/access, approvals, audit. Confirm actual paths before changes. UI destinations /studio, /automation, /library, /customers, /connections, /bots and /admin; no competing dashboards.
Shared agent tables: restricted per-tenant workspace service separate from app DB administrative interface; same tenant authority. Site hosting: independent provider adapter with preview/explicit publish/caps. Migration importer: staging/validate/preview/apply; no secret import. Remote servers: separate authority and scoped credentials. Voice: cloud/local adapters with actual model readiness. Native execution: no host root/default full access; preflight permissions, cancel, audit.

## Scaffold rule
Use existing repo package manager and patterns. Before new module, find owning route/service/schema and show why extension is insufficient. New folder only for a bounded domain, typed interface, tests, migration if needed, and docs. No umbrella monorepo or scaffold-from-scratch. For future consolidation submit ADR with measured build/test cost, ownership, migration, rollback; do not implement as incidental work.
