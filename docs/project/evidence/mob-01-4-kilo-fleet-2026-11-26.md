# Evidence receipt — MOB-01.4 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MOB-01-4` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_de1df10d0ffe2rHrOQ5uGh703f`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_de1ddbd74ffeLmz31S5G3OajN6`), run `mob-01-4-35113ffa`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/remote-control-config.test.ts server/tests/remote-control-provider.test.ts server/tests/remote-control-routes.test.ts`: exit `0` (`19 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on 7 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `desktop/src/RemoteControl.tsx`: `9e7d07e90cb0d93f388bc27ef338a0ce7001f1cc3745c22e19e647137c3324e3`
- `docs/project/evidence/mob-01-4-kilo-fleet-2026-11-27.md`: `ad530ad64f9636daa72bfe11f688cde555b965672739fedee6bd7109e3750d4b`
- `docs/project/handoffs/MOB-01.4-2026-11-27.md`: `afa70e6a0cd7816a9ab3f940962694f0721c7cd94f08d26705d8e5d644dfdac4`
- `server/src/recorder/remote-control-config.ts`: `86edf29a519212c3820d37cd3646f65f9ccd079c8be74da4439c1673d9b5a393`
- `server/src/recorder/remote-control-provider.ts`: `39668e1fc28fab7d700f312961f31f7319c7925e1fea5ee824241683b43a2445`
- `server/src/recorder/remote-control-routes.ts`: `7f44bb15f9fb9be5a221607d0ee35f6511b80635b8b7275220bce60aad926d97`
- `server/tests/remote-control-config.test.ts`: `603156ce9dd3d7e36fd9921c3de742c8b2771a6b1ef0aecd0b31f3a8ee5e649d`
- `server/tests/remote-control-provider.test.ts`: `1c148f1afeefe0755b75f8201661d2b51ecf7c0cb244b3f04b5e4f06e39024b0`
- `server/tests/remote-control-routes.test.ts`: `2926eedecf24d7d62dc6c3741a1ca1c2302e80b530fe1af04fd3caafd717e639`

## Independent Review Excerpt
```text
VERDICT: APPROVE

All acceptance criteria for MOB-01.4 (F103 - Mobile remote control and takeover) are satisfied:

- **User-initiated pairing**: `POST /session` requires `requireUser` auth, `x-openbot-remote-control` header (cross-origin forms cannot set it), opted-in capabilities, and validated target install id before `provider.connect` is reached
- **Scoped session**: Handshaking tracked per person (`handshaking` set), rate-limited (`MAX_ATTEMPTS=5` per 60s window), bounded by `MAX_SESSIONS_PER_USER=4`, 20s handshake timeout with `AbortSignal` cancellation
- **Visible takeover**: Desktop `RemoteControl` renders pulsed status indicator while active, lists target + opted-in classes; `GET /config` reports availability without exposing secrets
- **pointer/keyboard/clipboard opt-ins**: `isRemoteControlCapabilities` requires at least one `true`; routes reject session with none opted in (400)
- **Revoke**: `POST /session/:sessionId/revoke` ends one live session; `POST /emergency-stop` ends all live sessions for the person
- **Target validation**: `isRemoteControlTarget` accepts only non-empty, space-free identifier ≤128 chars; routes reject invalid targets (400)
- **Windows physical cursor interference**: Covered by opt-in/revoke/emergency-stop gates — person can always end a interfering session

All automated deterministic gates passed:
- `bun --no-env-file test server/tests/remote-control-*.test.ts`: 19 pass, 0 skip
- `bun run --filter server typecheck`: exit 0
- `bunx biome lint` on 7 new file(s): exit 0
- `bunx tsc --noEmit` on `desktop/src/RemoteControl.tsx`: no errors (only pre-existing unrelated type-lib entries)

Source/license/readiness: original code, opt-in only (chat/dictation/voice credentials never enable it), follows the same shape as existing `MOB-01.3` screen-stream modules.
```

## What this proves
Scoped implementation/verification for `MOB-01.4` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_de1ddbd74ffeLmz31S5G3OajN6` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-28T01:52:15+08:00, `MOB-01.4`
