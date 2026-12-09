# GANGNIAGA — Release Hardening & Evidence Pack

> **HISTORICAL SNAPSHOT** — angka/status di dalam ini basi berbanding kanban.json/feature-registry.json semasa. Rujuk [kanban.json](kanban.json) untuk state terkini. Disposition: HISTORY.

<!-- gn-current-concept-20261202 -->
**Current continuation reference — 2 December 2026:** [CURRENT-PRODUCT-CONCEPT.md](CURRENT-PRODUCT-CONCEPT.md) consolidates the latest owner-approved concept for all agents; read before assigning implementation. Preserve all approved remaining scope and ADR 0006 exclusion.

Date: 2026-12-01 MYT. Owner direction: proceed with the remaining work, next phase and latest Markdown alignment. This is an execution addendum, not a second Kanban, acceptance waiver or release approval.

## Current verified observations
- Live kanban.json read on 2026-12-01: 165 done, 3 blocked (MCR-01, MCR-01.4, MCR-01.5; owner_excluded under ADR 0006), REL-01 backlog; total 169, WIP 3. Keep historical records; formally reconcile excluded dependencies through owner-reviewed change control, never mark them done or reactivate Creative Studio.
- Local checkout showed 675 git status entries before this documentation pass. Preserve inherited edits; no reset, clean, stash, mass stage, or force push. HEAD alone does not include the working state.
- ADR 0007 establishes NIAGA/PIXEL across welcome, sign-in and dashboard: original direct-converted GN/wordmark/pattern, Signal Orange #FF7A00, Matte Black #0A0A0A, Off White #F5F5F5, shared semantic tokens, 52 icon registry with reviewed fallback, Departure Mono display, Schibsted Grotesk headings and Inter body. THE GANG original premium pixel streetwear artwork is mandatory; Honcho/RASTER visual references only.
- Living Agent handoff follow-up: API 3001 health HTTP 200 and existing preview DB healthy at time of check; direct-chat local state installed; Playwright desktop/mobile preview, reduced motion and interrupted request path checked. Focused 8 tests / 97 assertions and direct-chat 19 tests / 66 assertions passed; app typecheck and project structure passed. No provider completion, dashboard-wide activity or current full release verified. Production Vite build failed during chunk rendering with esbuild OOM after 18,174 modules.
- Fleet log last recorded 29 Nov; no matching Python coordinator/watchdog process observed in this inspection. Do not treat an old PID file as active dispatch.

## Approved execution sequence and boundaries
| Lane | Bounded outcome / acceptance |
| --- | --- |
| Release build | Reproduce OOM without concurrent heavyweight jobs; inspect Vite config, module fanout, chunking and memory. Fix only verified cause, preserve public/auth route behavior and bundle capabilities; record successful exact-revision production build, tests and resource usage. No arbitrary RAM or dependency upgrades. |
| Living artwork | Six original character masters; Petdex-compatible 8 columns x 9 rows, 192x208 frame cells, transparent 1536x1872 atlas per character and frame metadata. Validate frame consistency, no clipped/drifting identity, role-specific working pose, reduced motion and real visual QA. Existing THE BOSS six-frame Working pilot is not a full atlas. No procedural lookalikes or paid generation without approval. |
| Runtime status | Reuse existing Activity/Attention APIs and direct-chat local state. Inspect Hermes/ACP/AG-UI event provenance; authenticated, scoped, fresh actual events, stale/unavailable fallback, terminal states, no invented progress. Verify simultaneous agents, restart, disconnect, permission isolation and real provider completion if authorized. |
| Desktop experience | After base animation and runtime acceptance, implement floating pet, roaming, quick composer, Project Room/virtual office via existing desktop stack. Opt-in, drag/resize/hide, reduced motion, no fake work status; verify native behavior, no new grants. |
| REL-01 | Independent review, exact-revision CI, authenticated E2E, disposable DB migration/recovery, security/tenant isolation, licensing, signed desktop, rollback and explicit owner release decision. No deploy/push/signing secret changes without authorization. |

Run at most three disjoint active workers, and serialize heavy build/test jobs on NIAGA-HUB. Coordinator validates existing code, claims and canonical card mappings before any code edits, uses reviewed dirty-state baseline, and registers approved gaps through change control rather than inventing board IDs. Read-only audits may precede scoped implementation. Product Bots are not engineering workers. Use approved Kilo model policy and no paid escalation. One owner per write scope; independent reviewer receives diff, commands, outputs, fingerprint and limitations. No worker may self-approve or mark a task done without evidence.

## Documentation authority
Read START-HERE, SESSION-PROMPT, OWNER-EXECUTION-ALIGNMENT, ADR 0006/0007, current Living Agent handoff and live kanban.json before assigning work. This update supersedes stale status summaries only; constitution, contract-lock, feature IDs, acceptance, permissions and original assets remain unchanged. Historical evidence remains dated. Report verified / unverified / blocked separately. No production-ready claim until REL-01 accepted.

References: [ADR 0006](adr/0006-remove-creative-studio.md), [ADR 0007](adr/0007-niaga-pixel-identity.md), [Living Agent handoff](handoffs/LIVING-AGENT-IMPLEMENTATION-20261130.md), [release checklist](RELEASE-CHECKLIST.md), [board](kanban.json), [change control](CHANGE-CONTROL.md).

<!-- owner-full-scope-20261201 -->
## Owner confirmation — 1 December 2026
Proceed with the complete previously approved scope, including all six Living Agent atlases, Hermes/ACP/direct-chat integration, desktop pet, roaming, virtual office, cross-app NIAGA/PIXEL visual verification, documentation alignment and REL-01. Do not defer or drop these items merely to declare a local release complete. Creative Studio remains excluded under ADR 0006. Existing security, evidence, resource, signing and deployment gates remain in force; do not change credentials or mark unverified work done.


<!-- direct-implementation-20261201 -->
## Direct implementation checkpoint
Owner requested direct implementation rather than reliance on worker processes. See [verified implementation and remaining gaps](evidence/direct-implementation-2026-12-01.md). Windows production build succeeded with serialized esbuild chunk transpilation; release gate and Living Agent focused tests passed. This is a local dirty-tree build, not a signed or deployed release. Full animation assets, native overlay, Virtual Office, CEO and live runtime acceptance are not closed. Read the latest evidence instead of the earlier OOM-only snapshot.
