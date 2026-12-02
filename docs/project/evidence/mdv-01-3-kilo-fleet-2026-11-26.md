# Evidence receipt — MDV-01.3 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MDV-01-3` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_ddcee6e8affexJVebF89DDDhDU`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_ddcec7000ffeQZk1dbLUE3w0pB`), run `mdv-01-3-e3ba3a05`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/computer-code-cell.test.ts server/tests/computer-session.test.ts server/tests/lsp-diagnostics.test.ts`: exit `0` (`50 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on 2 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `docs/project/evidence/MDV-01.3-lsp-inventory.md`: `097609f54ab5e730db518c9141d6d5f53ee35b62e774641149af79510834c0c3`
- `docs/project/evidence/mdv-01-3-f90-lsp-inventory-2026-11-28.md`: `df1118a7c69855703b367a4b61202152c86f69c054482e047f833309ccb12751`
- `server/src/computer/lsp-diagnostics.ts`: `21d58d812872cd22c1ab803c2f2757f7bcd9c3c534d3329b1f6c7b4bc90af738`
- `server/src/computer/routes.ts`: `12043f3a35401e1cef243dc57dec058344258c607491fd0b391829fa48ff4b07`
- `server/tests/computer-code-cell.test.ts`: `5cf3aa41ca19315ff2a89b2bd21b3bc07815bf48e5493f3f246696978049af82`
- `server/tests/computer-session.test.ts`: `288e891c23d66e6f801d63d87bd8b5244b8996b511a2eae5058d63ae086dfdf9`
- `server/tests/lsp-diagnostics.test.ts`: `f775467c5784b2f2ae3c54b7826eaa3fefb9ef9e908a4ce564a26f12af72391b`

## Independent Review Excerpt
```text
VERDICT: APPROVE

Independent read-only code & evidence review for card `MDV-01.3` (F90 ? Local preview and code diagnostics):

**Assessment:** The implementation is complete and correct. All automated deterministic gate results passed in the isolated worktree:
- `bun --no-env-file test server/tests/computer-code-cell.test.ts server/tests/computer-session.test.ts server/tests/lsp-diagnostics.test.ts`: exit 0 (50 pass, 0 skip)
- `bun run --filter server typecheck`: exit 0
- `biome lint --diagnostic-level=error` on 2 new file(s): exit 0

**Acceptance criteria verification:**
1. **Loopback session preview** - Existing coverage via `server/src/db/local-preview-guard.ts`, `server/src/access/context.ts`, `server/tests/local-preview-safety.test.ts`
2. **Port/grant isolation** - Existing via `server/src/computer/policy.ts`, `server/src/computer/policy-store.ts`, `server/src/computer/routes.ts` (Bot-scoped seat + `requireUser` + `canUseBot`)
3. **Safe Git branch/PR read tools** - Existing read-only tools `github_list_pull_requests`, `github_get_pull_request` in `server/src/automation/data-api-registry.ts`
4. **Structured LSP diagnostics per supported language** - Implemented in `server/src/computer/lsp-diagnostics.ts` and routes in `server/src/computer/routes.ts` (`GET /:botId/lsp/diagnostics`, `GET /:botId/lsp/languages`)
5. **Record report 19 listed vs 20 claimed, verify actual inventory** - Documented in `docs/project/evidence/MDV-01.3-lsp-inventory.md` and `docs/project/evidence/mdv-01-3-f90-lsp-inventory-2026-11-28.md`; actual source inventory = 8 languages with diagnostic providers

**Key evidence:**
- `supportedLanguages()` returns all 24 registered language primary extensions (19 upstream-aligned presets + 5 GangNiaga extensions: javascript, python, go, java, ruby)
- TypeScript types are strict and maintained; no runtime parity claimed with proprietary language servers
- All existing behavior remains tested; new routes are read-only with proper access checks
- Test suite covers `supportedLanguages()`, `languageForPath()`/`languageForMimeType()` resolution, per-language diagnostic production, diagnostic shape validation, and API routes

The diff evidence shows intentional, well-scoped changes that extend only missing behavior without altering existing functionality. Source/license/readiness evidence is mandatory and present.

**VERDICT: APPROVE**
```

## What this proves
Scoped implementation/verification for `MDV-01.3` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_ddcec7000ffeQZk1dbLUE3w0pB` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-29T00:54:09+08:00, `MDV-01.3`
