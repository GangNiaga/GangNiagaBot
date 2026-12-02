# Evidence receipt — MOP-01.3 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MOP-01-3` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_de1d70dcfffeb09j29vaYeXqLP`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_de1cd18f5ffecBfvH121O9MY6D`), run `mop-01-3-7173273a`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/host-access-broker.test.ts server/tests/host-access-routes.test.ts`: exit `0` (`39 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`

## Artifact path + SHA-256 checksums
- `docs/project/evidence/mop-01-3-kilo-fleet-2026-11-27.md`: `bd88429d3e874d42f4ba82536391942c0147b6b583b36e3c201ec59adba00851`
- `server/src/host-access/broker.ts`: `cc5e631d4fc19d2ee3147b334c561848da144e7f2fa0c40198c0d80ba4fd54fc`
- `server/src/host-access/routes.ts`: `bf0e3415bcaa99ecf428ac5e3a21a9df04d26143133a96bd2d9459ad53e9d094`
- `server/src/host-access/schema.ts`: `08eef16cdb09cf23c4f32c5147f6fb898c1e993b9a772ace8b766f3f1654db01`
- `server/tests/host-access-broker.test.ts`: `d17edbeae351c0af842862f5ed8c435d83e64df4aa887be82b66f8842932f9b4`
- `server/tests/host-access-routes.test.ts`: `4c19e369e2ab976d07826e6defc4768c8c8d0264fe80551940df5221412e7ad1`

## Independent Review Excerpt
```text
I've thoroughly reviewed all the changed files and test evidence for card `MOP-01.3` (F63 — Authenticated local IPC and utility service). Here's my analysis:

## Implementation Review

### Changes across 4 files:

1. **`schema.ts`** — Added `HOST_ACCESS_REQUEST_VERSION = 1`, `HostAccessRequestVersion` type, and `HostAccessCallRequest` type with `version`, `requestId`, `kind`, `botId`, `actorId`, `grantId`, and optional fields.

2. **`broker.ts`** — Added `inflight` and `settled` Maps keyed by `requestId`. `callHost` now:
   - Refuses unsupported schema versions **before** any grant check or queuing
   - Dedupe: in-flight replay returns same pending operation; settled replay returns cached result without queuing a second native operation

3. **`routes.ts`** — Added `POST /api/host-access/call` with:
   - Versioned request validation (400 if missing/wrong version)
   - Sender validation via `canUseBot` (404 if Bot not available)
   - Resource validation via `requireGrant` (409 if grant not owned)
   - Dispatch to `broker.callHost`
   - Returns native result keyed by `version`/`requestId`

4. **Tests** — Full coverage of all F63 acceptance clauses in both broker and route tests.

## Gate Results (all passed)
- `bun --no-env-file test ...`: exit 0 (39 pass, 0 skip)
- `bun run --filter server typecheck`: exit 0
- `bunx biome lint ...`: exit 0

## Acceptance Criteria Verification

| Criteria | Status |
|---|---|
| Versioned request schemas | ✅ `callHost`/`POST /call` require `version: 1`; any other version refused before queuing |
| OS-scoped transport | ✅ Device-scoped key enrollment and desktop poll/result channel unchanged |
| Sender validation | ✅ `canUseBot` check in routes (404 if Bot not available) |
| Resource validation | ✅ `requireGrant` check in routes (409 if grant not owned) |
| Dedupe by run/request | ✅ In-flight + settled replay tests in both broker and route tests |
| Cancellation | ✅ Existing behavior preserved |
| Unauthorized origin denied | ✅ Sender + resource validation enforce authorization |
| All existing behavior tested | ✅ All 39 tests pass |

---
**VERDICT: APPROVE**
```

## What this proves
Scoped implementation/verification for `MOP-01.3` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_de1cd18f5ffecBfvH121O9MY6D` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-28T02:10:10+08:00, `MOP-01.3`
