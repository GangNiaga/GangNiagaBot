# ADR 0007 — NIAGA/PIXEL shared product identity

Date: 2026-11-30 MYT
Status: Owner-directed implementation; independent protected-file and release review pending.
Owner direction: Current project conversation: implement the proposed visual concept throughout the project, not just the landing page, and ensure landing page and dashboard share the same concept.

## Context and decision
Use one brand layer across public presentation, sign-in, and authenticated workspace. Preserve the original PNG master artwork, existing route authority, skin options, permissions, and feature scope. Alternative of separate marketing and app themes rejected to avoid divergence.

## NIAGA/PIXEL owner-approved visual direction — 2026-11-30

Shared GANGNIAGA identity for the public /welcome route, sign-in, dashboard and existing app skins: approved direct pixel conversion of GN, wordmark and diagonal pattern; no redraw or replacement of original master. Signal Orange #FF7A00, Matte Black #0A0A0A, Off White #F5F5F5, Charcoal #161616. Existing light/dark semantic tokens and contrast remain authoritative. Departure Mono (v1.500, SIL OFL) is display/metadata only; Schibsted Grotesk headings and Inter body/forms/chat remain. Pixel glyphs and square components retain accessible names, keyboard operation, focus, target sizes and reduced-motion support. Use the 52-icon NIAGA/PIXEL registry and typed Tabler adapter for equivalent icons; keep semantic fallback where there is no reviewed match. THE GANG Series 001 is the locked Premium Pixel Streetwear concept; shipped 36x64 thumbnails and 36x36 portrait crops derive from the approved artwork, not production sprite sheets. Bind character identity to verified profile seeds, never grant permissions or infer active runtime status. Public presentation must not expose private data or imply unverified capabilities; /sign and authenticated routes remain unchanged in authority. Do not revive Creative Studio. Honcho and RASTER are visual references only.


## Scope and rollback
Shared tokens, converted artwork, icon adapter, character registry, /welcome and existing UI presentation. No backend, model, authorization or task acceptance changes. Eight concurrently modified files were not rewritten; unmapped Tabler icons remain compatible. Backups and file manifest reside in Master-Execution-Tracker/niaga-pixel-integration-20261130. Original design contract and contract lock remain unchanged until separate owner-reviewed ADR PR; do not self-relock. No production deployment or merge authorized.

## Evidence
Focused regression suite: 51 tests passed, 390 assertions. Application TypeScript check passed after icon adapter corrections. Local browser landing observed at desktop and mobile; authenticated dashboard browser verification requires sign-in. Production build and independent review remain release gates.