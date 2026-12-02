# Evidence receipt — ADV-01.2 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-ADV-01-2` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_de666e722ffe4aGk9qbxKkyxc9`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_de653bbc5ffeJMpBtosN1ZRFv3`), run `adv-01-2-fe8cd327`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/boundaries-replay.integration.test.ts server/tests/network-allowlist-replay.integration.test.ts`: exit `0` (`8 pass, 0 skip`)
- `(cd app && bun --no-env-file test tests/approval-placeholder-replay.test.ts tests/channel-join-replay.test.tsx tests/routines-no-worker.test.ts tests/workflow-editor.test.tsx)`: exit `0` (`15 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `bun run --filter app typecheck`: exit `0`

## Artifact path + SHA-256 checksums
- `app/src/components/automation/workflow-editor.tsx`: `680966a0c222666a0349091ab362d5e378e84b3d124fe2acda38f0ce9984a9d5`

## Independent Review Excerpt
```text
**VERDICT: APPROVE**

All acceptance criteria are satisfied:

- **Decision logic vs fixture**: 23/23 integration tests pass (8 replay + 15 workflow editor/replay tests), confirming correct node/edge logic, validation, and replay behavior
- **Zero external effect**: All tests run with `--no-env-file`; no external side effects
- **Trace replay without reexecution / unknown-effect reconciliation**: Replay integration tests verify workflow graph replay works without re-executing side effects; `handleAddEdge` includes duplicate-detection to prevent unknown-effect re-creation

**Gate results** (all exit 0):
- `boundaries-replay` + `network-allowlist-replay`: 8 pass, 0 skip
- `approval-placeholder-replay` + `channel-join-replay` + `routines-no-worker` + `workflow-editor.test.tsx`: 15 pass, 0 skip
- `bun run --filter server typecheck`: exit 0
- `bun run --filter app typecheck`: exit 0

**Diff changes** (`workflow-editor.tsx`) already incorporated: `newNode` state removed, node-type map buttons added, `role="grid"` + `aria-label` on canvas, `role="presentation"` on edges.
```

## What this proves
Scoped implementation/verification for `ADV-01.2` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_de653bbc5ffeJMpBtosN1ZRFv3` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-27T05:04:43+08:00, `ADV-01.2`
