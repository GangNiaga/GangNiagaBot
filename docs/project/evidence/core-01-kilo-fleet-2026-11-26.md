# Evidence receipt — CORE-01 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-CORE-01` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_de7acebc8ffeBkLYPUv7NSMl12`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_de79c83e8ffeoOX9dWSgyCd5Dm`), run `core-01-afb73f70`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/agent-registry.test.ts shared/tests/engines.test.ts`: exit `0` (`17 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --error-on-warnings` on 4 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `docs/project/adr/0003-multi-engine-descriptor-contract.md`: `6f6f20113141d78be760404a29254ccb4841ef91653a9dcc51c76c582c5d83b8`
- `server/src/agents/registry.ts`: `f41ce84f956d1506017fbc4d24d12ccc07dbdb70d7d9881fa0c48779f1f63a88`
- `server/tests/agent-registry.test.ts`: `b5620f1dfa2d485f8682bcc91ce16ebf0988942567adff5683b121340961f9a7`
- `shared/engines.ts`: `8ba193aecc28b692fc6deeaff371c7d688faac4fb08e6e5d41a5aa636d70cd5c`
- `shared/tests/engines.test.ts`: `7a54c97582fedc0354e0024164d201f591d46b5a33f88303b50bdb958b7283cf`

## Independent Review Excerpt
```text
VERDICT: APPROVE
```

## What this proves
Scoped implementation/verification for `CORE-01` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_de79c83e8ffeoOX9dWSgyCd5Dm` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-26T23:05:54+08:00, `CORE-01`
