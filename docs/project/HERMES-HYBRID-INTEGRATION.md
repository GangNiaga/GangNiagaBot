# GANGNIAGA — Hermes hybrid integration and reuse contract

29 November 2026 MYT. Owner-approved implementation direction; rollout design remains pending technical acceptance under [ADR 0005](adr/0005-hermes-hybrid-capability-engine.md). Not a second backlog or an override of [architecture](ARCHITECTURE.md). [Board](kanban.json), [registry](feature-registry.json), [change control](CHANGE-CONTROL.md) and [release gates](RELEASE-CHECKLIST.md) remain authoritative.

## 1. Product and reuse-first rule
One business-facing CEO, direct and agentic execution paths. Keep existing GANGNIAGA business surfaces, identity, authority, customer roles and PostgreSQL. General Assistant is current chat-first recipient; Hermes remains a private Bot until accepted. Do not recreate Hermes Desktop, agent loop, memory, messaging gateway or scheduler. REA means pinned source -> license/security review -> compare existing implementation -> reuse supported API/library -> adapt only missing delta -> verify. OpenBot and Manus feature commitments stay binding; compiled binaries are behavior references, not permission to copy proprietary code.

## 2. Local REA source anchors
Installed Hermes checkout: %LOCALAPPDATA%/hermes/hermes-agent, observed revision 557254faa2, root MIT license. Preserve applicable copyright notices and review separate dependencies/terms. Source presence does not prove live execution or deployed revision.

| Relative source | Reuse |
| --- | --- |
| website/docs/user-guide/desktop.md | Desktop/Webapp launch, sign-in and workspace |
| website/docs/developer-guide/desktop-plugin-sdk.md | Extension contribution API; inspect SDK before coding |
| website/docs/user-guide/multi-connection-desktop.md | Registered gateways, profile isolation |
| apps/desktop/, gateway/webapp_listener.py | Existing browser workspace and native boundary |
| gateway/platforms/api_server*.py, gateway/session_*.py | Inspect supported runtime protocol, identity and idempotency |
| plugins/platforms/telegram/adapter.py | Polling, webhook, reconnect, deadline, watchdog, media |
| plugins/platforms/whatsapp/adapter.py | Optional QR bridge, owned process and session |
| plugins/platforms/whatsapp_cloud/adapter.py | Official Cloud API, signature and phone identity |
| gateway/pairing.py, authz_mixin.py, owner_identity.py | Scoped pairing, authorization |
| gateway/delivery_ledger.py, delivery.py | Retry, durable receipts and unknown-result recovery |
| tests/gateway/test_telegram_network_reconnect.py, test_telegram_polling_stall_watchdog.py, test_whatsapp_cloud.py | Relevant contract and recovery tests; not executed by REA |

## 3. Architecture and dispatch
| Layer | Responsibility |
| --- | --- |
| GANGNIAGA CEO/API | Actor/tenant, mandate, tasks, rooms, approval, grants, audit, budget |
| Direct lane | Existing native/AG-UI model path for eligible lightweight work; avoid unnecessary routing overhead |
| Agentic lane | Hermes via scoped adapter for complex multi-step work, after canary |
| Adapter | Map actor, organization, thread, runtime profile, execution ID, grant, mandate revision, deadline/cancel, progress and receipt |
| Hermes Desktop/Webapp | Trusted owner operator workspace, independently authenticated |
| Company Brain | Approved versioned projection; no automatic private Hermes memory export |

Reuse server/src/agents, server/src/routing, handoff and policy factories. Inspect actual interfaces, never invent RPCs. Explicit Bot and skill choice and existing thread pinning override inferred route. Do not change runtime underneath active turn. Mutation uses canonical approval and idempotency key, no silent fallback or unknown-side-effect replay. Never send host/admin secrets through agent adapter. No broad access from workspace launch. Keep existing runtime identity until review.

## 4. Performance gates
Owner reports slow Hermes; causes not yet measured. Capture model/provider, workload, prompt/context tokens, tool inventory and discovery duration, initialization, TTFT, total time, tool calls, success, errors and cost. Compare same tasks/model/config where possible; distinguish cold/warm. Proposed minimum 20 comparable samples per lane/workload subject to free quota; report p50/p95 and timeouts, not only successful responses. Redact inputs/credentials. Direct chat, read-only tool, real authorized SOP handoff and isolated mutation recovery. Optimize context selection, lazy tool discovery, warm runtime, bounded deadlines and parallel independent tasks only after profiling. No fabricated latency SLO or guaranteed cost/advantage.

## 5. Reuse Desktop and Webapp
Observed gateway 8642 listening; documented Webapp default 9120, dashboard 9119. Webapp was disabled. Native Desktop, CLI and messaging share Hermes state; Webapp is the browser Desktop workspace, not admin dashboard. Use official hermes desktop or hermes webapp launch; enabling Webapp requires safe idle check, profile/config review, controlled gateway restart and official one-use sign-in. Never log launch tickets, copy session token files, expose entire local evaluation backend, or remove auth/CSP to embed. Prefer separate-origin owner launcher and authenticated VPN/HTTPS. Native-only shortcuts, overlay, OS-window inspection, external terminal and updater stay native. Optional Desktop SDK plugin: separate GN repo module, pinned SDK, review privileged imports, independent GN API auth, rollback and update compatibility. Plugin is not sandboxed; no auto-install on personal profile.

## 6. Messaging and voice
Reuse existing delivery routes/store/router/work queue. Hermes Telegram token configuration present; don't copy credentials or compete for same token. Dedicated GN token or scoped Hermes forwarding adapter, not both. Pair authorized account to Bot/thread, expiry/revoke, group/DM policies, replay and account-conflict tests. Polling: single consumer, durable acceptance before offset advancement, bounded deadlines/backoff, conflict stop/alert, progress watchdog, preserve pending updates. WhatsApp Cloud: restricted public HTTPS ingress, signature, phone/business identity validation; QR/Baileys separate local session, unofficial risk. No public preview exposure. Previous 53 webhook fixture tests/178 assertions are not live acceptance. Live pairing, media, approvals, recovery and send/receive outstanding.
Voice: existing realtime opt-in engine; hybrid candidate Groq STT -> authorized direct/Hermes -> local TTS, streaming, interruption, cancel, microphone access and measured cost. Prior capability voice=false, transcription=true; recheck.

## 7. Android Device Use
Observed ADB 36.0.2, Android CLI 1.1.16919734, Scrcpy 5.0.1; one offline ADB device. Use authorized pairing, explicit device/actor/action scope, observe vs mutation grants, sensitive-action approval, fail closed on offline/unauthorized. No public ADB, unrestricted shell, blanket root, unlock bypass or covert surveillance. OS sandbox limits access. Reuse existing tools before adding dependencies; candidates:
- https://developer.android.com/tools/adb and https://developer.android.com/cli
- https://github.com/Genymobile/scrcpy
- https://github.com/mobile-next/mobile-mcp and https://github.com/mobile-next/mobilecli
- https://github.com/termux/termux-api and https://github.com/RikkaApps/Shizuku
Review exact versions, licenses and security. Test emulator and actual authorized device, screenshot/UI tree/navigation, deny, disconnect, reconnect, cancellation and audit. No actual device control verified.

## 8. Integration crosswalk, not new tasks
| Area | Existing overlap, verify exact scopes | Required evidence |
| --- | --- | --- |
| Runtime / REA | AGT-01.01, SEC-01, REA-02 | Protocol, actor scope, canary isolation |
| Performance/routing | MOD-01.10, CEO P0/P1 | Comparable benchmark, explicit selection, no paid escalation |
| Desktop reuse | AGT-01.08, UX-01 | Separate authenticated owner access, update and plugin review |
| Messaging | MSG-01, SEC-01 | One consumer, pairing, signature, replay/recovery |
| Android | CMP-01, MDV-01, SEC-01 | Device allowlist, read/write/deny/reconnect |
| CEO business | CEO P2-P6, AUT-01, MAD-01.4 | Room, task, mandate, revision approval, audit |
| Knowledge | DATA-01.29/30/32, ADV-01.4 | Scoped read/proposal, approved export/recovery |
| Release | MCR-01.4, MCR-01.5, MCR-01, REL-01 | Playable video, templates, security, signed build and release |

Continue existing release chain; independent eligible scopes concurrent with current claims. No status promotion from docs, no new board, no core fork or production change. Record actual commands and results, independent reviewer and rollback.
