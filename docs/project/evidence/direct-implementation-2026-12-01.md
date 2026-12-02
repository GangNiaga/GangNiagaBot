# Direct implementation — 1 December 2026 MYT

Owner instruction: implement the full approved remaining scope directly; do not rely on delegated workers. Creative Studio remains excluded (ADR 0006). No board transition, lock changes, new provider, or production deployment.

## Implemented and tested in the current local checkout
- Petdex renderer: app/src/lib/living-agent-atlas.ts, app/src/components/agents/living-gang.tsx and living-gang.css. Validate actual atlas dimensions, state row and frame count; no animation on unknown/paused, static master fallback on missing/broken images, reduced motion. Full six-character artwork still missing; THE BOSS six-frame pilot remains the only installed animated asset.
- Runtime observation: server/src/agents/runtime-activity.ts, agent-resolver.ts, lifecycle-routes.ts, app/src/lib/bot-lifecycle/queries.ts and living-agent-state.ts. Positive, bounded, replica-local AG-UI stream observation, scoped to caller and Bot; internal runs excluded through the existing asked-run predicate; cleanup at terminal, error and unsubscribe. Existing authorized Activity endpoint reused. No new database, permissions, connection/presence claims, or analytics requirement. Real Hermes/ACP provider completion and cross-replica visibility remain unverified.
- Release CI tests: split Git fixture loops into individual scenarios with bounded 15s timeouts. Preserve full-check assertions; no release-gate logic changes.
- Windows build: app/build/serial-transpile.ts and app/vite.config.ts serialize Vite's existing esbuild renderChunk hook on Windows, retaining original output/options. Vite 7.3.6 hook verified in installed source. No dependency changes. Tests verify concurrency, arguments, context and rejection. Earlier builds failed at Windows realpath, native Bun/Rollup segmentation fault, and esbuild VirtualAlloc errno 1455. System commit headroom fell to 92 MB during the successful attempt; avoid concurrent heavy builds and do not change OS settings or kill unrelated processes.

## Exact observed commands and results
- bun --no-env-file test --timeout 30000 scripts/release-candidate-check.test.ts scripts/release-ci-gate.test.ts app/tests/living-agent-state.test.ts app/tests/niaga-pixel.test.tsx app/tests/vite-listen.test.ts: 42 pass, 0 fail, 177 assertions (before splitting tests).
- app atlas/state/brand suite: 10 pass, 0 fail, 110 assertions.
- runtime/activity/resolver/atlas/state suite: 30 pass, 0 fail, 116 assertions.
- latest API isolation, runtime, state and atlas suite: 23 pass, 0 fail, 99 assertions; focused Biome lint 11 files exit 0.
- scripts/release-ci-gate.test.ts after splitting: 24 pass, 0 fail, 53 assertions (default CLI timeout).
- serial-transpile/router/vite-listen suite: 9 pass, 0 fail, 30 assertions.
- Server TypeScript: Node with 6144 MB heap exit 0 after 3072 MB heap failure. App TypeScript passed before final build guard.
- Production build, app cwd: GOMAXPROCS=2, GOMEMLIMIT=768MiB, node --max-old-space-size=3072 node_modules/vite/bin/vite.js build --outDir <TEMP>\gn-serial-build-fabb450c4a254b5ebddf1dedcd798059. 18,175 transformed modules, actual minified build exit 0, index.html exists; duration 79s. Chunk-size warnings remain. This is the local dirty-tree artifact, not an exact committed release.
- Project guard: 207 feature records; 169 cards; structural PASS only.

## Not closed
Six complete reviewed character atlases, native desktop overlay/roaming, virtual office/Project Room integration, live Hermes/ACP and autonomous CEO acceptance, full security/feature audit, signed desktop, complete CI and deployment. Canonical board unchanged: 165 done, 3 owner-excluded blocked, REL-01 backlog. No background worker claimed. Preserve all existing unrelated edits.

## Final static verification
After the successful build, corrected only the TypeScript generic signature of serialAsync (no runtime logic change). Final application TypeScript exit 0, serial-transpile tests 2 pass / 0 fail / 5 assertions, diff check exit 0. Build helper lint exit 0. Frontend /welcome and backend /api/health both HTTP 200; no authenticated live provider run or new backend deployment verified. Canonical release addendum and Living Agent handoff updated to link this receipt.
