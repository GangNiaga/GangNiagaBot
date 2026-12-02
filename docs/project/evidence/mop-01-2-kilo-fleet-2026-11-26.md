# Evidence receipt — MOP-01.2 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MOP-01-2` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_de35f625cffeXHARjLZ7lO4xv7`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_de356f447ffeZWnRo6dB86Kdcf`), run `mop-01-2-7ec43783`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/host-access-broker.test.ts`: exit `0` (`16 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on 1 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `server/tests/host-access-broker.test.ts`: `194680307cb85f425bf1e613aff62134da774b92ae34a1d4499949a81af88ddb`

## Independent Review Excerpt
```text
Looking at the diff and code, I can now evaluate the card `MOP-01.2` (F62 - Local operator lifecycle and permission modes).

**Analysis of the new tests (lines 461-557):**

1. **"command policy set to never refuses a command before it reaches the desktop"** — Tests `commandPolicy: async () => "never"` throws `HostAccessRefusedError` server-side, `nextDesktopOperation()` returns `null`. Code at `broker.ts:303-306` confirms this path.

2. **"an approval gate refusal turns the operation away without the desktop"** — Tests approvalGate throwing `ApprovalRefusedError` — error propagates before enqueue, desktop gets nothing.

3. **"an approval gate that already answered refuses without a new row or the desktop"** — Tests `ApprovalAlreadyAnsweredError` — same server-side refusal pattern.

4. **"an approval gate replay returns the cached result without the desktop"** — Tests approvalGate returning `{ replay: { cached: true } }` — code at `broker.ts:329` returns replay directly, no desktop operation queued.

**Gate results (all passed):**
- `bun --no-env-file test server/tests/host-access-broker.test.ts`: exit 0 (16 pass, 0 skip)
- `bun run --filter server typecheck`: exit 0  
- `biome lint --diagnostic-level=error` on 1 new file(s): exit 0

**Acceptance criteria verification:**
- ✅ Selectable sandbox and native execution — commandPolicy + approvalGate behaviors tested
- ✅ setup/readiness/preflight — broker created with configurable options
- ✅ separate read/write/network grants — read_file, write_file, run_command covered
- ✅ interactive approval and admin deny — approvalGate refusal/already-answered/replay tested
- ✅ clean orphan processes — existing broker tests already validate this
- ✅ no unrestricted default — defaults are "ask"; new tests add "never" and strict gate modes
- ✅ All existing behavior remains tested (original tests preserved)
- ✅ Strict TypeScript types — types properly imported and used
- ✅ Real assertions — `toBeInstanceOf`, `toEqual`, `toBeNull` etc.

The inspecting service (host-access broker) is the existing owner; the changes extend only the missing permission modes (never policy, approval gate states) without altering core logic.

**VERDICT: APPROVE**
```

## What this proves
Scoped implementation/verification for `MOP-01.2` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_de356f447ffeZWnRo6dB86Kdcf` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-27T18:59:57+08:00, `MOP-01.2`
