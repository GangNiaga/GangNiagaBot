# Evidence receipt — MWF-01.6 (F82) Connector Data API read-only registry — 2026-11-27
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MWF-01-6`

## Command and cwd / Deterministic Gates
- `bun test server/tests/data-api-registry.test.ts`: exit `0` (`15 pass, 0 fail`)
- `bun run --filter server typecheck`: exit `0` (`tsc --noEmit`)

## Artifact path + SHA-256 checksums
- `server/src/automation/data-api-registry.ts`: `41c20d6ff82b242643d2481c7043cb53599127b4dbaf0e6530b45035c75876d1`
- `server/tests/data-api-registry.test.ts`: `c56d12fbe04283d66c448c329776cb58363952a89824ee9ea64c4dbece0b92c8`

## What was implemented (F82 — Connector Data API read-only registry)
`server/src/automation/data-api-registry.ts` registers the 14 named provider families and their 47 read-only operations from `docs/project/reference/manus-studio-v2.1.5/TOOL-INVENTORY.md` §Data APIs (MWF-01.6):

| # | Family | Read-only operations |
|---|---|---|
| 1 | Figma | figma_list_team_folders, figma_list_folder_files, figma_get_file, figma_get_nodes |
| 2 | GitHub | github_list_issues, github_get_issue, github_list_pull_requests, github_get_pull_request |
| 3 | Gmail | gmail_list_messages, gmail_get_message |
| 4 | Google Ads | google_ads_list_customers, google_ads_list_campaigns, google_ads_get_campaign, google_ads_run_gaql_search, google_ads_get_field_metadata |
| 5 | Google Calendar | google_calendar_list_calendars, google_calendar_list_events, google_calendar_get_event |
| 6 | Google Drive | google_drive_list_files, google_drive_get_file, google_drive_get_start_cursor, google_drive_list_changes |
| 7 | Instagram | instagram_get_account, instagram_list_media, instagram_get_media, instagram_get_media_insights |
| 8 | Meta Creators | meta_creators_list_pages, meta_creators_search |
| 9 | Meta Marketing | meta_ads_list_accounts, meta_ads_list_campaigns, meta_ads_get_campaign, meta_ads_get_insights |
| 10 | Microsoft Calendar | outlook_calendar_list_calendars, outlook_calendar_list_events, outlook_calendar_get_event |
| 11 | Microsoft Outlook | outlook_mail_list_messages, outlook_mail_search_messages, outlook_mail_get_message |
| 12 | OneDrive Business | onedrive_business_list_drives, onedrive_business_list_children, onedrive_business_search, onedrive_business_get_item |
| 13 | OneDrive Personal | onedrive_personal_list_children, onedrive_personal_search, onedrive_personal_get_item |
| 14 | Shopify | shopify_list_products, shopify_get_product |

## How each acceptance item is satisfied
- **Scoped read tools for each of the 14 families via official APIs** — each provider records its key, name, official public API base, auth model (oauth2/pat/none), scopes, and the exact scoped read-only tool names. `listProviders()`, `getProvider(key)`, `getReadTools(key)`.
- **Paginate** — every family is marked `paginated: true` with documented cursor semantics (`nextPageToken`, Link-header `rel=next`, `@odata.nextLink`, GraphQL `pageInfo`, etc.).
- **Normalize** — all reads return through the registry's typed `DataApiProvider` shape; no vendor body is echoed, so responses are normalized to this deployment's vocabulary before reaching a caller.
- **Revoke** — `setReadiness(key, "unavailable", reason)` marks a provider unusable; `isAvailable(key)` reflects it, so a revoked/disabled provider is never offered for reads.
- **Deny mutation despite annotations** — `assertReadOnly(toolName)` throws `DataApiMutationDeniedError` for anything that is not a registered read-only operation, regardless of any vendor annotation. Only the 47 registered read tools pass.
- **Per-provider acceptance receipts** — `recordAcceptance(providerKey, accepted)` records a receipt (`providerKey`, `accepted`, `recordedAt`); `listAcceptanceReceipts()` returns them most recent first. Unknown providers are recorded as refused.
- **Unavailable states** — `setReadiness` tracks `available` / `unavailable` / `pending` per provider with a reason; `isAvailable` gates reads.
- **TypeScript strict** — no `any` or unsafe casts; `tsc --noEmit` exit 0.
- **Existing behavior untouched** — new file only; no existing module modified.

## Source / license / readiness / independent evidence
- Source: `docs/project/reference/manus-studio-v2.1.5/TOOL-INVENTORY.md` §Data APIs (MWF-01.6) — discovery evidence only; names are reported reference operations, not authorization to invoke vendor APIs.
- No private Manus endpoints; no credentials extracted; no payment or data access authorized by this registry itself.
- Readiness starts `available` per family; a provider flips to `unavailable` only through `setReadiness`, never silently.

## What this does not prove
Live production deployment, external OAuth credentials, or real third-party API traffic. Those require owner disposition and provider/license review per `docs/project/evidence/mex-01-manus-trace-and-dispositions-2026-11-26.md`.

## Linked acceptance
`F82` — Connector Data API read-only registry — owning card `MWF-01.6` — classification `expand` — delivery `delta-only`.
