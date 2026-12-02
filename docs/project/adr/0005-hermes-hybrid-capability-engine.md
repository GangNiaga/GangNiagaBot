# ADR 0005 — Hermes capability engine and hybrid CEO

Date: 2026-11-29 MYT
Status: Proposed for technical acceptance; owner approved direction and local implementation.
Approval reference: Current project conversation: "ok proceed dengan semua cadangan ko ! dan jugak tolong selesai kan seluruh task dengan teliti!" and subsequent instruction to align relevant Markdown files.

## Context
Hermes is already a private imported Bot, not a verified CEO runtime. Owner reports repeated setup and slow responses. Local REA found MIT checkout 557254faa2, Desktop, Webapp and platform recovery source. Webapp was disabled. Rebuilding these features duplicates maintenance.

## Decision direction
One GANGNIAGA CEO role. Keep current General Assistant as direct-lane baseline; Hermes is the preferred candidate for scoped complex execution, not mandatory for every turn. No runtime default/profile/grant change before isolation and performance acceptance. Reuse installed runtime via existing AG-UI/ACP/custom adapter boundaries. Reuse native Desktop and official Desktop Webapp as separately authenticated operator surfaces; optional reviewed Desktop SDK plugin links business modules. No Hermes core fork, credential/session copy, blanket host access, public admin ingress or duplicate agent engine. GANGNIAGA retains identity, PostgreSQL, tasks, approvals, billing and audit. Explicit Bot, skill, pinned thread, mandate and budget take priority. Unknown side effects must be reconciled, not replayed across runtimes.

Reuse Hermes messaging patterns; one ingress consumer per token/session. Official WhatsApp Cloud for production; QR/Baileys optional local-only with platform risk review. Android Device Use via authorized ADB/Android CLI/Scrcpy/reviewed Mobile MCP; no root or broad private-data access assumed. Free-first remains binding; paid gateway emergency only with explicit approval and cap. Hybrid Voice is a candidate.

## Alternatives
Full fork/rebrand: maintenance and security burden. Hermes for every turn: single bottleneck. Rebuilding Desktop: duplication. Embedding privileged host admin in tenant UI: unacceptable without separate authentication and isolation.

## Migration and rollback
Additive, opt-in scoped adapter; preserve current IDs, threads, grants, native paths, feature IDs and acceptance. Disable new dispatch on failure, reconcile in-flight actions and retain existing conversation records. No data reset, production change or gateway restart authorized by this document.

## Scope and acceptance
Map exact gaps to existing AGT, MOD, MSG, CMP, AUT, DATA and REL contracts through coordinator; do not create another queue. [Integration specification](../HERMES-HYBRID-INTEGRATION.md) defines evidence: comparable latency/cost, two-user/two-thread isolation, denied scope, approval revision, restart/cancel, no duplicate side effects, rollback, independent reviewer. Owner direction approved; implementation and technical acceptance outstanding. Protected baseline ADRs and contracts unchanged.
