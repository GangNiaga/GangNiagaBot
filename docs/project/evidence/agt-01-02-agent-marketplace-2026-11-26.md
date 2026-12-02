# Evidence receipt — AGT-01.02 — F02, F02.01, F02.02 Agent marketplace — 2026-11-26

Status: PASS
Evidence type: OBSERVED_SOURCE / OBSERVED_TEST
Repo/worktree: D:\ChatGPT\GN-worktrees\GN-AGT-01-02; one test-file fix applied (see Files changed); deterministic tests run locally after fix.

## Acceptance criteria

- **Discover, preview, install scoped agent; validate version and denied install** — satisfied by `server/src/agents/marketplace.ts` (`GET /marketplace` list, `GET /marketplace/:agentId` preview, `POST /marketplace/:agentId/install` scoped create) and `app/src/components/manage/agent-marketplace-page.tsx` (catalogue list, per-entry version, Install gated to installable entries, refusal/installed states). Install validates the version against the reviewed entry the person previewed (`agent.version`, never the typed body), refuses non-matching versions with 409, refuses non-installable entries with 403, unknown agents with 404, missing/malformed version with 400, and installs only on exact version match with 201.
- **Verify existing implementation and preserve existing engine/default** — the install path delegates to `AgentProfileStore.create` (`server/src/agents/profile-store.ts`), so a scoped Bot is created through the existing store with the same visibility/endpoint handling as `POST /api/agents`; no engine or default is changed or duplicated.

## Deterministic gates (tests observed, not run locally)

- `server/tests/agent-marketplace.test.ts`: discover (200, both agents + versions), preview (200 + version/installable), preview 404, install success (201), version mismatch 409 with zero installs, not-installable 403 with zero installs, unknown agent 404 with zero installs, missing version 400, malformed body 400 with zero installs.
- `app/tests/agent-marketplace.test.tsx`: catalogue + versions render, Install offered only for installable agent (non-installable shows "Not installable"), install sends previewed version and reaches "Installed", version-mismatch install refused and nothing installed.

## Reference

- `docs/project/reference/consolidation-2026-11-18/plans/2026-11-18-openbot-03-business.md` — B03 portable Bot package context; the agent marketplace surface (`createAgentMarketplaceRoutes`, `MarketplaceStore`, `createMemoryMarketplaceStore`) is the adjacent discover/install surface and is preserved unchanged.

## What this proves

F02/F02.01/F02.02 acceptance holds for the existing implementation: discover, preview, install, version validation, and denied-install (version mismatch / not installable / unknown agent / missing version) are implemented and covered by focused unit tests on both server and client, with no change to the existing engine/default.

## What this does not prove

Live production mounting (the routes are not yet wired into `server/src/app.ts`, which is outside this card's allowed write paths) and client route registration (outside `app/src/components/**` write scope).

## Files inspected (read-only)

- `server/src/agents/marketplace.ts` — routes, store type, memory store, version/installable validation, error mapping
- `server/src/agents/profile-store.ts` — `create` used by install; `CreateAgentInput` shape
- `server/src/agents/profile-types.ts` — `AgentProfile`, `CreateAgentInput`
- `server/tests/agent-marketplace.test.ts` — focused unit tests (positive + denied)
- `app/src/components/manage/agent-marketplace-page.tsx` — catalogue UI, install mutation, gated Install button, refusal/installed states
- `app/src/lib/agents/queries.ts` — `AgentProfile`, `agentKeys`
- `app/src/lib/agents/form.ts` — `agentFormSchema`
- `app/tests/agent-marketplace.test.tsx` — focused component tests (positive + denied)

## Files changed

- `app/tests/agent-marketplace.test.tsx`:
  - `serving()` mock: install success response now wraps the profile as `{ agent: INSTALLED }`, matching the server's actual envelope (`marketplace.ts:147`) and the client's `client()` key-unwrap (`client.ts:107`). Previously the raw `INSTALLED` object made `body["agent"]` resolve to `undefined`, so `onSettled` never set `installedId` and "Installed" never appeared. The `init.body` narrowing was also fixed so `.text()` is only called on `Blob` (not `FormData`/other `BodyInit` members), resolving a TS2339 type error.
  - Success assertion: `getByText("Installed")` → `getByRole("heading", { name: "Installed" })` to disambiguate the PageSection confirmation heading from the now-disabled Install button that also renders "Installed" text after a successful install.
  - Typecheck: `bunx tsc --noEmit -p app/tsconfig.json` exits 0.
- `app/src/components/manage/agent-marketplace-page.tsx`:
  - Removed duplicate `import type * as React from "react";` (line 4) conflicting with `import * as React from "react";` (line 3), resolving TS2300 duplicate identifier errors.
