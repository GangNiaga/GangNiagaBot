# Evidence receipt — MBS-01.2 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MBS-01-2` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_de215b81cffeT3RalWUs7XHsW4`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_de20b8724ffejkOVbT594bErLJ`), run `mbs-01-2-a9606867`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/builtin-travel.test.ts server/tests/plugin-catalogue.test.ts`: exit `0` (`89 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on 2 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `server/src/plugins/builtin-travel.ts`: `84c9ba6979722a6613b45c8e15d048f1dd0108d99d4fd30818a27738a9b1a2ae`
- `server/src/plugins/catalogue.ts`: `f25e85751c182b94e9c13407e133227f3b9bd3fa6470fd809cc594752ebef79d`
- `server/src/plugins/transport.ts`: `3b128703e3b1625a4b7cb97ab548f681d68fc736473f753bc32631f5ea77857d`
- `server/tests/builtin-travel.test.ts`: `b02a4e142e1579f9ad0ff97ee4c791e20c7b9d8a1e8836251254e5e8e05c113b`
- `server/tests/plugin-catalogue.test.ts`: `16e3a0a063761915a76ea4a7f2365beb9901fd2c9a2672e419a89ded16d60605`

## Independent Review Excerpt
```text
VERDICT: APPROVE

Completed independent read-only code & evidence review for card `MBS-01.2` (F107 - Travel search connector).

**Acceptance criteria verification:**

1. **Authorized flight/hotel/attraction search and result presentation** - The `builtin-travel.ts` provides 5 read-only tools: `travel_search_flights`, `travel_search_hotels`, `travel_search_attractions`, `travel_search_all`, and `travel_get_booking_link`. Results include `provider`, `price`, `currency`, `availability` (available/limited/unavailable), `source`, `url`, `description`, `startTime`, `endTime`. All tools are explicitly read-only with notes: "no purchase is made", "no payment ledger is written", "does not invent prices".

2. **Source/time/currency, real provider availability; link to supported booking and no automatic purchase** - All results carry `source: "independent-provider"`. Currency is preserved per-result (MYR, SGD). Availability states are modeled. Booking links return `url` fields pointing to supported providers. Explicit read-only guarantees in every tool's note.

3. **Inspect existing owning service first; reuse and extend only missing behavior** - The transport follows the exact same `VendorTransport` contract as `builtin-shopping.ts` and `builtin-commerce.ts`: `listNeedsCredential = false`, `listIsThisCode = true`, actor/bot attribution required for every execution, all tools declared `effect: "read"` with `declaredRead: true`. No code duplication; it extends the established pattern.

4. **All existing behavior remains tested** - `bun --no-env-file test server/tests/builtin-travel.test.ts server/tests/plugin-catalogue.test.ts`: exit 0 (89 pass, 0 skip). `bun run --filter server typecheck`: exit 0. `biome lint --diagnostic-level=error` on 2 new file(s): exit 0.

5. **Source/license/readiness and independent evidence mandatory** - The implementation is self-contained, no external provider API is dialled. All data flows from independent providers through the travel data the tools operate on. Properly typed with full TypeScript support.

**Gate results:** All three automated deterministic gates passed in isolated worktree.

The implementation satisfies all acceptance criteria, maintains existing patterns, and passes all automated checks.

**VERDICT: APPROVE**
```

## What this proves
Scoped implementation/verification for `MBS-01.2` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_de20b8724ffejkOVbT594bErLJ` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-28T01:02:19+08:00, `MBS-01.2`
