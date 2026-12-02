# FIX-05.5 Web search fallback label evidence

Verified 2026-11-24 on `feat/GN-FIX-05-5-tool-activity-label` (`D:/ChatGPT/GN-worktrees/GN-FIX-05-5`), base `92e0037062505ec6b694c57017bef9f214c65182`.

Restores the exact `"Web search"` fallback label for a bare, unregistered `web_search` tool call in both running and answered states while preserving `nameInWords(humanise(name))` action wording (e.g. `invoice_get` -> `"Get invoice"`, `duitnow_qr` -> `"DuitNow QR"`), connector naming, and every other inherited edit in the two-file `shared/tool-name.ts` + `shared/tool-name-words.ts` overlay.

| Check | Result |
| --- | --- |
| Main checkout before fix (`app/tests/tool-name.test.ts` + `tool-activity.test.tsx`) | 41 pass, 1 fail (`readToolName("web_search", true)` returned `"Search web"` instead of `"Web search"`). |
| Worktree after fix (`tool-name.test.ts`, `built-in-tool-steps.test.tsx`, `unoffered-tool-step.test.tsx`) | 33 pass, 0 fail, 95 assertions. |
| Worktree `tool-name.test.ts` + `tool-activity.test.tsx` | 42 pass, 0 fail, 104 assertions. |
| Runtime wording check (`web_search` running/done, `invoice_get`, `duitnow_qr`) | `"Web search"`, `"Web search"`, `"Get invoice"`, `"DuitNow QR"`. |
| Overlay preservation (`shared/tool-name-words.ts`) | Byte-identical to main checkout (`WORDS_IDENTICAL: True`). |
| Installed Biome lint & `git diff --check` | Both exit 0 (1 pre-existing inherited formatting line at `tool-name.ts:115` untouched). |
| Independent Kilo Code review (`--agent plan`, read-only) | **APPROVE**, session `ses_df68bc406ffes712tJCaKL8emW`. |

```powershell
bun --no-env-file test app/tests/tool-name.test.ts app/tests/built-in-tool-steps.test.tsx app/tests/unoffered-tool-step.test.tsx
bun run biome lint D:/ChatGPT/GN-worktrees/GN-FIX-05-5/shared/tool-name.ts
git -C D:/ChatGPT/GN-worktrees/GN-FIX-05-5 diff --check
```
