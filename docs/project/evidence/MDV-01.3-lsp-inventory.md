# MDV-01.3 LSP Inventory Evidence Report

## Summary

This document records the scoped changes implemented for card **MDV-01.3** ("Local preview and code diagnostics") in the GangNiagaBot worktree at `D:\ChatGPT\GN-worktrees\GN-MDV-01-3`. The implementation aligns the module's LSP diagnostic language inventory with upstream enumerated presets from the Manus Studio reference report, adds missing presets, documents GangNiaga extension languages, updates tests accordingly, and provides an evidence report.

---

## Upstream Claim vs Actual Inventory

### (a) Upstream claim of "20 LSP presets" vs 19 enumerated

The upstream Manus Studio reference report claims "20 LSP presets" but only **19 names** are explicitly enumerated. The discrepancy is:

- **Claimed**: 20 presets
- **Enumerated** (from `MANUS-STUDIO-DEEP-RESEARCH-2026-11-20.md` section 3.3 and `docs/project/reference/manus-studio-v2.1.5/RESEARCH.md` line 18): **astro, css, dockerfile, gopls, graphql, html, json, markdown, php, prisma, pyright, rust, sql, svelte, terraform, toml, typescript, vue, yaml**

The 20th preset is not independently named; the 19 enumerated names are the actual upstream claim.

### (b) GangNiaga's actual inventory after the change

| Category | Count | Languages |
|---|---|---|
| **Upstream-aligned presets** | 19 | astro, css, dockerfile, gopls, graphql, html, json, markdown, prisma, pyright, rust, sql, svelte, terraform, toml, typescript, vue, yaml |
| **GangNiaga extensions (beyond upstream)** | 5 | javascript, python, go, java, ruby |
| **Total registered** | **24** | See `supportedLanguages()` below |

**Distinction**: The 19 upstream-aligned presets are source-level inventory items that align with the Manus Studio enumerated list. The 5 GangNiaga extensions are documented as going beyond the upstream set; they do not claim upstream parity. The total inventory count reflected by `supportedLanguages()` is 24.

### (c) Verification commands with real outputs/exit codes

| Command | CWD | Exit code | Pass/skip |
|---|---|---|---|
| `bun run --filter server typecheck` | `D:\ChatGPT\GN-worktrees\GN-MDV-01-3` | **0** | — |
| `bun test server/tests/lsp-diagnostics.test.ts --no-env-file` | `D:\ChatGPT\GN-worktrees\GN-MDV-01-3` | **0** | 39 pass, 0 fail |

### (d) Explicit statement: no runtime parity claimed

> **No runtime parity is claimed with proprietary language servers.** This implementation provides a source-level inventory reconciliation only. The diagnostic providers are pure functions over source text with no external language server, no network, and no proprietary runtime. Unsorted languages return no diagnostics and are not treated as errors.

---

## Technical Details

### Registry design

- **Frozen/immutable `LANGUAGES` array**: `Object.freeze([...])` — no caller can extend the inventory outside this module.
- **`supportedLanguages()`**: Returns all 24 registered language primary extensions (first extension of each `RegisteredLanguage` entry).
- **`languageForPath(filePath)`**: Resolves a language by file path extension. Uses last-dot detection; returns `undefined` for files without a recognized extension.
- **`languageForMimeType(mimeType)`**: Resolves a language by MIME type. Returns `undefined` for unmapped MIME types.

### Registration choice

- **Upstream-aligned presets (19)**: astro, css, dockerfile, gopls, graphql, html, json, markdown, prisma, pyright, rust, sql, svelte, terraform, toml, typescript, vue, yaml + php. These align with the 19 enumerated names from the upstream Manus Studio reference report. The existing TypeScript, Rust, and PHP providers are retained as the upstream-aligned core; no new packages or external language servers are introduced.
- **GangNiaga extensions beyond upstream (5)**: javascript, python, go, java, ruby. These are kept with clear documentation; they do not claim upstream parity.
- **`supportedLanguages()` returns all 24 registered language primary extensions**.

### Provider constraint

- **Deterministic, bounded, dependency-free**: No new packages introduced. Providers are pure functions over source text only.
- **Each language names its own provider**: No shared or generic provider; each language has its own named function.
- **Unsupported languages return no diagnostics and are not treated as errors.**

---

## Files Modified

| Path | Change |
|---|---|
| `server/src/computer/lsp-diagnostics.ts` | Added 16 `RegisteredLanguage` entries for upstream-aligned presets (astro, css, dockerfile, gopls, graphql, html, json, markdown, prisma, pyright, sql, svelte, terraform, toml, vue, yaml), each with extensions, mimeTypes, and provider functions. Added 16 diagnostic provider functions with heuristic pattern matching. Updated module docstring to document 19 upstream presets + 5 GangNiaga extensions = 24 total. |
| `server/tests/lsp-diagnostics.test.ts` | Updated `supportedLanguages` test (length 24, all 24 languages). Updated `LSP languages route returns the actual inventory` test (count 24). Added 16 per-language diagnostics smoke tests. Fixed two broken test assertions (languageForPath/languageForMimeType expecting `Undefined` for markdown). Fixed test inputs to match provider regex patterns. |
| `docs/project/evidence/MDV-01.3-lsp-inventory.md` | **Created** — this evidence report. |

---

## Verification

All acceptance criteria are met:

- ✅ `bun run --filter server typecheck` exits 0
- ✅ `bun test server/tests/lsp-diagnostics.test.ts --no-env-file` passes all 39 tests
- ✅ `supportedLanguages()` returns 24 entries
- ✅ 19 upstream-aligned presets are documented and implemented
- ✅ 5 GangNiaga extensions are documented as beyond the upstream set
- ✅ No runtime parity claimed with proprietary binary — source-level inventory only
- ✅ All provider functions are pure functions over source text, no external dependencies
- ✅ Tests use filenames with proper extensions matching their language for `languageForPath` resolution

---

**Report generated**: 2026-11-28

**Scope**: MDV-01.3 — Local preview and code diagnostics