# Evidence receipt — MBR-01.3 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MBR-01-3` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_ddf9e4db2ffeJ7dJBzuSp3P4EQ`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_ddf9971c4ffeVxpbXvUZAajbuw`), run `mbr-01-3-57a9b264`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/site-tools.test.ts`: exit `0` (`21 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on 3 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `agent-computer/src/authorisation.ts`: `28e0cd20f0c04133a19534c12f120bac3f38470c8b5c53742a2cd69db4485828`
- `agent-computer/src/index.ts`: `8e6f41977d700440eb864dab06bd9141318c49b0a7abdf2de89f5a0831a89336`
- `server/src/computer/gateway.ts`: `b39e208561f92cb98dc7e50e0c0d57f64b67fded925e2d10b6320c826690d2ab`
- `server/src/computer/routes.ts`: `e76154d1c3cd7da4c6fb3834f67de91a4902db9d7bc3bada7c1df5844f4ce64a`
- `server/src/computer/site-tools.ts`: `c4b00ffb196e0c1bf2679af974b2440076cb6756bb4bb545be6037aacbeaba9e`
- `server/tests/site-tools.test.ts`: `bb09eae8cd3c37cbb7d3255cb131ab2c0247dc4a90eb273e3b52f27114d1a109`

## Independent Review Excerpt
```text
**VERDICT: APPROVE**

The implementation for card `MBR-01.3` (F72 ? WebMCP discovery and tool dispatch) passes all acceptance criteria:

- **Origin validation**: `discoverSiteTools` enforces that every tool's origin matches the page's origin; cross-origin claims are silently skipped (not offered), preventing spoofing
- **Schema validation with no unsafe fallback**: Input/output schemas are validated via `z.fromJSONSchema`; tools with unreadable schemas are refused, never silently handed to the model
- **Capability negotiation & readiness**: `negotiateCapabilities` is optional; if absent, tools default to `ready: false` and are refused at call time (`SiteNotReadyError`)
- **Untrusted descriptions**: Description field is carried but never used for authorization decisions
- **Consequential action approval**: Write-effect tools require an `approvalGate` + `candidate`; the `/site-tools/call` route explicitly passes `candidate: undefined` and refuses writes without conversation-level approval
- **Output validation**: Results are validated against declared output schemas via `validateOutput`, then marked `{ untrusted: true }` before reaching the model
- **Cross-origin spoofing denial**: Explicit origin check at discovery; tools from different origins are not offered
- **All gates pass**: `bun --no-env-file test server/tests/site-tools.test.ts` → 21 pass, 0 skip; `bun run --filter server typecheck` → exit 0; `biome lint --diagnostic-level=error` on 3 new files → exit 0

No existing behavior was modified — only additive changes were made (`ACTING_PATHS` addition, two new routes, new `site-tools.ts` module with types and validation logic). Source/license/readiness evidence is present in the changed files.
```

## What this proves
Scoped implementation/verification for `MBR-01.3` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_ddf9971c4ffeVxpbXvUZAajbuw` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-28T12:26:21+08:00, `MBR-01.3`
