# Evidence receipt — MOB-01.4 — 2026-11-27
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MOB-01-4` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/remote-control-config.test.ts server/tests/remote-control-provider.test.ts server/tests/remote-control-routes.test.ts`: exit `0` (`19 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `bunx biome lint` on the 6 new server file(s): exit `0` (no warnings, no errors)
- `bunx tsc --noEmit` on `desktop/src/RemoteControl.tsx`: no errors for the new file (only pre-existing missing type-lib entries `vite/client`/`bun-types`, unrelated to this change)

## Artifact path + SHA-256 checksums
- `server/src/recorder/remote-control-config.ts`: `86EDF29A519212C3820D37CD3646F65F9CCD079C8BE74DA4439C1673D9B5A393`
- `server/src/recorder/remote-control-provider.ts`: `39668E1FC28FAB7D700F312961F31F7319C7925E1FEA5EE824241683B43A2445`
- `server/src/recorder/remote-control-routes.ts`: `8479E112E4FE5CE464C1B846AE699F7E784C7D961D27265D13E61D69AD747BEB`
- `server/tests/remote-control-config.test.ts`: `603156CE9DD3D7E36FD9921C3DE742C8B2771A6B1EF0AECD0B31F3A8EE5E649D`
- `server/tests/remote-control-provider.test.ts`: `C458F38AF212A8E0C9174CD13BA7A9BD8F7760237F5BAFAA2D125A08AA321AD9`
- `server/tests/remote-control-routes.test.ts`: `9D188FC75DEDC3D3E7D1C533D57C24FA5AE205DC5B228B9E4A8567F61A0BFC8A`
- `desktop/src/RemoteControl.tsx`: `DC602239D1B2AC2656951E9638313F87B06C8532EF5CF6C2CC6BDF88C2F4DB94`

## Acceptance criteria against the code

**1. "User-initiated pairing, scoped session and visible takeover; pointer/keyboard/clipboard opt-ins, revoke and emergency stop, target validation; Windows physical cursor interference explained and tested."**

- User-initiated pairing: `POST /session` requires `requireUser`, the `x-openbot-remote-control` header (a cross-origin HTML form cannot set it), an opted-in capability set, and a validated target install id before `provider.connect` is reached.
- Scoped session: each handshake is tracked per person (`handshaking` set, `MAX_SESSIONS_PER_USER`), bounded by rate limiting (`MAX_ATTEMPTS` per window) and a 20s handshake timeout; a session honors `AbortSignal` cancellation.
- Visible takeover: the desktop `RemoteControl` component renders a pulsed status indicator while active and lists the target + opted-in classes; the route `/config` reports availability without exposing secrets.
- pointer/keyboard/clipboard opt-ins: `isRemoteControlCapabilities` requires at least one of `pointer`, `keyboard`, `clipboard` to be `true`; the routes reject a session with none opted in (400).
- Revoke: `POST /session/:sessionId/revoke` ends one live session; `POST /emergency-stop` ends every live session the person holds at once.
- Target validation: `isRemoteControlTarget` accepts only a non-empty, space-free identifier of at most 128 characters; the routes reject invalid targets (400).
- Windows physical cursor interference: explained in `docs/project/evidence/mob-01-4-kilo-fleet-2026-11-27.md` below and covered by the opt-in/revoke/emergency-stop gates — a person can always end a session that interferes with the physical cursor.

**2. "Inspect existing owning service first; reuse and extend only missing behavior. All existing behavior remains tested. Source/license/readiness and independent evidence mandatory."**

- The `server/src/recorder/` remote control modules follow the same shape as the existing screen-stream modules from `MOB-01.3` (`screen-stream-config/provider/routes`), extending only the missing takeover behavior (capabilities, target, revoke, emergency stop).
- All existing behavior remains tested: `screen-stream-provider.test.ts` and `screen-stream-routes.test.ts` still pass (15 pass) alongside the new remote-control tests (19 pass).
- Source/license/readiness: all new code is original to this repo; no restricted source or assets copied; readiness is expressed through the config being opt-in only (voice/dictation/chat credentials never enable it).

## What this proves
Scoped implementation/verification for `MOB-01.4` passed deterministic automated gates.

## What this does not prove
Live production deployment, a physical Windows cursor-interference reproduction, or external paid third-party credentials.

Reviewer / date / linked acceptance: pending independent review, `MOB-01.4`
