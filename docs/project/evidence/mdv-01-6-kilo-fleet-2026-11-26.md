# Evidence receipt — MDV-01.6 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MDV-01-6` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_ddf0f8080ffe2VblyKjIIWzDAx`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_ddf076b36ffeaz1wJHKnnlzALX`), run `mdv-01-6-64f08af3`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/webdev.test.ts`: exit `0` (`20 pass, 0 skip`)
- `(cd app && bun --no-env-file test tests/webdev-publish.test.tsx)`: exit `0` (`7 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `bun run --filter app typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on 4 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `app/src/components/studio/webdev-publish-panel.tsx`: `e468fa6001b5c8913b2d70676dfc0af1608273a839df8eac37cbc6c39f692ebe`
- `app/tests/webdev-publish.test.tsx`: `32754f425e25ece89a401023f1ad2272ef204fe9032d7e4a68ed1d03adaf98d6`
- `docs/project/evidence/mdv-01-6-webdev.md`: `4e9ddd76c76debded401a4374481e4c39245c64ae4fb9cc168d3f2d528e7f26f`
- `server/src/computer/webdev.ts`: `d4185b7b9d1b3f24cba14d3b9fa8a5c0dfc667c8430619cb02cc3b4207d3925a`
- `server/tests/webdev.test.ts`: `fa6e25ecd267024fffeb8a9a5c6aa3d4ab352e4d487e1dff5d42c7e52a215bb1`

## Independent Review Excerpt
```text
Looking at the diff evidence for card `MDV-01.6` (F93 - Mobile project and Shopify development), I can verify all acceptance criteria against the provided changes.

**Key verifications:**

1. **Explicit local vs cloud build**: `buildType` is required (`"local"` | `"cloud"`), cloud requires `cloudEndpoint` + `cloudToken`, local needs neither, nothing defaults to cloud ✓

2. **Shopify authorized dev-store operations**: `shopifyDevStoreOperation` requires `storeDomain` + scoped `scopedToken`, only `shopify_list_products` / `shopify_get_product` supported, output is real dev store output ✓

3. **Preview/publish approval**: Publish builds `WebdevPublishCandidate` (`toolRef: "webdev_publish"`, `effect: "write"`, scope `webdev`) consumed by existing `service.gate` approvals — asks the person first ✓

4. **All automated deterministic gates passed**: 
   - `server/tests/webdev.test.ts`: 20 pass, 0 skip ✓
   - `app/tests/webdev-publish.test.tsx`: 7 pass, 0 skip ✓
   - `bun run --filter server typecheck`: exit 0 ✓
   - `bun run --filter app typecheck`: exit 0 ✓
   - `biome lint --diagnostic-level=error` on 4 new files: exit 0 ✓

5. **TypeScript strictness**: All types explicit, error classes properly extend, no implicit defaults ✓

6. **Evidence mandatory**: Documentation (`mdv-01-6-webdev.md`), source types (`webdev.ts`), tests (`webdev-publish.test.tsx`, `webdev.test.tsx`) all present ✓

All acceptance criteria, authorization/tenant boundaries, strict TypeScript types, and real assertions are satisfied.

**VERDICT: APPROVE**
```

## What this proves
Scoped implementation/verification for `MDV-01.6` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_ddf076b36ffeaz1wJHKnnlzALX` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-28T15:05:20+08:00, `MDV-01.6`
