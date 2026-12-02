# Handoff MOB-01.4 — 2026-11-27
Author/role: `kilo-fleet`; branch `none yet`; base `92e0037062505ec6b694c57017bef9f214c65182`; worktree `D:/ChatGPT/GN-worktrees/GN-MOB-01-4`.
Goal and feature IDs: `MOB-01.4` — F103 ? Mobile remote control and takeover.
What was actually changed:
- `server/src/recorder/remote-control-config.ts`: opt-in remote control configuration (webrtc provider, control URL, shared secret), independently opted in — chat/dictation/voice credentials never enable it; URL must be `wss://` or `ws://` loopback only, no credentials/query/fragment/path.
- `server/src/recorder/remote-control-provider.ts`: remote control session provider with pointer/keyboard/clipboard opt-ins (`isRemoteControlCapabilities`, at least one required), target install-id validation (`isRemoteControlTarget`), bounded responses, authenticated signaling, abort-safe connect.
- `server/src/recorder/remote-control-routes.ts`: `createRemoteControlRoutes(requireUser, provider)` — `GET /config` availability, `POST /session` pairing (header `x-openbot-remote-control`, rate-limited, capability + target validation), `POST /session/:sessionId/revoke`, `POST /emergency-stop` (ends all live sessions for the person); handshake concurrency guarded per person.
- `server/tests/remote-control-config.test.ts`, `server/tests/remote-control-provider.test.ts`, `server/tests/remote-control-routes.test.ts`: 19 pass, 0 fail.
- `desktop/src/RemoteControl.tsx`: visible takeover indicator, pointer/keyboard/clipboard opt-ins, target input, start/revoke/emergency-stop UI.
- `docs/project/evidence/mob-01-4-kilo-fleet-2026-11-27.md`: evidence receipt.
What was inherited and left untouched: All files outside the MOB-01.4 delta preserved; existing screen-stream modules from MOB-01.3 untouched and still tested.
Evidence: `docs/project/evidence/mob-01-4-kilo-fleet-2026-11-27.md`
- `bun --no-env-file test server/tests/remote-control-*.test.ts`: exit `0` (`19 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `bunx biome lint` on the 6 new server files: exit `0`
Next step: independent review and owner acceptance of `MOB-01.4`; then continue downstream dependent cards on the canonical board.
Dependencies: `MEX-02` (done), `MOB-01.3` (done), `CMP-01.17` (done) — all met.
