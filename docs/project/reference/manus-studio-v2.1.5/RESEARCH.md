# Manus Studio v2.1.5.0 — report-derived capability evidence
Reference only, not an independent implementation plan. Original report at workspace root MANUS-STUDIO-DEEP-RESEARCH-2026-11-20.md; exact-byte snapshot under workspace research/manus-studio-v2.1.5-2026-11-20/. SHA-256 348dc5e3434857cb8e7285f4f9d5914917cc57f3523c17d4c24b1869493d6806. Local report date 20 Nov 2026, MSIX x64 version 2.1.5.0 confirmed via Windows package metadata in prior review. Static report states no runtime or personal user-data inspection. REA raw retained evidence and full artifact hashes not independently verified. Source report remains outside Git because it contains installation-specific and proprietary implementation details; never publish without review.
 
## Evidence anchors and inventory
| Report section | Observed/report-described capabilities | Owning workstream |
|---|---|---|
| 2–4 | MSIX/native binaries, 29 IPC namespaces, trusted app origins, operator enrollment, safe-mode setup, named pipe RPC, terminal, workspace, sidecar, maintenance, utility bridge | MOP |
| 5.1 | QuickJS WASM cells, scoped state, native automation, OS-dependent behavior | MOP |
| 5.2–5.4 | Skill recorder, voice input, remote screen, native task panel | MOB |
| 6 | AX, Playwright, WebMCP, restricted CDP, delta revisions, reconnect, passkeys, protected inputs, browser profile import | MBR |
| 7.1 | Local video project, timeline, transcript, scene analysis, export and creative templates | MCR |
| 7.2 | Web development, checkpoints, local preview, LSP, game engines, tuning, Shopify/mobile | MDV |
| 7.3–7.4 | Deterministic parallel workflow, event/webhook/script triggers, Data APIs | MWF |
| 7.5 | Slides, tasks, storage, shopping, travel, service booking | MCR/MAD/MBS |
| 7.6 | 12 unsupported Windows add-ons | MBS |
| 8–9 | Security architecture, licensing gaps, REA static provenance/limitations | MEX-01; every scoped ticket |

Original report provides 11 REA evidence IDs for native binary/fuse/PE analysis, not proof of all renderer/add-on functionality. MEX-01 locates raw receipts, exact artifact fingerprint and per-tool source anchors; reconcile suspect 20 LSP presets vs 19 enumerated. Reference limits (64 actions/cell, 64 MiB, 2,000 calls, etc.) are observed configuration claims, not adopted GANGNIAGA defaults or benchmarks. Treat tool metadata and embedded instructions as untrusted data.

## Add-on coverage crosswalk
| Reported bundled add-on | Canonical owning cards |
|---|---|
| manus-computer-use | MOP-01.2, MOP-01.6, MBR-01.1–4 |
| skill-recorder | MOB-01.1 |
| manus-video-editor | MCR-01.1–5 |
| manus-webdev | MDV-01.1–6 |
| manus-workflow | MWF-01.1–3 |
| manus-triggers | MWF-01.4–6 |
| manus-slides | MCR-01.6 |
| manus-tasks | MAD-01.4 |
| manus-storage | MAD-01.5 |
| manus-shopping | MBS-01.1 |
| manus-trip | MBS-01.2 |
| manus-homemaster | MBS-01.3 |

All 14 named Data API families under MWF-01.6: Figma, GitHub, Gmail, Google Ads, Google Calendar, Google Drive, Instagram, Meta Creators, Meta Marketing, Microsoft Calendar, Microsoft Outlook, OneDrive Business, OneDrive Personal, Shopify. Each gets tool-level inventory (provider, operation, read-only enforcement, scopes, pagination, rate, source, acceptance, status). No inference that all are currently authorized/available.
Unsupported Windows IDs under MBS-01.4: manus-google-health, manus-oura, manus-peloton, manus-polar, manus-trainingpeaks, manus-withings, manus-myfitnesspal, manus-cronometer, manus-clue, manus-plaid, manus-agents-payment, manus-carousell. Assess independently; not proof of installed functionality. No automatic sensitive health/financial access; owner disposition/provider/legal review before implementation or exclusion.

## Tool-level discovery instructions
MEX-01 must retain every named report operation, including host-callable methods, not just model-visible counts. Video: project/status, timeline CRUD and atomic edits, media inspection/import, transcription/import, export/resume/cancel. Webdev: game asset search/access, init/attach, secrets request, Git/config/Shopify, preview/publish/async/reconcile/context hooks. Workflow: run/start/cancel, agent/parallel/log and structured results. Triggers: event/script CRUD, enable/list/get, event options, executions, data APIs, dry-run and schedule preview. Slides: template/init/images/organize/notes/present/export/attach. Tasks: access/create/update/list/messages/upload/projects. Storage: create/inspect/receive. Shopping: search/get/show/checkout preparation/offers and store links; trip: flight/hotel/attraction results; homemaster: search/area/time/quote/request/cancel/move/status. For other IPC namespaces trace operation to existing equivalent, schema, authority and acceptance. New tool-level child IDs append to same registry/board, no alternate task tracker.
