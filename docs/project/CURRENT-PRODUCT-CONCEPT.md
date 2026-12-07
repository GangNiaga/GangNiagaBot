# GANGNIAGA — Current Product & NIAGA/PIXEL Concept

**Provenance of the 2 December concept snapshot:** approved product intent and historical local observations. This docs-only branch does not include the local runtime/brand implementation or original master bytes. Verify source and asset paths against the actual checkout; missing code is not accepted or permission to substitute. No new task is accepted by this draft.

For the current deployment/verification split, read [Status ciri](../handbook/status.md); the concept below specifies intent, not release status.

Date: 2026-12-02 MYT. Owner-approved concept consolidation for continuing agents. Read before any UI, character, workflow, runtime or product implementation. This is a navigation and handover supplement to existing approved decisions, not a new constitution, ADR, task queue, privilege grant or release approval. Preserve locked requirements and independent review.

## 1. Current product direction

GANGNIAGA is the governed AI Business Operating System: **Bring the GANG. We'll handle the NIAGA.** GANG = people, direction and ambition; NIAGA = accountable business operations. GangNiagaBot is the primary product; OpenMuse remains the personal workspace, PILOTKIT billing/verification, FUR a separate reference/project. Do not merge identities, databases or orchestration engines. Reuse the existing authorization, tools, grants, audit, skills, channels, routines and workflows. See [owner alignment](OWNER-EXECUTION-ALIGNMENT.md) and [CEO plan](CEO-ORCHESTRATION-PLAN.md).

- CEO / THE BOSS takes a business goal and constraints, chooses strategy without needless niche questions, proposes one evidence-backed plan, and delegates within the authorized mandate. Use existing Project Room, channels, task, Boardroom/approval and artifact contracts where appropriate; implement missing acceptance rather than assert completion. Do not treat development authorization as authority to spend, publish or bypass business approvals.
- THE OPERATOR specializes in authorized PC/browser work: Stitch AI, Google AI Studio, Flow, NotebookLM, Gemini Web, ChatGPT/Codex Web. Verify each actual platform operation, outputs, session permissions and error recovery; no automatic blanket access.
- Maintain the direct inference baseline and scoped Hermes/ACP/AG-UI integration. Actual live provider tests and CEO P0-P6 acceptance remain open. No paid fallback under RM0 mandate.
- Creative Studio expansion is excluded under [ADR 0006](adr/0006-remove-creative-studio.md). Never reopen MCR-01/MCR-01.4/MCR-01.5 merely to achieve 100%. Preserve shared Files, Browser, Terminal, slides and other approved capabilities where still in scope.

## 2. Locked visual direction — NIAGA/PIXEL

Authority: [ADR 0007](adr/0007-niaga-pixel-identity.md), [design contract](DESIGN-SYSTEM.md) and actual shared brand tokens. Honcho = editorial layout, hierarchy and interface reference; RASTER = high-end pixel visual language; FUR = character research reference; Pixelarticons = icon language; THE GANG original approved artwork = character source; Hermes/Batmeme/Petdex = technical animation reference. Do not copy third-party artwork, logos or proprietary code. Review licensing before asset reuse.

- Use ONE coherent NIAGA/PIXEL design across welcome, sign-in, dashboard, navigation/sidebar, chat, Bot profiles, Components Gallery, Connections, workflow/automation, Project Room, Boardroom, settings and supported desktop/mobile views. Respect existing skins, themes, routes, responsive behavior and accessibility.
- Preserve GN monogram, GANGNIAGA wordmark and diagonal brand pattern: direct pixel conversion only; no reinterpretation, generated replacement, proportion change or new branding. Retain original master PNGs. Pixel SVGs are converted artwork, not a claim of true vector production masters.
- Signal Orange #FF7A00, Matte Black #0A0A0A, Off White #F5F5F5, Charcoal #161616; existing semantic light/dark tokens and contrast remain authoritative. Orange is not a generic success/error color.
- Departure Mono display/metadata accents; Schibsted Grotesk heading hierarchy; Inter body, forms and chat. No pixel font for all reading content. Preserve legibility, EN/BM, keyboard/focus, target sizes and reduced motion.
- Reuse existing 52-icon NIAGA/PIXEL registry/typed Tabler adapter and reviewed semantic fallback. Pixel icons for components/buttons; do not replace all icons with a single glyph or discard accessibility labels. Keep layouts restrained, high-end and consistent. No generic gradients, cheap procedural avatars, fake dashboards, invented connections or fake operational metrics.

### Source map (verify paths and current contents before modifying)
- [brand.css](../../app/src/brand.css), [shared brand component](../../app/src/components/edition/gangniaga-brand.tsx), icon adapter (`../../app/src/components/edition/niaga-icons.tsx`, local/reference path; not included in this draft), brand tests (`../../app/tests/niaga-pixel.test.tsx`, local/reference path; not included in this draft).
- Converted assets: app/src/assets/brand/pixel/mark.svg, wordmark.svg, pattern.svg; original PNG assets remain in app/src/assets/brand/. Departure Mono license: app/src/assets/brand/pixel/Departure-Mono-OFL.txt. Do not distribute raw font files.
- Corporate manual: GANGNIAGA-BRAND-GUIDELINES.md (workspace reference; not bundled) when workspace is present. Use this repo supplement when checked out independently.

## 3. THE GANG — Premium Pixel Streetwear / Series 001

Use the exact approved character master, not a new design inspired by it. Preserve face, outfit, silhouette, proportions, accessories, palette, shading and pixel density. Existing thumbnails and portrait crops are not full sprite sheets. Registry gang-characters.ts (`../../app/src/lib/gang-characters.ts`, local/reference path; not included in this draft) is the source of current mapping; use actual actor-visible profile ID and avatar seed, never infer rights from the name or character.

| Character | Role |
| --- | --- |
| THE BOSS | CEO / General Assistant |
| THE OPERATOR | Computer Use |
| THE BROKER | Finance |
| THE ENGINEER | Engineering |
| THE ARCHIVIST | Knowledge |
| THE RUNNER | Scoped execution |

## 4. Living Agent — Petdex-compatible animation contract

One transparent 1536 x 1872 atlas per character, 8 columns x 9 rows of 192 x 208 cells. Row order and active frames: idle 6, running right 8, running left 8, waving 4, jumping 5, failed 8, waiting 6, working 6, review 6. See actual atlas helper (`../../app/src/lib/living-agent-atlas.ts`, local/reference path; not included in this draft) for renderer contract. Each frame must be visually reviewed against original artwork; no procedural box/polygon substitute, identity drift, fake frames or duplicated static cells claimed as complete motion. Role-specific working animation; consistent registration and transparent padding. Use original master fallback for unavailable or invalid assets. Reduced motion and accessible status labels mandatory.

- Six complete reviewed atlases remain required. Current installed living folder contains boss-working.png, a six-frame Working pilot (1152 x 208); no complete atlas is verified. Do not claim six full atlases exist.
- Existing state controller (`../../app/src/lib/living-agent-state.ts`, local/reference path; not included in this draft), renderer (`../../app/src/components/agents/living-gang.tsx`, local/reference path; not included in this draft), CSS (`../../app/src/components/agents/living-gang.css`, local/reference path; not included in this draft), runtime observer (`../../server/src/agents/runtime-activity.ts`, local/reference path; not included in this draft), [agent resolver](../../server/src/agents/agent-resolver.ts) and [authorized activity route](../../server/src/agents/lifecycle-routes.ts) are the implementation starting points. Existing activity and attention APIs remain authoritative.
- Runtime labels require actual authenticated actor/Bot evidence, current freshness, matching start/terminal/error events and cleanup on cancel/disconnect. Do not equate registry presence, old scheduled tasks or animations with online/working. Paused, approval and unavailable must not be overridden by decorative motion. Replica-local observation is not global presence. Public preview must stay explicitly a demo.
- Required advanced scope: opt-in floating native Desktop Pet, autonomous idle roaming, quick composer, speech/status bubble, drag/resize/hide/restore, interactions/reactions and Virtual Office/Project Room character presentation. Build through existing desktop and authorized chat boundaries; no fake work states, no automatic task dispatch from decorative animation, no new privileges. A browser-only overlay is not native desktop acceptance. These remain incomplete; do not omit them to declare release complete.

## 5. Evidence and continuation

Read direct implementation evidence (`evidence/direct-implementation-2026-12-01.md`, local/reference path; not included in this draft), Living Agent handoff (`handoffs/LIVING-AGENT-IMPLEMENTATION-20261130.md`, local/reference path; not included in this draft) and Release Hardening (`RELEASE-HARDENING-20261201.md`, local/reference path; not included in this draft). Prior results: focused tests/typechecks passed and local frontend production build succeeded after serial Windows transpilation. Not a clean committed, signed or deployed release. 2 Dec runtime check could not reach frontend 3010, backend 3001, Hermes 8642 or OpenMuse 8787; CMD worked despite PowerShell timeout. Recheck host, actual DB identity and services before claiming recovery. Do not reset/reseed or kill unrelated processes.

Canonical board remains [kanban.json](kanban.json); historical 165/169 is not full product acceptance. Map approved gaps to existing cards or record through change control; no shadow queue or new arbitrary feature IDs. Owner requests direct implementation and full completion of all approved scope, not repeated delegation/roadmap. Future assigned agents may continue their actual permitted scope with clear ownership. Do not wait on stale worker processes. Preserve unrelated working-tree changes, independent review, release/security gates and permissions. No additional routine owner approval is needed merely to continue already authorized tasks; material scope/policy/credential/payment/publish/deploy changes retain existing gates.

## 6. Handoff / acceptance for every assigned task

Before edit: read START-HERE and SESSION-PROMPT, this concept, applicable ADRs and actual source/tests; resolve any real conflict under change control. State exact task, paths, existing work, proposed delta and acceptance. Carry this concept summary directly in any worker brief (never instruct a worker to skip the canonical bootstrap). After edit: provide exact source changes, command/exit/evidence, visual screenshots at mobile/desktop and themes when applicable, permission/negative tests, known gaps and next executable task. Distinguish design concept, implemented, tested, independently accepted and deployed. Keep original artwork and all approved features; do not weaken tests or alter protected locks to manufacture a pass.

## 7. Bounded generated agent brief

<!-- gn-agent-brief-start -->
GANGNIAGA — Bring the GANG. We'll handle the NIAGA. Governed AI Business OS, one CEO role, scoped workforce, Project Rooms and Boardroom; no parallel orchestration or permission authority. OpenMuse personal; PILOTKIT billing. NIAGA/PIXEL across landing, sign-in, dashboard, chat, settings, desktop and mobile. Honcho/RASTER are references only. Preserve original GN/wordmark/pattern by direct pixel conversion; THE GANG Series 001 original artwork and six role identities must not be redrawn. Signal Orange #FF7A00, Matte Black #0A0A0A, Off White #F5F5F5, Charcoal #161616; Departure Mono display, Schibsted Grotesk headings, Inter body; 52 pixel icons with semantic fallback, accessible EN/BM, themes and reduced motion. Petdex 8x9 cells of 192x208 (1536x1872); only THE BOSS Working pilot installed, six complete atlases not verified. Living Agent uses authenticated fresh actor/Bot events, never fake online/working states. Native Desktop Pet, roaming, quick composer, Virtual Office, real Hermes/ACP and CEO acceptance remain open. Computer Use Specialist operates authorized AI web/PC tools only. ADR 0006 retires dedicated Creative Studio F94–F99/MCR-01 and children; never dispatch or revive. Preserve shared Library, slide artifacts, Browser, Terminal and Developer Studio. Deliver actual scoped code/tests/evidence, not another roadmap or waiting for stale workers. Preserve approved scope, RM0, security, acceptance, locks and independent review. No paid escalation, auth bypass, self-approval, production side effects or unverified success.
<!-- gn-agent-brief-end -->

## 8. Task-specific specifications

[Asset registry](BRAND-ASSET-REGISTRY.json), [character bible](THE-GANG-CHARACTER-BIBLE.md), [Living Agent](LIVING-AGENT-SPEC.md), [UI matrix](UI-SURFACE-ALIGNMENT.md). Generated brief SHA-256 identifies this file, not release approval.

## 9. Final alignment references

[Concept acceptance crosswalk](CONCEPT-ACCEPTANCE-CROSSWALK.md), [original master recovery](ASSET-MASTER-SOURCE.md) and [proposed protected reconciliation ADR 0008](adr/0008-current-concept-contract-reconciliation.md). The original master is recovered but not installed locally; candidate protected changes await independent exact-diff review. Active scope follows ADR 0006/0007 and current bootstrap. Do not infer new card approval or release acceptance.

**Frame count:** 57 active frames per character (342 across six), within 72 atlas cells. Unused cells are not animation frames.
