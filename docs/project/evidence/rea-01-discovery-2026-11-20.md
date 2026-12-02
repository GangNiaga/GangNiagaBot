# Evidence receipt — REA-01 OpenBot v0.73.0 discovery — 2026-11-20

Status: **BLOCKED for complete REA-01 acceptance**; PASS for the bounded successful slices below.
Evidence type: OBSERVED_SOURCE / static shipped-artifact analysis. No runtime behavior is claimed.

## Target and execution boundary

- Target: `D:/ChatGPT/GangNiaga/OpenBot/resources/app.asar`, 153,576,985 bytes.
- Verified SHA-256: `033a2c9f83489ede4e22d0d520a49c891d5080d4a74ebd5d5d0bc09994571361`.
- REA CLI: `rea.cmd --version` → `6.8.0`; current reverse-engineering skill and JavaScript/Electron guide read before analysis.
- Repository/base: `implementation/openbot-consolidation-acp`, `92e0037062505ec6b694c57017bef9f214c65182`.
- Prior parent `ev_e9213dfc8f67380062688a7b33ed15999236d9651c81dbda1b1300bd4038aeb5` and view `ev_d35a945c8ce1e5bf7bf5e1404921b23a69bfd0ef6d065bb81d7200b52df26237` were reused, not repeated. Baseline analyzed only `package.json` + `out/main/start.js`. Its 6,657 unselected count reflects two selected sources; a one-source slice reports 6,658, and multi-source slices report correspondingly fewer. This is source-selection arithmetic, not artifact drift.
- Raw bundles are under `research/openbot-parity-2026-11-20/`, outside Git. Sixteen files including prior baseline/inventory total about 2.19 GiB. Do not commit them.
- No application code was executed; no accounts, user data, external writes, product source, dependency or native runtime was changed. No restricted source was copied into GangNiagaBot.

Command shape for successful ASAR slices, from `D:/ChatGPT/GangNiaga`:

```powershell
rea.cmd analyze-javascript-application D:/ChatGPT/GangNiaga/OpenBot/resources/app.asar `
  --source-path <exact inventoried member> [--source-path ...] `
  --detail summary --evidence_output <new non-overwriting bundle> --format json `
  --analysis-timeout-ms <120000–240000>
```

Every selected path came from `asar-inventory.csv`. Summary delivery does not mean full-application coverage; each bundle retains the complete artifact inventory and explicit unselected-source unknowns.

## Successful JavaScript/resource slices

Aggregate across the eleven successful code-bearing batches: **46/46 selected JavaScript sources parsed**, 454,721 visited AST nodes, 5,131 findings, 0 parse failures. Release JSON is additional packaged metadata and is not included in the parsed-JavaScript total.

| Slice / bundle | Parent Evidence | Selected sources | Parsed / findings | Important limitation |
|---|---|---:|---:|---|
| `rea-team-webrtc-2026-11-20.bundle.json` | `ev_6eb3ce4df1f1392d7d39b422aa2abb30c56f034c1282c722c3b60cceeacb717c` | `out/preload/teamWebrtc.cjs` | 1 / 3 | One literal IPC listener observed; no main-side pairing or runtime reachability proved. |
| `rea-release-notes-2026-11-20.bundle.json` | `ev_f30402e0d72cd1a3ba5413e9727de2ad683a48a8f609320bfc9140722d431dd3` | `out/renderer/assets/whats-new-releases-BVBqAwoI.json` | metadata / 0 | Packaged JSON inventory only; not JavaScript analysis or a semantic release-note summary. |
| `rea-renderer-browser-2026-11-20.bundle.json` | `ev_76b532f01a1150ced7e7a26874caf7a36094cee37bc1991576127e891cbbfc73` | BrowserDock, BrowserLiveView, BrowserPreviewSidebar, RemoteDesktopWorkspace | 4 / 226 | Static renderer facts only; no browser/stream/native execution. |
| `rea-renderer-data-2026-11-20.bundle.json` | `ev_59e3f8f33b23bf6a5f37f3d5f50a290f75a6edbb0c0f15ad95028d27af2cdca4` | GlobalSearch, FileList, FilePreviewPanel, LibraryPanel, ServerLibrary | 5 / 691 | Four sources retain semantic unknowns; backend routes and tenant behavior not established. |
| `rea-renderer-automation-2026-11-20.bundle.json` | `ev_0fd9e1828cee81c7f483e2e8ecada373189a4266fa0f0d14cce182002d4aebf1` | WorkflowsCanvas, WorkflowsPage, RoutineWebhookEndpoint, RoutineWebhookTrigger | 4 / 1,042 | Semantic truncation at 20,000 nodes and unknowns per file; omitted dynamic-call/object-property occurrences recorded. |
| `rea-renderer-agents-marketplace-2026-11-20.bundle.json` | `ev_3197caa261111b1074f3c79b08c745768b535f8e720ffb55caff6a82d14e491f` | AgentSettingsPanel, AgentTemplateInstall, MarketplaceAgentsDialog, MarketplaceModal, SkillPreview | 5 / 1,098 | 20,000 per-file semantic-node cap; no marketplace/install execution or publisher trust proved. |
| `rea-renderer-business-messaging-2026-11-20.bundle.json` | `ev_d247f73fbe865924709f96ba3893b9548c4bceb51d82d04f53ab19f2af9038f9` | CrmScreen, VaultPanel, crm-enabled, crm-v1, whatsapp-working-message-v1, ipc-messaging | 6 / 736 | 20,000 per-file semantic-node cap; no real customer, vault, credential or messaging action performed. |
| `rea-renderer-models-2026-11-20.bundle.json` | `ev_b388d919fecffccbfeaa8262431e10c3e8e74b2def2a20ce2516e49a460d1058` | AgentUsagePanel, ProviderAccountList, ProviderModelPicker, BackupModels | 4 / 548 | One source has limited semantic examination; 20,000 node cap; no provider call, cost or fallback runtime proof. |
| `rea-browser-database-2026-11-20.bundle.json` | `ev_884baabd48ae3c672124eed71e17d05b286ea1763ca8a04d79b31094438e448e` | `out/preload/browserPage.cjs`, `out/main/agent-database-host.js` | 2 / 32 | One limited semantic examination; selected Electron applicability only, no database query execution. |
| `rea-voice-speech-2026-11-20.bundle.json` | `ev_b9b20b6eac64b85902cd2b35860ab3c9218f72f0594d0d42d21d88201035abe5` | `out/main/voice-speech-host.js` | 1 / 5 | Static host structure only; no model load, audio or synthesis test. |
| `rea-renderer-runtime-ux-2026-11-20.bundle.json` | `ev_0aa586e7182d28e9e8ea56f17991d30c0f0e680fec8660515087e7fa9300e388` | queue-edit-v1, queue-reconciliation, turn-steps, speech-speed, teamWebrtc, browserPip, browserPipControls | 7 / 370 | Static candidates do not prove recovery, reconnection, queue convergence or media behavior. |
| `rea-renderer-servers-2026-11-20.bundle.json` | `ev_541aa193658412b9848dab7f069acf83e51566f386b62df2af85e5710121a11a` | Add/CreateLocal/Install/JoinServer dialogs, hosted-servers, server-capabilities, serverSetup | 7 / 380 | No local/remote/hosted server provisioning or authenticated connection attempted. |

All application and semantic coverage statuses remain partial by source selection. Unselected files and dynamic/obfuscated relationships remain unknown. Filenames alone were not used as feature proof.

## Resource-blocked and unrun scopes

| Scope | Observed result | Disposition |
|---|---|---|
| `out/main/index.js` (21,232,364 bytes), 1024 MiB/default | Worker heap exhausted during static phase. Partial parent `ev_75d4aad7120fe123c47130206e8a0c9ff95a51fa5ad3526d2079ab8245deb0dc`; 0 parsed, 1 skipped; `rea-main-index-2026-11-20.bundle.json` retained (129,561,811 bytes). | Resource-blocked; partial bundle contains inventory/unknowns, not main behavior. |
| Same main bundle, 4096 MiB, 600000 ms | Exact terminal error: `Analysis operation timed out after 600000ms: analyze_javascript_application`; no output bundle. | No further blind heap increase. Requires a different bounded recovery/decomposition strategy. |
| `out/preload/index.cjs` plus utility batch, 2048 MiB, 300000 ms | Timed out on `out/preload/index.cjs`; no output bundle. | Main preload bridge remains unknown. |
| Same preload batch with semantic caps 10,000 global / 2,000 per file | Timed out again on `out/preload/index.cjs`; no output bundle. | Caps did not resolve this case; do not repeat unchanged. |
| `out/main/voice-transcription-host.js` in small batch, 300000 ms | Timed out on this source; no output bundle. | Isolated to distinguish batch interaction. |
| Same transcription host alone, 180000 ms | Timed out again; no output bundle. | Resource-blocked; speech host and native imports do not prove transcription behavior. |
| Renderer entry `index-4URayQ61.js` (3,416,375 bytes), `out/main/chunks/download-url-Dzi6CQzl.js` (13,191,953 bytes), other unselected renderer/dependencies | Inventoried but NOT_RUN in this pass. | Explicit unknown; do not infer absence. REA-02 must select only capability-relevant modules after scope review. |

## Native and packaged resources

Commands used `rea.cmd inspect-pe-imports <exact path> --format json`; images were not loaded or executed.

| Resource / Evidence | Observed static facts | Limit |
|---|---|---|
| `voice/runtime/sherpa-onnx.node`; `ev_cc0892ff9f839aeca81e37be1a2645ea4a576fcbb657f05c1dbad5677e7e3add`; SHA-256 `62fdf07d99ecb56054d868a7cf21f994c1cc729814dcdefcaf32eab34f8cb1f7` | PE32+ amd64, 697,344 bytes; complete table coverage: 3 DLLs examined, 225 imports + 64 delay imports. Includes `sherpa-onnx-c-api.dll` speech/VAD/TTS-related functions and N-API delay imports. | Imports do not prove binding, model presence, reachability or working transcription/synthesis. |
| `app.asar.unpacked/.../koffi.node`; `ev_652c651ab3a0227d22048ba25ab338064e097280e46e9abca0c417b2f5957869`; SHA-256 `c6dd50aaa6bdcb5381b2331fd942ba210a1f9553491ac37c4df61534ac921148` | PE32+ amd64, 1,048,064 bytes; complete table coverage: 3 DLLs examined, 108 imports + 97 delay imports, including N-API/libuv declarations. | No FFI call, native dispatch or sandbox boundary was executed. |

`resources/remote-desktop-runtime/source-manifest.json` declares Sunshine `v2026.516.143833` at `14ffa6fdaa53f7b51512be2b3d24f3939695403c` and Moonlight Web `v2.10.0` at `cd9d03cbf9a42b394f7b72a733a2f39cb5f0edd8`, both upstream-with-patch and GPL-3.0. `sources/README.txt` says corresponding archives contain OpenBot changes and separate patches show deltas. `win32/x64/static/manifest.json` declares the Moonlight Web standalone shell. These are packaged declarations, not runtime/streaming or license-approval evidence.

## Acceptance decision and next evidence needed

REA-01 is **not complete**: principal main and preload bundles and transcription host are resource-blocked; renderer entry and large download chunk were not analyzed. Successful slices substantially improve discovery coverage but cannot certify full v0.73.0 behavior, integration, authorization, failure recovery or runtime parity.

Before REA-01 can leave blocked/review:

1. Preserve the existing bundles and choose a changed decomposition/recovery approach for the three timed-out sources; do not repeat identical calls or copy restricted code into product.
2. Record renderer-entry disposition and analyze only additional modules required by the approved capability checklist.
3. Independently review this receipt against retained summaries and limitations.
4. Only after REA-01 acceptance, REA-02 should trace each capability entry → handler → state/result and compare with exact current GangNiagaBot source/tests. This receipt alone does not satisfy that cross-map.

Independent review `ses_e05c3e9fdffeYh7OWM9qb7e5OP`: **APPROVE**. Bounded artifact/receipt checks confirmed aggregate arithmetic, identity consistency, retained paths, blocked disposition and lack of runtime overclaim. The reviewer had no shell execution permission, so CLI/native/per-slice figures were checked for internal consistency rather than independently re-derived; primary-session command outputs above remain the execution evidence. The unselected-count note was clarified as source-selection arithmetic.

## Latest REA attempt — 2026-11-21

- Extraction ID: `ev_afd164d8d8c8dee0c938aabf0d061a8e18383b4514aee200364e2046e2c9b580`
- `wakaru` remained unavailable
- Trimmed-tree analyses stopped in the semantic phase without a new bundle
- REA-01 remains BLOCKED: no new bundle produced, principal main/preload and transcription host timeouts unretried with changed decomposition
- Do not invent outputs, timings, file counts, or artifact paths that are not evidenced
