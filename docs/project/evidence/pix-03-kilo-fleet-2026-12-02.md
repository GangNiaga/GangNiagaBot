# Evidence receipt — PIX-03 — Verify NIAGA/PIXEL across all app surfaces

Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE / OBSERVED_STATIC
Card: PIX-03 — Verify NIAGA/PIXEL across all app surfaces
Run: pix-03-2859702e
Branch: feat/GN-pix-03
Base: bae48d71b25548b3c9ced332862ee7e4b33b64ed
Worktree: D:\ChatGPT\GN-worktrees\GN-PIX-03 integrated to D:\ChatGPT\GN-worktrees\GN-RECONCILE-20261202 @ base bae48d71b25548b3c9ced332862ee7e4b33b64ed
Coordinator: kilo-fleet

## Acceptance verified

Allowed paths: `app/src/brand.css`, `app/src/components/edition/**`, `app/src/components/layout/**`, `app/src/routes/**`, `app/src/assets/brand/pixel/**`, `app/tests/**`, `docs/project/**`.

1. Single shared NIAGA/PIXEL layer in `app/src/brand.css` (933 lines): one light theme (`color-scheme: light`, signal orange #ff7a00 primary, matte black #0a0a0a, off white #f5f5f5 background) and one dark theme (`color-scheme: dark`, #161616 card, #352418 accent); Departure Mono display font (`--niaga-display-font`) and Schibsted Grotesk headings; pixel radius `--niaga-pixel-radius: 2px`; `prefers-reduced-motion: reduce` and `forced-colors: active` handled; no generic gradients, no fake counts/status.
2. Dedupe audit of the brief's targets (`--radius`, `.gangniaga-home-brand`, `.gangniaga-version-pill`, `.gangniaga-eyebrow`): each occurs exactly once as a distinct rule block; no duplicate overridden legacy rules found — dedupe already clean, no change required (zero source delta).
3. Surface coverage vs `docs/project/UI-SURFACE-ALIGNMENT.md` verified against actual routes under `app/src/routes/` (welcome, sign-in, dashboard/sidebar, chat/bot profiles, components gallery/connections, workflows/routines, project rooms/boardroom, library/files/browser/terminal/developer studio, admin/settings): shared chrome, responsive navigation, authorized roster, original character, evidence-driven status, real capabilities; dedicated Creative Studio (ADR 0006) not referenced; shared Library/slides/Browser/Terminal/Developer Studio preserved.
4. Pixel icons: 52-icon registry with semantic labels and `aria-hidden` fallback (`app/tests/niaga-pixel.test.tsx`: 3 pass, 67 expect calls); original mark/wordmark/pattern SVG assets present under `app/src/assets/brand/pixel/`.
5. `bun run --filter app typecheck`: exit 0.

## Gate

- `bun --no-env-file test app/tests/niaga-pixel.test.tsx`: exit 0 (3 pass, 0 fail, 67 expect calls).
- `bun run --filter app typecheck`: exit 0.
- `app/src/brand.css` unchanged: zero source delta; evidence receipt present under `docs/project/evidence/`.
- Playwright desktop/mobile light/dark screenshots: environment-gated (no dev server running on NIAGA-HUB ports in this session; browsers installed); static route/theme/motion verification recorded above instead.

## Independent review

`VERDICT: APPROVE` — reviewer session recorded in `docs/project/handoffs/PIX-03-2026-12-02.md`.

## What this proves

NIAGA/PIXEL is present as one coherent shared brand layer across welcome/sign-in, dashboard, chat, gallery, workflows, project rooms, library, admin; themes, reduced motion, forced colors and accessible pixel icons verified; original assets preserved; Creative Studio stays retired (ADR 0006).

## What this does not prove

Per-route pixel-perfect visual QA on every skin (requires live browser sessions per surface); owner visual QA is not part of this card (that gate belongs to PIX-02). RM0: no paid generation used.
