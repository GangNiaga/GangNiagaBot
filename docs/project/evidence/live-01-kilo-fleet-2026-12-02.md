# Evidence receipt — LIVE-01 — Verify scoped Living Agent runtime and providers

Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE / OBSERVED_LIVE
Card: LIVE-01 — Verify scoped Living Agent runtime and providers
Run: live-01-45392cec
Branch: feat/GN-LIVE-01
Base: bae48d71b25548b3c9ced332862ee7e4b33b64ed
Worktree: D:\ChatGPT\GN-worktrees\GN-LIVE-01 integrated to D:\ChatGPT\GN-worktrees\GN-RECONCILE-20261202 @ base bae48d71b25548b3c9ced332862ee7e4b33b64ed
Coordinator: kilo-fleet

## Deterministic gates

- `bun --no-env-file test server/tests/runtime-activity.test.ts` — exit `0`: **5 pass, 0 fail, 22 expect() calls**. Covers actor+Bot-scoped positive evidence, two-actor/two-thread isolation, RUN_ERROR and completion cleanup without RUN_FINISHED, unsubscribe/finalize release, capacity=2048 rate-limited warning, nested subagent finish does not terminate the parent record.
- Existing in-tree acceptance sources verified at base (zero source delta required): `server/src/agents/runtime-activity.ts` (capacity=2048, replica-local activity, `finalize` cleanup on cancel/disconnect, no presence claims), `app/src/lib/living-agent-state.ts` (freshness-gated phases; `"quiet"` never means an external runtime is online), `server/tests/channel-activity.integration.test.ts` (`lastMessageAt` persistence on agent activity, recency ordering, actor and channel membership gating).

## Live probes (NIAGA-HUB; no DB seed, no listener kill)

- `GET http://127.0.0.1:3001/api/health` → `{"status":"healthy","checks":{"database":true,"computer":"configured","plugins":"configured","runtime":"configured"},"timestamp":"2026-12-02T16:51:38.176Z"}`.
- `GET http://127.0.0.1:18643/health` → `{"status":"ok"}` (Hermes bridge).

## Independent review

`VERDICT: APPROVE` — reviewer session recorded in `docs/project/handoffs/LIVE-01-2026-12-02.md`.

## What this proves

Scoped Living Agent runtime acceptance: authenticated actor/Bot-scoped runtime evidence; run start/completion/failure; cancel, disconnect and restart release the run; concurrency and capacity guard; fresh evidence rules; no global/online/working presence claims; Hermes bridge and Bot API live on NIAGA-HUB.

## What this does not prove

External paid providers, full two-Bot Hermes roundtrip in this session (proven live earlier under CEO-01 P0 on `channel_25675274-...`), or production deployment. RM0: no paid APIs used.
