# Verification and definition of done
No skipped checks are PASS. Gate outcomes PASS / FAIL / BLOCKED / NOT_RUN / NOT_APPLICABLE (last requires explanation). Source implementation ≠ verified feature ≠ released. Evidence tied to exact revision/diff (dirty snapshot when needed), environment and test scope.
 
## Gate matrix
| Gate | Minimum |
|---|---|
| G0 scope | Card, base SHA, allowed files, source anchor, test assertion; project guard; diff review |
| G1 focused | New/updated positive and negative tests incl ACL, cancellation, retry/idempotency as applicable |
| G2 static | Relevant typecheck, lint/format, test typecheck, build when changed |
| G3 integration | Real disposable PostgreSQL/browser fixture; migration forward chain + rollback/restore rehearsal where applicable |
| G4 authenticated E2E | User → auth → agent/model → authorized tools/data → approval → persisted result → reopen correct user; deny other user |
| G5 independent review | Actual diff, tests, security, product acceptance, documentation, scope; separate reviewer and evidence |
| G6 release | Remote CI at exact merged SHA; signed artifacts if desktop; staging readiness, backup/recovery; explicit release approval; production separately verified |

## Commands — GangNiagaBot
From repo root, inspect package.json/CI and test prerequisites first. Do not run scripts using production secrets. Examples known from current scripts:
    node docs/project/check-project.mjs
    node docs/project/check-project.mjs --board
    bun run --filter app typecheck
    bun run --filter server typecheck
    bun run --filter worker typecheck
    bun run typecheck:tests
    bun run format:check
    bun run lint
    bun test <exact relevant test paths>
    bun run test:ci
    bun run build
Root broad scripts may generate config from .env; only authorized disposable environment. For offline Drizzle check cwd server: bun node_modules/drizzle-kit/bin.cjs check --config=drizzle.config.ts (synthetic non-application database URL in process env, no migration). For real integration only explicitly provisioned TEST_DATABASE_URL; verify destructive-test guard and no fallback. Desktop Tauri build deps and platform signing required; don't count frontend typecheck as desktop build. Existing upstream CI and release workflow names must be read and mapped to actual checks. Follow workspace AGENTS.md §8 for OpenMuse/PILOTKIT matching commands; avoid cross-repo work without card.

## E2E / AI evaluation
Build representative dataset for real business tasks, role/tenant, tool choice, blocked/allowed/approval, malicious retrieved content, fallback/budget, network/cancellation, retries, invalid/unknown data, output artifact, restart/recovery and duplicate writes. Assert observable state and trace (not agent prose); fixed fixtures/mocks for deterministic regression, isolated live evaluation for real providers; model-assisted graders supplement assertions not replace them. Compare baseline vs candidate, label provider/model/policy/test revision. For UI check mobile/desktop, dark/light EN/BM, keyboard, axe when available. Keep tests for every prior engine (non-regression), and new alternative independently selected. Release no regression, no undispositioned critical failures.

## Receipts
Use templates/EVIDENCE-TEMPLATE.md. Include exact command + cwd, execution date, exit code, actual assertions, skipped count/reasons, commit/diff identity, logs redacted, reviewer and what is not proved. Store small redacted reports in evidence/, raw large logs outside Git; reference paths and checksums. For done/verified status in kanban and registry, link a real receipt file. Changed source invalidates affected evidence; reopen task.


## Scope guard
On a clean isolated task worktree use node docs/project/check-project.mjs --base <reviewed-full-sha> --card <id>. This rejects unexpected changed paths and flags protected paths for mandatory human review; it is not sufficient to prove author identity, owner approval, or behavior. For approved protected changes record the flags and ADR in PR; keep the structural check green. Use --self-test for guard negative fixtures. The new project-contract CI workflow is additive and unrun remotely.

## Manus expansion gates
MEX-01 requires trace per report operation, verified source/version/provenance, candidate owning paths, licensing and provider disposition. MEX-02 requires original parity and legacy acceptance plus remediation gates. Expansion tests must prove old and alternate engines work independently, no cross-tenant leak, no secret exposure or unsafe retry, actual artifacts and cancellation/recovery. Benchmark against baseline using measured latency/cost, not reference limits. Guard checks map/acceptance and prevents missing Manus release dependencies; no structural check certifies product runtime.

## Post-Manus task-contract verification
Run node docs/project/check-project.mjs --self-test (or Bun). The 15 negative fixtures include deleted canonical task, weakened original remediation acceptance, implicit epic/child dependency cycle and premature Manus baseline gate. Guard verifies all capability records map to a task and MEX-02 requires atomic original parity plus verified legacy scope. These structural checks do not certify real tests, reviewer identity, genuine evidence, or remote branch protection.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

Transport success, links, docs and model completion are not implementation verification. Check exact deltas and required outputs; no-change write tasks remain incomplete. For candidate expansion use approved task-specific positive/negative gates and independent review.

Related: [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md).
