# Feature parity — candidate registry

**Scope:** ADR 0006 retires F94–F99 dedicated Studio; preserve shared capabilities. Current concept and CONCEPT-ACCEPTANCE-CROSSWALK.md describe approved deltas. Candidate board records new gates as backlog, not verified.

**New requirements crosswalk:** [Owner execution alignment](OWNER-EXECUTION-ALIGNMENT.md) maps candidate workflows to existing cards. Reuse and verify overlap before creating additional cards. Canonical registry status stays in live JSON.

**Scope crosswalk:** Prefix displayed feature IDs with PARITY: when communicating across plans. Original LEGACY:F01 is Access Context, not Agent Management. Retain original 24 workstreams, G/X/C-UI scope and detailed acceptance via legacy-requirements.json and ALIGNMENT.md; the 60 original OpenBot domains alone are not the full project scope. F61–F109 extend Manus capabilities with the same registry and Kanban; do not confuse them with LEGACY IDs. Read MANUS-EXPANSION.md.
Read feature-registry.json for canonical full requirements/status, evidence references and source anchors. Status starts unverified: classification is tentative, not a claim of absence or functionality. REA-02 proves atomic sub-features and narrows anchors to exact file/line/handler/receipt. Renderer names and report references are discovery leads, not runtime evidence. Feature IDs never reused or deleted. Append child IDs (F01.01 etc.) with parentId; parent cannot be verified until all its required children are verified. All existing GangNiagaBot capabilities are a separate regression inventory to capture in REA-02. For F39 export plugin slug/version/checksum/authorization/transport/license/readiness/test status per entry; catalog integrity 254/254 is not 254 connected plugins.

| ID | Domain | Candidate strategy | Minimum acceptance |
|---|---|---|---|
| F01 | Agent management | expand | Create/update/archive and reopen Bot; verify actor ownership and existing defaults |
| F02 | Agent marketplace | expand | Discover, preview, install scoped agent; validate version and denied install |
| F03 | Agent templates | expand | Install template twice without duplicate records; preserve configured rights |
| F04 | Custom runtime | alternative | Register authorized runtime; select and exercise valid and unavailable paths |
| F05 | ACP runtime | alternative | Select ACP or built-in/AG-UI; execute, cancel and persist result; verify process isolation |
| F06 | Hermes import | gap-candidate | Validate portable archive; preview persona, skills, memories, routines; reject secrets and invalid paths; import once |
| F07 | Grok import | gap-candidate | Preview agents and channels; map owners and routines; reject invalid archives; verify import |
| F08 | Multi-agent group chat | expand | Handoff to permitted members; lead, persisted messages, cancellation and audit |
| F09 | Provider accounts | expand | Select scoped provider account; revoke and deny cross-account access |
| F10 | Backup models | alternative | Ordered allowlisted fallback; no unauthorized paid fallback; no unsafe replay; prove cost cap |
| F11 | Model usage analytics | expand | Measure actual usage/cost/latency with provider scope; unknown remains unknown |
| F12 | Browser automation | alternative | Select supported engine; perform authorized fixture navigation and interaction; prove egress and cancellation |
| F13 | Browser dock | expand | Dock and reopen same session; verify navigation and keyboard |
| F14 | Browser picture-in-picture | alternative | Open/close PiP, preserve session, deny unauthorized view |
| F15 | Browser live view | expand | Stream authorized session and handle disconnect/takeover |
| F16 | Browser profiles | expand | Separate profiles; persisted chosen identity; no cookie/token leak |
| F17 | Native computer use | alternative | Select native vs sandbox; consent, scoped action fixture, cancel and audit |
| F18 | Remote desktop | alternative | Authorize remote session and stream, disconnect/reconnect; deny foreign desktop |
| F19 | Sunshine/Moonlight | alternative | License review; optional independently configured backend, no public default ports; test stream and takeover |
| F20 | Local scripts API | alternative | Explicit enrollment; loopback or secured transport; scoped token, retry key, status and revoke |
| F21 | Automation CLI | gap-candidate | List authorized agents, run/status/wait, approval exit and idempotent retry against fixtures |
| F22 | Workflow canvas | expand | Create DAG, validate edges, execute actual graph, persist results |
| F23 | Workflow versioning | expand | Save, restore and pin version per run; old run unaffected |
| F24 | Workflow step recovery | expand | Retry safe failed step, cancel, pause/approve; unknown effects require reconciliation |
| F25 | Webhook triggers | expand | Authenticate webhook, dedupe replay, route to correct owner, revoke |
| F26 | Scheduled routines | expand | Timezone, enable/disable, persisted run leases; two replicas do not duplicate |
| F27 | Routine analytics | expand | Display actual scoped outcome, schedule and next run; unavailable and missed states |
| F28 | Shared agent database | gap-candidate | Scoped list/query/write; parameterization/ownership/bounds, concurrency, no app DB access |
| F29 | Global search | expand | Paginate scoped messages/files, open originals, deny inaccessible results before pagination |
| F30 | File library | expand | Create/move/undo, favorites/recent; cycle/path and ownership regression |
| F31 | File preview | expand | Render safe supported types and errors; block unsafe content and unauthorized file |
| F32 | Agent workspace files | expand | Attach/reopen files with per-agent grants; no duplication or foreign user access |
| F33 | Customer CRM | expand | CRUD tags/status and merge review; tenant isolation; no duplicate customer |
| F34 | Payments/customer sync | expand | Sync test provider, dedupe/reorder, reconcile canonical ledger and scoped customer |
| F35 | Password vault | expand | Save/use/revoke credential without exposing value in output or audit; ownership |
| F36 | TOTP and CSV | expand | Validate CSV conflict policy, scoped OTP, no secret logs; reject invalid input |
| F37 | Password manager integration | alternative | Connect approved vault, scoped retrieval/lock/revoke without key exfiltration |
| F38 | Plugin marketplace | expand | Preview manifest/version/grants; install/disable/revoke; no fake connection |
| F39 | 254 plugin entries | expand | Every indexed slug classified/license reviewed, manifest hash/transport checked; per-entry readiness and acceptance, no count inflation |
| F40 | MCP management | expand | Register version/transport, discover schemas, scoped OAuth, revoke and deny acting tools |
| F41 | Skill creator | expand | Create safe bundle from one workflow; validate before registration, no implicit action |
| F42 | Skill revision/installation | expand | Optimistic revision, immutable old version, explicit install, conflict and secret checks |
| F43 | Static site hosting | gap-candidate | Preview, explicit publish/replace/delete in disposable provider, file limits and expiry; independent hosting |
| F44 | Local speech recognition | alternative | Explicit local/cloud choice; verify installed model weights and EN/BM sample; cancel and redact |
| F45 | Local text-to-speech | alternative | Select ready voice engine; playback/stop; local data boundary; missing model state |
| F46 | WhatsApp messaging | expand | Authorized pairing/test incoming delivery/outgoing approval; dedupe and revoke |
| F47 | Telegram messaging | expand | Scoped channel adapter; test signed update, attachment, delivery, revoke |
| F48 | Discord messaging | expand | Scoped channel adapter; test interaction/delivery, duplicate and revoke |
| F49 | Multi-server management | alternative | Register distinct authorities, select server, negotiate capability, deny cross-server leakage |
| F50 | Local/remote server selection | alternative | Explicit server choice, scoped auth and reconnect; no identity conflation |
| F51 | Hosted server management | conditional | Inspect provisioning contract; independent licensed provider/mock; explicit approval for billing and actual deployment |
| F52 | Context recovery | expand | Resume lost session or rebuild context safely; no duplicate writes; visible recovery mode |
| F53 | Message queue editing | expand | Edit queued-only message, handle claim race and cancel; preserve executed history |
| F54 | Dynamic island/agent dock | alternative | Optional desktop dock shows real status/approval; keyboard and off switch |
| F55 | Appearance/chat customization | expand | Persist per-user preferences while preserving themes/brand and contrast |
| F56 | Multilingual interface | expand | EN/BM complete key coverage, locale/time handling and no untranslated fake support |
| F57 | Onboarding | expand | Setup actual account/Bot/engine and readiness; recover/reopen; no hardcoded green |
| F58 | Generated UI blocks | expand | Render safe validated UI, publish lifecycle, permissions and untrusted payload containment |
| F59 | Media generation | expand | Typed media step with scoped provider/cost; output artifact persists; explicit failed state |
| F60 | Update/release management | expand | Build/sign/verify update channel and recovery; no forced update or unverified binary |

This is initial scope, not final completeness. Evidence must match the 0.73.0 package digest and current target revision. Conditional service availability is explicit. No automated parity score may count unverified or excluded items as passed.

## Manus capability families — owner-approved expansion

| ID | Capability | Owning ticket | Candidate strategy |
|---|---|---|---|
| F61 | Device enrollment and revocation | MOP-01.1 | expand |
| F62 | Local operator lifecycle and permission modes | MOP-01.2 | alternative |
| F63 | Authenticated local IPC and utility service | MOP-01.3 | expand |
| F64 | Local workspace roots and terminal sessions | MOP-01.4 | expand |
| F65 | Operator health and maintenance | MOP-01.5 | expand |
| F66 | Sandboxed Code-as-Action | MOP-01.6 | alternative |
| F67 | Utility document and image rendering | MOP-01.7 | expand |
| F68 | Utility cloud/local media processing | MOP-01.8 | expand |
| F69 | Utility communication and session configuration | MOP-01.9 | expand |
| F70 | Accessibility automation and delta snapshots | MBR-01.1 | expand |
| F71 | Playwright semantic locator adapter | MBR-01.2 | expand |
| F72 | WebMCP discovery and tool dispatch | MBR-01.3 | alternative |
| F73 | Restricted CDP diagnostics and safe reconnect | MBR-01.4 | expand |
| F74 | Browser protected input and passkeys | MBR-01.5 | expand |
| F75 | Browser profile migration | MBR-01.6 | conditional |
| F76 | In-app browser tabs, preview and downloads | MBR-01.7 | expand |
| F77 | Deterministic code-defined workflow frontend | MWF-01.1 | alternative |
| F78 | Parallel tasks and structured Map/Reduce | MWF-01.2 | expand |
| F79 | Budget, approval and resumable workflow pause | MWF-01.3 | expand |
| F80 | Event rules and webhook triggers | MWF-01.4 | expand |
| F81 | Scheduled script triggers and dry-run | MWF-01.5 | alternative |
| F82 | Connector Data API read-only registry | MWF-01.6 | expand |
| F83 | Versioned capability package SDK | MAD-01.1 | expand |
| F84 | Add-on runtime isolation and lifecycle | MAD-01.2 | expand |
| F85 | Sandboxed add-on widgets and artifact grants | MAD-01.3 | expand |
| F86 | Task and project management tools | MAD-01.4 | expand |
| F87 | Cross-device artifact handoff | MAD-01.5 | expand |
| F88 | Local developer project lifecycle | MDV-01.1 | expand |
| F89 | Isolated project checkpoints and Git tooling | MDV-01.2 | alternative |
| F90 | Local preview and code diagnostics | MDV-01.3 | expand |
| F91 | Game asset discovery and development engines | MDV-01.4 | gap-candidate |
| F92 | Game tweak panel and preview diagnostics | MDV-01.5 | gap-candidate |
| F93 | Mobile project and Shopify development | MDV-01.6 | conditional |
| F94 | Video projects and media library | MCR-01.1 | gap-candidate |
| F95 | Multi-track video timeline editor | MCR-01.2 | gap-candidate |
| F96 | Transcripts, subtitles and scene analysis | MCR-01.3 | expand |
| F97 | Local video export and motion graphics | MCR-01.4 | alternative |
| F98 | Creative templates and generative media routing | MCR-01.5 | expand |
| F99 | Presentations and slide artifacts | MCR-01.6 | gap-candidate |
| F100 | Native recorder and demonstration-to-skill | MOB-01.1 | expand |
| F101 | Global voice dictation | MOB-01.2 | expand |
| F102 | Optional remote screen streaming | MOB-01.3 | alternative |
| F103 | Mobile remote control and takeover | MOB-01.4 | expand |
| F104 | Native task notifications and task panel | MOB-01.5 | expand |
| F105 | Multi-window presenter and activity UX | MOB-01.6 | expand |
| F106 | Shopping and product comparison connector | MBS-01.1 | conditional |
| F107 | Travel search connector | MBS-01.2 | conditional |
| F108 | Service booking connector | MBS-01.3 | conditional |
| F109 | Unsupported platform add-on assessment | MBS-01.4 | conditional |

Exact acceptance and source anchors in feature-registry.json; new cards draft pending MEX-01 scope confirmation. No claims of implementation.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

Existing parity/legacy and Manus acceptance remain binding. The expansion traceability register is candidate overlap, not additional verified features or a replacement for original acceptance.

Related: [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md).
