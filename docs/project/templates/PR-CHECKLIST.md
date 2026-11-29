# Pull request addendum (preserve existing .github/pull_request_template.md)
- [ ] Card ID, feature IDs, baseline, scope and outcome linked.
- [ ] Diff within exact task scope; no inherited edits, unrelated refactor, protected changes without ADR/approval.
- [ ] Existing features preserved; alternate engine choice, previous default and unavailable state proven.
- [ ] New and regression tests, including negative/ownership/retry/cancel as applicable; evidence attached.
- [ ] Shared state safe across replicas; tenant, grants, audit, approval, budget, network and secrets checked.
- [ ] Migration forward/recovery, dependency/license, brand/EN-BM/dark-light where applicable.
- [ ] All required gates actual, failures/skips documented, no invented readiness/test results.
- [ ] Independent review done; no self-approval; docs/kanban/handoff updated.
- [ ] Owner approval for protected changes, merge/push/release separately authorized.

<!-- gn-alignment-20261129-v2 -->
## Current execution alignment (29 November 2026)

Verify protected integrity, scope, exact revision, acceptance evidence, independent review and authorized integration. No implicit deployment.

Related: [CHANGE-CONTROL.md](../CHANGE-CONTROL.md), [VERIFICATION.md](../VERIFICATION.md).
