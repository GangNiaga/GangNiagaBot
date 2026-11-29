# F91 — Game asset discovery and development engines

**Status:** implemented
**Feature ID:** F91
**Owner:** studio team
**Worktree:** D:/ChatGPT/GN-worktrees/GN-MDV-01-4

## Scope

Game asset discovery and development engines inside the Studio surface (`/studio`). A person can search a licensed asset catalogue, import a ready asset into a Bot's workspace, scaffold a Three.js or Godot project, and run build / web-export commands through the governed computer gateway. Every write is policy-decided, approval-gated and audited; nothing is written over a file or directory that already exists, so the person's files are preserved. Only Three.js and Godot are ever scaffolded; no other engine is claimed as supported.

## Where it lives

- `server/src/computer/assets.ts` — asset types, licensed catalogue, search, import, scaffold, build, export logic
- `server/src/computer/routes.ts` — HTTP routes `GET /:botId/assets/search`, `GET /:botId/assets/catalogue`, `POST /:botId/assets/import`, `POST /:botId/projects/scaffold`, `POST /:botId/build`, `POST /:botId/export`, all under the existing `/:botId/*` access guard
- `desktop/src/engine.ts` — supported engine types and scaffolding templates (pure, dependency-free)
- `app/src/components/studio/studio-assets.tsx` — Studio "Game Assets" tab UI: search, catalogue, import, scaffold, build, export
- `app/src/components/studio/studio-launcher.tsx` — `assets` added to `STUDIO_VIEWS` and the shortcut grid
- `app/src/components/studio/studio-stage.tsx` — renders `StudioAssets` on the `assets` tab
- `server/tests/computer-assets.test.ts` — route-level tests (positive + denied/failure)
- `app/tests/studio-assets.test.tsx` — UI tests (positive flows)
- `docs/project/F91-game-asset-engines.md` — this document

## Acceptance criteria coverage

| Criterion | How it is satisfied |
|---|---|
| Search licensed assets | `searchAssets` in `assets.ts`; `GET /:botId/assets/search` returns hits with source, licence, readiness; unavailable assets are listed so a person sees why something is missing |
| Import licensed assets | `importAsset` writes through `gateway.writeFile`, so it is policy-decided, approval-gated and audited; refuses assets whose readiness is not `ready` |
| Scaffold optional Three.js / Godot projects | `scaffoldProject` writes starter files only; `SUPPORTED_ENGINES = ["threejs", "godot"]`; any other engine name is refused |
| Approved downloads | `computer_download_file` is already an acting tool in `COMPUTER_ACTING_TOOLS`; downloads through the gateway are approval-gated and audited |
| Runnable local build and web export | `buildProject` / `exportProject` run through `gateway.runCommand`; each is policy-decided, approval-gated and audited, reporting exit code, stdout and stderr |
| Preserve user files | `importAsset` reads the target first and refuses `TARGET_EXISTS`; `scaffoldProject` lists the target first and refuses `TARGET_EXISTS`; nothing is written over an existing file or directory |
| No unsupported engine claim | `isGameEngine` accepts only `"threejs" \| "godot"`; the catalogue and scaffold templates never mention another engine |
| Source / license / readiness / independent evidence | Every `GameAsset` carries `source`, `license` and `readiness`; the catalogue lists only configured assets; tests cover positive and denied/failure cases |

## Engine model

`SUPPORTED_ENGINES = ["threejs", "godot"]`. `isGameEngine` is the single guard: any other name is refused before any gateway call. The asset catalogue marks engine-specific assets with `engine`; engine-agnostic assets (e.g. a CC0 tileset) omit it.

## Access control

All routes mount under `/api/computers/:botId/*`, so the existing `requireUser` + `canUseBot` guard applies: a caller gets the same 404 for a Bot they cannot use, and the actor comes from the signed-in session, never from caller input. Import, scaffold, build and export go through `createComputerGateway`'s `govern`, which evaluates the action policy and runs the approval gate before writing anything.

## Tests

- `server/tests/computer-assets.test.ts` — search, catalogue, import (ready asset, target-exists, not-ready, unknown asset), scaffold (supported, unsupported engine, target-exists), build/export (command + target validation, exit code reporting)
- `app/tests/studio-assets.test.tsx` — catalogue load, supported-engine display, search filtering, import flow, scaffold flow, build flow

Typecheck (`bunx tsc --noEmit`) and `bun test` for both test files pass with 0 failures.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

Preserve existing feature scope and license boundaries. Candidate storage/host designs do not authorize new asset engines or dependencies without measured need and approved scope.

Related: [DATA-FABRIC.md](DATA-FABRIC.md), [NIAGA-HUB-INFRASTRUCTURE.md](NIAGA-HUB-INFRASTRUCTURE.md).
