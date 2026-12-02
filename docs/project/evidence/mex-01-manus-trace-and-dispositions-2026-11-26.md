# MEX-01 — Manus Studio v2.1.5.0 evidence trace, scope and provider/license dispositions

**Date:** 2026-11-26
**Owner-directed card:** MEX-01
**Allowed write path:** `docs/project/evidence/**` only. This file is evidence only; no code copy, runtime, or private data is included. No changes to `kanban.json`, `feature-registry.json`, `contract-lock.json`, or `legacy-requirements.json`.

## Sources inspected

- `docs/project/MANUS-EXPANSION.md` — accepted scope and engineering patterns
- `docs/project/adr/0002-manus-capability-expansion.md` — owner-approved expansion ADR
- `docs/project/reference/manus-studio-v2.1.5/RESEARCH.md` — report-derived capability evidence
- `docs/project/reference/manus-studio-v2.1.5/LICENSE-REVIEW.md` — license/provider/privacy review
- `docs/project/reference/manus-studio-v2.1.5/TOOL-INVENTORY.md` — report tool inventory (discovery only)
- `docs/project/feature-registry.json` — canonical registry for F61–F109 owning cards and acceptance
- `docs/project/EVIDENCE-INDEX.md` — evidence labels and REA-01 anchors
- `docs/project/evidence/manus-expansion-2026-11-20.md` — expansion initialization receipt
- `docs/project/evidence/rea-02-capability-crossmap-2026-11-26.md` — REA-02 capability cross-map
- `docs/project/evidence/rea-02-studio-browser-crosswalk-2026-11-26.md` — F12–F19 Studio browser crosswalk

Report snapshot SHA-256: `348dc5e3434857cb8e7285f4f9d5914917cc57f3523c17d4c24b1869493d6806` (RESEARCH.md). Local report date 20 Nov 2026; MSIX x64 version 2.1.5.0 confirmed via prior Windows package metadata. Static report states no runtime or personal user-data inspection. REA raw retained evidence and full artifact hashes not independently verified.

## Methodology / scope status

MEX-01 is a read-only evidence-and-disposition gate before implementation. It reconciles report-named capabilities to current source locks (feature-registry.json + kanban.json remain the control plane). Every feature listed here carries `status: "unverified"` in the registry until tested against full acceptance criteria. No runtime execution, live provider connection, or production side effect is claimed.

Implementation gate per ADR 0002 and MANUS-EXPANSION.md: existing BASE-01/REA-01 workstreams stabilize first; MEX-02 is the implementation gate after original baseline acceptance; MEX-01 scopes only. MEX-01 disposes scope, licensing, provider authorization, and acceptance; it does not authorize install, activation, payment, deployment, or copying.

## 1. 12 bundled add-ons mapped to canonical cards

Source: RESEARCH.md §Add-on coverage crosswalk and TOOL-INVENTORY.md §Explicit names from report ?7.3–7.5. Each add-on maps to its owning canonical card(s). No new marketplace; one versioned catalog in Connections per MANUS-EXPANSION.md engineering patterns.

| # | Reported bundled add-on | Owning canonical cards | Reported operations (discovery only) | GANGNIAGA disposition |
|---|---|---|---|---|
| 1 | `manus-computer-use` | MOP-01.2, MOP-01.6, MBR-01.1–4 | Operator lifecycle, sandboxed Code-as-Action, AX/Playwright/WebMCP/CDP browser layers | Mapped; no copy of native binaries or PE code; independent adapter via existing computer host-access routes |
| 2 | `skill-recorder` | MOB-01.1 | Native recorder and demonstration-to-skill | Mapped; visible opt-in recording only, stop/cancel/redact/preview, no hidden capture |
| 3 | `manus-video-editor` | MCR-01.1–5 | Project/status, timeline CRUD, media inspection/import, transcription/import, export/resume/cancel | Mapped; gap-candidate family (MCR-01.1/01.2); real artifacts, isolated render workers |
| 4 | `manus-webdev` | MDV-01.1–6 | Game asset search/access, init/attach, secrets request, Git/config/Shopify, preview/publish/async/reconcile/context hooks | Mapped; conditional/alternative family; user-owned protected workspaces only |
| 5 | `manus-workflow` | MWF-01.1–3 | `run`, `_start`, `_cancel`, `(agent)`, `(parallel)`, `(log)` | Mapped; deterministic journal + visual graph share one schema/queue |
| 6 | `manus-triggers` | MWF-01.4–6 | `create_trigger`, `create_script_trigger`, `update_trigger`, `set_trigger_enabled`, `list_triggers`, `delete_trigger`, `get_trigger`, `list_events`, `list_event_options`, `list_executions`, `get_execution`, `list_data_apis`, `dry_run_script`, `dry_run_entry`, `preview_schedule` | Mapped; trigger/rule/discovery surface via existing workflow/webhook adapters |
| 7 | `manus-slides` | MCR-01.6 | `get_template`, `init_slides`, `generate_image_slide`, `generate_fast_cheap_image`, `organize_slides`, `write_notes`, `present`, `export`, `attach_slides` | Mapped; gap-candidate; editable PPTX export and attach Library |
| 8 | `manus-tasks` | MAD-01.4 | `get_access`, `create_task`, `update_task`, `list_tasks`, `send_task_message`, `list_task_messages`, `upload_file`, `create_project`, `update_project`, `list_projects` | Mapped; reuse canonical task/run/approval authority |
| 9 | `manus-storage` | MAD-01.5 | `create`, `receive`, `inspect` | Mapped; cross-device artifact handoff, expiring grant and checksum |
| 10 | `manus-shopping` | MBS-01.1 | `search_catalog`, `get_product`, `show_results`, `prepare_checkout`, `show_offers`, `(detect_store_links)` | Mapped; conditional; authorized independent providers, no purchase without separate approval |
| 11 | `manus-trip` | MBS-01.2 | `search_flights`, `search_hotels`, `search_attractions`, `show_results` | Mapped; conditional; real provider availability, no automatic booking |
| 12 | `manus-homemaster` | MBS-01.3 | `find_services`, `check_area`, `find_times`, `get_quote`, `request_booking`, `cancel_booking`, `move_booking`, `booking_status` | Mapped; conditional; region availability stated, idempotency and approval |

**Add-on count reconciliation:** 12 bundled add-ons enumerated in RESEARCH.md match TOOL-INVENTORY.md row count. Each maps to exactly one owning card family (MOP/MBR/MWF/MAD/MDV/MCR/MOB/MBS). No add-on is unmapped. No add-on is auto-activated; each awaits owner disposition, provider/license review, and acceptance receipts before implementation.

## 2. 14 Connector Data API families — read-only scope & auth/readiness contract

Source: RESEARCH.md §Add-on coverage crosswalk and TOOL-INVENTORY.md §Data APIs (MWF-01.6). 47 listed read-only operations across 14 named provider families. Enforce read-only at execution, not only from tool annotation. Provider adapters use official public APIs or expressly authorized contracts; separate authenticated tenant/device identity and real readiness. When unavailable, expose conditional/unavailable state; seek independent provider or owner disposition. No traffic to private Manus endpoints.

| # | Data API family | Reported read-only operations | Read-only enforcement | Auth model (contract) | Readiness contract | Disposition |
|---|---|---|---|---|---|---|
| 1 | Figma | `figma_list_team_folders`, `figma_list_folder_files`, `figma_get_file`, `figma_get_nodes` | Execute read-only; deny mutation despite annotations | OAuth2 per provider, scoped vault handles | Per-provider readiness; unavailable → conditional state | Unverified; owner disposition required |
| 2 | GitHub | `github_list_issues`, `github_get_issue`, `github_list_pull_requests`, `github_get_pull_request` | Execute read-only | OAuth2 / PAT, origin-scoped | Per-provider readiness | Unverified; owner disposition required |
| 3 | Gmail | `gmail_list_messages`, `gmail_get_message` | Execute read-only | OAuth2, separate tenant identity | Per-provider readiness | Unverified; owner disposition required |
| 4 | Google Ads | `google_ads_list_customers`, `google_ads_list_campaigns`, `google_ads_get_campaign`, `google_ads_run_gaql_search`, `google_ads_get_field_metadata` | Execute read-only | OAuth2, scoped | Per-provider readiness | Unverified; owner disposition required |
| 5 | Google Calendar | `google_calendar_list_calendars`, `google_calendar_list_events`, `google_calendar_get_event` | Execute read-only | OAuth2 | Per-provider readiness | Unverified; owner disposition required |
| 6 | Google Drive | `google_drive_list_files`, `google_drive_get_file`, `google_drive_get_start_cursor`, `google_drive_list_changes` | Execute read-only; cursor semantics documented | OAuth2 | Per-provider readiness | Unverified; owner disposition required |
| 7 | Instagram | `instagram_get_account`, `instagram_list_media`, `instagram_get_media`, `instagram_get_media_insights` | Execute read-only | OAuth2 | Per-provider readiness | Unverified; owner disposition required |
| 8 | Meta Creators | `meta_creators_list_pages`, `meta_creators_search` | Execute read-only | OAuth2 | Per-provider readiness | Unverified; owner disposition required |
| 9 | Meta Marketing | `meta_ads_list_accounts`, `meta_ads_list_campaigns`, `meta_ads_get_campaign`, `meta_ads_get_insights` | Execute read-only | OAuth2 | Per-provider readiness | Unverified; owner disposition required |
| 10 | Microsoft Calendar | `outlook_calendar_list_calendars`, `outlook_calendar_list_events`, `outlook_calendar_get_event` | Execute read-only | OAuth2 | Per-provider readiness | Unverified; owner disposition required |
| 11 | Microsoft Outlook | `outlook_mail_list_messages`, `outlook_mail_search_messages`, `outlook_mail_get_message` | Execute read-only | OAuth2 | Per-provider readiness | Unverified; owner disposition required |
| 12 | OneDrive Business | `onedrive_business_list_drives`, `onedrive_business_list_children`, `onedrive_business_search`, `onedrive_business_get_item` | Execute read-only | OAuth2 | Per-provider readiness | Unverified; owner disposition required |
| 13 | OneDrive Personal | `onedrive_personal_list_children`, `onedrive_personal_search`, `onedrive_personal_get_item` | Execute read-only | OAuth2 | Per-provider readiness | Unverified; owner disposition required |
| 14 | Shopify | `shopify_list_products`, `shopify_get_product` | Execute read-only | OAuth2 / private app token | Per-provider readiness | Unverified; owner disposition required |

**Auth/readiness contract summary:** Each family gets tool-level inventory (provider, operation, read-only enforcement, scopes, pagination, rate, source, acceptance, status). No inference that all are currently authorized/available. Read-only is enforced at execution boundary, not only from tool annotation. Costs, platform/region, data residency/retention, readiness, alternative and reviewer recorded per capability per LICENSE-REVIEW.md. Unknown stays unverified or blocked.

## 3. 12 unsupported Windows add-ons — unavailable / owner-gated disposition

Source: RESEARCH.md §Add-on coverage crosswalk (unsupported Windows IDs under MBS-01.4). These are assessment candidates, not installed capabilities. No automatic sensitive health/financial access; owner disposition/provider/legal review before implementation or exclusion. Nine health/fitness and three finance/marketplace add-ons.

| # | Unsupported Windows add-on | Category | Disposition | Owner-gated conditions |
|---|---|---|---|---|
| 1 | `manus-google-health` | Health/fitness | Unavailable on Windows; not installed | Privacy/security + owner approval before any health data |
| 2 | `manus-oura` | Health/fitness | Unavailable on Windows; not installed | Health data consent + owner approval |
| 3 | `manus-peloton` | Health/fitness | Unavailable on Windows; not installed | Health/fitness data consent + owner approval |
| 4 | `manus-polar` | Health/fitness | Unavailable on Windows; not installed | Health data consent + owner approval |
| 5 | `manus-trainingpeaks` | Health/fitness | Unavailable on Windows; not installed | Health/fitness data consent + owner approval |
| 6 | `manus-withings` | Health/fitness | Unavailable on Windows; not installed | Health data consent + owner approval |
| 7 | `manus-myfitnesspal` | Health/fitness | Unavailable on Windows; not installed | Health/fitness data consent + owner approval |
| 8 | `manus-cronometer` | Health/fitness | Unavailable on Windows; not installed | Health/fitness data consent + owner approval |
| 9 | `manus-clue` | Health/fitness | Unavailable on Windows; not installed | Health data consent + owner approval |
| 10 | `manus-plaid` | Finance/marketplace | Unavailable on Windows; not installed | Financial data privacy/security + owner approval |
| 11 | `manus-agents-payment` | Finance/marketplace | Unavailable on Windows; not installed | Payment through canonical ledger + approval + accepted provider |
| 12 | `manus-carousell` | Finance/marketplace | Unavailable on Windows; not installed | Marketplace provider review + owner approval |

**Disposition:** All 12 are `conditional` / `unavailable` pending independent owner disposition. No automatic installation, sensitive data collection, or readiness claim. F109 (Unsupported platform add-on assessment) owning card MBS-01.4 remains `unverified` until each add-on is individually assessed with consent, geography, provider/license, privacy, risk and owner disposition documented.

## 4. LSP preset count reconciliation (20 vs 19)

Source: feature-registry.json F90 acceptance: "record report 19 listed vs 20 claimed, verify actual inventory." RESEARCH.md §Evidence anchors: "reconcile suspect 20 LSP presets vs 19 enumerated."

**Finding:** The report claims 20 LSP presets but enumerates 19. The discrepancy (20 claimed vs 19 listed) is a suspected undercount/overclaim, not adopted GANGNIAGA default or benchmark. F90 owning card MDV-01.3 acceptance requires verifying the actual inventory against the current source. No LSP preset count is adopted until the actual source inventory is verified. Status: `unverified`; actual inventory reconciliation pending source inspection under MDV-01.3.

## 5. PolyForm/proprietary non-copying & license dispositions

Source: LICENSE-REVIEW.md; MANUS-EXPANSION.md; ADR 0002.

**No-copying rule:** The reference report itself is not authorization to copy or distribute proprietary code, native binaries, brand assets, private endpoint logic, or vendor secrets. No vendor API account connected or paid service enabled by this plan. Use public documented contracts, behavior specifications and independently developed compatible capabilities. No copying of proprietary external code. No `any` or unsafe casts; TypeScript strict maintained.

**Per-dependency review required:** Each reusable dependency needs exact version/license/provenance, redistribution obligations, security review and maintenance owner. FFmpeg builds/codecs, browser/runtime libraries, embedded assets and game engines require version-specific review.

**Proprietary hosted services:** Provider adapters must use official public APIs or expressly authorized contracts, separate authenticated tenant/device identity and real readiness. When unavailable, expose conditional/unavailable state. No traffic to private Manus endpoints. No copying device token flow verbatim. No user session/cookie extraction. No browser OS credential-protection bypass. Prefer browser-supported export/import, explicit consent, scoped vault handles and origin-bound fill.

**Capture/consent:** Remote screen and audio capture require visible consent, stop/revoke, data minimization; cloud transfer explicit. Payment and commerce remain through canonical ledger, approval and accepted provider. Health/financial connectors require additional privacy/security and owner approval before collecting anything.

**MEX-01 record fields (per capability):** source, license decision, provider authorization, scopes, costs, platform/region, data residency/retention, readiness, alternative and reviewer. If unknown, status stays unverified or blocked. No new dependency or code reuse authorized by this document.

**PolyForm/proprietary disposition:** No PolyForm-licensed or proprietary Manus code is copied into this worktree. All behavioral/structural metadata extracted (file paths, directory listings, feature classifications, catalog metadata counts/versions/SHA-256, kanban card structure) only. Raw evidence and retained report remain outside Git per RESEARCH.md (source report contains installation-specific and proprietary implementation details; never publish without review).

## Files inspected / how each acceptance item is satisfied

| Acceptance item | Evidence location | Satisfaction |
|---|---|---|
| Reopen report v2.1.5.0; locate retained REA receipts and full artifact digests | `docs/project/reference/manus-studio-v2.1.5/RESEARCH.md`; SHA-256 `348dc5e...3d6806` | Report snapshot located; raw REA receipts not independently retrieved (noted limitation) |
| Audit all 12 bundled add-ons | §1 above | 12 add-ons enumerated and mapped to canonical cards |
| Audit all 14 Data API families | §2 above | 14 families with read-only scope & auth/readiness contract |
| Audit all reported tools/host-callable behavior | TOOL-INVENTORY.md §Video and developer operation trace; §Explicit names | All named model-visible and host-callable operations retained as discovery-only |
| Audit 12 unsupported add-ons | §3 above | 12 unsupported Windows add-ons with explicit unavailable/owner-gated disposition |
| Compare with current source and lock atomic acceptance | `docs/project/feature-registry.json` F61–F109; owning cards MOP/MBR/MWF/MAD/MDV/MCR/MOB/MBS | Atomic F61–F109 records each carry owningCard, acceptance, status unverified, delivery delta-only |
| No code copy, runtime or private data | LICENSE-REVIEW.md; this document | No proprietary code copied; no runtime/private data included |
| Confirm scope and ADRs before implementation | `docs/project/adr/0002-manus-capability-expansion.md`; `MANUS-EXPANSION.md` | ADR 0002 accepted; scope confirmed read-only; implementation gated by MEX-02 |

**Review status:** Pending independent review. All `status: "unverified"` registry entries unchanged. Nothing in this document changes registry or board state. No `kanban.json` or `feature-registry.json` edits made.
