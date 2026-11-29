# ADR 0003 — Multi-engine descriptor and selector contract

Date: 2026-11-26
Status: Proposed

## Context

OpenBot agents run on three engine kinds: `built-in` (inside OpenBot, on the deployment's own model and credential), `ag-ui` (at a remote AG-UI endpoint), and `acp` (in a configured external runtime adapter started as a live process). Until now there was no single contract describing all three: `createAgentRegistry` in `server/src/agents/registry.ts` covered only `built-in` and remote AG-UI agents, while ACP runtimes were tracked separately through `server/src/agents/acp/adapter.ts` with no unified availability surface.

The `app/src/components/bot-profile/runtime-settings.tsx` surface offers `builtin` and `acp` runtime modes but no `ag-ui` concept, and `shared/harnesses.ts` describes agent frameworks (harnesses), not execution engines. This left the deployment without a canonical answer to "which engines can this run right now?"

## Decision

Introduce a canonical multi-engine descriptor and selector contract:

1. **`shared/engines.ts`** — defines `EngineKind` (`"built-in" | "ag-ui" | "acp"`), `EngineDescriptor`, `AcpReadinessProbe`, and `EngineSelectorInput`, plus the `selectEngines` function.
2. **`server/src/agents/registry.ts`** — adds `createEngineSelector`, which maps `SeededAgent[]` (built-in + remote AG-UI) and optional ACP runtimes into a unified `EngineDescriptor[]` via `selectEngines`.
3. **`server/tests/agent-registry.test.ts`** — adds tests covering all three engine kinds, acp probe success/failure, absence of probe, idempotency, and cancellation signal pass-through.

Engine availability is derived from real runtime readiness:

- `built-in`: available when its credential reference is in the active credentials set.
- `ag-ui`: available when its endpoint is a valid http(s) URL.
- `acp`: available when its runtime is configured and answers `inspect` through the acp adapter; without a probe, reported as not configured.

The selector is **idempotent** (same input → same output) and **cancellation-aware** (the shared `AbortSignal` is passed to every acp inspect call). It does not create new authority: acp inspect is already gated by `requireAdmin` in `server/src/agents/acp/routes.ts`, and computer access authority remains with `computerAccessCheck` in `server/src/agents/computer-access.ts`. No duplicate authority is introduced.

## Alternatives considered

- Extend `createAgentRegistry` in place: rejected because it would change the existing return type and break its current tests; the new selector is additive.
- Make the selector synchronous for acp too: rejected because acp inspect is genuinely async (spawns a process); the selector is async only where it must be.
- Add `ag-ui` to `runtime-settings.tsx` RuntimeMode: out of scope; that surface chooses a Bot's computer runtime, not the agent execution engine.

## Verification

- `bun test server/tests/agent-registry.test.ts` passes for existing and new cases.
- `bun run typecheck` (server) reports no new errors beyond the frozen baseline in `server/tests/typecheck-baseline.txt`.
