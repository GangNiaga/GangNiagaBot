# Evidence Receipt — LIVE-01 — Scoped Living Agent Runtime & Providers Acceptance

- **Card ID:** `LIVE-01`
- **Date:** `2026-12-03 02:00 MYT`
- **Integration Branch / Base Revision:** `feat/reconcile-wave1-4-20261202` at `ffc731c3b5a50ea8805463162971f7f30610636b`
- **New Focused Integration Test:** `server/tests/live-01-lifecycle.integration.test.ts` (Biome check `RC=0`, strict TypeScript)
- **Prior Provenance Retained:** `docs/project/evidence/live-01-kilo-fleet-2026-11-26.md`, `docs/project/evidence/live-01-kilo-fleet-2026-12-02.md`, `docs/project/evidence/astra-live-01-acceptance-review-20261203.md`
- **Environment Boundary:** Task-owned ephemeral loopback Hermes AG-UI SSE server (`127.0.0.1:0`), real local ACP child processes, and disposable `gn_ci_test` PostgreSQL (idle preflight verified via `pg_stat_activity`). Zero contact with `gn_local_preview` or existing live services.

## 1. Acceptance Criteria Coverage Matrix

| Criterion (`kanban.json` + `astra-live-01-acceptance-review-20261203.md`) | Verified Behavior | Exact Evidence |
| --- | --- | --- |
| Authenticated Hermes (`remote_ag_ui`) run start & actor-scoped `localRuntimeActive` | `RUN_STARTED` registers positive `localRuntimeActive: true` only for `(actorA, botA)` via `createActorAgentResolver` + `runtimeActivity.middleware` + `GET /api/bots/:id/activity`; Actor B gets `404` on private Bot and `undefined` even with shared Bot view (zero global presence claims) | `server/tests/live-01-lifecycle.integration.test.ts` (`test 1`), `server/tests/bot-lifecycle-routes.test.ts` |
| Completion, transcript persistence & reopen, second-actor denial | `RUN_FINISHED` clears `localRuntimeActive`; `channelStore.recordActivity` persists `lastMessage`, `lastMessageAt`, and `lastMessageAgentId` in `gn_ci_test`; fresh `createChannelStore` reload returns exact persisted transcript; Actor B receives empty list and `ChannelNotFoundError` on write | `server/tests/live-01-lifecycle.integration.test.ts` (`test 1`), `server/tests/channel-activity.integration.test.ts` |
| Two actors & two threads concurrent runs + cancel/disconnect cleanup | Actor A/Thread A and Actor B/Thread B run concurrently with isolated `localRuntimeActive`; `agentA.abortRun()` mid-stream clears only Actor A while Actor B remains active until normal completion | `server/tests/live-01-lifecycle.integration.test.ts` (`test 2`), `server/tests/runtime-activity.test.ts` |
| Restart fail-closed behavior | Fresh `createRuntimeActivity()` instance starts with `hasActive === false` (no stale online claim) while durable channel activity in `gn_ci_test` survives reload | `server/tests/live-01-lifecycle.integration.test.ts` (`test 1`), `app/tests/living-agent-state.test.ts` |
| Failure (`RUN_ERROR`) & unavailable endpoint fallback | Hermes `RUN_ERROR` clears `localRuntimeActive`; closed loopback port triggers `BotUnreachableError` (`ConnectionRefused`) via `sayingWhenUnreachable` cleanly without setting active state or hanging | `server/tests/live-01-lifecycle.integration.test.ts` (`test 3`) |
| Authenticated ACP `/inspect` & `/start` lifecycle + authorization & audit | Admin `/api/acp/inspect` parses real process version/capabilities (`1.4.2`, `["stream","cancel","tools"]`) and logs `bot.acp_inspected`; admin `/api/acp/start` spawns real session (`pid > 0`) and logs `bot.acp_started`; non-admin denied (`403`); unconfigured runtime returns `404`; broken binary returns `502` | `server/tests/live-01-lifecycle.integration.test.ts` (`test 4`), `server/tests/acp-adapter.test.ts`, `server/tests/acp-process.integration.test.ts` |
| Capacity-limit guard & Living Agent UI state contract | `runtime-activity.ts` capacity drops emit rate-limited structured warning; `living-agent-state.ts` fails closed on absent/stale/paused snapshots and preserves pause/approval precedence | `server/tests/runtime-activity.test.ts`, `app/tests/living-agent-state.test.ts` |

## 2. Deterministic Verification Results (`gn_ci_test`)

- `bun --no-env-file x biome check server/tests/live-01-lifecycle.integration.test.ts`: `RC=0`
- Focused test suites (all `RC=0`, `0` skipped, `0` failed):
  - `server/tests/live-01-lifecycle.integration.test.ts`: **4 pass, 0 fail, 36 expect() calls**
  - `server/tests/runtime-activity.test.ts`: **5 pass, 0 fail, 22 expect() calls**
  - `server/tests/acp-adapter.test.ts`: **7 pass, 0 fail, 14 expect() calls**
  - `server/tests/acp-process.integration.test.ts`: **5 pass, 0 fail, 6 expect() calls**
  - `server/tests/channel-activity-input.test.ts`: **5 pass, 0 fail, 9 expect() calls**
  - `server/tests/channel-activity.integration.test.ts`: **20 pass, 0 fail, 33 expect() calls**
  - `server/tests/bot-lifecycle-routes.test.ts`: **11 pass, 0 fail, 37 expect() calls**
  - `app/tests/living-agent-state.test.ts`: **6 pass, 0 fail, 34 expect() calls**
- **Aggregate focused scope:** **63 pass, 0 fail, 191 expect() calls across 8 files**.

## 3. Scope Boundaries & Honest Limitations

- Verification used an isolated task-owned Hermes-compatible AG-UI SSE server (`127.0.0.1:0`), real local ACP child processes, and disposable `gn_ci_test` PostgreSQL in accordance with owner live-service restrictions.
- Live probes against the existing Hermes bridge on `:18643` and `gn_local_preview` on `:3001` were intentionally excluded to avoid disturbing live owner services.
- Independent review verdict is recorded separately before board status promotion.
