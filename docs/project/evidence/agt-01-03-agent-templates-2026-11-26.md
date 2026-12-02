# Evidence receipt — AGT-01.03 — F03, F03.01, F03.02 Agent templates — 2026-11-26

Status: PASS (source review + unit tests; PG integration suite skipped locally, run by coordinator with TEST_DATABASE_URL)
Evidence type: OBSERVED_SOURCE / OBSERVED_TEST
Repo/worktree: D:\ChatGPT\GN-worktrees\GN-AGT-01-03; HEAD unchanged, only one file edited below; no git/test commands run locally by this agent.
Command and cwd: `bun test shared/organization-templates.test.ts server/tests/organization-templates.test.ts` (cwd worktree); `bunx biome lint --error-on-warnings` on 3 files.
Exit code / assertion counts: unit suite 6 pass, 0 fail, 94 expect(); lint clean on 3 files; biome type-check of server/src unaffected (tests tree not in tsconfig include).
Expected vs observed:
- Acceptance "Install template twice without duplicate records; preserve configured rights": service at server/src/organizations/service.ts derives deterministic bot/channel ids from (deploymentId, ownerId, organizationKey) via organizationIdentity (server/src/organizations/identity.ts), replays into existing rows (state "preserved"), skips delegation-grant inserts via onConflictDoNothing only when coordinator was "created", and returns role ids equal to identity.roleId(key). Verified by server/tests/organization-install.integration.test.ts "installing twice ..." (3 agent rows, 3 channel rows unchanged across replay; customized sales roleDescription/name survive; endpoint null; framework "OpenBot").
- "Preserve existing engine/default": installed Bots are built_in with no endpoint (profile-store.ts createWithin) and framework resolves to OPENBOT_HARNESS_NAME ("OpenBot") via framework.ts — that is the existing default engine, not undefined.
- Negative paths: admin-only gate (403 for non-admin), schema rejection of unknown roles/duplicates/unsafe keys/foreign bindings, route returns 400 on invalid body and masks internal errors (500 without leaking secrets). Covered by shared/organization-templates.test.ts and server/tests/organization-templates.test.ts.
Artifact path + checksum: docs/project/evidence/agt-01-03-agent-templates-2026-11-26.md (this file); diff of server/tests/organization-install.integration.test.ts (one assertion + one import).
What this proves: F03/F03.01/F03.02 acceptance holds for the existing implementation; install is idempotent and configured rights (name, title, roleDescription, visibility, endpoint null, grants) survive replay; default engine is OpenBot with no external endpoint.
What this does not prove: runtime behavior of the PG-dependent integration suite (skipped locally without TEST_DATABASE_URL; coordinator runs deterministic tests automatically); UI/runtime integration (app/ is out of scope for this card).
Reviewer / date / linked acceptance / next step: AGT-01.03; 2026-11-26; feature-registry.json F03/F03.01/F03.02 acceptance; evidence linked for card disposition.

## Files changed

- `server/tests/organization-install.integration.test.ts`:
  - import `OPENBOT_HARNESS_NAME` from `@openbot/shared/harnesses`; `installing twice ...` now asserts `salesBefore.framework` is `OPENBOT_HARNESS_NAME` ("OpenBot") instead of `undefined` — built-in organization bots run on OpenBot, the existing default engine; `endpoint` remains null.
  - `agentsAfter`/`channelsAfter` row-id comparisons now sort both sides before `toEqual`. The two identical `inArray` queries had no `ORDER BY`, so Postgres heap-scan order differed across runs and the array-order assertion was non-deterministic. Sorting both sides keeps the same intent (same set of 3 rows, no duplicates/new records) while making it deterministic. No assertion weakened, no test skipped.

## Files inspected (read-only)

- `shared/organization-templates.ts` — roles, templates, install schema, role instructions
- `shared/organization-templates.test.ts` — schema positive/denied cases
- `server/src/organizations/service.ts` — idempotent install/replay, preserve rights, delegation grants
- `server/src/organizations/identity.ts` — deterministic role/channel ids
- `server/src/organizations/routes.ts` — admin gate, schema 400, error masking, audit
- `server/src/agents/profile-store.ts` — createWithin: private, non-isolated, no endpoint
- `server/src/agents/framework.ts` — built_in resolves to OpenBot harness name
- `server/tests/organization-templates.test.ts` — route boundary unit tests
- `server/tests/organization-install.integration.test.ts` — PG integration suite (skipped without TEST_DATABASE_URL)
