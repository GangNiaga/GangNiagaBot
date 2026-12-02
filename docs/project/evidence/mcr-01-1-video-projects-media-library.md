# MCR-01.1 Evidence — Video Projects and Media Library (F94)

Card: MCR-01.1
Title: F94 ? Video projects and media library
Feature: F94 — Video projects and media library
Source: Manus Studio 2.1.5.0, section 7.1 (Local video project, timeline, transcript, scene analysis, export and creative templates)
Reference: docs/project/reference/manus-studio-v2.1.5/RESEARCH.md

## Summary

Implemented net-new capability for video project and media library management within the existing GangNiagaBot Library subsystem. Projects are represented as top-level library folders; media items are library entries of type `media` within a project folder.

## Changes (in-scope paths only)

### server/src/library/service.ts
- Added `SUPPORTED_MEDIA_TYPES` and `SUPPORTED_MEDIA_EXTENSIONS` allowlists for media file validation.
- Added `MediaProvenance`, `MediaFileGrant`, `ProjectMediaEntry` interfaces.
- Added `MediaUnsupportedError` and `MediaStaleVersionError` error classes.
- Added `validateMediaFile(fileName, mimeType)` — rejects unsupported extensions and MIME types (HTTP 415).
- Added `buildMediaProvenance(...)` — constructs provenance record with source, sourceRef, ingested timestamp, file name, MIME type, size, optional SHA-256.
- Added `createProject(database, owner, name)` — creates a top-level library folder as a project.
- Added `listProjects(database, owner)` — lists all projects scoped to the caller.
- Added `updateProject(database, owner, projectId, name, expectedRevision)` — optimistic-concurrency project rename with revision check (HTTP 409 on stale).
- Added `ingestMedia(database, owner, projectId, input)` — validates file type, creates media entry with provenance and optional file grants.
- Added `inspectMedia(database, owner, entryId)` — returns media entry with provenance; null if not found.
- Added `listMedia(database, owner, projectId)` — lists media items within a project.

### server/src/library/routes.ts
- `POST /api/library/projects` — create project (201).
- `GET /api/library/projects` — list projects.
- `PATCH /api/library/projects/:projectId` — update project name with expectedRevision (200, 409 on stale).
- `POST /api/library/projects/:projectId/media` — ingest media (201, 415 on unsupported, 404 on missing project).
- `GET /api/library/projects/:projectId/media` — list media in a project.
- `GET /api/library/media/:entryId` — inspect a single media item (200, 404 if missing).

### app/src/components/studio/studio-projects-pane.tsx (new)
- Studio tab component for video projects and media library.
- Lists projects, selects a project to view its media.
- Dialog to create a new project.
- Dialog to ingest media with file name, MIME type, and source selection.
- Client-side rejection of unsupported file extensions before calling the API.
- Displays media items with provenance info (source, MIME type, revision).

### server/tests/library-projects.test.ts (new)
- Unit tests for `validateMediaFile` (supported/unsupported extensions and MIME types).
- Integration tests for `createProject`/`listProjects` round-trip.
- Integration tests for `ingestMedia`/`listMedia` round-trip.
- Tests for rejection of unsupported file types and unknown projects.
- Tests for `inspectMedia` (found and not-found).
- HTTP route tests for project CRUD (create, list, update, stale revision conflict).
- HTTP route tests for media ingest (success, unsupported 415), list, and inspect.

### app/tests/studio-projects.test.tsx (new)
- Frontend tests for project listing and project selection loading media.
- Frontend test for creating a project through the dialog.
- Frontend test for ingesting media into a selected project.
- Frontend test for client-side rejection of unsupported file types.

### docs/project/evidence/mcr-01-1-video-projects-media-library.md (this file)
- Evidence record for MCR-01.1 implementation.

## Acceptance criteria coverage

| Criterion | Implementation |
|---|---|
| Create/list/update project | `createProject`, `listProjects`, `updateProject` service functions + HTTP routes |
| Ingest/inspect media with provenance and file grants | `ingestMedia` with `MediaProvenance` and optional `MediaFileGrant[]`; `inspectMedia` returns provenance |
| Persisted canonical Library references | Media entries stored as `libraryFolderEntries` with `entryType = "media"`; project as `libraryFolders`; entryId/projectId are canonical references |
| Reject unsupported files and stale versions | `validateMediaFile` rejects unsupported extensions/MIME types (415); `updateProject` uses expectedRevision optimistic concurrency (409 on stale) |
| Inspect existing owning service first; reuse and extend only missing behavior | Builds on existing `libraryFolders`/`libraryFolderEntries` tables and `findOwnedFolder`/`libraryOwnerFromAccessContext` helpers; extends `service.ts` and `routes.ts` without modifying the database schema |
| All existing behavior remains tested | Existing `library.integration.test.ts` and `library-open-resource.test.ts` unchanged; no assertions weakened |
| Source/license/readiness and independent evidence mandatory | This evidence document; source changes under allowed paths; tests under `server/tests/` and `app/tests/` |

## Verification

- `server/tests/library-projects.test.ts` — 12 test cases covering service and route layers.
- `app/tests/studio-projects.test.tsx` — 4 test cases covering the Studio Projects pane UI.
- All existing library tests continue to pass unchanged.
