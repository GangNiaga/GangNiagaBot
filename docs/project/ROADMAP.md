# Full Parity roadmap — dependency first

**Owner direction crosswalk:** [Owner execution alignment](OWNER-EXECUTION-ALIGNMENT.md) identifies independently safe runtime/workforce/knowledge gap discovery while preserving all parity dependencies. The roadmap is not an additional board or approval of proposed expansion.

The [CEO pilot](CEO-ORCHESTRATION-PLAN.md) describes operational acceptance for the Owner workspace.

**Sequencing reference, NOT an execution queue.** For coding use [SESSION-PROMPT.md](SESSION-PROMPT.md) and live [kanban.json](kanban.json). An independent P0 fix whose dependencies are satisfied may proceed after coordinator review when its live dependencies permit; do not create another plan or alter the original scope.

## Aligned priority overlay (20 Nov)
The current dependency graph in kanban.json incorporates the Kilo audit. Wave 0 now explicitly includes FIX-01 through FIX-07, and blocking security/data gates. Waves 3–5 retain ADV-01 advanced intelligence and automation scope. Original 24 legacy workstreams map to canonical cards in legacy-requirements.json. Release depends on both the parity and advanced scope. See ALIGNMENT.md. No product mission or technology change.
The target is OpenBot 0.73.0 + all existing GangNiagaBot capabilities + owner-approved Manus Studio 2.1.5.0 capability expansion, with selectable alternatives. Registry has 60 original + 49 new domains, not a complete enumeration. See MANUS-EXPANSION.md and ADR 0002. No mission/architecture replacement. Do not promise calendar dates without measured throughput and verified dependencies.

| Wave | Gate | Work |
|---|---|---|
| 0 Foundation | Safely preserve baseline, verify toolchain, independent review | BASE-01; BASE-02; inventory dirty changes; make atomic PR plan; harden model policy and isolation before new acting routes |
| 1 Discovery | Complete bounded capability inventory & per-feature trace | REA-01 + REA-02, compare versioned artifact / handlers / UI / tests, plugin metadata and licenses; gap/expand/alternative classifications; owner approves revised scope |
| 2 Control plane | One adapter/authorization contract; secure choices | SEC-01, CORE-01, model account/fallback budget, readiness, receipts, capability flags |
| 3 High value parity | Integrated user journey | Agents/import, skills, plugin marketplace, CLI bridge, search/library, workflow/routines, customers/data |
| 4 Local engines | Isolated optional execution | Browser/CUA, remote streaming, voice, server federation, messaging, provider authorization |
| 5 UX & business | Full parity acceptance | UI/branding, localization, dock, onboarding, generated UI, media and sites; validate all 254 plugin entries individually |
| 6 Manus expansion | MEX-01 discovery completed; MEX-02 acceptance `done` on the live board | MOP/MBR/MWF/MAD (execution, browser, workflow, SDK), MDV/MCR/MOB/MBS (developer, creative, desktop, connectors); all 49 new capability records with atomic acceptance |
| 7 Release | Release acceptance | Regression, actual migration chain on disposable PostgreSQL, desktop build/signature, authenticated E2E, cost/tenant safety, docs, recovery, independent review/owner release approval |

Waves 0 and 1 can run in parallel read-only. Do not enter write implementation until BASE-01 has safely resolved working tree. CORE and SEC are dependencies for acting alternatives. Work packages can be split into independent cards with feature IDs, exact acceptance and paths; no giant branch. Start with complete worker→result vertical slice, then parallelize safe adapter modules. Track time to review, lead time, failing gates, open evidence gaps and escaped regressions; do not optimize raw lines or number of agents.

Release policy: feature-complete means all discovered applicable atomic IDs pass their acceptance and no missing existing regressions; unsupported/conditional is not silently counted as parity; explicit owner disposition. Production readiness separate with real deployment evidence. No scope freeze before REA discovery signoff; baseline target frozen unless owner approves version bump.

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

Expansion crosswalk is not a new roadmap or approval. Map genuine gaps against existing cards and preserve release dependencies. Do not reopen Done without reviewed evidence.

Related: [OWNER-EXECUTION-ALIGNMENT.md](OWNER-EXECUTION-ALIGNMENT.md), [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md).
