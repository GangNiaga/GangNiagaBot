# Handoff & Ringkasan Penyiapan — Codex Side Pane (`Studio`) dalam GangNiagaBot

> **HISTORICAL REFERENCE ? not current execution instructions.** Retained for evidence/acceptance history. Resume through docs/project/START-HERE.md, HANDOVER.md and canonical kanban.json; legacy IDs require LEGACY: prefix. Do not assume earlier test or permission claims apply to current source.

Tarikh: 18 November 2026  
Skop: Menyambung dan menamatkan tugasan *Side Pane* ala Codex yang dimulakan dalam sesi ChatGPT (`cx_6afd68dabe8c8191a5a950ecad5d0dd5`), serta merekod baki cadangan produk/UX untuk fasa seterusnya tanpa bertindih dengan [`HANDOFF-OPENBOT-IMPLEMENTATION-2026-11-18.md`](./HANDOFF-OPENBOT-IMPLEMENTATION-2026-11-18.md).

---

## 1. Apa yang telah disiapkan dan diperketatkan

| Komponen / Fail | Fungsi & Pembaikan |
| --- | --- |
| [`app/src/components/studio/studio-launcher.tsx`](../app/src/components/studio/studio-launcher.tsx) | Menambah `classifyLauncherInput` untuk mengasingkan alamat web daripada nama fail dengan tepat: `localhost` / `127.0.0.1` menggunakan `http://`, manakala fail kod/konfigurasi (`.sql`, `.toml`, `.py`, `.env`, dll.) menghala ke carian `Files`, sambil terus menyekat `javascript:`/`data:` dan kredensial terbenam. |
| [`app/src/components/studio/studio-files-pane.tsx`](../app/src/components/studio/studio-files-pane.tsx) | Menambah pelayaran folder (`dir` state, butang `Up` & `Root`), mengekalkan konteks folder semasa apabila menekan `Back to files`, memaparkan saiz fail, dan menambah pautan muat turun terkawal (`/api/computers/:botId/files/download`). Semua panggilan masih melalui laluan berpandu polisi `ComputerGateway`. |
| [`app/src/components/studio/studio-browser-pane.tsx`](../app/src/components/studio/studio-browser-pane.tsx) | Mengekalkan sekatan pengambilalihan eksplisit (*Take control* dahulu sebelum membuka tab/URL) serta memaparkan mesej status panduan apabila butang `Open in new tab` / `Open browser` belum boleh ditekan. |
| [`app/src/components/studio/studio-stage.tsx`](../app/src/components/studio/studio-stage.tsx) | Memisahkan kunci komponen (`key`) kepada `agentId` pada `StudioStageInner` dan `parentChannelId` pada `StudioSideChat`, supaya tab `Browser`/`Files`/`Terminal` dalam `/studio` tidak ter-reset apabila mesej chat pertama mencipta ID channel baharu. |
| [`app/src/components/studio/studio-side-chat.tsx`](../app/src/components/studio/studio-side-chat.tsx) | Menambah pengepala ringkas dan butang `New side chat` pada side chat aktif supaya pengguna boleh memulakan soalan sampingan baharu pada bila-bila masa sambil mengekalkan pengasingan kunci `sideChatKey` dan semakan `validSideChannel`. |
| [`app/src/components/channels/composer/composer.tsx`](../app/src/components/channels/composer/composer.tsx) | Menambah penanda `data-parking` dan `title` pada butang hantar ketika mod beratur (`queueWhileBusy`) tanpa mengubah `aria-label` sedia ada (`"Queue message"` / `"Send message"`). |
| [`app/src/routes/_authed/_app/channel/$channelId.tsx`](../app/src/routes/_authed/_app/channel/$channelId.tsx) & [`app/src/components/studio/studio-canvas.tsx`](../app/src/components/studio/studio-canvas.tsx) | Mengekalkan sambungan butang `Workspace` dalam chat terus kepada `StudioStage` (`DetailPanel` 460px) dan pemadanan `parentChannelId` dalam `/studio`. |

---

## 2. Pengesahan Ujian Terpilih

Jalankan dari akar `GangNiagaBot/`:

```powershell
bun test app/tests/studio-files-pane.test.tsx app/tests/studio-side-chat.test.ts app/tests/studio-side-chat-flow.test.tsx app/tests/admin-and-studio-ui.test.tsx app/tests/bot-browser.test.tsx app/tests/composer-queue-attachments.test.tsx app/tests/detail-panel.test.tsx
```

Catatan batas semasa:
- `bun x tsc -p app/tsconfig.json --noEmit` masih melaporkan ralat sintaks JSX sedia ada (*pre-existing*) pada `app/src/components/automation/workflow-editor.tsx`, `app/src/components/library/extraction-review.tsx`, dan `app/src/components/library/library-page.tsx` daripada kerja consolidation yang sedang berjalan. Tiada ralat TypeScript atau Biome pada fail `studio/*`, `channel/$channelId.tsx`, atau `composer.tsx` yang diubah suai.
- Pengesahan ini menggunakan ujian unit/komponen DOM tempatan (*mocked fetch*); ujian pelayar E2E berautentikasi penuh dengan kontena `agent-computer` aktif masih belum dijalankan.

---

## 3. Hubungan dengan OpenBot Consolidation & Baki Kerja Seterusnya

Jangan duplikasikan subsistem apabila meneruskan kerja daripada [`HANDOFF-OPENBOT-IMPLEMENTATION-2026-11-18.md`](./HANDOFF-OPENBOT-IMPLEMENTATION-2026-11-18.md):

1. **Workspace Files vs Library (`F03`):**
   - `StudioFilesPane` ialah paparan langsung fail dalam kontena komputer Bot (`/api/computers/:botId/files/*`).
   - [`HANDOFF-OPENBOT-IMPLEMENTATION-2026-11-18.md`](./HANDOFF-OPENBOT-IMPLEMENTATION-2026-11-18.md) (`F03`) membina **Library** organisasi/lampiran channel. Kekalkan kedua-duanya berasingan dari segi punca data (*source of truth*), tetapi boleh pautkan dari Library apabila fail berasal daripada komputer Bot.
2. **Isolasi Channel `Side Chat` di Sidebar (Pilihan Lanjutan):**
   - Buat masa ini `StudioSideChat` mencipta channel melalui `POST /api/channels` supaya serasi tanpa migrasi skema baharu. Jika pengguna mahu perbualan side chat tidak muncul dalam senarai channel utama di `AppSidebar`, tambah medan eksplisit pada skema `channels` melalui migrasi hadapan (`drizzle-kit`) serta tapis di `server/src/channels/routes.ts` dan semak dengan ujian integrasi PostgreSQL.
3. **Cadangan Produk SME & UX Daripada Perbualan ChatGPT (Belum Dibina):**
   - **S1 — Simulasi Sebut Harga & Semak Janji Pelanggan (`sales` / `customer-success`):** Semakan draf janji penghantaran/refund terhadap rekod pesanan berstruktur (*code-first*, dan `Choice` hanya untuk bahasa tak berstruktur) dijajarkan kepada task **`I01` (`X03`)** serta enjin **`server/src/approvals/`** yang diikat pada *revision/hash* sebut harga — jangan cipta sistem kelulusan kedua.
   - **S2 — UX Approval Disclosure & Bot Card Quick Starters:** Jika ingin meringkaskan kad [`inline-approval.tsx`](../app/src/components/approvals/inline-approval.tsx) kepada `[Benarkan sekali] [Tolak]` + spoiler pilihan lain, kemas kini kontrak [`decision-card.tsx`](../app/src/components/decisions/decision-card.tsx) (pintasan `1–9`/`Enter`) dan [`app/tests/task-approval-buttons.test.tsx`](../app/tests/task-approval-buttons.test.tsx) serentak.
