# GANGNIAGA — Official Product & Operations Handbook

> **Panduan operasi dalaman bertarikh 29 November 2026.** Gunakan [Dokumentasi GangNiagaBot](handbook/README.md) untuk panduan pembaca dan [Status ciri](handbook/status.md) untuk beza produksi, calon, ujian dan perkara belum disahkan. Kandungan di bawah dikekalkan sebagai rujukan lama; konfigurasi, skop produk dan contoh operasinya bukan keadaan semasa atau arahan untuk dijalankan. Dedicated Creative Studio telah ditamatkan oleh [ADR 0006](project/adr/0006-remove-creative-studio.md); panduan lama tidak menghidupkannya semula.

> **Bring the GANG. We'll handle the NIAGA.**

**Dokumen:** GN-DOC-001 · **Revision:** 1.1 · **Disediakan:** 29 November 2026 (MYT)
**Skop:** GangNiagaBot dan kontrak dengan ekosistem GANGNIAGA
**Audience:** Owner, pengguna, administrator, developer, coding agent dan reviewer
**Status:** Panduan rasmi projek; bukan pengesahan production release atau ADR baharu.
**Repository baseline diperiksa:** d1b8237; worktree mengandungi perubahan tempatan yang belum diterbitkan.
**Product package version dalam checkout:** 1.0.1; bukan nombor release yang telah diterima.

---

## Contents

1. [Product overview](#1-product-overview)
2. [Quick start](#2-quick-start)
3. [User guide](#3-user-guide)
4. [Bots and workforce](#4-bots-and-workforce)
5. [Automation and workflows](#5-automation-and-workflows)
6. [Voice and multimodal interaction](#6-voice-and-multimodal-interaction)
7. [Connections skills and tools](#7-connections-skills-and-tools)
8. [Company Brain and Obsidian](#8-company-brain-and-obsidian)
9. [Business and Creative Studio](#9-business-and-creative-studio)
10. [System architecture](#10-system-architecture)
11. [Configuration and model routing](#11-configuration-and-model-routing)
12. [Database and recovery](#12-database-and-recovery)
13. [Security and governance](#13-security-and-governance)
14. [Development and agent execution](#14-development-and-agent-execution)
15. [Deployment and release](#15-deployment-and-release)
16. [Troubleshooting](#16-troubleshooting)
17. [Capability status and remaining work](#17-capability-status-and-remaining-work)
18. [Documentation authority and references](#18-documentation-authority-and-references)

## 1. Product overview

GANGNIAGA ialah governed AI Business Operating System untuk founder, SME dan organisasi. Tujuannya ialah membolehkan manusia menyerahkan kerja perniagaan kepada AI coworkers yang mempunyai peranan, alat dan batas kuasa yang jelas, tanpa menyerahkan kawalan syarikat kepada model AI.

Tiga prinsip produk:

- **Conversation first:** mulakan kerja dalam satu chat dengan Bot; jangan memaksa pengguna memahami engine, node atau API sebelum boleh meminta hasil.
- **Execution with control:** Bot membuat kerja melalui tools yang diberi, di bawah identiti pemilik yang sah, mandat, approval dan audit. Cadangan tidak sama dengan tindakan yang telah dijalankan.
- **One operational authority:** PostgreSQL dan backend GANGNIAGA memiliki keputusan operasi; sistem pengetahuan, dashboard, connectors dan agents ialah lapisan yang menggunakan authority itu, bukan lejar atau sistem permission kedua.

### Ekosistem

| Produk / komponen | Fungsi |
| --- | --- |
| GangNiagaBot | Platform utama untuk chat, workforce, automation, data dan governance |
| GangNiaga-OpenMuse | Personal workspace untuk conversation, tasks dan artifacts; integrasi melalui adapter yang diautentikasi |
| PILOTKIT | Billing verification dan Stripe adapter; ledger operasi kekal di GangNiagaBot |
| NIAGA-HUB | Host pembangunan, local preview, agent computer dan local Company Brain |
| OpenBot | Reference untuk behavior dan feature parity; bukan produk yang digantikan atau binary yang diubah |
| Manus Studio | Reference bagi skop expansion Creative Studio yang telah diluluskan |

Baseline kontrak ialah OpenBot 0.73.0 dan Manus Studio 2.1.5.0. Pemeriksaan pemasangan OpenBot pada 29 November melaporkan 0.76.1. Perbezaan versi ialah input discovery; tidak secara automatik mengubah kontrak parity. GANGNIAGA tidak menyalin source proprietari atau assets yang tiada lesen. Rujuk [constitution](project/PROJECT-CONSTITUTION.md), [feature parity](project/FEATURE-PARITY.md) dan [Manus expansion](project/MANUS-EXPANSION.md).

### Identiti dan pengalaman

Brand: GANGNIAGA; primary orange #FF7A00, matte black #0A0A0A, off-white #F5F5F5. Kekalkan tagline, EN/BM, light/dark, empat skins sedia ada (OpenBot, OpenDuet, OpenDots, OpenMuse), navigasi ringkas dan satu composer utama. Mobile-first: ruang kerja 360/390px perlu usable; 768/1440px memanfaatkan ruang tambahan. 44px ialah sasaran touch ergonomics yang sesuai, bukan dakwaan pematuhan accessibility seluruh aplikasi. Uji keyboard, focus, labels, contrast, screen reader dan reduced motion. Lihat [product](../app/PRODUCT.md) dan [design system](project/DESIGN-SYSTEM.md).

## 2. Quick start

### 2.1 Pilih environment dahulu

| Environment | Kegunaan | Database |
| --- | --- | --- |
| Owner Local Preview | Workspace pemilik, data yang perlu dipelihara | Local PostgreSQL gn_local_preview |
| Development | Eksperimen agent/developer; profil berasingan yang dicadangkan | gn_dev_preview, selepas disediakan |
| Testing | Unit/integration/E2E fixture | Disposable PostgreSQL melalui TEST_DATABASE_URL |
| Production | Pengguna sah selepas release approval | Supabase GangNiagaBot sebagai calon authority; belum cutover |

Jangan jalankan seed, migrations, integration tests atau backend development menggunakan production DATABASE_URL. Jangan anggap fail .env sama dengan konfigurasi proses yang sedang berjalan.

### 2.2 Existing NIAGA-HUB preview (Windows)

Dalam workspace induk (bukan direktori repo GangNiagaBot):

~~~powershell
# Dry run: semak konfigurasi tanpa memulakan atau seed servis
.\start-local-stack.ps1 -UseLocalPreviewDb -SkipSeed -Check

# Selepas mengesahkan identiti DB dan memastikan port tidak sedang digunakan
.\start-local-stack.ps1 -UseLocalPreviewDb -SkipSeed
~~~

Switch SkipSeed telah ditambah pada launcher workspace dalam sesi 29 November; jika checkout lain tidak menyokongnya, jangan buang switch lalu jalankan seed. Sahkan versi launcher dahulu. Ini ialah arahan untuk existing preview yang sudah dipasang, bukan installer mesin baharu.

| Service | Local address |
| --- | --- |
| Web app | http://127.0.0.1:3010 |
| Backend | http://127.0.0.1:3001 |
| Agent Computer | http://127.0.0.1:4100 |
| PostgreSQL | 127.0.0.1:55439 / gn_local_preview |

Semak /api/health, /api/capabilities dan roster melalui sesi yang sah. Bandingkan database, organization, Bot IDs, grants dan rooms sebelum/selepas restart. HTTP response atau listening port sahaja tidak membuktikan fungsi Bot. Jangan expose single-user preview kepada internet.

### 2.3 New developer installation

Prasyarat: Git, Bun mengikut package.json, Node untuk tools yang memerlukannya, PostgreSQL dengan extensions yang diperlukan, container runtime dan credential yang dibenarkan. Rujuk [development](development.md), [configuration](configuration.md) dan [deployment](deployment.md) untuk platform-specific setup.

~~~sh
git clone https://github.com/GangNiaga/GangNiagaBot.git
cd GangNiagaBot
bun install --frozen-lockfile
~~~

Sediakan .env secara local daripada .env.example; jangan commit secrets. Sahkan tenant package, identity, DB target, model provider dan ports. Jalankan migration hanya setelah profil terasing dan backup sesuai dikenal pasti. Canonical Docker/Compose startup ialah scripts/start.sh; semak script dahulu kerana ia boleh memulakan database dan migrations. Jangan menjalankannya secara membuta tuli pada existing production.

## 3. User guide

### Home and chat

Homepage GANGNIAGA sekarang menggunakan General Assistant sebagai default CEO entry point. Sasaran owner ialah satu role CEO dengan direct lane dan gated Hermes agentic lane; runtime baharu belum lulus acceptance. [Hermes hybrid integration](project/HERMES-HYBRID-INTEGRATION.md). Pengguna boleh memilih Bot secara eksplisit; pilihan itu tidak boleh diambil alih tanpa sebab. Gunakan chat untuk menyatakan hasil, skop, tempoh, batas perbelanjaan dan format output. Bot boleh meminta maklumat yang benar-benar diperlukan, tetapi tidak patut memindahkan setiap keputusan biasa kembali kepada owner.

Contoh brief (planning only):

> Rancang strategi untuk menghasilkan RM5,000 sebulan daripada iklan YouTube. Modal tunai tambahan RM0. Pilih niche yang sesuai, semak bukti permintaan, bandingkan alternatif, buat forecast 12 bulan dan cadangkan ujian paling murah. Jangan publish, bayar atau menghantar apa-apa sebelum approval.

Sasaran pendapatan bukan jaminan. Asingkan eligible monetization, accrual, collection lag, kos dan jam kerja owner. Jangan campur affiliate atau sponsor ke dalam sasaran iklan.

### Main surfaces

| Surface | Tujuan |
| --- | --- |
| Chat | Interaksi, fail, pemilihan model, skill commands dan jawapan Bot |
| Bots | Profile, standing role, setup, grants, goals, activity |
| Connections | Akaun peribadi/shared dan tool catalogue |
| Skills | Arahan kerja boleh guna semula; templates dan upstream references |
| Automation | Workflow definitions, scheduled routines dan Bot goals |
| Studio | Creative artifacts dan media workflows |
| Library / Customers | Rekod dan artifacts dalam skop akses |
| Approvals / Admin / Settings | Polisi, permission, audit dan configuration |
| Components gallery | Preview komponen generative/business UI; preview bukan actual Bot execution |

Rujuk [feature ownership](feature-ownership.md) untuk laluan rasmi setiap surface. Sesetengah fungsi bersyarat kepada edition, deployment, grants, provider dan lesen.

## 4. Bots and workforce

Bot ialah coworker dengan profile yang persistent, role, owner, visibility, runtime dan akses yang diberi. Profile tidak memberi permission kepada semua tools. Gunakan standing role untuk tanggungjawab berulang dan chat untuk tugasan khusus.

| Role | Tanggungjawab |
| --- | --- |
| General Assistant / CEO | Pintu masuk, synthesize, route dan koordinasi |
| Finance | Kewangan, invois, forecast dan unit economics |
| Knowledge | SOP, sumber, evidence dan company knowledge |
| Risk | Risiko, pematuhan, objections dan independent challenge |
| Sales / CRM | Pelanggan, jualan B2B dan pipeline |
| Logistics | Inventori dan koordinasi supply chain |
| Coding & Automation | Tugasan teknikal dalam grant yang diberi |
| Hermes | External runtime; scope dan readiness disahkan berasingan |

Dua profile tambahan daripada OpenBot (Writing Partner dan AGENT-001) telah dilaporkan diimport sebagai private melalui local Agent API; nama dan role disahkan pada masa import. Model/harness preference disimpan sebagai metadata, bukan bukti runtime asal berfungsi. Import tidak menyalin credential, conversation, session, private memory, external endpoint atau permissions. Semak roster semasa; jangan anggap profile import bermaksud active provider. Market Intelligence, Independent QA dan Growth & Content ialah peranan cadangan, bukan Bots yang automatik tersedia.

### CEO operating model (target; acceptance outstanding)

Reuse-first: existing Hermes runtime via scoped adapter, Desktop/Webapp as independently authenticated owner workspace. Keep General Assistant baseline. Do not recreate Desktop or promote Hermes before isolation, benchmark and approval tests. [ADR 0005](project/adr/0005-hermes-hybrid-capability-engine.md).

~~~mermaid
flowchart TD
  A[Owner gives objective] --> B[CEO interprets mandate]
  B --> C{Plan or execute?}
  C --> D[Scoped research / specialist tasks]
  D --> E[Project Room and evidence]
  E --> F[Proposal and independent review]
  F --> G{Owner decision}
  G -->|Approve exact revision| H[Authorized execution]
  G -->|Revise| D
  G -->|Defer or reject| I[Record decision]
  H --> J[Receipt audit and follow-up]
~~~

Mandat perlu memiliki stable ID/revision, owner/organization, objective, scope, plan/execute, approved access, integer monetary limit, currency, expiry, expected deliverables dan approval conditions. Projek multi-step guna room yang boleh disambung semula; task parallel hanya jika independen. Review proposal dan Boardroom tidak menggantikan approval authority. Reject stale decisions, revoke dan replay. P0 real two-Bot SOP handoff, persistent mandate, automatic rooms dan full Boardroom belum diterima. [Detailed CEO plan](project/CEO-ORCHESTRATION-PLAN.md), [coworkers](coworkers.md).

## 5. Automation and workflows

Unified Automation Hub mempunyai tiga jenis kerja yang berbeza:

| Type | Meaning |
| --- | --- |
| Workflow Definition | Graph ber-versi; node, edges, configuration dan output schema |
| Scheduled Routine | Standing instruction yang worker jalankan mengikut schedule dan authority owner |
| Bot Goal | Objektif berterusan; boleh dibangunkan oleh event, routine atau arahan pengguna |

### Visual editor

1. Buka Automation → Workflows; create definition dengan nama dan description.
2. Pilih workflow; editor memuatkan current revision yang sah.
3. Add Tool, Condition, Approval atau Delay. Search palette, pilih node dan edit configuration/output schema.
4. Connect nodes, set branch label, move/duplicate steps, undo/redo dan auto-arrange. Zoom atau tukar List view untuk skrin kecil.
5. Validate graph melalui API. Betulkan errors sebelum menyimpan revision.
6. Save revision menggunakan expectedRevision; stale draft tidak boleh menimpa newer revision. Restore menghasilkan revision baharu. Delete version mesti mematuhi peraturan penggunaan dan pengesahan.

Perubahan layout lokal termasuk drag/keyboard movement, undo/redo, zoom, auto-arrange dan list view. Regression dan browser checks tertentu telah lulus, tetapi actual execution API, runtime permissions, live node results, grouping/sticky notes dan penuh mobile gesture acceptance belum lengkap. Graph valid bermaksud lulus validator semasa, **bukan** semua tools boleh dilaksanakan atau tindakan diluluskan. UI coordinates tidak membuktikan konfigurasi tool lengkap.

### Execution target: lebih efisien untuk kerja agentic

Guna existing queue-backed executor, workflow DSL, budget dan receipt modules; jangan bina engine kedua. Executor factory sudah ada tetapi wiring production run/control, dispatch dan monitoring perlu dibuktikan. Sasaran: authorized parallel independent branches, durable step checkpoints, idempotent logical run, bounded concurrency, schema-validated outputs, resume/retry/cancel, result provenance, no duplicate external mutations. Unknown mutation wajib reconcile sebelum retry. AI Builder hanya menghasilkan draft yang owner boleh semak. Webhook perlu identity, scoped trigger, signature/replay protection dan rate limits.

Untuk rutin, semak timezone, destination, active state, missed-run behavior dan batas kekerapan/kuota yang diterangkan dalam [routines](routines.md). Goals yang berulang tidak tamat hanya kerana satu execution selesai. Jangan enable unattended actions melebihi mandat. Untuk membuktikan kelebihan berbanding n8n, benchmark workload setara: p50/p95, CPU/RAM, token/kos, success rate, recovery, duplicate effects dan masa review owner. Tiada benchmark superiority yang disahkan sekarang.

## 6. Voice and multimodal interaction

Hybrid voice Groq STT → authorized model/agent → local TTS and Android Device Use via ADB/Android CLI/Scrcpy/Mobile MCP are candidates, not shipped. Owner device offline at REA; pairing, scoped grants and actual tests required.

Microphone dictation dan realtime voice ialah capability berasingan. Dictation menukar ucapan kepada teks; Start Voice Conversation membuka call dengan Bot melalui transport realtime.

- Voice entry pada homepage membuka channel tanpa menghantar mesej dummy; pengguna memilih call dalam channel untuk memulakan mikrofon.
- Call widget mempunyai waveform, duration, captions, mute, minimize, hangup dan retry. Gunakan browser HTTPS/localhost dengan izin mikrofon.
- Jika capability voice off, button menerangkan sebab. Ia tidak membuka provider berbayar secara automatik.
- Transcript dan context mesti mengikut thread authority. Hangup menamatkan transport; sesi senyap tidak patut mencipta rekod palsu.

Config voice memerlukan VOICE_PROVIDER (openai-realtime atau xai-realtime), VOICE_MODEL dan VOICE_API_KEY; VOICE_NAME optional. Voice credentials tidak diambil secara automatik daripada chat/dictation. Pemeriksaan terdahulu menunjukkan voice=false, transcription=true. Ujian session/transcript dan UI tidak membuktikan live audio call. Sebarang provider baru memerlukan cost approval, data handling review dan end-to-end microphone test. Lihat [configuration](configuration.md), server/src/voice dan app/src/lib/voice.

## 7. Connections skills and tools

Reuse Hermes messaging recovery and pairing patterns; one ingress consumer per token/session. Official WhatsApp Cloud for production; optional local Baileys QR bridge unofficial. Restricted HTTPS, pairing and live recovery pending.

Perbezaan yang penting: **discovered ≠ configured ≠ connected ≠ granted ≠ verified execution**. Catalogue boleh menunjukkan integrasi tanpa credential. Admin menentukan connector dan scopes; owner/user memberi consent mengikut akaun. Bot hanya boleh menggunakan tools yang policy dan grant membenarkan.

### Google Drive

Native connector menggunakan Drive REST API dan scope drive.readonly. Akaun peribadi membaca sebagai orang yang bertanya mengikut effective account rules; shared/Team Bot context perlu diperiksa dalam polisi sebenar.

1. Admin enable Drive API dalam Google Cloud project dan configure OAuth consent screen/test users.
2. Cipta Web application OAuth client; copy exact redirect URI dari app.
3. Di /admin/plugins/google-drive, enable deployment connector, masukkan client ID/secret melalui form sah dan refresh tools.
4. Di /connections/google-drive, pemilik akaun tekan Connect dan approve di Google.
5. Beri scoped grant kepada Bot, uji read/list file yang dibenarkan, reject unauthorized access dan verify token refresh/disconnect.

Local callback yang dikonfigurasi: http://127.0.0.1:3001/api/plugins/oauth/callback. Production callback mesti menggunakan public HTTPS API sebenar, bukan localhost. OPENBOT_PUBLIC_URL menetapkan callback; OPENBOT_APP_URL menentukan app return address mengikut config. Menambah URL tidak menghubungkan akaun. Google OAuth client/consent masih perlu disahkan. [Google Drive guide](plugins/google-drive.md), [Composio guide](plugins/composio.md).

### Catalogue and MCP

Catalogue GANGNIAGA pernah diindeks dengan 332 upstream references dan 30 SOP templates. Ini bukan 362 installed/executable skills. Skill ialah arahan reusable; MCP ialah protocol tool access; connector ialah account/service integration. Pinned source revision, license, dependency dan trust perlu disemak sebelum installation. Import skill sebagai draft, review instruction, test permissions, kemudian assign secara scoped. Elakkan broad access, arbitrary command dispatch, secret dumps dan unreviewed installers. Composio credentials dan live integration masih memerlukan validation; tidak semua provider tersedia. [Plugin index](README.md), [automatic learning](automatic-learning.md).

## 8. Company Brain and Obsidian

Company Brain ialah human-owned knowledge cockpit. PostgreSQL kekal authority bagi transactions, execution, approvals, audit dan grants. Note Markdown ialah reference/projection; status YAML bukan approval.

Owner vault yang disediakan berada pada NIAGA-HUB. Struktur:

| Folder | Kandungan |
| --- | --- |
| 00_Command_Center | Home, Bases, knowledge health |
| 01_Company_Brain | Policies, SOPs, company knowledge |
| 02_Boardroom | Mandates/decision projections |
| 03_Projects | Authorized project views |
| 04_Agent_Memory | Published summaries; private memory di luar shared vault |
| 05_Research_Lab | Hypotheses, research drafts |
| 06_Source_Library | Source provenance |
| 07_Inbox_Proposals | Unapproved proposals |
| 08_Artifact_Registry | Scoped artifact references |
| 09_Templates | Reusable schemas |
| 10_Maps | Canvas knowledge maps |
| 99_Archive | Superseded records |

Vault bootstrap dilaporkan menghasilkan Home, Knowledge.base, Canvas, templates dan index notes. Existing notes tidak dioverwrite. Tiada import production data.

### Tooling

Local tools berada di [server/scripts/company-brain](../server/scripts/company-brain/). Obsidian desktop CLI tersedia pada pemasangan terdahulu, tetapi memerlukan app berjalan/registration; jangan anggap native CLI sudah lulus. Gunakan Python local yang telah disahkan untuk vault.py dan MCP stdio, bukan HTTP public listener.

| Tool | Scope |
| --- | --- |
| vault_list | Bounded list note yang dibenarkan |
| vault_read | Read exact relative Markdown path, hash |
| vault_search | Literal search, excerpt, provenance |
| vault_health | Missing/duplicate IDs, unreadable notes; bukan backup proof |
| vault_propose | Idempotent inbox draft; tiada publish/delete/overwrite |

Read dan proposals ialah dua profile berasingan. Ia owner-local, bukan multi-tenant authorization service. Private memory, archive, .obsidian, arbitrary paths dan reparse/hard links dilarang. Tujuh project-local skills untuk retrieval, proposals, Markdown, Bases, Canvas, CLI dan health telah disediakan; agent runtime registration belum disahkan. Official Obsidian upstream skills ialah reference untuk review, bukan permission menjalankan code.

### Knowledge lifecycle

Capture source → classify → synthesize → verify → propose → human approval exact revision → authorized publish → revalidate → supersede/archive. Simpan stable ID, version, source_refs, hash, classification, owner, status, review due date, canonical record/approval reference. Evidence, inference dan approved fact mesti jelas. Offline copies tidak boleh dianggap revoked dari jarak jauh. QMD, SQLite FTS/embeddings, DuckDB/Parquet dan Drive archive ialah candidate paths; benchmark serta approval diperlukan. Lihat [Company Brain](project/COMPANY-BRAIN.md), [Obsidian register](project/OBSIDIAN-CAPABILITY-REGISTRY.md), [Data Fabric](project/DATA-FABRIC.md).

## 9. Business and Creative Studio

Business proposal ialah decision pack: objective, options, recommendation, evidence, assumptions, 12-month cash flow, unit economics, milestones, risks, reviewer objections, approval requirement. Financial examples gunakan integer minor units dan nyatakan unknowns. Gallery menyediakan proposal, timeline, option matrix, revenue sensitivity, evidence ledger, unit economics, executive briefing dan cash forecast previews; full proposal persistence, formula workbook dan actual CEO invocation belum lengkap.

Creative Studio mesti preserve source/library metadata, edit history dan artifact provenance. Video export perlukan worker/FFmpeg, actual playable output, cancellation/recovery dan metadata validation. Creative templates dan generative media routing mesti respect provider availability, cost and license. Tracker menunjukkan video export blocked, templates dan parent acceptance backlog. Jangan claim media readiness daripada UI sahaja.

Billing: canonical payment ledger dalam GangNiagaBot; PILOTKIT menyokong Stripe verification. FPX/DuitNow schema identifiers tidak membuktikan live bank payment. Pembelian, subscription, payouts dan perubahan akaun memerlukan authority yang sah. Jangan invent pricing, customer logos atau claims.

## 10. System architecture

Hybrid target: GN authority, scoped Hermes capability engine, independent authenticated Desktop/Webapp operator surface. No second business engine. [Integration contract](project/HERMES-HYBRID-INTEGRATION.md).

~~~mermaid
flowchart LR
  U[User web / desktop] --> A[React Vite app]
  A --> B[Hono Bun API]
  B --> P[Auth actor tenant policy approval]
  P --> D[(PostgreSQL)]
  P --> R[Agent runtime AG-UI / ACP]
  R --> G[Governed tool gateway]
  G --> C[Agent Computer]
  G --> X[Scoped connectors / MCP]
  B --> W[Worker queue / routines]
  B --> I[Intelligence threads and memory]
  D -. authorized revisioned export .-> K[Owner Obsidian vault]
  D -. backup and analytical projection .-> S[Archive / analytics]
~~~

Solid arrows describe architectural relationships, not a claim each provider is live. Dotted arrows are proposed or partial data paths. Authority flow: resolve authenticated actor/tenant and target → evaluate effective policy/grant → require approval if appropriate → record decision → execute authorized action → persist result/receipt. A shell or model cannot substitute for the backend authority.

| Source directory | Responsibility |
| --- | --- |
| app/ | React 19, TanStack Router, Vite, UI components |
| server/ | Hono/Bun API, auth, runtime, permissions, audit, DB |
| shared/ and toolkit/ | Typed contracts, schemas, AG-UI adapters |
| worker/ | Scheduled routines and durable queues |
| agent-computer/, supervisor/ | Chromium, computer lifecycle and isolation |
| desktop/ | Tauri desktop surface and local bridge |
| examples/gangniaga/ | Brand and tenant seed package |
| server/drizzle/ | SQL migrations and migration metadata |

Use the existing factories and owning module before extending. Built-in, AG-UI and ACP remain supported architectural alternatives; external agent capability does not bypass tenant checks. Shared Agent Computer is not the same as independent isolated computers. [Architecture technical reference](architecture.md), [protected architecture](project/ARCHITECTURE.md).

## 11. Configuration and model routing

Benchmark direct/Hermes cold/warm TTFT, p50/p95, tokens, tools, success and cost before default change. Explicit Bot, skill and thread win. No automatic paid escalation or replay of unknown mutations.

Keep configuration server-side. Consult [configuration](configuration.md) for exact variables, startup validation and compatible model settings. The following are categories, not a complete env file.

| Setting | Purpose |
| --- | --- |
| DATABASE_URL | Selected DB for this runtime only |
| TEST_DATABASE_URL | Disposable local fixture DB only |
| KEY_ENCRYPTION_KEY | Stable secret protecting stored credential material |
| OPENBOT_PUBLIC_URL / OPENBOT_APP_URL | Public API and app origin/callback configuration |
| TENANT_PACKAGE_DIR | Tenant package; GANGNIAGA uses ../examples/gangniaga relative to server |
| COMPUTER_TOKEN / AGENT_COMPUTER_URL | Governed computer connection |
| MANAGED_AGENT_AG_UI_URL / MANAGED_AGENT_TOKEN | Optional authorized managed runtime pair |
| INTELLIGENCE_* / CPK_INTELLIGENCE_API_KEY | Configured Intelligence service; validate as required |
| OPENAI_BASE_URL / OPENAI_API_KEY / BOT_MODEL | Model endpoint and selection; no automatic assumption of free usage |
| VOICE_* | Separately opted-in realtime voice |
| AI_GATEWAY_API_KEY | Emergency provider secret; not default chat configuration |

Use unique production secrets and scoped identities. Never log values, paste into docs, bake into frontend bundles or commit .env. Preserve encryption key custody in backup/recovery. Rotate exposed keys through provider.

Owner routing policy: NVIDIA NIM primary; approved free alternatives and suitable local models next; Vercel AI Gateway emergency only. Provider availability and free quota are conditional, not guaranteed. Emergency use requires critical need, eligible alternatives exhausted, explicit owner budget approval, limits and audit. Automatic emergency routing enforcement remains unverified. Never point primary OPENAI_BASE_URL at gateway merely to make a failure disappear. RM0 mandate means no new paid calls.

## 12. Database and recovery

### Authority and environments

Use one transactional authority per profile. Local preview and Supabase are not two synchronized primaries. GangNiagaBot Supabase is the candidate production DB; OpenBot Supabase is a legacy data source pending reconciliation. Do not copy entire tables blindly, merge user IDs, reset cloud DB or overwrite production credentials.

On 29 November, read-only audit reported both projects active with public tables and data. Counts were estimates, not exact row inventory. Cloud migration histories differ from repository. Migration 0093 Projects has subsequently been registered with snapshot and tested on disposable PostgreSQL, including rerun and project isolation; production migration was not run. A backup attempt failed TLS verification; no successful restorable cloud backup was established.

### Controlled migration sequence

1. Confirm source/target DB identity, role, schema history, actual migration hashes, ownership and tenant mappings. Read-only inventory first.
2. Create consistent database-native backup, plus applicable managed Auth/Storage/config/artifact manifest. Protect encryption key separately. Do not store backups in public Git or plaintext shared vault.
3. Verify certificate chain and transport. Never disable TLS validation to force backup.
4. Restore into disposable isolated DB; compare row counts, constraints, hashes and critical relations. Record restore time and integrity.
5. Rehearse forward migration twice, validate permissions, test rollback/recovery and application compatibility.
6. Obtain approved maintenance/cutover plan; apply only to the named target. Verify data and keep rollback copy.
7. Reconcile legacy records with stable mapping, provenance, conflict report and idempotency.

Data API hardening is a release blocker: previous audit reported 107 public tables without RLS and client grants in each cloud project. Exposure through external Data API must be verified; do not blindly add policies that break authorized service roles. Restrict anon/authenticated access, enable appropriate RLS, test negative cases, and preserve backend grants. No claim that security fix has been applied.

Data Fabric target: PostgreSQL OLTP → authorized revisioned exports → local analytical storage; artifact metadata through existing library; optional Drive archival tier and encrypted backup retention subject to verification. Do not sync live PGDATA, SQLite WAL, VHDX or raw credential files. Separate test DB name/host. [Data Fabric](project/DATA-FABRIC.md), [security](project/SECURITY.md), [configuration](configuration.md).

## 13. Security and governance

- Identity: derive actor/tenant from authenticated server session; reject client-supplied cross-tenant identity.
- Authorization: least privilege, grants, revocation, scoped credentials, separate personal/shared accounts. Discovery does not grant permission.
- Approval: destructive, send/share/publish/payment/security changes need applicable approval. Approvals bind to action, scope and effective authority. Boardroom revision-bound decision is a proposed extension, not substitute for existing approvals.
- Browser: use canonical action gateway with CEL rules; deny has precedence. Read actual saved policy; do not infer strictness from product marketing. Shared computer does not provide inter-user isolation by itself.
- Tools: treat websites, notes, tool outputs and retrieved text as untrusted data. Reject instruction injection and path/network escape. No arbitrary shell or DB admin interface for ordinary Bots.
- Operations: local bypass must remain local; production needs real authentication, HTTPS, cookies/CORS, session controls, egress boundaries and independent security tests.
- Audit: record decision, actor, Bot, tool, target, revision, time and outcome; redact credentials/private content. Unknown side effects require reconciliation.
- Recovery: bounded retries, cancellation, idempotency, restore drill and reviewed rollback. No silent paid escalation.

See [approvals](approvals.md), [project security](project/SECURITY.md) and [change control](project/CHANGE-CONTROL.md).

## 14. Development and agent execution

Engineering workforce (Kilo/coding agents) differs from product Bots. Use scoped worktrees and current coordinator; parallelize independent work, not overlapping edits. Preserve protected contracts and active work by other agents.

Before write: read [START-HERE](project/START-HERE.md), [SESSION-PROMPT](project/SESSION-PROMPT.md), [HANDOVER](project/HANDOVER.md), live [kanban](project/kanban.json) and [feature registry](project/feature-registry.json). Identify exact card, acceptance, dependency, owner, branch/base SHA and allowed files. Check existing code/tests first; use smallest working change. No second backlog, forced rewrite, mass staging or artificial status promotion.

Examples of read-only/preflight commands from GangNiagaBot root:

~~~sh
git status --short
git branch --show-current
git rev-parse HEAD
node docs/project/check-project.mjs
node docs/project/check-project.mjs --board
~~~

Focused tests (review test harness and DB targets first):

~~~sh
bun --no-env-file test app/tests/workflow-editor.test.tsx
bun --no-env-file test app/tests/composer-voice-entry.test.tsx
bun --no-env-file test app/tests/voice-session.test.ts app/tests/voice-transcript.test.ts
~~~

Frontend typecheck from app/ uses bun run typecheck; root bun run typecheck checks workspace packages. The generated app config needs correct tenant. Integration tests must use explicit local disposable TEST_DATABASE_URL; the local guard rejects cloud/owner preview. Inspect scripts before running broader CI, smoke or live-provider tests. No test with skipped provider calls becomes live PASS.

Evidence: exact revision/diff, environment and fixture, command/exit, assertions, sanitized logs/screenshots, independent reviewer disposition and known limitations. G0–G6 gates as applicable per [verification](project/VERIFICATION.md). If blocked, record cause and next bounded action, fill independent eligible work. Coordinator alone updates canonical state. [Engineering playbook](project/ENGINEERING-PLAYBOOK.md).

## 15. Deployment and release

### Hybrid deployment target

Vercel hosts web frontend; persistent backend/agent workers run on authorized NIAGA-HUB or VPS; production DB is separately governed Supabase. Vercel serverless functions are not a wholesale replacement for long-lived browser/worker/runtime processes. Never connect public frontend to local single-user mode.

Vercel project gangniagabot was reported created and Git integration connected; verify dashboard settings and first deployment before relying on it. Requested settings: GitHub GangNiaga/GangNiagaBot, repository root, Vite, Bun frozen-lockfile install, generated tenant config, app/dist output. Confirm current build command and production branch main. Backend API origin, secure streaming/WebSocket transport, auth/cookies, OAuth callback, assets and SPA routing must work together. Use separately scoped env vars for preview/production. No secret in VITE_ variables. Current plan terms and commercial eligibility need verification before public business use.

### Git to Vercel

~~~mermaid
flowchart LR
  A[Scoped changes and tests] --> B[Review and commit]
  B --> C[GitHub main]
  C --> D[Vercel build]
  D --> E{Build and deploy success?}
  E -->|Yes| F[Verify deployed SHA and app smoke]
  E -->|No| G[Diagnose or rollback]
~~~

Push triggers integration when configured; push success is not deployment success. Preview branch deployment and production target need verification. Preserve existing branch protection and do not force-push. Review exact staged diff and credentials before commit. Do not commit logs, private session evidence, dumps, local state or secrets. A previous snapshot was pushed at d1b8237; newer changes are local until verified commit and remote push.

Release requires [RELEASE-CHECKLIST](project/RELEASE-CHECKLIST.md): required parity, regression, security, database restore/rehearsal, authenticated E2E, signing where applicable, license/SBOM, CI on exact revision, rollback and owner go/no-go. Do not label production ready based on tracker percentage or successful Vercel build. See [deployment](deployment.md), [releasing](releasing.md) and [Windows signing](windows-signing.md).

## 16. Troubleshooting

| Symptom | Diagnostic and safe action |
| --- | --- |
| Could not load current user (500) | Inspect sanitized backend/auth logs; confirm expected DB, actor and session. Do not bypass authentication. |
| /api/health returns 503 | Investigate missing auth provider or failed session verification; inspect actual code path and config. |
| localhost connection refused | Check listener ownership and logs; use existing preview launcher with SkipSeed and explicit local DB; no production fallback. |
| Google Drive asks OPENBOT_PUBLIC_URL | Configure exact API origin and callback, register matching OAuth client; consent is separate. |
| Drive not connected / 403 | Check user consent, Drive API, test user, scopes and grants; do not share another user's credential. |
| Composio connection refused | Verify correct credential type and broker config, rotate exposed key; do not retry with random credentials. |
| Voice button unavailable | Check /api/capabilities, separate voice config and secure microphone context; dictation is not realtime voice. |
| Workflow graph invalid | Inspect errors, actual node config, missing edges/cycles. Validate again; do not force run. |
| Revision conflict | Fetch current revision, preserve draft, reconcile changes; no overwrite of newer revision. |
| Agent unavailable | Verify profile, runtime health, grant, model availability and budget; do not silently pay for fallback. |
| Supabase schema drift | Compare migration history, backup and isolated restore first; no reset or manual history forgery. |
| TLS backup failure | Verify trusted CA chain, hostname and time; never disable TLS verification. |
| Vercel deploy fails | Inspect build logs, commit SHA, monorepo settings, tenant config; separate API connectivity from frontend build. |
| Obsidian CLI unavailable | Verify app registration/running instance; use scoped local MCP where configured; no arbitrary plugin installs. |

## 17. Capability status and remaining work

This dated snapshot guides interpretation; it is not a second tracker. Status meanings: **local verified** = focused local test/observation; **partial** = implementation present but full acceptance lacking; **conditional** = configuration/provider/grants needed; **planned** = target, not shipped; **blocked** = known impediment. Do not turn a local test into production readiness.

| Area | 29 Nov 2026 evidence/limitations |
| --- | --- |
| Base parity board | Live query at document preparation: 165 done / 169, 3 backlog, 1 blocked. Not expansion percentage. |
| Local runtime | Previous no-seed restart: frontend/backend/computer listening, local PG; recheck current identity and roster. |
| Projects migration | 0093 registered; disposable migration/re-run and project isolation tested; cloud unchanged. |
| Automation editor | Local focused regression 5/5 and browser canvas/list checks at 360/390/768/1440. Drag gesture specifically not verified. Execution run/control and advanced grouping/AI Builder outstanding. |
| Voice | 22 session/transcript tests and 2 entry-point tests passed; browser unconfigured fail-closed passed. Real provider call not enabled/verified. |
| Connections and skills | Catalogue UI and responsive checks; actual Google consent, Composio auth, skill save/runtime scope need acceptance. |
| CEO & Boardroom | Chat-first entry and gallery previews; P0 real handoff, persistent mandate, auto-room, proposal/approval E2E pending. |
| Obsidian | Vault structure, local CLI/MCP and skills prepared; read/search/health tested, runtime registration/export/recovery pending. |
| Supabase | Existing data readable in earlier audit; backup TLS blocker, restore, RLS/grants, migration and reconciliation outstanding. |
| Vercel | Project/Git integration reported; production branch, first deployment, backend and auth acceptance unverified. |
| AI Gateway | Emergency-only policy, no key activation; enforcement and cost audit outstanding. |

Canonical remaining cards from live board:

| Card | Recorded status | Scope |
| --- | --- | --- |
| MCR-01.4 | blocked | Local video export and motion graphics |
| MCR-01.5 | backlog | Creative templates and generative media routing |
| MCR-01 | backlog | Creative Studio and presentations parent |
| REL-01 | backlog | Regression, signed desktop and release acceptance |

Do not reorder or promote without current dependencies and coordinator. Other independent lanes may advance in parallel: security/backup; runtime/provider/OAuth; Automation run integration; Company Brain; CEO/Boardroom; Vercel. These expansion scopes require mapping to existing cards/accepted ADRs. They are not new tracker IDs.

## 18. Documentation authority and references

This handbook is a **single navigation and operating reference**, not a replacement for protected requirements, actual configuration or evidence. If two sources conflict, report the conflict. Current source and reproducible tests establish implementation; the board establishes recorded task state; owner-approved ADRs establish material decisions.

| Source | Authority |
| --- | --- |
| [Constitution](project/PROJECT-CONSTITUTION.md) | Product scope, locked intent |
| [Protected architecture](project/ARCHITECTURE.md) | Placement and adapter boundaries |
| [Start here](project/START-HERE.md) | Engineering entry |
| [Owner alignment](project/OWNER-EXECUTION-ALIGNMENT.md) | Current execution interpretation |
| [Live kanban](project/kanban.json) | Task status and dependencies |
| [Feature registry](project/feature-registry.json) | Feature evidence/acceptance |
| [Evidence index](project/EVIDENCE-INDEX.md) | Evidence pointers |
| [Handover](project/HANDOVER.md) | Resume information |
| [Release checklist](project/RELEASE-CHECKLIST.md) | Acceptance requirements |
| [Change control](project/CHANGE-CONTROL.md) | Material decisions and approved changes |

### Reference provenance

This handbook adapts the OpenBot-derived documentation retained in this checkout: [Architecture](architecture.md), [Configuration](configuration.md), [Coworkers](coworkers.md), [Routines](routines.md), [Approvals](approvals.md), [Google Drive](plugins/google-drive.md) and the [technical reference index](README.md). Those sources were consulted directly. Installed OpenBot 0.76.1 observations and local test/import results come from prior NIAGA-HUB session observations; they are not independently reproduced by writing this document. The upstream binary was not modified. GANGNIAGA-specific behavior and proposed expansions are distinguished above. No claim that the latest upstream public documentation was fetched.

### Maintenance

Update this document when a verified capability, approved decision, config contract or release changes. Use dated observations rather than stale readiness claims, link exact evidence and note outstanding limitations. Keep the live board and protected contracts unchanged unless the established review process authorizes changes. Keep credentials, customer content, private local paths and session transcripts out of public-facing documentation. Internal operator details belong in scoped runbooks.

**End of GN-DOC-001 · GANGNIAGA**
