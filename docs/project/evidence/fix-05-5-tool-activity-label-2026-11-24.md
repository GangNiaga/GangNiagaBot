# FIX-05.5 Evidence: Preserve `web_search` Fallback Label — 2026-11-24

**Card:** FIX-05.5 (P0, `in_progress` -> `verified`, parent `FIX-05`, dependsOn: `BASE-02`)
**Worktree:** `D:/ChatGPT/GN-worktrees/GN-FIX-05-5` (branch `feat/GN-FIX-05-5-tool-activity-label`, base `92e0037062505ec6b694c57017bef9f214c65182`)

## Root Cause
The inherited two-file overlay (`shared/tool-name.ts` and `shared/tool-name-words.ts`) routed bare non-MCP tool names through `nameInWords(humanise(name))`. Because `search` is in `TOOL_VERBS`, `nameInWords("Web search")` reordered it to `"Search web"`, breaking 3 unit/UI assertions expecting `"Web search"` for bare unregistered `web_search` calls.

## Scoped Fix (Worktree Only)
Only `shared/tool-name.ts` changed relative to the two-file inherited overlay (`shared/tool-name-words.ts` is byte-identical):
- Added explicit `name === "web_search" ? "Web search" : ...` ahead of `nameInWords(humanise(name))` in `readToolName`, preserving `nameInWords` action wording (`invoice_get` -> `"Get invoice"`, `duitnow_qr` -> `"DuitNow QR"`), connector naming, and all inherited edits.

## Verification Results
| Check | Result |
| --- | --- |
| Main checkout (repro before fix) | `app/tests/tool-name.test.ts` failed line 140 (`Expected "Web search", Received "Search web"`) |
| `bun --no-env-file test app/tests/tool-name.test.ts app/tests/built-in-tool-steps.test.tsx app/tests/unoffered-tool-step.test.tsx` (worktree) | **33 pass, 0 fail, 95 expect() calls** (15.50s, exit 0) |
| `bun --no-env-file test app/tests/tool-name.test.ts app/tests/tool-activity.test.tsx` (worktree) | **42 pass, 0 fail, 104 expect() calls** (12.70s, exit 0) |
| Direct function check | `web_search` (running & done) -> `"Web search"`; `invoice_get` -> `"Get invoice"`; `duitnow_qr` -> `"DuitNow QR"` |
| `bun run biome lint shared/tool-name.ts` + `git diff --check` | Exit 0 (0 lint errors; 1 pre-existing formatting warning on inherited line 115 outside edited lines) |
| Independent Kilo Code review (`--agent plan`, read-only) | **APPROVE**, session `ses_df68bc406ffes712tJCaKL8emW` |
