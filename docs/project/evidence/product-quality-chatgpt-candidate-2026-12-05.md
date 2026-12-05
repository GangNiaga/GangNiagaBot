# Product quality candidate — 5 December 2026

Status: CANDIDATE / NOT ACCEPTED. Owner requested implementation of outstanding product quality work. Scope: shared typography and sidebar controls, mapped to existing PIX-03 / UX-01 / FIX-06.3 intent; no new task IDs, status transition, contract edit or acceptance waiver.

Base: fd745b4 (existing product-quality integration). Isolated worktree: GN-CHATGPT-PQ-20261205. Primary checkout and existing agent worktrees untouched.

Changes:
- Normalize 25 arbitrary text pixel classes in OpenDots sidebar (15) and OpenMuse UI (10) to the existing Tailwind text-xs/sm/base/2xl scale. Preserve theme, actions and layout classes.
- Add explicit non-submit default to SidebarRail. TypeScript AST audit before: one JSX button without explicit type; after: 153 literal JSX buttons, zero missing type. This count differs from the textual grep count.
- Add three focused source regression assertions in two test files. RED: 2 typography failures and 1 control failure; GREEN: all pass.

Verification:
- From scripts/: bun test product-controls.test.ts product-typography.test.ts product-inventory.test.ts — 5 pass, 0 fail, exit 0.
- Biome check on three changed source files and two test files — no fixes/errors, exit 0.
- git diff --check — exit 0.
- Product quality static audit: 82 arbitrary font occurrences (107 at integration base), no guard failures.
- Existing integration inventory --check exit 0; 109 generated route records, 110 route source files counted by the other audit.
- Existing integration structural self-test and board guard pass (207 feature records, 178 cards).

Limitations:
- Root test invocation for seven files failed in preload, missing happy-dom during offline dependency setup (0 pass, 7 errors). Earlier integration test attempt failed on eventsource. Neither is a product test result.
- No live browser or authenticated E2E, complete regression, independent review, production skill installation, runtime verification, merge or deploy. The typography tests establish source conventions, not rendered readability. Review desktop/mobile and both themes before promoting.
- Offline dependency setup was initiated in the candidate only; no paid API, production database or credentials used.
- Preserve ADR 0006 exclusions. Canonical status untouched. Candidate is not release acceptance.
