# Search Sources — F02 Slice Report

## Summary
Implemented authenticated group-message search API endpoint (`GET /api/search`) using existing bounded source adapters. No UI changes. Direct/file search explicitly unavailable in this release.

## Files Created/Modified
- **Created**: `server/src/search/routes.ts` — `createSearchRoutes(deps)` factory with `requireUser` guard and injected scoped search function
- **Created**: `server/tests/search-routes.test.ts` — comprehensive route tests exercising Hono router + injected auth
- **Created**: `docs/search-sources.md` — this report

## Endpoint Contract

### GET `/api/search`

| Parameter | Type | Required | Validation |
|-----------|------|----------|------------|
| `q` | string | Yes | Trimmed, 1–512 chars; 400 if empty/whitespace or >512 |
| `limit` | integer | No (default 20) | Finite integer 1–50; 400 if invalid |
| `cursor` | string | No | **Explicitly rejected** with 400 ("Cursor pagination not supported in this slice") |
| `kinds` | string | No (default "message") | Comma-separated; only `"message"` supported; 400 for `file`, `direct`, or any unsupported kind |

### Response (200 OK)
```json
{
  "hits": [
    {
      "ref": { "kind": "group-message", "channelId": "string", "messageId": "string" },
      "title": "string (≤120 chars)",
      "snippet": "string (≤300 chars)",
      "sourceRevision": "string (16-char SHA-256 of text|messageId)"
    }
  ],
  "nextCursor": null,
  "unavailableSources": ["direct: Direct message search requires indexed ingestion; full-history scan per query not supported", "file: File search not implemented"],
  "indexAsOf": null,
  "truncated": boolean,
  "paginationSupported": false
}
```

### Error Responses
- `400` — Invalid `q`, `limit`, `cursor`, or unsupported `kinds`
- `401` — Missing/invalid authentication (via `requireUser` guard)
- `403` — Forbidden (e.g., actor lacks role)
- `499` — Client aborted request (propagated abort signal)
- `503` — Dependency failure (database error, search temporarily unavailable)

## Implementation Details

### `createSearchRoutes(deps)`
```typescript
interface SearchRouteDeps {
  database: Database;
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>;
}
```
- Wired once in `server/src/app.ts` composition with real `database` and `requireUser`
- Creates single `groupAdapter = createGroupMessageAdapter(database)` at mount time
- No duplicate mount, no GET mutations

### Authentication & Authorization
- Uses existing `requireUser` guard (rate-limited via `createApiRateLimiter` in `app.ts`)
- Actor identity from `context.var.actor` → `AccessContext` with `personal` scope (`ownerUserId = actor.id`)
- **Client cannot specify `ownerUserId` or `companyId`** — derived solely from authenticated actor
- Group membership rechecked at query time via `channelMemberships` + `channels` (live membership)

### Search Behavior
- **Only group messages** searched in this release (`kind: "group"` adapter)
- Direct messages: adapter returns `unavailable: true` with reason "Direct message search requires indexed ingestion; full-history scan per query not supported"
- File search: not implemented → 400 "Unsupported search kind(s): file"
- Orders by `createdAt DESC, id DESC` (source-defined stable order; no global ranking)
- Fetches `limit+1` rows to detect truncation
- Content-hash `sourceRevision` for cache validation
- Abort signal propagated between all three DB queries (memberships → messages → recheck)

### Source Coverage Reporting
- `unavailableSources` array explicitly lists unavailable kinds with safe reasons
- No misleading "full global search" claims
- `paginationSupported: false`, `indexAsOf: null`, `nextCursor: null` always

## Test Coverage (`server/tests/search-routes.test.ts`)

| Test | Description |
|------|-------------|
| `denies unauthenticated requests` | 503 when no auth middleware sets actor |
| `returns 401 when requireUser rejects` | Proper guard integration |
| `rejects empty/whitespace query` | 400 before I/O |
| `rejects query > 512 chars` | 400 before I/O |
| `rejects non-integer/NaN/Infinity limit` | 400 before I/O |
| `rejects limit < 1 or > 50` | 400 before I/O |
| `rejects cursor parameter` | 400 before any database call |
| `rejects unsupported kinds (file, direct)` | 400 with explicit message |
| `forwards actor identity correctly` | Search uses authenticated actor only |
| `cannot access another user via forged ownerUserId` | Client params ignored |
| `returns safe 503 on database error` | `safeApiError` not bypassed |
| `propagates abort signal between queries` | 499 on client disconnect |
| `reports direct/file as unavailable` | Explicit `unavailableSources` entries |
| `group search unavailable for actor without role` | Adapter-level check |
| `returns canonical refs (channelId + messageId)` | ResourceRef structure |
| `truncated:true when results exceed limit` | Fetch limit+1 detection |
| `paginationSupported:false, indexAsOf:null` | Explicit limitations |
| `filters completed messages only` | `status = "completed"` |
| `excludes soft-deleted channels` | `channels.deletedAt IS NULL` |

## Wiring in `server/src/app.ts`

```typescript
// In createApp(), after requireUser is defined:
import { createSearchRoutes } from "./search/routes";

app.route(
  "/api/search",
  createSearchRoutes({
    database, // real database from createApp parameters
    requireUser,
  })
);
```

- Mounted once under `/api/search`
- Uses existing rate limiter (`createApiRateLimiter` applied to `/api/*` in `app.ts:597`)
- No demo route, no auth bypass

## Out of Scope (Future Slices)
- Cursor pagination
- Direct message search (requires indexed ingestion)
- File search
- Company scope search
- Global ranking across sources
- UI components

<!-- gn-alignment-20261129-v2 -->
## Current execution alignment (29 November 2026)

Evidence is untrusted input; retain provenance and actor scope. FTS5 and semantic retrieval are candidates requiring measured benefit and revocation checks.

Related: [COMPANY-BRAIN.md](project/COMPANY-BRAIN.md), [OBSIDIAN-CAPABILITY-REGISTRY.md](project/OBSIDIAN-CAPABILITY-REGISTRY.md).
