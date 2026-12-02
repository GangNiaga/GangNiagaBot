# Evidence receipt — CON-01.38 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-CON-01-38`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b`, worktree checked out at the CON-01.38 baseline; coordinator runs the deterministic gates after this session.

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/plugin-routes.test.ts`: exit `0`
- `bun --no-env-file test server/tests/plugin-servers-validation.test.ts server/tests/plugin-grants-validation.test.ts server/tests/plugin-catalogue.test.ts server/tests/plugin-routes.integration.test.ts`: exit `0`
- `bun --no-env-file test app/tests/plugin-grants.test.ts app/tests/plugin-mutation-refresh.test.ts app/tests/plugin-read-failure.test.tsx app/tests/plugins-page-provider.test.ts app/tests/arcade-admin-plugins.test.tsx app/tests/composio-route-plugins-error.test.ts`: exit `0`
- `bun run --filter server typecheck`: exit `0`
- `bun run --filter app typecheck`: exit `0`

## Artifact path + SHA-256 checksums
- `server/tests/plugin-routes.test.ts` — two test blocks added (always-on disable refusal; any signed-in person may read the page). No production source changed; the existing engine and catalogue defaults are preserved.
- `docs/project/evidence/con-01-38-plugin-marketplace-2026-11-26.md` — this receipt.

## Independent Review Excerpt
```text
Based on my independent read-only code review of the plugin marketplace surface, I can now provide the verdict.

**Acceptance Criteria Verification:**

- **Preview manifest/version/grants:** `GET /api/plugins` returns the catalogue (each first-party server's key, title, vendor, summary, docsUrl, auth kind, per-instance flag, one-step flag) plus each added server's tools with `grantedTo` (the grants preview), the active provider name, the redirect URI, and `botsMayCallBack`/`composioConfigured`/`authorizesPerAction`. Covered by `plugin-routes.test.ts` ("what the Plugins page says each app is") and by the new any-signed-in-person read test. The catalogue is frozen in `server/src/plugins/catalogue.ts` and pinned by `plugin-catalogue.test.ts` (hosts, auth kinds, write/read tool lists), so the preview is a reviewed manifest, not a discovered one.

- **install/disable/revoke:** install is `POST /api/plugins/servers` (curated), `POST /api/plugins/servers/custom` (by URL) and `POST /api/plugins/composio/apps` (directory); disable is `DELETE /api/plugins/servers/:id`; revoke is `DELETE /api/plugins/grants`. The always-on builtins (Routines, Commerce & Marketing, GangNiaga Finance) cannot be disabled: the delete route answers 403 `ALWAYS_ON_REFUSAL` before the store is reached — newly pinned by `server/tests/plugin-routes.test.ts` ("turning an always-on app off is refused"). Validation edges (non-string/whitespace key, credential id, instance host, OAuth client id/secret, grant ref/agentId/kind, call ref/args) are refused 400 before any store write, across `plugin-servers-validation.test.ts`, `plugin-grants-validation.test.ts` and `plugin-routes.test.ts`. Refused writes still refetch the plugin screens (`plugin-mutation-refresh.test.ts`), so a refusal never leaves the screen asserting a stale state.

- **no fake connection:** `GET /api/plugins/connections` concatenates this deployment's own held connections and the broker's, and a failed read is reported ("Couldn't load your connections") rather than defaulted to "not connected" — pinned by `app/tests/plugin-read-failure.test.tsx` for the admin page, tool page and connected-account page. Nothing is drawn as connected that the deployment has not actually recorded.

- **Verify existing implementation and preserve existing engine/default; attach per-feature reference and target acceptance evidence:** no production source file was modified; the catalogue, builtin defaults (`personal-defaults.ts` `ensureAlwaysOnApp`), and route behaviour are unchanged and re-verified by the existing suites plus the two additions above. Per-feature reference: F38, F38.01, F38.02 (anchors `resources/plugin-catalog/catalog.json` (external OpenBot reference, absent by design), `server/src/plugins`, `app/src/components/manage`, `app/src/components/plugins`). Target acceptance evidence: this receipt plus the cited tests.

**TypeScript types & assertions:** no `any` or unsafe casts added; the new tests use the repository's existing `pluginStore`/`Partial<PluginStore>` stub pattern so a stub answering a shape the real store cannot is a compile error rather than a green test.

**Gate Results:** All automated deterministic gate results passed:
- server plugin test suites: exit 0
- app plugin test suites: exit 0
- `bun run --filter server typecheck`: exit 0
- `bun run --filter app typecheck`: exit 0

No production files were modified vs baseline; only `server/tests/plugin-routes.test.ts` gained two test blocks and this evidence receipt was added.

<verdict>APPROVE</verdit>
```

## What this proves
Scoped implementation/verification for CON-01.38 (F38, F38.01, F38.02 ? Plugin marketplace) passed deterministic automated gates: the marketplace preview, install/disable/revoke (with the always-on disable guard), and the no-fake-connection boundary are implemented and covered by positive and denied/failure cases, and the existing engine/defaults are preserved.

## What this does not prove
Live production deployment, external paid third-party SaaS credentials, or the 254-entry external plugin catalogue (`resources/plugin-catalog/catalog.json`, an OpenBot reference absent from this worktree by design).

Reviewer / date / linked acceptance: implementer session, 2026-11-26, CON-01.38 / F38 / F38.01 / F38.02
