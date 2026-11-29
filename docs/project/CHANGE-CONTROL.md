# Change control and ADR policy
Authority: product owner alone approves changes to mission, brand, scope exclusions, data authority, authentication, licensing, public contracts, runtime defaults, production operations and acceptance rules. Coordinator manages sequencing, not product direction.

## Protected surfaces
AGENTS.md (workspace and repo), docs/project/PROJECT-CONSTITUTION.md, ARCHITECTURE.md, DESIGN-SYSTEM.md, feature-registry.json identity/acceptance, ADRs, auth/policy, existing migrations, billing state, CI gates, CODEOWNERS, package/lockfile architecture. Do not edit without card-specific permission and review. Existing dirty changes are not agent-owned.
For a material change submit adr/NNNN-name.md using template: context, decision, alternatives, consequences, scope and affected IDs, migration/rollback, security, evidence and owner approval reference. State Proposed until approved. Accepted records immutable; supersede with new numbered ADR. No self-approval or inventing owner approval. Rejected/superseded retained.
If new discovery contradicts constitution or spec: stop conflicting work; record source, alternatives and impact; continue independently safe cards.
Feature record may be appended with stable ID; don't delete IDs, downgrade acceptance, mark excluded/unapplicable without owner decision. New evidence can correct mistakes with provenance and reviewer signoff. Status transition requires evidence, not optimism.

## Enforcement to activate after baseline review
1. Configure GitHub ruleset/protected main for PRs, non-bypass required review, required CI, stale approval dismissal, no force pushes/deletion. Verify actual remote rules; never assume from CODEOWNERS text. Existing CODEOWNERS contains upstream names; owner must verify authorized maintainers and replace/add correct owners before enforce; don't guess usernames.
2. Protect constitution, AGENTS, registry, ADR, auth, migrations, CI and scripts with CODEOWNERS. Independent reviewer, owner approval for substantive protected changes. Never give bot merge/bypass power.
3. Add required project-contract check (node docs/project/check-project.mjs) and diff-based task-scope check; verify branch rules actually require it. Local script is currently only a structural/advisory check until configured.
4. Review changed files against card scope and base; CI checks cannot verify intent or establish owner identity on their own. Require human review of acceptance changes. No secret-bearing data in evidence.
5. Keep one short branch per card; no broad mass refactor. Coordinator checkpoint and uses PR; merge only after reviewer and gates. Explicit authorization needed for push or deployment.


## Local lock
contract-lock.json detects drift in locked documents and baseline feature title/acceptance. The guard rejects a changed requirement; the lock is not a signature or authorization mechanism. The standalone .github/workflows/project-contract.yml has been added locally and must be reviewed and enabled as a required check after push. Protect the guard, lock, workflow and contract files from agent bypass. For a legitimate approved change, amend lock only as part of a separate owner-reviewed ADR PR. No automated self-relock command is provided.

## Canonical task minima
The re-audit added minimum contracts for all 154 task records: identity, acceptance hashes, dependency edges and required feature mappings. Additive discovery and scope confirmation remain valid; removal, weakened acceptance or prerequisite changes require owner-reviewed ADR and lock review. Effective graph validation includes implicit epic-to-child completion edges. This local lock detects drift, not authority or malicious edits to guard and lock together. Independent review and protected GitHub checks remain required.

## Owner-directed execution-instruction correction — 23 November 2026

[ADR 0003](adr/0003-executable-agent-instructions.md) records the owner's request to align Markdown with executable development rather than planning loops. Repository AGENTS.md and its exact contract-lock digest changed together; mission, architecture, product scope, feature acceptance and task dependencies did not change. The documentation correction is owner-directed, but independent protected-file review remains pending. Never infer a task status transition, merge or security approval from this instruction correction.
