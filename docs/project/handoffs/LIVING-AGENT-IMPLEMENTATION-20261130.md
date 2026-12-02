# THE GANG Living Agent — implementation receipt
Date: 2026-11-30 MYT. Owner direction: proceed with Batmeme/Petdex-inspired Living Agent and remaining tasks.

Implemented locally (not release accepted):
- app/src/lib/living-agent-state.ts: evidence-driven state taxonomy, fail-closed freshness and Petdex 9-row mapping.
- app/src/components/agents/living-gang.tsx, living-gang.css: approved roster identity mapping, authenticated activity panel, click-through to existing Bot profiles, source-derived static fallbacks, six-frame THE BOSS working-row pilot, reduced motion. Public animation demo uses no Bot activity requests.
- app/src/assets/brand/pixel/living/boss-working.png: 1152x208, 6 cells; low-resolution source-derived pilot, not a full atlas.
- app/src/components/edition/gangniaga-brand.tsx and gangniaga-landing.tsx: shared dashboard and landing presentation.
- app/tests/living-agent-state.test.ts: stale/absent/paused snapshots, waiting, working, handoff, failure and result-ready tests.
- No authentication, permissions, database schema, billing, model or provider changes. No board status changes or contract re-lock.

Evidence: 29 focused tests passed, 318 assertions; app TypeScript passed for initial controller/dashboard integration; project structure passed 207 feature records, 169 cards. Public preview code added after that focused run; Playwright public preview timeout at navigation (cold dev server). Full final build, authenticated dashboard, production acceptance, independent review not verified. Local UI port 3010 restarted; API 3001 and preview DB port 55439 not listening. No auth bypass or alternate DB startup.

Open: all six full 9-row character atlases, role-specific poses, direct-chat/AG-UI and external runtime telemetry, desktop floating overlay/roaming, project room/virtual office. Higher-resolution source-derived asset bundle created in chat; only compact working pilot transferred into local checkout. Historical MCR-01/MCR-01.4/MCR-01.5 blocked: owner excluded dedicated Creative Studio in ADR 0006, do not reactivate. REL-01 backlog remains subject to exact revision, signed desktop, security/authorization, real database, CI, E2E and independent review gates. Preserve 165 existing done cards without claiming independent acceptance.

## Follow-up - 2026-12-01 MYT

- Restarted the local API on port 3001 against the existing loopback preview database on port 55439, without seeding. The launcher timed out before the cold start completed. A subsequent health check returned HTTP 200 and database healthy.
- Direct chat now renders the GANGNIAGA character for an exact approved profile in a visible, active one-Bot conversation. It uses the same turn state as the composer and reports working, input needed, turn failed, or idle. This status is local to the open conversation.
- Playwright verified the preview artwork on desktop and mobile, reduced motion on mobile, and the Living Agent badge in the local direct chat. The direct-chat failure-path test observed idle, working, and failed with an interrupted browser request before the provider. No live provider completion or dashboard-wide chat activity was verified in that test.
- Focused state and brand tests: 8 passed, 97 assertions. App TypeScript and the project structure check passed. The canonical board still has 165 of 169 cards done. The three unfinished MCR cards are parked under ADR 0006, and REL-01 remains in backlog.
- Direct-chat regression suite: 19 passed, 66 assertions. The production Vite build transformed 18,174 modules and stopped on an esbuild out-of-memory error during chunk rendering on NIAGA-HUB.

<!-- direct-implementation-20261201 -->
## Direct implementation follow-up — 2026-12-01
Full-atlas renderer and positive AG-UI activity observation implemented and tested. See [direct implementation evidence](../evidence/direct-implementation-2026-12-01.md) for actual results and remaining limitations. Full character atlas artwork, native Desktop Pet, Virtual Office and live provider acceptance remain incomplete.

