# GangNiagaBot Audit Report — 20 November 2026

## 1. Skop audit

**Repository:** `GangNiagaBot/`  
**Branch:** `implementation/openbot-consolidation-acp`  
**HEAD semasa audit bermula:** `92e0037a8bd0964c31909ada69d3b9f4a74f1725`  
**Kaedah:** Read-only source review oleh sesi utama dan 5 subagent, diikuti fresh build, typecheck, focused tests dan dua runtime probes.

GangNiagaBot ialah platform multi-user AI coworkers yang merangkumi chat, agents, tools, approvals, computers, routines, files, billing dan audit. Ia mempunyai server Hono, frontend React, worker, desktop Tauri dan mobile Expo.

Audit ini menganggap sasaran sebenar ialah deployment company dengan ramai pengguna dan beberapa worker, bukan sekadar demo seorang pengguna. Banyak inherited uncommitted changes wujud ketika audit; semuanya dikekalkan dan tiada source code diubah.

REA tidak digunakan kerana tugasan ini ialah analisis repositori source yang lengkap, bukan binary, package tanpa source atau decompilation.

---

## 2. Keputusan utama

**Tahap semasa: late implementation / pre-release integration — belum production-ready.**

Asas OpenBot agak luas dan banyak bahagian boleh compile. Namun, consolidation GangNiaga masih mempunyai company-access yang rosak, beberapa vertical slices separuh siap, race condition pada Library move, dan banyak workstream belum bermula.

Dalam audit ini, **0/24 workstream layak ditandakan lengkap end-to-end** berdasarkan bukti yang tersedia. Ini tidak bermaksud 0% kod ditulis. Maksudnya tiada workstream yang mempunyai keseluruhan bukti authenticated flow, PostgreSQL integration, recovery dan reopen seperti yang ditetapkan oleh acceptance criteria.

### Kedudukan 24 workstream

- **10 workstream mempunyai implementation tetapi masih partial:** F01, F02, F03, F04, F05, A01, B01, C02, I02 dan I04.
- **3 workstream masih scaffolding:** A04, R01 dan I03.
- **11 workstream belum bermula pada source yang diaudit:** A02, A03, A05, B02, B03, C01, R02, R03, R04, R05 dan I01.

---

## 3. Fresh verification

Tarikh pemeriksaan: **20 November 2026**.

| Pemeriksaan | Hasil semasa |
| --- | --- |
| Server, app, worker dan test TypeScript | **Lulus** |
| Production build server, worker dan frontend | **Lulus** |
| Core safety tests | **223 pass, 0 fail** |
| Focused consolidation backend tests | **242 pass, 0 fail** |
| Focused frontend consolidation tests | **48 pass, 0 fail** |
| Drizzle migration journal consistency | **Lulus** |
| Full frontend suite | **3359 pass / 43 fail / 38 skip / 2 errors** |
| Isolated non-onboarding frontend rerun | **123 pass / 12 fail / 1 error** |
| Migration-reach tests | **19 pass / 4 fail** — Windows path bug |
| Format gate | **Gagal** |
| Lint gate | **220 errors / 440 warnings** |
| Disposable PostgreSQL (`TEST_DATABASE_URL`) | **Tidak dikonfigurasi** |
| Docker daemon | **Tidak reachable** |
| Desktop/mobile typecheck | **Tersekat: standalone dependencies tiada** |

Keputusan suite yang bertindih tidak dijumlahkan sebagai satu angka pass/fail. Focused tests yang hijau membuktikan slice yang diuji sahaja, bukan keseluruhan sistem atau live integration.

---

## 4. Status terperinci 24 workstream

### 4.1 Ada implementation, tetapi masih partial — 10

| Workstream | Status berdasarkan source semasa |
| --- | --- |
| **F01 — Access context** | Core resolver dan tests ada; wiring company Customers/Library tidak lengkap. |
| **F02 — Unified search** | Group-message lexical search sahaja; direct/files/pagination belum tersedia. |
| **F03 — Library** | Folder/favorites/recent/extraction-review ada; company scope dan resource opening belum berfungsi. |
| **F04 — Model policy/budget/fallback** | Modules dan unit tests ada; live provider, atomic budget dan paid-fallback proof belum ada. |
| **F05 — EN/BM** | Automation mempunyai sebahagian terjemahan; Studio, Library, Customers dan Document Review masih Inggeris. |
| **A01 — Workflow definitions** | Graph CRUD/revision/editor ada; belum menjadi runnable workflow. |
| **B01 — Customers** | Create/list/duplicate/payment-link source ada; company wiring rosak dan merge belum tersedia. |
| **C02 — Password imports/TOTP** | CSV/TOTP helpers dan focused tests lulus; password-manager/live private sign-in belum dibuktikan. |
| **I02 — Document extraction** | Read/confirm persisted fields ada; extraction/OCR producer tiada. |
| **I04 — Evaluation harness** | Offline runner dan 6 fixtures ada; provider evaluation dan release evidence belum lengkap. |

### 4.2 Scaffolding sahaja — 3

| Workstream | Status berdasarkan source semasa |
| --- | --- |
| **A04 — Media nodes** | Worker hanya mengira metadata/digest; tiada rendered/generated artifact. |
| **R01 — ACP** | Configured-process inspector/launcher, belum protocol bridge. |
| **I03 — Browser procedures** | Helpers ada, tetapi executable steps sengaja ditolak. |

### 4.3 Belum bermula pada source yang diaudit — 11

- **A02:** workflow execution dan recovery.
- **A03:** dry-run dan replay.
- **A05:** workflow templates.
- **B02:** governed structured tables.
- **B03:** reviewed Bot packages.
- **C01:** WhatsApp, Telegram dan Discord.
- **R02:** run/session recovery.
- **R03:** multiserver desktop.
- **R04:** hosted publishing.
- **R05:** dock dan backdrop.
- **I01:** semantic judgments.

---

## 5. Must fix

### 1. Company Customers dan Library akan ditolak `403`

**Evidence:** `server/src/app.ts:1234-1268`, `server/src/app.ts:2094-2101`, `app/src/lib/use-access-context.ts:120-139`

- **What this is:** Server sudah membina organization-access resolver, tetapi tidak menghantarnya kepada Customers/Library. Client pula mengharapkan `scope` pada root response, sedangkan API mengembalikannya di dalam `accessContext`.
- **Problem:** Runtime probe Customers mengembalikan `403 company_scope_unconfigured`. Client probe memulangkan `null`, lalu UI jatuh kepada `default-company`.
- **Fix:** Kongsi resolver yang sama dengan organization routes dan betulkan client/server response contract. Tambah integration test untuk personal, company A, company B dan revoked member.
- **If we skip it:** Company CRM dan Library tidak boleh digunakan dalam deployment sebenar.

### 2. Library tidak dapat membuka atau memuat turun resource

**Evidence:** `server/src/library/service.ts:391-454`, `app/src/components/library/library-page.tsx:462-470`

- **What this is:** UI menawarkan tindakan membuka search result.
- **Problem:** `openLibraryResource()` mengembalikan `403` untuk setiap jenis resource. Ia hanya memberi arahan menggunakan gateway lain tanpa melakukan delegation.
- **Fix:** Panggil existing computer/channel read adapters dengan semakan ownership, kemudian stream/download hasil yang sebenar.
- **If we skip it:** Library hanyalah metadata catalogue, bukan file hub yang berfungsi.

### 3. Concurrent Library moves boleh saling menindas

**Evidence:** `server/src/library/service.ts:174-260`

- **What this is:** Move membaca `expectedRevision`, kemudian mengemas kini entry dan folder.
- **Problem:** Update tidak menyemak revision dalam `WHERE` dan keseluruhan operasi bukan transaction. Dua pengguna boleh lulus check yang sama sebelum kedua-duanya menulis.
- **Fix:** Gunakan transaction dan conditional update pada current revision/ownership; gagalkan dengan `409` jika tiada row terkesan.
- **If we skip it:** Folder structure dan undo tokens boleh menjadi tidak konsisten.

### 4. Workflow belum mempunyai execution atau dry-run engine

**Evidence:** `server/src/automation/routes.ts:82-233`, `docs/superpowers/plans/2026-11-18-openbot-02-automation.md:37-59`

- **What this is:** Automation API hanya mengurus definitions, revisions, restore/delete dan graph validation.
- **Problem:** Tiada start/run controls, durable step execution, approval waits, idempotency, reconciliation, simulation atau replay.
- **Fix:** Lengkapkan A02 dahulu menggunakan existing work queue dan approvals; kemudian A03 menggunakan decision logic tanpa transport.
- **If we skip it:** “Workflow” hanya editor graph, bukan automation.

### 5. CRM merge tidak wujud, tetapi UI tests berpura-pura ia berjaya

**Evidence:** `server/src/customers/service.ts:128-144`, `server/src/customers/routes.ts:193-218`, `app/tests/customers.test.tsx:81-109`

- **What this is:** Proposal menghasilkan ID tanpa durable proposal storage; apply dan lineage sengaja gagal.
- **Problem:** Backend mengembalikan `501`, manakala frontend test mengejek successful merge. Test lulus tidak mewakili produk.
- **Fix:** Persist proposals/lineage, binding approval dan expected revisions; ganti mock success dengan real refusal/integration cases.
- **If we skip it:** Pengguna boleh menjalankan flow yang pasti gagal, manakala CI kelihatan hijau pada slice itu.

### 6. Document Review tiada extraction producer

**Evidence:** `server/src/library/document-fields.ts:86-175`, `app/src/components/library/library-page.tsx:275-294`

- **What this is:** UI boleh membaca dan mengesahkan rows yang sudah wujud dalam database.
- **Problem:** Tiada `extractDocument`, PDF/OCR adapter atau job yang menghasilkan `documentExtractions` dan `extractedFields`.
- **Fix:** Tambah extraction producer dengan source revision, page bounds, limits dan cancellation; sambungkan file → extraction → review.
- **If we skip it:** Screen biasanya hanya menunjukkan “No extracted fields found”.

### 7. Browser procedures tidak boleh dijalankan

**Evidence:** `server/src/recorder/procedure.ts:57-63`, `server/src/recorder/procedure.ts:118-140`

- **What this is:** Procedure menyimpan metadata recording, parameters dan origins.
- **Problem:** Preview mengembalikan `stepsAvailable:false`; run sentiasa throw kerana tiada stored steps.
- **Fix:** Persist sanitized trajectory bindings dan execute melalui existing governed computer gateway dengan drift/cancellation controls.
- **If we skip it:** Recorded browser skill hanya metadata, bukan reusable automation.

### 8. Worker “media generation” hanya validation/digest

**Evidence:** `worker/src/index.ts:71-181`, `worker/src/index.ts:201-225`

- **What this is:** Diagram dan media jobs diproses dalam worker.
- **Problem:** Diagram tidak dirender, media tidak diproses, dan hasil `runHeavyJob()` dibuang sebelum `queue.finish()`.
- **Fix:** Sambungkan actual providers, persist artifacts/receipts, dan reconcile late/cancelled provider jobs.
- **If we skip it:** Job boleh ditandakan selesai tanpa artifact yang boleh dibuka pengguna.

### 9. ACP belum menjadi agent runtime

**Evidence:** `server/src/agents/acp/adapter.ts:36-105`, `server/src/agents/acp/routes.ts:38-115`

- **What this is:** API boleh inspect dan start configured executable.
- **Problem:** Capability hanya dicari sebagai substring dalam process output. Tiada ACP negotiation, AG-UI streaming, tool roundtrip, resume atau signed run assertions.
- **Fix:** Implement protocol adapter pada existing agent runtime; jangan label process launcher sebagai ACP-capable.
- **If we skip it:** Runtime settings kelihatan tersedia tetapi tidak dapat menyertai governed conversation.

### 10. Unified Search masih satu adapter dan UI menawarkan pilihan yang ditolak server

**Evidence:** `server/src/search/routes.ts:96-129`, `server/src/search/sources.ts:33-85`, `app/src/components/search/search-dialog.tsx:165-175`

- **What this is:** Search hanya menggunakan group-message adapter.
- **Problem:** Direct messages dan files tiada; cursor ditolak. Button `Kinds` boleh memilih `file`, yang kemudian menghasilkan `400`.
- **Fix:** Implement source adapters/pagination atau hadkan UI kepada capabilities yang sebenar.
- **If we skip it:** Unified search tidak memenuhi janji “messages and files”.

---

## 6. Should fix

### 11. Localization EN/BM tidak konsisten

**Evidence:** `app/src/components/studio/studio-side-chat.tsx:41-73`, `app/src/components/library/library-page.tsx:214-325`, `app/src/components/library/extraction-review.tsx:91-205`

- **What this is:** Automation mempunyai `language === "bm"`, tetapi surface baru lain kebanyakannya hardcoded English.
- **Problem:** BM toggle tidak mengubah keseluruhan pengalaman.
- **Fix:** Satukan copy melalui locale contract dan tambah EN/BM interaction tests.
- **If we skip it:** F05 tidak boleh dianggap siap.

### 12. Frontend regression suite masih merah

**Evidence:** `app/tests/onboarding-route.test.tsx`, `app/tests/tool-name.test.ts:136-140`, `app/tests/gallery-streaming.test.tsx:160-165`

- **What this is:** Banyak kegagalan masih mengharapkan `OpenBot`, sedangkan UI menggunakan `GangNiagaBot`; ada juga label dan number-format drift.
- **Problem:** CI tidak dapat membezakan stale expectations daripada regression sebenar.
- **Fix:** Jadikan brand assertions config-driven dan putuskan intended behavior untuk tool labels/chart formatting. Kekalkan test, jangan hanya memadamnya.
- **If we skip it:** Release gate kekal merah walaupun production build lulus.

### 13. Migration-reach gagal pada Windows

**Evidence:** `server/tests/migration-reach.test.ts:174-176`, `server/tests/migration-reach.test.ts:339-375`

- **What this is:** Test membaca migration directory melalui `new URL(...).pathname`.
- **Problem:** Windows menghasilkan path seperti `\D:\...`, menyebabkan empat `ENOENT`.
- **Fix:** Gunakan `fileURLToPath(new URL(...))`.
- **If we skip it:** Migration reach safety tidak disahkan pada workstation Windows.

### 14. Evaluation belum menjadi release gate

**Evidence:** `server/src/evaluation/runner.ts:143-169`, `tests/evaluation/cases.json:1-56`

- **What this is:** Offline runner berfungsi, tetapi provider mode sentiasa `blocked`.
- **Problem:** Hanya 6 fixture asas; tiada held-out dataset, p50/p95, language breakdown atau evidence untuk setiap G/X requirement.
- **Fix:** Tambah real handlers/datasets dan provider evaluation berasingan; blocked/skipped mesti kekal bukan pass.
- **If we skip it:** Release readiness hanya dakwaan, bukan ukuran.

### 15. Repository quality gates belum hijau

- **What this is:** `bun run format:check` dan `bun run lint` gagal pada tree semasa.
- **Problem:** Formatter melaporkan 1353 files; lint melaporkan 220 errors dan 440 warnings, termasuk accessibility dan hook dependencies.
- **Fix:** Baiki errors dahulu dan format dalam scoped follow-up tanpa mengubah inherited work secara membabi buta.
- **If we skip it:** CI release tetap gagal dan isu accessibility sebenar terus tersembunyi.

---

## 7. Semakan terhadap tujuh isu UI lama

Lapan focused regression tests dalam `app/tests/feature-readiness.test.ts` dan `app/tests/admin-and-studio-ui.test.tsx` lulus semasa audit. Ini memberi source/unit-level evidence untuk pembaikan berikut:

1. Workspace heading sudah terikat kepada route dan agent aktif.
2. Files berpindah ke conversation setelah artifact muncul.
3. Attachment file input dihubungkan kepada label.
4. Readiness rows mempunyai identity yang stabil.
5. Primary actions berhubung terus tanpa nested interactive control.
6. Unknown Studio readiness menunjukkan tindakan konfigurasi.
7. Studio network failure menunjukkan retry.

Bukti ini terhad kepada focused tests; ia bukan authenticated browser E2E atau native verification.

---

## 8. Backlog yang disyorkan

1. **P0 — Company correctness:** baiki access wiring, Customers/Library contract, resource opening dan atomic Library move.
2. **P0 — Trustworthy gates:** migration Windows path, stale frontend tests, lint/format dan disposable PostgreSQL integration.
3. **P1 — Satu workflow E2E dahulu:** A01 → A02 → A03 dengan queue, approvals, cancellation, restart dan recovery evidence.
4. **P1 — Lengkapkan vertical slices sedia ada:** B01 merge, I02 extraction producer, I03 browser procedures; A04 hanya selepas executor wujud.
5. **P1 — Measurement:** F02/F04/F05 dan I04 EN/BM evaluation dengan real provider evidence.
6. **P2 — Workstream baru:** B02, B03, C01, R02 dan R01 protocol completion, satu domain pada satu masa.
7. **P3 — Optional/native:** R03–R05 selepas server isolation, desktop dependencies dan native test environment tersedia.

---

## 9. Verdict

Foundation boleh compile dan mempunyai banyak regression coverage, tetapi consolidation belum release-ready. Keutamaan pertama ialah **company access, data correctness dan test gates**, kemudian satu authenticated workflow E2E — bukan menambah lebih banyak UI atau workstream baru.

**Not checked:** Live PostgreSQL migration/integration, authenticated browser E2E, external provider calls, desktop/mobile native runtime, remote CI dan production deployment. Full server suite juga tidak dijalankan; audit menumpukan high-risk flows dan fresh focused suites. Docker daemon dan `TEST_DATABASE_URL` tidak tersedia, jadi tiada prerequisite dilangkau atau suite skipped dianggap lulus.

Tiada source code diubah dan inherited working-tree changes dikekalkan.
