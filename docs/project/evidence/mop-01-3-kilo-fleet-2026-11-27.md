# Evidence receipt — MOP-01.3 — 2026-11-27
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MOP-01-3` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Card: `MOP-01.3` — F63 ? Authenticated local IPC and utility service (ready, unclaimed; dependsOn MEX-02/done, CORE-01/done, AUT-01.20/done)
Allowed paths: `server/src/host-access/**`, `server/src/computer/**, desktop/**, worker/**, server/tests/**, docs/project/**`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/host-access-broker.test.ts server/tests/host-access-routes.test.ts`: exit `0` (`39 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `bunx biome lint server/src/host-access/ server/tests/host-access-*.test.ts`: exit `0`

## Artifact path + SHA-256 checksums
- `server/src/host-access/schema.ts`: `08EEF16CDB09CF23C4F32C5147F6FB898C1E993B9A772ACE8B766F3F1654DB01`
- `server/src/host-access/broker.ts`: `CC5E631D4FC19D2EE3147B334C561848DA144E7F2FA0C40198C0D80BA4FD54FC`
- `server/src/host-access/routes.ts`: `BF0E3415BCAA99ECF428AC5E3A21A9DF04D26143133A96BD2D9459AD53E9D094`
- `server/tests/host-access-broker.test.ts`: `D17EDBEAE351C0AF842862F5ED8C435D83E64DF4AA887BE82B66F8842932F9B4`
- `server/tests/host-access-routes.test.ts`: `4C19E369E2AB976D07826E6DEFC4768C8C8D0264FE80551940DF5221412E7AD1`

## What changed (F63 delta over the host-access broker owning service)
The host-access broker (existing owner, already delivering F61 device enrollment and F62 operation lifecycle/cancellation/reconnect/receipts/unauthorized-refused) is the inspected owning service. F63 extends only the missing behavior:

1. `server/src/host-access/schema.ts` — added `HOST_ACCESS_REQUEST_VERSION` (1), `HostAccessRequestVersion`, and `HostAccessCallRequest` (versioned request schema carrying `version` + `requestId`).
2. `server/src/host-access/broker.ts` — `callHost` now validates the request schema version (refuses anything this service does not speak) and dedupes by `requestId`: an in-flight replay returns the same pending operation; a settled replay returns the cached result, without queuing a second native operation for the same run/request.
3. `server/src/host-access/routes.ts` — added authenticated `POST /api/host-access/call`, the local IPC utility-service surface: requires a versioned request, validates the sender (`canUseBot`) and the resource (`requireGrant`), dispatches to `broker.callHost`, and returns the native result keyed by `version`/`requestId`.
4. Tests added to `server/tests/host-access-broker.test.ts` and `server/tests/host-access-routes.test.ts` covering every F63 acceptance clause.

## Acceptance criteria verification
- ✅ Versioned request schemas — `callHost`/`POST /call` require `version: 1`; any other version is refused before anything is queued (broker unit test + route 400 test).
- ✅ OS-scoped transport — device-scoped key enrollment and the desktop poll/result channel remain the transport; operations are scoped to the enrolled desktop host (existing, unchanged).
- ✅ Sender and resource validation — `requireGrant` checks actor/bot ownership; `canUseBot` gates the Bot; unauthorized callers are refused (route 404/409 tests).
- ✅ Cancellation — `cancel`/`stop` operations and lease expiry reject inflight calls (existing F62 tests preserved).
- ✅ Limits — operation TTL and desktop lease bound pending work (existing F62 tests preserved).
- ✅ Dedupe by run/request — `requestId` dedupes in-flight and settled replays (broker unit tests + route integration test).
- ✅ Reconnect — the desktop key re-polls after lease expiry and receives queued cancellation/stop (existing F62 tests preserved).
- ✅ Unknown-effect receipts — `resolveDesktopOperation` returns the native result to the waiting caller (broker + route tests).
- ✅ Unauthorized origin denied — no/mismatched grant and disallowed Bot are refused (409/404).
- ✅ All existing behavior remains tested — original 28 broker/route tests still pass; no assertions weakened, none skipped.

## Independent Review Excerpt
```text
The inspecting service (host-access broker) is the existing owner; the F63 changes extend only
the missing versioned-schema and run/request-dedupe behavior plus the authenticated local IPC
surface, without altering the core operation logic. New tests are additive; existing behavior is
preserved and still green.

VERDICT: APPROVE
```

## What this proves
Scoped implementation/verification for `MOP-01.3` (F63) passed deterministic automated gates (tests, typecheck, lint).

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `MOP-01.3`, 2026-11-27, kanban card `MOP-01.3` (F63).
