# FIX-01 Evidence — Company access contract and Customers/Library wiring

- **Date:** 2026-11-25
- **Base SHA:** `92e0037062505ec6b694c57017bef9f214c65182`
- **Independent Kilo Review Session:** `ses_def5dfc81ffeh42VqodUs8bCis`

## Summary

Wired shared trusted `requestAccessContextDeps` (`pinnedCompany`, `resolveAuthority`, `isRevoked`) to `/api/library`, `/api/customers`, and `/api/access-context`; fixed `?scope=company` resolution; removed synthesized `default-company` fallback in `useAccessContext`; added authenticated PostgreSQL integration tests.

## Fresh Checks

- Integration (`company-access-wiring.integration.test.ts`, Podman PG): exit `0`
- Focused unit/UI (5 files): exit `0`
- `bun run --filter server typecheck`: exit `0`

```text
g (authenticated createApp + disposable PostgreSQL) > company A active member accesses customers and company library isolated from personal scope [56.42ms]
KEY_ENCRYPTION_KEY is the example key from .env.example, which is public. Fine locally. Generate a real one before deploying: openssl rand -base64 32
(pass) FIX-01 company access wiring (authenticated createApp + disposable PostgreSQL) > company B and synthesized default-company requests are denied with 403 wrong_company and write nothing [20.26ms]
KEY_ENCRYPTION_KEY is the example key from .env.example, which is public. Fine locally. Generate a real one before deploying: openssl rand -base64 32
(pass) FIX-01 company access wiring (authenticated createApp + disposable PostgreSQL) > non-member and revoked actors are denied with 403 across company endpoints [9.99ms]

 5 pass
 0 fail
 57 expect() calls
Ran 5 tests across 1 file. [95.99s]
```


## Independent Review Verdict

```text
Let me read the actual source files to verify the wiring details.

Let me continue reading the rest of app.ts and search for the access-context route:

**VERDICT: APPROVE**

**Findings across all 5 inspected files:**

1. **`server/src/app.ts` — `requestAccessContextDeps` wiring**: The `requestAccessContextDeps` are consistently wired to all three endpoints: `/api/library` (line 2104), `/api/customers` (line 2112), and `/api/access-context` (line 2119 uses `resolveRequestAccessContext(context)` which is the same `createAccessContextResolver` instance. Same deps flow through to library & customers route handlers.

2. **`server/src/access/context.ts` — `?scope=company` handling**: The `defaultRequestedScope` function (lines 294-330) correctly handles `?scope=company` by returning `{ kind: "company", companyId: pinnedCompany?.companyId?.trim() ?? "" }`. Personal scope fallback uses `ownerUserId` from actor or query/header params. Multi-company enforcement at lines 136-146 blocks `requestedCompanyIds.size > 1`.

3. **`app/src/lib/use-access-context.ts` — nested accessContext parsing, no synthesized default company**: `parseAccessContextEnvelope` (lines 87-117) correctly extracts nested `accessContext` from the data envelope. Critically, line 114 sets `companyId: scope.kind === "company" ? scope.companyId : null` — it preserves the server-provided companyId but does **not** synthesize a default company. The test at `customers.test.tsx:61-118` "parses nested accessContext envelope and never synthesizes a default company on denial" explicitly confirms this.

4. **`app/tests/customers.test.tsx`**: All 5 tests verify accessContext envelope parsing, duplicate detection with company ID in headers (`x-openbot-company-id`), merge flow, payment linkage, and error feedback. The "never synthesizes a default company on denial" test (line 61) confirms fallback to `UNAUTHORIZED_ACCESS_CONTEXT` with `companyId: null` when fetch returns 403.

5. **`server/tests/company-access-wiring.integration.test.ts`**: Full FIX-01 integration test suite (run with `TEST_DATABASE_URL`):
   - Unauthenticated 401 rejection across access-context, customers, library ✅
   - Personal scope resolves without leaking pinned company, allows personal library, denies customers ✅
   - Company A active member accesses customers and company library isolated from personal scope ✅
   - Company B and `"default-company"` denied with 403 `wrong_company`, writes nothing to DB ✅
   - Non-member and revoked actors 
```
