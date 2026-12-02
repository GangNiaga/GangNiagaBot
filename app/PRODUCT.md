# Product

<!-- gn-master-alignment-20261202 -->
**Current owner-approved direction (2 December 2026):** Read [CURRENT-PRODUCT-CONCEPT.md](../docs/project/CURRENT-PRODUCT-CONCEPT.md), [ADR 0007](../docs/project/adr/0007-niaga-pixel-identity.md), [ADR 0006](../docs/project/adr/0006-remove-creative-studio.md). NIAGA/PIXEL is shared product identity; THE GANG, Living Agent, native desktop/Virtual Office and autonomous CEO are approved direction with incomplete acceptance. Preserve employee/admin workflows and security. Prior dated design references are historical.

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences use the same app.

- **Company employee (daily end user).** Usually not technical. Asks Bots to do jobs: read an expense claim, turn a meeting note into follow-ups, research a topic. Expects the ease of ChatGPT, Claude or Grok.
- **IT owner (buyer and administrator).** Chooses and deploys GangNiagaBot. Adds Bots, grants tools and connections, answers approvals, and reads the audit log. Needs trust and control.

## Product Purpose

GangNiagaBot is an AI business operating assistant that a company runs on its own infrastructure and can customize completely. Any agent that speaks AG-UI arrives as a coworker. Success: employees use it as their everyday assistant, and the IT owner is confident about what each Bot can do.

## Positioning

Bots are coworkers, and you own them. Each Bot has a computer of its own (a real browser with its own logins, files and only the tools you grant). It runs on your infrastructure, with your PostgreSQL and your model choice. A hosted chatbot cannot truthfully say either.

## Operating Context

- The web app in `app/` is the main surface. A Tauri desktop app and a mobile client use the same frame.
- Main areas: chat, authorized computer/browser and shared Developer Studio tools, Bots, skills, routines, connections, memory, approvals, audit, admin and settings. Target CEO/Project Room/Boardroom and Living Agent follows current concept; dedicated Creative Studio is retired.
- GangNiagaBot supports configurable branding (`brand.yaml`, `app/src/brand.css`).
- A person can pick a skin per account: the default `openbot` skin, OpenDuet, OpenDots or OpenMuse.

## Capabilities and Constraints

- Light and dark mode must both ship finished.
- The skin system stays. Shared controls and alternate skin chrome inherit GangNiaga `#ff7a00` orange accents and neutral surfaces in light and dark modes via `app/src/brand.css`.
- Desktop and mobile must both work at native quality, including English and Bahasa Malaysia (`EN`/`BM`) label compatibility.
- Dense admin screens (audit log, approvals, tables, settings) must stay easy to scan.
- Stack: React 19, Vite, Tailwind 4, shadcn and Base UI components, Tabler icons, Motion.

## Brand Commitments

- The visual system is opinionated: `#ff7a00` orange primary fills with `#0a0a0a` foreground, high-contrast link tokens (`#a94700` light / `#ffb347` dark), and neutral light/dark surfaces (`#f5f5f5`/`#ffffff` light, `#0a0a0a`/`#161616` dark).
- The design must move away from the generic shadcn look (gray neutrals, Inter, default components).
- The user named Grok and Muse as references for simplicity, polish and elegance. The result must be unique, not a copy of either.
- Historical baseline (2026-11-18; current NIAGA/PIXEL direction in ADR 0007): retain the existing orange `#ff7a00` identity with neutral surfaces in light and dark modes. Shared controls and alternate skin chrome use `app/src/brand.css`; semantic status, diff and syntax colors retain their meaning. This supersedes the older CopilotKit lavender/mint palette direction for the GangNiaga brand.
- Direction rounds 1 and 2 were rejected as generic. The user likes bold directions, except extreme ones such as a hand-drawn newsprint catalog.

## Evidence on Hand

- Real product copy in `README.md` and `docs/`.
- Real Bots: General Assistant, Knowledge, Risk Analyst, and ten catalog Bots in `examples/fintech/catalog/`.
- No customer logos, testimonials or usage numbers. Do not invent them.

## Product Principles

1. A Bot is a colleague, not a chat widget. It has a name, a computer and a record of its work.
2. Ownership feels calm and solid. Nothing in the interface suggests a hosted service.
3. The conversation leads. Chrome that does not help the current job stays out of the way.
4. Control is visible but quiet. Approvals and audit are part of the product, not an alarm system.
5. Every detail is finished. Rough spacing, type and motion break trust.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

Owner-facing product direction is a governed AI Business Operating System. Preserve employee and administrator experience. Candidate CEO mandate of General Assistant, scoped specialists, dynamic Project Rooms and Boardroom extend existing product; not shipped capabilities or replacement for grants, approvals, audit and runtime alternatives. Catalogue examples are not active roster evidence. Verify actor/tenant and runtime identity. Keep locked tagline, orange/neutral palette, accessible EN/BM and dark/light behavior. Company Brain is an authorized human knowledge projection, not execution authority.

Related: [CEO-ORCHESTRATION-PLAN.md](../docs/project/CEO-ORCHESTRATION-PLAN.md), [COMPANY-BRAIN.md](../docs/project/COMPANY-BRAIN.md), [OWNER-EXECUTION-ALIGNMENT.md](../docs/project/OWNER-EXECUTION-ALIGNMENT.md).
