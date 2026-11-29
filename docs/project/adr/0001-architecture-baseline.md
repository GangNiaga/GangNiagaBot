# ADR 0001 — Preserve topology and evidence-driven feature expansion
Status: proposed formal record of current user direction; owner approval reference pending for any new architecture changes. Date: 2026-11-20.
Context: GangNiagaBot Bun monorepo; sibling OpenMuse and PILOTKIT repos; separate OpenBot v0.73.0 Electron installation. Large inherited dirty tree with ongoing consolidation. User requests full parity, preserve existing functions and add choices.
Decision: retain existing topology and canonical identity/run/ledger; build compatible alternative adapters through existing surfaces; no forced rewrite. Treat registry IDs and acceptance as requirements. Independent implementation or properly licensed reuse only.
Alternatives: super-monorepo consolidation (defer, needs ownership/CI migration); replace native stack with bundled OpenBot (reject as default, license/runtime incompatibility); separate duplicate app (reject, divergent truth).
Consequences: clear integration contracts, extra adapter tests; can reuse existing services and avoid broad migration. Risks: incomplete REA evidence, legacy work conflicts, license/support uncertainty.
Validation: BASE-01, REA-02, SEC-01, CORE-01. Revisit only via owner-approved ADR; migration/rollback required for changed data contracts.
