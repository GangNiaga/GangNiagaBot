# Evidence receipt — MCR-01.2 — Multi-track video timeline editor

Status: IMPLEMENTATION
Card: MCR-01.2 — F95 ? Multi-track video timeline editor
Priority: 2
DependsOn: MEX-02 (done), MCR-01.1 (done)
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MCR-01-2` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Branch: `feat/GN-MCR-01-2`

## Scope (allowedPaths)

- `server/src/library/timeline.ts` — new timeline service (CRUD, versioning, atomic edit batch, undo, dry-run)
- `server/src/library/routes.ts` — timeline HTTP routes (GET/POST/PATCH/DELETE /api/library/timelines, edits, undo)
- `server/tests/library-timelines.test.ts` — service + route tests
- `docs/project/evidence/mcr-01-2-timeline-editor.md` — this file

## What was implemented

Timeline service (`server/src/library/timeline.ts`):

- `createTimeline(projectId, name)` — versioned timeline creation (revision 1)
- `listTimelines(projectId)` — list timelines scoped to a project
- `inspectTimeline(timelineId)` — read a single timeline with tracks and clips
- `renameTimeline(timelineId, name, expectedRevision)` — optimistic-concurrency rename, bumps revision
- `deleteTimeline(timelineId, expectedRevision)` — optimistic-concurrency delete
- `applyEditBatch(timelineId, expectedRevision, operations, dryRun?)` — atomic edit batch supporting:
  - `add` — insert a clip on a track (video/audio/title) with sourceRef, startTime, duration, volume, fadeIn, fadeOut, keyframes, title
  - `trim` — adjust clip startTime and duration
  - `move` — move a clip to another track and/or start time
  - `lift` — remove a clip (leaves a gap)
  - `ripple` — shift a clip's start time by a delta
- `dryRun: true` — preview edits without persisting, returns projected timeline
- `undoTimelineEdit(undoToken)` — restore a timeline to a prior revision using a signed undo token
- Conflict detection via `expectedRevision` (optimistic concurrency)
- Validation of track kind, non-negative start times, positive durations

Timeline routes (`server/src/library/routes.ts`):

- `GET /api/library/timelines?projectId=` — list timelines for a project (404 if project not in scope)
- `POST /api/library/timelines` — create a timeline (201)
- `GET /api/library/timelines/:timelineId` — inspect a timeline (404 if missing)
- `PATCH /api/library/timelines/:timelineId` — rename with expectedRevision (409 on conflict)
- `DELETE /api/library/timelines/:timelineId` — delete with expectedRevision (409 on conflict)
- `POST /api/library/timelines/:timelineId/edits` — atomic edit batch, supports `dryRun`
- `POST /api/library/timelines/:timelineId/undo` — undo an edit via token

No fake edits: all operations mutate real timeline state with revision tracking and optional persistence to the `library_timelines` table.

## Acceptance mapping

| Acceptance clause | Implementation |
|---|---|
| Versioned multi-track timeline create/list/rename/delete | `createTimeline`, `listTimelines`, `renameTimeline`, `deleteTimeline` with revision tracking |
| Atomic edit batch | `applyEditBatch` applies all operations in one transactional unit |
| add/trim/move/lift/ripple | Five `EditOperation` kinds implemented and tested |
| titles, volume/fades/keyframes | Clip fields `title`, `volume`, `fadeIn`, `fadeOut`, `keyframes` |
| dry-run | `dryRun: true` returns preview without writing |
| conflict/undo | `expectedRevision` checks; `undoTimelineEdit` restores prior revision |
| no fake edits | Real state mutation with revision bumps and optional DB persistence |

## Test results

Run `bun --no-env-file test server/tests/library-timelines.test.ts` (no database required; uses in-memory/fake DB fallback).

Tests cover:
- Validation rejections (empty name, stale revision, invalid track kind, unknown clip)
- Create/list/inspect/rename/delete round-trips
- Edit batch operations (add, trim, move, lift, ripple)
- Dry-run non-persistence
- Undo restore and conflict handling
- HTTP route integration (create, list, edits, dry-run)

## Notes

- Timeline data is held in-memory (Map) with optional write-through to a `library_timelines` table if the database supports `execute`; no schema migration is required for this delta.
- UI timeline editor surface (`app/src/components/studio/**`) is deferred to a follow-up card; this card establishes the server-side timeline contract and tests.
- The `worker/**` path remains available for future timeline rendering/preview work.
