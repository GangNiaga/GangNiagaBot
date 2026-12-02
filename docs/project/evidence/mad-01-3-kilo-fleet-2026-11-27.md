# Evidence receipt — MAD-01.3 — 2026-11-27
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:\ChatGPT\GN-worktrees\GN-MAD-01-3` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b`; Node `v24.19.0`, Bun `1.4.2`.

## Card and acceptance
Card `MAD-01.3` — F85 ? Sandboxed add-on widgets and artifact grants.
Dependencies satisfied: `MEX-02` (done), `MAD-01.1` (done), `UX-01.58` (done), `DATA-01.31` (done).
Allowed paths: `server/src/plugins/**`, `server/src/tasks/**`, `server/src/library/**`, `server/tests/**`, `docs/project/**`.

Acceptance (F85): validated widget/card contracts in isolated origin/sandbox; scoped message bridge, open/preview/resource resolution/file pick/drop grants; no direct secrets, arbitrary privileged IPC or external navigation.

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/widget-grant.test.ts`: exit `0` (`42 pass, 0 fail`)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --error-on-warnings` on 2 new file(s): exit `0`

## Change delta (in allowedPaths)
New source:
- `server/src/plugins/widget-grant.ts`
New tests:
- `server/tests/widget-grant.test.ts`

## Artifact path + SHA-256 checksums
- `server/src/plugins/widget-grant.ts`: `D1608192E3C22E7C6001BAE7ED9AC4162B6538561F71F0C64830DFDEA58F9C63`
- `server/tests/widget-grant.test.ts`: `BA11A9279E19A286F3109DC546B484FF69305E7499B7C8559859BA693525BEB7`

## What was implemented
A pure, unit-testable grant surface for F85, additive to the existing cross-device artifact handoff (`server/src/plugins/artifact-handoff.ts`) and library resource resolution (`server/src/library/`):
- `assertWidgetOrigin` / `widgetSlugFromOrigin`: widget origins are isolated `sandbox:widget:<slug>` origins, never live URLs.
- `assertWidgetContract`: validates name, sandbox origin, capabilities, allowed message targets and expiry; returns a frozen contract.
- `routeMessage`: scoped message bridge. Rejects unknown message types, expired contracts, missing required capability, messages addressed outside the widget's own origin and allowed targets, and payloads carrying a direct secret, external navigation, or arbitrary privileged IPC.
- `contractDeclaresSecret` / `contractDeclaresExternalNavigation` / `contractDeclaresPrivilegedIpc` / `contractDeclaresPrivilegedCapabilities`: security posture predicates over a contract.
- `createFileGrantService`: single-use, scoped, revocable file pick/drop grants with an injectable clock; grants expire, are consumed once, can be revoked only by the creating actor, and are listed per widget origin.

No database, no live deployment, no secret storage: the grant token is returned once at create time and never written to the store.

## Self-assessment (independent review pending coordinator arrangement)
- Contract validation rejects malformed origins, unknown/duplicate capabilities, invalid targets and bad expiries.
- The message bridge enforces capability gating, target scoping and payload security (no secrets / external navigation / privileged IPC).
- File grants are single-use, expiry-bound, revocable and actor-scoped.
- All 42 unit tests pass; typecheck and biome lint are clean.

## What this does not prove
Live production deployment, cross-card integration wiring, or formal independent review (to be arranged by the coordinator).

## Related existing work (left untouched, inherited)
- `server/src/plugins/artifact-handoff.ts` — cross-device artifact grants (DATA-01.31 / CON-01 adjacent surface).
- `server/src/library/` — resource resolution, folders, entries, open-by-intent (DATA-01.31 / DATA-01.32 surface).
- `server/src/components/sandboxed.ts` — sandboxed component draft/publish (outside MAD-01.3 allowedPaths; not modified here).
