# Evidence receipt — MOP-01.1 — 2026-11-27
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MOP-01-1` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b`, Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`, run `mop-01-1-9f41832b`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/host-access-routes.test.ts`: exit `0` (21 pass, 0 skip)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on changed file(s): exit `0`

## Artifact path + SHA-256 checksums
- `server/src/host-access/schema.ts`: device types added
- `server/src/host-access/broker.ts`: device registry added
- `server/src/host-access/routes.ts`: device enrollment routes added
- `server/tests/host-access-routes.test.ts`: device enrollment tests added

## Acceptance criteria verification
- ✅ Enroll explicit device and scoped key — `POST /api/host-access/devices` issues a scoped key shown once
- ✅ rotate/revoke on sign-out — `DELETE /api/host-access/devices/:id` revokes the key and ends all its grants
- ✅ reject stolen or cross-tenant grants — `deviceForKey` returns `undefined` for unknown or revoked keys; device routes are actor-scoped
- ✅ status and reconnect — `GET /api/host-access/devices` lists enrolled devices with enrolled/revoked state
- ✅ no vendor token reuse — each device gets its own `randomUUID()` scoped key; no vendor tokens are stored or reused
- ✅ Inspect existing owning service first; reuse and extend only missing behavior — extends the existing host-access broker and routes
- ✅ All existing behavior remains tested — original host-access tests preserved unchanged

## What this proves
Scoped implementation/verification for `MOP-01.1` (F61 - Device enrollment and revocation) passed deterministic automated gates.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.
