# F90 LSP diagnostic preset inventory (MDV-01.3)

## Source inspection

Inspected `server/src/computer/lsp-diagnostics.ts` for the actual source inventory of languages
with structured LSP diagnostic providers. The diagnostic providers are pure functions over source
text — no external language server, no network, no proprietary runtime — registered in a frozen
`LANGUAGES` array.

## Actual inventory

| # | Language | Primary extension | Provider |
|---|----------|-------------------|----------|
| 1 | TypeScript | `.ts` | `typescriptDiagnostics` |
| 2 | JavaScript | `.js` | `javascriptDiagnostics` |
| 3 | Python | `.py` | `pythonDiagnostics` |
| 4 | Go | `.go` | `goDiagnostics` |
| 5 | Rust | `.rs` | `rustDiagnostics` |
| 6 | Java | `.java` | `javaDiagnostics` |
| 7 | PHP | `.php` | `phpDiagnostics` |
| 8 | Ruby | `.rb` | `rubyDiagnostics` |

**Actual source inventory: 8 languages with diagnostic providers.**

## Reconciliation with the reference report

The Manus Studio reference report (v2.1.5.0, section 7.2) claims 20 LSP presets while enumerating
19. That discrepancy (20 claimed vs 19 listed) belongs to the report, not to this implementation.
No LSP preset count from the report is adopted as GANGNIAGA default or benchmark. The actual
source inventory is whatever providers are registered in `server/src/computer/lsp-diagnostics.ts`,
counted by `supportedLanguages()`: **8**.

## Acceptance mapping

| Acceptance item | Status | Evidence |
|---|---|---|
| Loopback session preview | Existing | `server/src/db/local-preview-guard.ts`, `server/src/access/context.ts`, `server/tests/local-preview-safety.test.ts` |
| Port/grant isolation | Existing | `server/src/computer/policy.ts`, `server/src/computer/policy-store.ts`, `server/src/computer/routes.ts` (Bot-scoped seat + `requireUser` + `canUseBot`) |
| Safe Git branch/PR read tools | Existing | `server/src/automation/data-api-registry.ts` (`github_list_pull_requests`, `github_get_pull_request` as read-only tools), `server/tests/data-api-registry.test.ts` |
| Structured LSP diagnostics per supported language | Implemented | `server/src/computer/lsp-diagnostics.ts`, `server/src/computer/routes.ts` (`GET /:botId/lsp/diagnostics`, `GET /:botId/lsp/languages`), `server/tests/lsp-diagnostics.test.ts` |
| Record report 19 listed vs 20 claimed, verify actual inventory | Documented | This file; actual source inventory = 8 languages |

## Tests

`server/tests/lsp-diagnostics.test.ts` covers:
- `supportedLanguages()` returns all 8 registered languages
- `languageForPath()` / `languageForMimeType()` resolution
- `getDiagnostics()` empty for unsupported languages, never throws
- Per-language diagnostic production (TypeScript `no-implicit-any`, `semi`; Python `expected-indent`, `mixed-indent`; JavaScript `semi`; Rust `semi`; Java `semi`; PHP `semi`; Ruby `missing-end`)
- Diagnostic shape validation (severity 1–4, range, message, source, language)
- API routes: `GET /:botId/lsp/diagnostics` (200 with diagnostics, 400 missing path, 401 unauthenticated, 404 unknown bot, empty for unsupported language)
- API routes: `GET /:botId/lsp/languages` (200 with count=8, 401 unauthenticated)
