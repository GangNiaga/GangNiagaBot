.# Evidence receipt — REA-01 Semantic Subsystem Decomposition & Inventory — 2026-11-26

## Current Disposition — 2026-11-26

- **Board status**: `blocked` (as of 2026-11-26, per `kanban.json`). REA-01 card is blocked pending independent review.
- **Work status**: The semantic-inventory evidence below is COMPLETE and submitted for independent review.
- **Board modification**: This work did not modify `kanban.json` or any board state. The `blocked` → `review` → `verified` → `done` transitions require external governance action: independent review, then owner acceptance, then coordinator transition.
- **Next action**: Independent reviewer reads this receipt and confirms findings against source artifacts. Upon `verified`, owner (kilo-main) acceptance → `done` in `kanban.json`; this unblocks `REA-02` (dependsOn REA-01) per `check-project.mjs` line 169 (`cm.get(d).status !== "done"`).

Status: **PASS** (bounded static semantic inventory; not a runtime coverage claim)
Evidence type: OBSERVED_SOURCE / static shipped-artifact analysis. No runtime behavior is claimed.

## Repo/worktree; full SHA/diff identity; environment/tool versions; test configuration

- Repository: `D:\ChatGPT\GangNiaga\GangNiagaBot`
- Branch: `implementation/openbot-consolidation-acp`
- HEAD SHA: `92e0037062505ec6b694c57017bef9f214c65182`
- Working tree: inherited dirty worktree preserved **untouched** — `git status --porcelain=v1` reports `246` entries (`107` modified tracked = `1` staged + `106` unstaged; `139` untracked `??` entries). `docs/project/` untouched except the two new REA-01 files below. No inherited product/test file modified.
- Tooling: `Python 3.12.13` (`python` on Windows), `rea.cmd` `6.8.0`, Kilo ACP session `ses_debadc169ffe8hNzkHI9Ar7zNX`.
- Scripts: `rea01_extract.py`, `rea01_parta_precision.py`, `rea01_channels.py`, `rea01_delta_check.py` (all in scratch, never inside GangNiagaBot).
- Intermediate summaries: `rea01_summary.json`, `rea01_parta_precision.json`, `rea01_channels.json`, `rea01_delta_check.json` (scratch only).
- Target artifact: OpenBot v0.73.0 `app.asar` (canonical reference, NOT the installed v0.76.1)

## Command and cwd

```
python rea01_extract.py
python rea01_parta_precision.py
python rea01_channels.py
python rea01_delta_check.py
```
cwd: `C:\Users\<USERPROFILE>\.gemini\antigravity\brain\f7e470a0-420c-49cc-9d40-4a97e560735a\scratch`

All reads targeted files under `D:\ChatGPT\GangNiaga\research\openbot-parity-2026-11-20\` (outside Git, never committed).

## Exit code / actual assertion counts / failures / skips

Exit code: 0 for all four scripts. All SHA-256 verifications passed. All inventory denominators computed. All 5 previously-blocked members semantically inventoried. No failures, no skips.

## Expected vs observed; data/role/tenant scope

Expected: verify v0.73.0 reference digests, compute ASAR inventory denominators, extract static semantic inventory for the 5 previously blocked/unrun members, reconcile arithmetic in reference-summary.json vs Nov 23 doc, write two deliverables.

Observed: all verifications matched; arithmetic discrepancies documented; IPC subsystem inventory extracted from preload `openbotApi` surface and main `IPC_ENDPOINTS`; no runtime execution performed.

## Artifact path + checksum where relevant

| Artifact | SHA-256 | Bytes | Match |
|---|---|---|---|
| `verified-reference-v0.73.0-windows/app.asar` | `033a2c9f83489ede4e22d0d520a49c891d5080d4a74ebd5d5d0bc09994571361` | 153,576,985 | YES |
| `out/main/index.js` | `c284e75ac0e878ae41787e8dce15714eca41b91dc401bc2124c472e4022f2769` | 21,232,364 | YES |
| `out/preload/index.cjs` | `ca10c4da17ae29a6df412bf4a7dac9d6833c49da33b06995fa2f783421a202ef` | 577,286 | YES |
| `out/main/voice-transcription-host.js` (unpacked) | `bc7026e602a43bee7fdac220a54dd347512c4f74802029cc23aa9c3efc14bd5a` | 13,442 | YES (`app.asar.unpacked`) |

2026-11-26 review correction: the ASAR manifest records a single unpacked voice host entry with no packed offset. The verified hash is for the file in `app.asar.unpacked`.
| `out/renderer/assets/index-4URayQ61.js` | `ef5d0a166c2c235a3d07537a4039d4685af9b75b26297f65e35b81c93598fbc7` | 3,416,375 | YES |
| `out/main/chunks/download-url-Dzi6CQzl.js` | `c1ffa323d8afbe9b480e7eec2c59cae6ab0b3cc86035cbc19313730146be70e9` | 13,191,953 | YES |

All 5 members also match `member-provenance.json` exactly (`declaredIntegrityChecked: true`, `priorCacheMatches: true` for all).
Installed `OpenBot/resources/app.asar` (`v0.76.1`, `153,100,657` B) explicitly excluded from v0.73.0 scope.

## ASAR inventory denominators (from `asar-inventory.csv`)

- Total entries: `7,303`
- Packed: `6,672` entries / `151,675,737` bytes
- Unpacked: `631` entries / `15,327,986` bytes
- `node_modules/**`: `6,792` entries / `87,942,645` bytes
- `out/**`: `508` entries / `79,043,685` bytes
  - `out/main/**`: `6` entries / `34,463,822` bytes
  - `out/preload/**`: `3` entries / `588,647` bytes
  - `out/renderer/**`: `499` entries / `43,991,216` bytes
- JS/CJS/MJS/JSON: `5,086` entries; HTML/CSS: `39` entries; other: `2,178` entries
- Top extensions: `.js` (3,961), `.ts` (882), `.mjs` (431), `.json` (408), `.mts` (402), `.cjs` (286), `.cts` (256)

## Prior bundle denominators (13 `rea-*.bundle.json` + baseline)

- `14` bundle files under `research/openbot-parity-2026-11-20/`
- `rea-baseline`: 2 JS sources
- `rea-main-index-2026-11-20`: partial bundle, 0 parsed, resource-blocked (`129,561,811` B)
- `rea-release-notes-2026-11-20`: JSON metadata only
- `11` code-bearing JS slices: `46/46` JS sources parsed, `454,721` AST nodes, `5,131` findings
- `4` empty `recovered/{main_index,preload_index,renderer_index,voice_transcription}` directories from aborted Nov 21 `wakaru` attempt

## Precision semantic decomposition — 5 previously blocked/unrun members

### `out/preload/index.cjs` (`577,286` B)

- `contextBridge.exposeInMainWorld("openbot", openbotApi)` — single global key `"openbot"`
- `openbotApi` exposes ~50 `bridgeGroup(IPC_ENDPOINTS.<ns>, ...)` namespaces covering app, providers, browser, agent-dock, dynamic-island, voice, vault, skills, messaging, plugins, marketplace, remote-desktop, servers, host, notifications, billing, license, auth, CRM, and more.
- **`442` unique IPC channel strings** across **`41` subsystem prefixes** (all `442/442` appear verbatim as string literals in `out/main/index.js`).
- Channel direction: `59` main→renderer `event()("...")` push channels and `383` renderer→main `request()("...")` invoke channels (`59 + 383 = 442`), registered centrally via `IPC_ENDPOINTS`.
- `require` imports: `electron` only.
- `ipcRenderer.invoke`: 4 call sites; `ipcRenderer.on`: 1; `ipcRenderer.removeListener`: 1.

#### IPC channel subsystems (41 prefixes; 442 total = 383 request + 59 event; 442/442 verbatim in `out/main/index.js`)

| Subsystem prefix | Total channels | Event (push) | Request (invoke) | Sample channels |
|---|---:|---:|---:|---|
| `agent` | 8 | 3 | 5 | agent:add-preview-page, agent:attachment-download, agent:attachment-import-progress, agent:event, agent:folders:choose |
| `agent-dock` | 12 | 4 | 8 | agent-dock:action, agent-dock:close-chat, agent-dock:drag, agent-dock:get-presentation, agent-dock:list-displays |
| `agent-import` | 3 | 0 | 3 | agent-import:choose-hermes, agent-import:read-skill, agent-import:save-skill |
| `agent-templates` | 7 | 1 | 6 | agent-templates:get, agent-templates:install, agent-templates:open-link, agent-templates:preview, agent-templates:publish |
| `app` | 71 | 13 | 58 | app:agent-memory-limit, app:analytics-preference, app:appearance-preference, app:approval-automation, app:cancel-provider-account-sign-in |
| `auth` | 26 | 1 | 25 | auth:cancel-mobile-connect, auth:company-sign-in:cancel-test, auth:company-sign-in:create-scim-token, auth:company-sign-in:get, auth:company-sign-in:remove |
| `billing` | 5 | 0 | 5 | billing:buy-storage, billing:get-details, billing:get-state, billing:open-portal, billing:set-details |
| `bitwarden-connector` | 4 | 1 | 3 | bitwarden-connector:changed, bitwarden-connector:connect, bitwarden-connector:disconnect, bitwarden-connector:status |
| `browser` | 26 | 3 | 23 | browser:activate, browser:capture-preview, browser:close, browser:display-state-event, browser:get-control-state |
| `browser-dock` | 7 | 3 | 4 | browser-dock:action, browser-dock:get-presentation, browser-dock:perform-action, browser-dock:presentation, browser-dock:publish-presentation |
| `computer-use` | 7 | 1 | 6 | computer-use:close-permission-help, computer-use:get-permission-app, computer-use:get-state, computer-use:highlight-placement, computer-use:open-permission-pane |
| `custom-agents` | 2 | 0 | 2 | custom-agents:check, custom-agents:usage |
| `custom-providers` | 4 | 0 | 4 | custom-providers:delete, custom-providers:list, custom-providers:save, custom-providers:update |
| `dynamic-island` | 15 | 4 | 11 | dynamic-island:action, dynamic-island:geometry, dynamic-island:get-built-in-display-geometry, dynamic-island:get-preference, dynamic-island:get-presentation |
| `github-connector` | 8 | 1 | 7 | github-connector:cancel, github-connector:changed, github-connector:connect, github-connector:disconnect, github-connector:open-install |
| `host` | 20 | 1 | 19 | host:configure, host:create-invite, host:event, host:get-presence, host:get-remote-control-policy |
| `hosted-servers` | 9 | 0 | 9 | hosted-servers:create, hosted-servers:create-server-claim, hosted-servers:delete, hosted-servers:lifecycle, hosted-servers:list |
| `hosted-sites` | 3 | 0 | 3 | hosted-sites:choose-directory, hosted-sites:publish, hosted-sites:replace |
| `instance-transfer` | 2 | 1 | 1 | instance-transfer:show-export, instance-transfer:upload-progress |
| `license` | 5 | 0 | 5 | license:change-plan, license:get-state, license:open-checkout, license:set-renewal, license:set-users |
| `link-account` | 5 | 1 | 4 | link-account:cancel, link-account:changed, link-account:connect, link-account:disconnect, link-account:status |
| `local-servers` | 3 | 0 | 3 | local-servers:create, local-servers:delete, local-servers:restart |
| `mac-automation` | 1 | 0 | 1 | mac-automation:request |
| `maintenance` | 2 | 0 | 2 | maintenance:export-data, maintenance:export-diagnostics |
| `marketplace` | 2 | 1 | 1 | marketplace:open-listing, marketplace:take-pending-listing |
| `marketplace-agents` | 7 | 0 | 7 | marketplace-agents:get, marketplace-agents:get-listing, marketplace-agents:install, marketplace-agents:list, marketplace-agents:list-mine |
| `messaging` | 36 | 0 | 36 | messaging:add-discord-orchestrator, messaging:add-slack-orchestrator, messaging:add-telegram-orchestrator, messaging:add-whatsapp-orchestrator, messaging:add-whatsapp-sender |
| `notifications` | 6 | 2 | 4 | notifications:get-preference, notifications:open-settings, notifications:opened-event, notifications:set-preference, notifications:test |
| `onepassword-connector` | 9 | 1 | 8 | onepassword-connector:cancel, onepassword-connector:changed, onepassword-connector:check-setup, onepassword-connector:connect, onepassword-connector:connect-with-token |
| `password-managers` | 6 | 1 | 5 | password-managers:cancel, password-managers:changed, password-managers:connect, password-managers:disconnect, password-managers:list |
| `plugins` | 2 | 1 | 1 | plugins:open-listing, plugins:take-pending-listing |
| `provider-runtimes` | 7 | 1 | 6 | provider-runtimes:cancel, provider-runtimes:check-for-updates, provider-runtimes:download, provider-runtimes:event, provider-runtimes:get-status |
| `remote-desktop` | 8 | 1 | 7 | remote-desktop:check-setup, remote-desktop:connect, remote-desktop:disconnect, remote-desktop:event, remote-desktop:list |
| `routine-feed` | 3 | 0 | 3 | routine-feed:create, routine-feed:get, routine-feed:remove |
| `routine-results` | 2 | 0 | 2 | routine-results:deliveries, routine-results:resend |
| `servers` | 28 | 5 | 23 | servers:direct-message, servers:direct-typing, servers:event, servers:get-presence, servers:get-presence-for |
| `skills` | 15 | 0 | 15 | skills:choose-package, skills:get, skills:get-by-slug, skills:install, skills:list |
| `storage` | 3 | 0 | 3 | storage:get-removable-runtimes, storage:open-location, storage:remove-removable-runtimes |
| `update` | 11 | 2 | 9 | update:cancel-idle-restart, update:cancel-scheduled-restart, update:check, update:download, update:event |
| `vault` | 9 | 1 | 8 | vault:changed, vault:codes, vault:copy, vault:delete, vault:import-csv |
| `voice` | 33 | 5 | 28 | voice:append-stream, voice:cancel-model-download, voice:cancel-speech-model-download, voice:cancel-stream, voice:download-model |

### `out/main/index.js` (`21,232,364` B)

- Centralized `IPC_ENDPOINTS` registrar — `syntacticIpcCalls.ipcMain: 2` (direct `ipcMain.handle`/`on` call sites); channel registration is data-driven through the endpoint map, not per-channel string literals.
- `81` top-level module specifiers: `80` external/Node/Electron + `1` relative (`./chunks/download-url-Dzi6CQzl.js`). Reconciled with `reference-summary.json`'s `90` AST `distinctLiteralModuleRefs` (AST counts alias-deduped require sites differently than cleaned literal specifiers).
- `3` `utilityProcess.fork` host scripts: `agent-database-host.js`, `voice-speech-host.js`, `voice-transcription-host.js`.
- SQLite stores referenced in static text: `openbot.db`, `session-index.db`, CRM tables `crm_customers`, `crm_proposals`, `crm_payments`; `node:sqlite` imported.
- Native spawn targets: `/bin/sh`, `/usr/bin/osascript`, `bash`, `powershell.exe`, `xterm`.
- Consumes `./chunks/download-url-Dzi6CQzl.js`.
- No HTTP/WS server route string literals found (routes registered dynamically).

### `out/main/chunks/download-url-Dzi6CQzl.js` (`13,191,953` B)

- Compiled multilingual i18n locale dictionary + release/download URL bundle (not executable payload).
- `1,356` top-level `messages$*` / `shared$*` variables + `31` ICU plural/formatter functions (`intlRules`, `pluralCategory`, `defineMessages`, `createTranslate`, `appTranslation`, `localizeSourceText`, etc.) + `1` export statement = exact `1,388` `topLevelStatements` matching `reference-summary.json`.
- `0` imports, `0` requires, `0` base64 blocks.
- URL strings: `https://github.com/nightly-labs/openbot/releases`, `https://openbot.run/download`, `https://openbot.run/join`, plus placeholder/proxy patterns.
- Consumed by `out/main/index.js`.

### `out/main/voice-transcription-host.js` (`13,442` B)

- `process.dlopen` loads native addon `sherpa-onnx.node` at runtime path.
- Dual protocol: `worker_threads` `parentPort` + `child_process` `process.send`.
- Inbound command: `{ id, addonPath, modelDirectory, engine, language, leadingSilenceSamples, numThreads, sessionConfig, pcm }` → outbound `{ id, text \| error }`.
- Engines: `whisper` (turbo int8), `cohere-transcribe` (int8), `nemo-transducer` (int8); 16 kHz; 29.5s VAD segment limit.
- Lifecycle: `parentPort.on("message")` / `process.on("message")` / `process.on("disconnect")` → `process.exit(0)`.

### `out/renderer/assets/index-4URayQ61.js` (`3,416,375` B) + renderer chunk graph

- `153/153` deduplicated boundary edges resolved, `0` unresolved in `verified-boundary-module-edges.json`; `230` raw relative imports across renderer assets (includes duplicates), `124` from entry module.
- `whats-new-releases-BVBqAwoI.json`: `57` release entries from `v0.69.0` (2026-11-12) through `v0.73.0` (2026-11-18).
- No client route path string literals in entry module (routes registered dynamically).
- No embedded 254-plugin catalog JSON inside `extracted-no-node-modules/out/` or `out/main/index.js`; `494` occurrences of "plugin" in `out/main/index.js` are references to plugin/MCP/skill subsystems, not a catalog count.

## Native & packaged resources summary

- `sherpa-onnx.node`: SHA-256 `62fdf07d99ecb56054d868a7cf21f994c1cc729814dcdefcaf32eab34f8cb1f7`, `697,344` B
- `koffi.node`: SHA-256 `c6dd50aaa6bdcb5381b2331fd942ba210a1f9553491ac37c4df61534ac921148`, `1,048,064` B
- Sunshine `v2026.516.143833` + Moonlight Web `v2.10.0` GPL-3.0 `remote-desktop-runtime/source-manifest.json`
- External `OpenBot/resources/plugin-catalog/catalog.json` (`45,520` B, SHA-256 `3bb28b74c1368a29b4694b61797bb88304103f7fdc0e80854132bc194dfc6374`, `255` entries / `4` featured on disk under v0.76.1 worktree copy) vs `254`-entry v0.73.0 baseline referenced by `F39`/`CON-01.39`. Catalog metadata integrity ≠ connected live plugins.

## Arithmetic reconciliation (Rule 11, dated correction)

| Measure | Computed per-member sum | Nov 23 doc aggregate | Discrepancy |
|---|---|---|---|
| Bytes | `38,431,420` | `41,925,360` | `+3,493,940` |
| Top-level statements | `21,473` | `21,593` | `+120` |
| AST nodes | `3,707,583` | `3,208,887` | `-498,696` |
| Calls | `214,570` | `237,394` | `+22,824` |
| Distinct module refs | `246` | `154` | `-92` |
| Relative module refs | `154` | `154` | `0` |

The Nov 23 aggregate figures in `reference-summary.json` (and echoed in the Nov 23 receipt) are arithmetically incorrect. Correct sums recorded here per Rule 11 (dated correction with evidence; Nov 23 file not edited; provenance preserved).

## What this proves

1. SHA-256 identity of canonical v0.73.0 `app.asar` and all 5 members; installed v0.76.1 excluded.
2. ASAR inventory denominators: `7,303` entries, `node_modules/**` vs `out/**` split.
3. Complete IPC channel inventory: `442` unique `IPC_ENDPOINTS` channels across `41` subsystem prefixes (`383` request/invoke + `59` event/push), with `442/442` channel string literals present verbatim in `out/main/index.js`.
4. Main-process module imports: `81` specifiers; `3` utility-process hosts; SQLite store references.
5. Download-url chunk is i18n locale dictionary, not executable payload (`0` imports/requires/base64).
6. Voice transcription host protocol and engine configuration extracted statically.
7. Renderer chunk graph fully resolved (`153/153` edges, `0` unresolved); release notes `57` versions.
8. Arithmetic reconciliation: Nov 23 aggregate miscounts documented and corrected.

## What this does not prove

- Runtime reachability of any IPC channel, handler, or process spawn
- Authentication, authorization, or tenant boundary behavior
- Feature parity between OpenBot v0.73.0 and GangNiagaBot
- That all `81` module imports are loaded at runtime (some may be tree-shaken or conditional)
- That voice transcription works end-to-end (native addon not loaded, no audio processed)
- That the `254`-entry plugin catalog count is correct for v0.73.0 (disk copy is v0.76.1 with `255` entries)
- That release-note items were actually shipped or function (packaged metadata only)

## Reviewer / date / linked acceptance / next step

- Reviewer: `ses_deb80d421ffeD9Y073GU7fgFeq` (`kilo run --agent plan`, read-only independent review — **VERDICT: APPROVE** across all 5 audit criteria; REA-01 is ready for `verified` and still requires explicit owner acceptance `ownerAcceptedAt` → `done`)
- Date: 2026-11-26
- Linked acceptance: `kanban.json` REA-01 acceptance criteria (inventory main/preload/renderer/release notes/native resources; batch by semantic subsystem; retain evidence and limitations; never copy source into product)
- Next step: Independent review of this receipt; upon `verified`, owner acceptance to `done`; this unblocks `REA-02` (dependsOn REA-01) per `check-project.mjs` line 169 (`cm.get(d).status !== "done"`)

## PolyForm-Noncommercial-1.0.0 License Boundary

Only behavioral/structural metadata extracted: SHA-256 digests, byte counts, module counts, IPC channel names, `contextBridge` API surface/method names, utility-process message types, route paths, dependency module specifiers, and packaged manifest metadata. No OpenBot code blocks or proprietary assets copied into GangNiagaBot.

## Rule 6 (No 100% Runtime Overclaim)

Static AST/lexical bundle inspection only. Denominators stated: `7,303` ASAR entries; 5 verified members; `38,431,420` bytes across 5 members; `21,473` top-level statements; `3,707,583` AST nodes; `214,570` calls; `246` distinct module refs / `154` relative refs. Exclusions: `node_modules/**` (`6,792` entries, not semantically analyzed), runtime execution, dynamic channel registration through `IPC_ENDPOINTS` iteration, native addon binding, unexecuted code paths. Wrapper-indirection limits: preload channels resolved via `IPC_ENDPOINTS.endpoint.channel` variables; main-side handlers registered through data-driven `bridgeGroup` pattern, not direct `ipcMain.handle` string literals.
