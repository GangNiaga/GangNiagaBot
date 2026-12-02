# Local runtime recovery — 29 November 2026

Scope: owner-local runtime and MCR-01.4 renderer candidate, not production or release acceptance.

## Verified
- GangNiagaBot /api/agents on ports 3001 and 3010 returned 10 profiles. Capabilities: localEvaluation=true, voice=false, transcription=true.
- Partial realtime voice settings cleared in local .env only because the dedicated key was empty. Dictation unchanged. Local preview launcher disables incomplete realtime config; PowerShell parser returned zero errors. Strict production voice validation remains intact.
- Focused delivery-routes, whatsapp-transport and voice-provider tests: 62 pass, 0 fail, 240 assertions.
- Hermes previous authenticated synthetic AG-UI probe: HTTP 200, RUN_STARTED in 48ms, expected marker and RUN_FINISHED in 28.186s. No comparable performance benchmark or two-thread isolation claim.
- OpenMuse: old API gracefully exited and removed its startup lock. Dedicated console contained only the Node API and its esbuild child; verified identities before signal. Recovery PID 27456 listening 8787, existing PGlite data, no reseed or force termination.
- OpenMuse configuration now NVIDIA MiniMax M3.1 Flash, fallback Groq Qwen; Kilo 401 and retired NVIDIA model 410 excluded. Direct provider probes returned expected markers in 3.101s and 0.402s respectively. Provider policy and quota still apply.
- Fresh headless browser real OpenMuse chat: keyless workspace visible, actual response marker, HTTP 200, RUN_FINISHED, no RUN_ERROR, zero browser page errors, 35.221s. This is one short request, not soak test. Unattended worker remains paused; prior task inventory 2 failed, 2 waiting_input, 1 awaiting_review action. No automatic replay or approval.
- MCR-01.4 candidate worktree (not merged): acquired CardRunLease, tightened renderer bounds, local-source file check, FFmpeg protocol/demuxer restrictions, canceled status, output probe/checksum validation. Corrected stale renderer tests. 12 pass, 0 fail, 37 assertions; real FFmpeg CPU generated 160x120 H.264 MP4 (1s, 1863 bytes), FFprobe and full decode passed; missing source failed closed. Temporary fixture removed.

## Outstanding
Canonical tracker unchanged: 165 done, 3 backlog, 1 blocked. MCR-01.4 candidate is not ready to integrate: library source authorization, safe artifact storage, queue wiring, cancel/resume/restart and database integration tests require correction. Existing server integration tests can mask missing DB and must not be accepted. MCR-01.5, MCR-01 and REL-01 depend on acceptance. No production database, provider credentials, Hermes core, external messaging or paid gateway configuration changed. No claim of all tasks complete or production ready.

Diagnostics are local owner-only files under .autopilot/state; no credentials embedded in this receipt. Follow current protected contracts, canonical board and independent review before task promotion.
