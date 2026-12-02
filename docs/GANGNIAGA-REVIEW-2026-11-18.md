# GangNiagaBot: feature dan UI review

> **HISTORICAL REFERENCE ? not current execution instructions.** Retained for evidence/acceptance history. Resume through docs/project/START-HERE.md, HANDOVER.md and canonical kanban.json; legacy IDs require LEGACY: prefix. Do not assume earlier test or permission claims apply to current source.

Tarikh: 18 November 2026. Skop: working tree tempatan, termasuk perubahan sedia ada yang belum committed. Ini semakan berasaskan source dan checks terpilih, bukan certification keselamatan atau deployment.

## Product dalam bahasa mudah

GangNiagaBot menyediakan AI coworkers untuk pekerja dan kawalan untuk pemilik syarikat. Pekerja berbual dengan Bot, memberi tugasan dan menggunakan connections. Owner menentukan akses, tools, polisi, approvals dan audit. Banyak capability berasal daripada OpenBot upstream; penjenamaan GangNiaga tidak dengan sendirinya menjadikannya feature baharu.

Aliran utama: pengguna → identity → Bot/AG-UI → tools yang dibenarkan → polisi/approval → pelaksanaan → rekod dan hasil. Web, desktop dan mobile mempunyai package berasingan. API banyak dipasang secara conditional mengikut store/provider yang tersedia; route dalam source tidak membuktikan servis aktif.

## Inventori feature

| Kumpulan | Kegunaan | Bukti source / batas |
| --- | --- | --- |
| Dashboard | Entry point untuk kerja, shortcuts dan status | `app/src/routes/_authed/_app/index.tsx`, `components/dashboard/bento-command-deck.tsx`; sebahagian copy brand statik |
| Chat dan channels | Perbualan direct atau melalui channel dengan Bot | `server/src/app.ts`, routes `_app/channel/`, CopilotKit runtime; model dan identity diperlukan |
| Bot lifecycle | Pilih, setup, share dan urus Bot | routes `_app/bots.*`, API `/api/bots`; lifecycle dependency conditional |
| Team Bots dan groups | Penggunaan coworker bersama pasukan | API `/api/team-bots`, `/api/groups` |
| Providers dan models | Konfigurasi provider dan pilihan model | admin providers, API `/api/models`; akses provider belum diuji live |
| Plugins dan connections | Integrasi aplikasi dan tools, termasuk katalog Composio/Arcade | routes connections, admin plugins, API `/api/plugins`; katalog tidak bermakna akaun sudah authenticated |
| Credentials | Simpan dan urus credential untuk integrasi | admin/settings credentials; tidak diuji dengan credential sebenar |
| Grants dan permissions | Hadkan siapa/Bot boleh menggunakan sumber dan tools | Bot access, admin permissions dan plugin grants |
| Boundaries | Polisi tindakan dan had operasi | admin boundaries, gateway policy; enforcement mesti dinilai mengikut konfigurasi sebenar |
| Approvals | Semakan manusia untuk tindakan yang memerlukannya | API `/api/approvals`, team rules/guidance dan shared-use; bukan semua command semestinya memerlukan approval |
| Audit dan simulator | Lihat jejak keputusan dan cuba polisi sebelum digunakan | admin audit dan what-if routes; bukan bukti semua tindakan luaran sudah direkod |
| Bot computers | Browser, workspace dan tools untuk Bot | computer backend, supervisor dan API computers; memerlukan runtime komputer |
| Browser/Recorder | Sambungan browser pengguna dan lifecycle revoke | API `/api/browser`, `/api/recorder`, settings browsers |
| Password/sign-in assistance | Pengurusan sign-in requests untuk Bot | `/api/passwords`, `/api/sign-in-requests`; sensitif kepada ownership dan approval |
| Routines dan tasks | Kerja berjadual dan lifecycle tugasan | `/api/routines`, `/api/tasks`, package `worker`; perlu worker aktif |
| Responsibilities dan triggers | Kerja yang dicetuskan oleh events | `/api/responsibilities`, events GitHub/email/generic mengikut konfigurasi |
| Delivery | Penghantaran hasil dan webhook | `/api/delivery`, `/api/delivery/webhooks`; provider-specific acceptance belum diuji |
| Memory | Simpan/ingest maklumat dan urus ingatan Bot/personal | `/api/memory`, Bot memory dan settings memory |
| Skills | Arahan/SOP reusable untuk kerja Bot | capabilities skills, personal/admin skill editors |
| Learning | Tetapan pembelajaran personal dan overview admin | settings learning, admin learning, runtime learning |
| Proactive check-ins | Semakan berkala mengikut settings | `/api/proactive` dan admin proactive; worker/provider diperlukan |
| Organization templates | Struktur roles/departments untuk organisasi | `server/src/organizations`, `/api/admin/organization-templates`, shared templates |
| People, SSO dan enterprise | Ahli, identiti dan konfigurasi syarikat | admin people, identity-providers, enterprise; SSO sebenar belum diuji |
| Generative UI components | Author/review komponen dan preview | API `/api/components`, admin components/playground; sandbox scope perlu dihormati |
| Voice dan dictation | Input suara/transcription mengikut provider | voice/dictation modules dan route factories; tiada audio round-trip diuji |
| Studio | Split pane, preview iframe, command console, diff dan vision | Studio ada beberapa interaksi sebenar serta data simulasi; lihat findings |
| Desktop/mobile/extension | Surface tambahan untuk produk | packages `desktop`, `mobile`, `extension`; native execution tidak diuji |
| Payment ledger | Rekod dan correctness pembayaran | migration ledger dan dokumentasi billing; payment tidak automatik membuktikan entitlement produk |

## Findings utama

1. **Readiness panel boleh memberi gambaran operasi yang salah.** `app/src/lib/admin/feature-readiness.ts` menetapkan overview, credentials, boundaries, approvals, skills, components, people dan audit sebagai `available` tanpa probe khusus. Walaupun semua tujuh request gagal, sebahagian items kekal available. Tukar kepada `not_checked` atau probe/receipt yang sesuai; jangan samakan katalog feature dengan health check.

2. **Chat Studio belum melaksanakan arahan agent.** `components/studio/studio-canvas.tsx:177` membina reply dan step `completed` dalam state React. Handler tidak memanggil model atau routine dispatcher. Sambungkan kepada execution flow sebenar atau label sebagai demo; jangan paparkan dispatch/completion sebagai hasil operasi.

3. **Studio vision ialah canvas simulasi.** `components/studio/studio-stage.tsx:938` hanya probe fleet HTTP; drawing seterusnya membina skrin tempatan. HTTP success tidak membuktikan live stream atau takeover komputer. Gunakan stream dan input transport sebenar, atau label simulation.

4. **Diff dan terminal Studio mempunyai skop terhad.** Diff membaca `MOCK_DIFF_FILES`; console melaksanakan switch command tempatan. `typecheck` hanya mencetak arahan dan `ls` mencetak senarai tetap. Gunakan nama "Status console" dan "Example diff" sehingga backend sebenar tersedia. Ini tidak menafikan terminal/computer tools lain dalam produk.

5. **Brand badge tidak mencerminkan runtime.** `components/edition/gangniaga-brand.tsx` memaparkan `8 MCP SERVERS • 15 SKILLS • FULLY LOADED` secara statik. Bilangan perlu datang daripada katalog/runtime, dengan status configured berasingan daripada connected.

6. **App typecheck belum hijau sebelum perubahan tema.** Homepage mempunyai dua ketidakpadanan `string | undefined` berbanding `string | null`; fixture `admin-and-studio-ui.test.tsx` juga tidak lagi sepadan dengan `CatalogueItem`/`PluginServer`. Baiki kontrak fixture dan nilai kosong; jangan menggunakan cast untuk menyembunyikan mismatch.

7. **Dokumentasi brand bercanggah.** `app/PRODUCT.md` masih menetapkan palette CopilotKit lavender/mint sebagai binding input lama. Arahan pengguna semasa ialah ikut brand oren sedia ada; dokumen perlu mencerminkan keputusan semasa.

## Perubahan tema dalam review ini

- Kekalkan oren `#ff7a00`, permukaan neutral dan light/dark. Teks link menggunakan `#a94700` dalam light dan `#ffb347` dalam dark.
- Selaraskan token chrome/accent utama OpenDuet, OpenDots dan OpenMuse kepada token GangNiaga. Layout skins dikekalkan.
- Dashboard dan Studio menggunakan token `primary` menggantikan literal oren utama.
- Desktop setup menggunakan palette oren/neutral yang sama.
- Warna status, diff, syntax/ANSI terminal dikekalkan kerana membawa makna.
- Tambah regression untuk alias brand pada tiga skins dalam dua modes. Ini tidak menggantikan visual browser acceptance bagi semua keadaan komponen.

## Verification dan batas

- Server typecheck: lulus.
- Enam fail backend terpilih: 215 pass, 0 fail. Meliputi config, API safety, diagnostics, batching, callback identity dan migration journal; tiada live database/payment acceptance.
- Empat fail UI terpilih selepas perubahan: 26 pass, 0 fail. Meliputi brand/contrast, skins, theme preference dan readiness mapping. Readiness tests yang lulus tidak membetulkan finding readiness statik.
- App typecheck: gagal pada isu yang dicatat di atas, ditemui sebelum perubahan tema.
- Desktop typecheck: disekat dependency types `bun-types` dan `vite/client` yang tidak dapat diresolve. Tiada reinstall dibuat.
- Code review melalui sub-agent terhad kepada snippets sebenar yang diberi kerana sub-agent tidak mempunyai filesystem tools. Tiada critical/high issue disahkan dalam snippets; ini bukan full-source approval.
- Tiada authenticated browser E2E, model/tool round-trip, native desktop/mobile test, production billing, migration application, remote CI atau deployment dijalankan.
- WebMCP tidak ditambah: review tidak menemui registration dalam carian terhad `app/src` dan `server/src`. Tool registration tambahan memerlukan kontrak tindakan dan authorization yang tersendiri.
- TypeSafe live documentation index dibaca untuk memahami primitive judgments; tiada provider/dependency baharu dipasang dan tiada TypeSafe execution didakwa.
- REA tidak digunakan untuk decompile repository source. Source inspection ialah bukti yang sesuai untuk skop ini; shipped/native artifact investigation masih berasingan.

## Keutamaan seterusnya

Betulkan readiness dan pelabelan Studio terlebih dahulu, kemudian app typecheck. Selepas itu sahkan satu aliran authenticated lengkap: pilih Bot → beri kerja → approval jika perlu → execute → persist → reopen sebagai pengguna yang betul. Buat visual acceptance untuk navigation, focus, hover, disabled, chat bubbles dan responsive layout dalam light/dark.

---

## Kemas Kini Semakan & Pembaikan Bertarikh (`2026-11-19`)

Berdasarkan audit penuh kod sumber dan pelaksanaan pembaikan pada `2026-11-19` (tanpa memadam rekod asal di atas):

### 1. Status Findings Terdahulu (`2026-11-18`)
- **Finding #1 (`FeatureReadinessPanel`) — TELAH DIBAIKI (`OBSERVED`)**: `app/src/lib/admin/feature-readiness.ts` kini memetakan sebarang ralat HTTP bukan-2xx atau kegagalan rangkaian kepada `"unavailable"` dan bukannya menulis keras `"available"`. Disahkan oleh `app/tests/feature-readiness.test.ts` dan `app/tests/admin-and-studio-ui.test.tsx`.
- **Finding #2 & #3 (`StudioStage` & `StudioSideChat`) — TELAH DIBAIKI (`OBSERVED`)**: `StudioSideChat` kini disambungkan kepada `/api/channels` dan `sendChannelMessage`, manakala `StudioStage` memaparkan status komputer sebenar (`Computer offline`, `Computer unreachable`, `No Bot computer selected`) tanpa lencana hijau palsu.
- **Finding #4 (`Example diff` & `Bot Terminal`) — TELAH DIBAIKI (`OBSERVED`)**: Tab diff kini dilabel secara jujur sebagai `"Example Diff"` (`studio-stage.tsx`).
- **Finding #5 (`DashboardBrand` & `LiveSystemTelemetryPill`) — TELAH DIBAIKI (`OBSERVED`)**: Lencana statik `8 MCP SERVERS • 15 SKILLS • FULLY LOADED` telah dibuang dan digantikan dengan kiraan runtime sebenar (`gangniaga-brand.test.tsx`).
- **Finding #6 & #7 (`app typecheck` & `app/PRODUCT.md`) — TELAH DIBAIKI (`OBSERVED`)**: `bun run --filter app typecheck` dan `bun run --filter server typecheck` kedua-duanya lulus dengan `exit 0`; `app/PRODUCT.md` mencerminkan arah tuju jenama `#ff7a00`.

### 2. Pembaikan Konsolidasi & Keselamatan (`2026-11-19`)
- **Skema & Migrasi `0092`**: Menambah `document_extractions.owner_user_id`, kekangan FK `document_extractions_owner_user_id_users_id_fk`, dan indeks `document_extractions_owner_idx` dalam `server/drizzle/0092_openbot_consolidation.sql` serta `server/drizzle/meta/0092_snapshot.json`; membaiki penjanaan UUID per-baris dalam `confirmExtractedFields` (`server/src/library/document-fields.ts`).
- **Keselamatan Desktop UIA & ACP**: Menapis `process.env` kepada senarai putih minimum dalam `server/src/computer/desktop-uia.ts` dan `server/src/agents/acp/process.ts`, mengehadkan penampan `stdout`/`stderr`, menyambungkan semakan `AbortSignal`/`ComputerGateway` dalam `headless-tools.ts`, dan mengekalkan pendengar pembatalan subproses ACP selepas `spawn`.
- **F01 AccessContext, Library, Customers & Automation**: Memasang `AccessContext` penuh dan `/api/customers` dalam `server/src/app.ts`; membaiki semakan hak milik folder, token undo UUID, semakan kitaran folder, dan endpoint `/api/library/{search,favorites,recent}` dalam `server/src/library/{routes,service}.ts`; membaiki gelung failover 429 dan `allowPaidFallback` dalam `server/src/routing/{resilient-router,model-policy}.ts`; membaiki konflik kata laluan CSV dalam `server/src/passwords/import.ts`.
- **Penyusunan Semula UI 4 Zon**:
  - **Hub Automasi 3-Tab (`/automation`)**: Menggabungkan `Workflows` (termasuk kanvas visual `<WorkflowEditor />` dengan `dir="ltr"` dan Bahasa Melayu yang betul), `Scheduled Routines` (`<RoutinesList />`), dan `Bot Goals` (`<BotResponsibilities />`).
  - **Hub Pustaka & Pengetahuan 3-Tab (`/library`)**: Menggabungkan `Documents & Folders`, `Document Review` (`<ExtractionReviewPage />`), dan `Skills & Memory`.
  - **Sidebar Admin (`/admin/*`)**: Melipat 5 menu teknikal/pembangun (`Skills`, `Automatic learning`, `Check-ins`, `UI components`, `Playground`) di bawah seksyen boleh kembang **`Advanced / Lanjutan`**.
  - **Bot Setup (`/bots/$agentId/setup`)**: Memasang `<RuntimeSettings />` untuk konfigurasi Built-in vs ACP External Agent.

### 3. Bukti Verifikasi (`2026-11-19`)
- `bun run --filter server typecheck`: **PASS (`exit 0`)**
- `bun run --filter app typecheck`: **PASS (`exit 0`)**
- `bun run --filter worker typecheck`: **PASS (`exit 0`)**
- `bun node_modules/drizzle-kit/bin.cjs check --config=drizzle.config.ts`: **PASS (`exit 0`)**
- `~/Scripts/agy-verify.cmd`: **PASS (`261 pass, 0 fail` merentasi 23 fail ujian)**
- **Masih `NOT TESTED`**: Aplikasi migrasi `0092` dan `*.integration.test.ts` terhadap pangkalan data PostgreSQL pakai-buang (`TEST_DATABASE_URL`), binaan binari Tauri `desktop/` (`desktop/node_modules` belum dipasang), dan pelaksanaan subproses UIA/ACP langsung pada aplikasi pihak ketiga.
