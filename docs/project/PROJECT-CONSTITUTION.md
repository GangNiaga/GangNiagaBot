# Project constitution — v1.0
Control classification: OWNER-LOCKED INTENT. This document formalizes the current requested direction; changes require explicit owner approval recorded in an ADR. Proposed detailed wording is not a new commercial promise.

## Brand
GANGNIAGA — "Bring the GANG. We'll handle the NIAGA."
Positioning: governed AI Business Operating System / multi-agent workforce for ambitious founders, SMEs and organizations.
Mission: enable people and teams to delegate real business operations to intelligent agents under their own control.
Vision: one extensible platform where businesses can select the execution engines, models, tools and workflows they need without losing governance or existing capabilities.
Primary audiences: everyday employee/founder; business owner/IT administrator; personal user where supported.

## Non-negotiable product scope
- GangNiagaBot remains the primary platform, not a clone or replacement of OpenBot.
- Achieve every observable, legitimate OpenBot v0.73.0 customer-facing capability, including alternatives where GangNiagaBot already implements that capability. Expand scope as further evidence is discovered, never delete existing feature IDs.
- Preserve all existing valid capabilities; change implementation only with backward compatibility, migration and explicit approval where required. Alternatives must be observable, selectable, documented and tested; do not create duplicate data truth.
- Maintain built-in, AG-UI and ACP choices; additional runtimes through adapters. Keep React/Hono/Bun/PostgreSQL/Tauri foundation unless an approved ADR changes it.
- OpenMuse remains separate personal workspace; PILOTKIT owns billing verification support; OpenBot is a reference installation or optional authorized external runtime, not automatically bundled.
- One actor/tenant authority, canonical run/receipt, audit, approvals and payment ledger. No default cross-tenant trust, no silent provider escalation, no arbitrary SQL on application DB.
- Brand: orange #FF7A00, matte black #0A0A0A, off-white #F5F5F5, exact locked tagline; EN/BM and dark/light; preserve skins.
- No arbitrary product redesign, dependency/framework rewrite, deleting features, migration rewrite, disabling tests or changing security boundary to make a demo green.
- No false readiness, fake telemetry/customer data, invented benchmark scores, forced choice of provider, invented integrations, or claims of shipped/production functionality without evidence.
- Analyze OpenBot as behavior/evidence. Do not copy restricted source or assets into commercial products; use independent contracts or properly licensed reusable components. Hosted service access requires its own authorized contract.

## Definition of product success
Every discovered applicable capability has a stable ID, evidence anchor, acceptance and tested status; existing paths still pass regressions; alternative choices work through the same authority; an authenticated employee can choose a Bot, execute authorized work, approve, persist, reopen and audit it; an admin can configure boundaries and verify outcomes. Release gates include tenant isolation, migration rehearsal, real E2E, rollback/recovery, license review and approved CI. Full parity is not a feature count or an estimate.

## Out of scope without owner decision
New company vision, rebrand, consolidated super-monorepo, rewrite to Electron/Solid, paid provider enablement, production DB change, external publication, commercial licensing commitments, production deployment. Proposals go in ADRs/backlog, not implementation.
