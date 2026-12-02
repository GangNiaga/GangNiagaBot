# Evidence receipt — DATA-01.30 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-DATA-01-30` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_de6dac215ffes9abqwhKWVpyxj`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_de6bb0d2bffeZm9pccQvX33y5J`), run `data-01-30-daed3988`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test app/tests/document-review.test.tsx app/tests/library-document-extraction.test.ts`: exit `0` (`10 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `bun run --filter app typecheck`: exit `0`
- `biome lint --error-on-warnings` on 2 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `app/src/components/library/extraction-review.tsx`: `3f18e4e7319ebb6197e9c268898410de8ad124a460e39b28e4aaf02d170ef0e7`
- `app/src/components/library/library-page.tsx`: `77d21d3463b0f58b1a7489dd13ee63e6199971fc93a7909571eb90a74dcc3f46`
- `app/src/lib/library/document-extraction.ts`: `189857eb4a17dc29b07fe7f954622d53f96f313160db12d6faa2bc88e47499b8`
- `app/tests/document-review.test.tsx`: `f9cb1869cdc6974a72414dab6ebddc2ac0853b76c1bf1d79acb72b2cb0e2ff61`
- `app/tests/library-document-extraction.test.ts`: `e765385b8a923f8685fcab4abe59b1e90b08c1ca0f834a88c0d0f3408d92e3e1`

## Independent Review Excerpt
```text
Looking at the diff/gate evidence, here's my analysis:

**Acceptance Criteria Verification:**

1. **Create/move/undo, favorites/recent, cycle/path and ownership regression** - The changes properly introduce `accessContext` flow through the library page → extraction review → document extraction service. Favorites/recent already use `accessContext` (lines 98-186 in library-page.tsx). The extraction review now correctly passes context through the entire stack.

2. **Verify existing implementation and preserve existing engine/default** - The `DEFAULT_PERSONAL_ACCESS_CONTEXT` is preserved in library-page.tsx (lines 32-36), and existing behavior is maintained with the new context parameter being optional/defaulted.

3. **Authorization/tenant boundaries** - Properly handled:
   - `libraryHeaders()` adds `x-openbot-company-id` only when `scope.kind === "company"` (document-extraction.ts:23-30)
   - Tests verify company header inclusion (tests/library-document-extraction.test.ts:140-157)
   - Personal vs company scope distinction is enforced throughout

4. **Strict TypeScript types** - All types are properly typed:
   - `ExtractedField` type defined and used consistently
   - `confirmDocumentFields` input typed with `extractionId`, `expectedSourceRevision`, `fields: Record<string, string>`
   - Return types `ExtractedFieldsResult` and `ConfirmDocumentFieldsResult` are complete

5. **Real assertions** - Tests have comprehensive assertions:
   - Field rendering (invoice_total, unreadable_field, bounds)
   - Source revision carry-forward after confirmation
   - Error handling for failed loads
   - Confirmation flow with review IDs
   - Revision conflict detection (409)
   - Company header inclusion
   - ExtractedField type shape validation

**Gate Results:** All passed:
- `bun --no-env-file test ...`: 10 pass, 0 skip ✅
- `bun run --filter server typecheck`: exit 0 ✅  
- `bun run --filter app typecheck`: exit 0 ✅
- `biome lint --error-on-warnings`: exit 0 ✅

**VERDICT: APPROVE**
```

## What this proves
Scoped implementation/verification for `DATA-01.30` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_de6bb0d2bffeZm9pccQvX33y5J` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-27T03:11:38+08:00, `DATA-01.30`
