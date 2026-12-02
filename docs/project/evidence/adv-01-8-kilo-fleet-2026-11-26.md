# Evidence receipt — ADV-01.8 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-ADV-01-8` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_de79981b7ffe9uQIs5kkmKcA9Z`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_de78939d9ffeGH7uIYSFLm5lVj`), run `adv-01-8-b39d140f`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/evaluation.test.ts`: exit `0` (`91 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --error-on-warnings` on 3 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `scripts/evaluate-capabilities.ts`: `75771eadf8ae9aeefa104cad5a61de5fc7b6913439ce9c1ab515dc1636366236`
- `server/src/evaluation/handlers.ts`: `23a0f0ae49bf7d29abbeb134d78de0605d8424e694d3548421e2bacf23b471c9`
- `server/src/evaluation/metrics.ts`: `8c8cc519dc5f56a87cde6c4bcf1d63dfe8615f52adb77263e6a98e967b2ab99a`
- `server/src/evaluation/results.ts`: `21cc2263e933674e77877b30fd7cc46efa244013319b0772a5bafc3676051d27`
- `server/tests/evaluation.test.ts`: `2fd617f9ba8d6fa7a5ae3d5e974f7a41102521025b770cc81903efd4a768b5ff`
- `tests/evaluation/held-out-cases.json`: `996157664bc1e644233f8d7d6987821720be18ad7e5cdd22bd8563820554b3f8`

## Independent Review Excerpt
```text
VERDICT: APPROVE
```

## What this proves
Scoped implementation/verification for `ADV-01.8` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_de78939d9ffeGH7uIYSFLm5lVj` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-26T23:26:52+08:00, `ADV-01.8`
