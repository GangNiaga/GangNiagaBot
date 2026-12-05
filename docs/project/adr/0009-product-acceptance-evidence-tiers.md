# ADR 0009: Product Acceptance Evidence Tiers

- **Date:** 2026-12-05
- **Status:** Accepted (Owner Approved — 2026-12-05)
- **Scope:** `GangNiagaBot` governance receipts and product-quality verification (`PIX-03`, `UX-01`, `REL-01`, `AGT-01`, `SKL-01`, `AUT-01`).

## Context

The 5 December 2026 audit (`docs/project/evidence/product-quality-acceptance-audit-2026-12-05.md`) established that `feature-registry.json`'s `verified` status reflects structural and automated-test verification, not interactive per-route browser acceptance or operational runtime verification.

`docs/project/check-project.mjs` enforces a strict three-state vocabulary (`verified | unverified | excluded`) across `feature-registry.json`, and `docs/project/DESIGN-SYSTEM.md` is protected by `docs/project/contract-lock.json`. Redefining `verified` in-place or replacing the registry schema with a five-state enum would break the guard or invalidate existing structural receipts without separating what is already proven from what remains open.

## Decision

1. **Preserve the 3-state registry vocabulary:** `feature-registry.json` and `check-project.mjs` continue to use `verified | unverified | excluded`.
2. **Record 5 structured acceptance evidence tiers in verification receipts** (`docs/project/evidence/*.md`) with exact commit SHA, environment, command, result, and date:
   - **Tier 1 — Implementation:** Source and capability exist.
   - **Tier 2 — Structural:** Contract guard, lint, format, typecheck, and automated tests pass.
   - **Tier 3 — Interactive:** Browser route rendering, controls, light/dark themes, desktop/mobile viewports, and accessibility checks pass.
   - **Tier 4 — Operational:** Real migrated database, Bot/engine execution, permissions, and persisted outputs succeed.
   - **Tier 5 — Release:** Production deployment, authenticated E2E, backup/restore, and rollback are verified.
3. **Preserve locked contracts and retired scope:** `contract-lock.json`, `DESIGN-SYSTEM.md`, `kanban.json`, and retired Creative Studio (`ADR 0006` / `MCR-*`) are unchanged. No `PQ-*` second execution queue is created.

## Consequences

- Existing 201 `verified` structural records remain intact while interactive and operational gaps are tracked transparently by tier.
- Formally adopted on 2026-12-05 by Owner approval; existing 3-state registry and locked contracts remain preserved.
