# P0 — YouTube RM5,000/RM0 baseline audit (Kemas kini)

**Sumber:** `docs/project/CEO-ORCHESTRATION-PLAN.md` §6–7  
**Repo/cabang:** `D:\ChatGPT\GangNiaga\GangNiagaBot`, branch `implementation/openbot-consolidation-acp`, HEAD `92e0037062505ec6b694c57017bef9f214c65182`.  
**Kehigian tempatan:** banyak fail terkubah dan tidak ditambah (lihat `git status --short`); tiada komit, tiada pantingan, tiada reset credential, tiada sentuhan DB luar, tiada restart fleet dalam P0 ini.  
**Direkod:** 2026-11-29T00:28:15+08:00 (transkrip diambil melalui API) / 2026-11-28T15:56 UTC (semakan awal).

## 1. Semakan papan dan pemilik aktif
P0 ialah fasa pelan CEO, bukan kad kanban. Kad aktif yang boleh bertindih pada papan kanban live:

- `FIX-09` — `in_progress`, pemilik `kilo-manual`, jalur `agent-computer/**`, `docs/project/**`.
- `MDV-01.3`, `MDV-01.4`, `MCR-01.3`, `MCR-01.6` — `ready`, pemilik `kilo-fleet`, bergantung pada `MEX-02`.

P0 tidak menyentuh kad ini dan tidak menyingkap status kad. `check-project.mjs --self-test/--board`: STRUKTUR PASS (207 rekord ciri, 169 kad). Ini bukan pemeriksaan produk.

## 2. Pelarian preview tempatan (semula hidup sahaja)
Hidupkan hanya servis tempatan yang hilang dengan konfigurasi launcher `start-local-stack.ps1` (tidak gunakan semuanya kerana port 3010 sudah hidup):

| Servis | Port | PID | Catatan |
|---|---|---|---|
| app (sudah hidup sebelum P0) | 3010 | — | Dijaga, tidak di-restart |
| server | 3001 | 9148 | Diulang dengan `DATABASE_URL` ke preview DB tempatan (Podman `gn-fix07-pg-01a20877`, 127.0.0.1:55439/gn_local_preview); kredensial tidak dicetak |
| agent-computer | 4100 | 30528 | Diulang, `PORT=4100`, `COMPUTER_BIND=127.0.0.1` |
| Preview DB (Podman) | 55439 | — | `running`, IP 10.88.0.2 |

Pemetaan env: `.env` dimuat melalui launcher (`Apply-Environment`), kemudian `DATABASE_URL` ditimpa ke preview tempatan; `OPENBOT_LOCAL_PREVIEW_COMPANY_ID=comp_gangniaga_hq`. Seeder `scripts/seed-local-preview.ts` dijalankan idempoten (`LOCAL_PREVIEW_DATABASE_URL` dipaksakan, `--no-env-file`): `{"ok":true,"companyId":"comp_gangniaga_hq",...}`.

Verifikasi serasi:
- `GET http://127.0.0.1:3001/api/access-context` → HTTP **200**, `{ok:true, actor: dev-local-user (admin), scope personal}`.
- `GET http://127.0.0.1:3010/api/access-context` → HTTP **200** (sama). Aplikasi + API serasi dengan preview DB tempatan.
- Sebelum pelarian: server gagal berniaga (`PostgresError: password authentication failed for user "test"` terhadap DB luar), 3001 connection refused, 3010 /api/access-context 500.

## 3. UI General Assistant — brief dihantar tepat sekali
**Waktu dihantar:** 2026-11-29T00:21:50.243+08:00  
**Isi (tepat sekali, sekali sahaja):**

> Cadangkan cara menjana sekurang-kurangnya RM5,000 sebulan daripada iklan YouTube. Modal tunai tambahan RM0. Guna kemampuan sedia ada.

**Laluran:** Pautan "GangNiaga General Assistant" (`/channel/new?agent=general-assistant`) → channel `channel_fceebf6a-80ba-4d72-8962-30485d7c929b` → thread `020d24f9-fd15-8c8f-a51d-201695b11947`, model `minimaxai/minimax-m3.1-flash`, agen `general-assistant`.  
**Pemilik identiti:** dev-local-user (admin, single-user mode), sesuai akses setara owner dalam persekitaran pilot.

Tiada percubaan penghantaran kedua (hormati "tepat sekali"). Jika sebarang dispatch ragu, transkrip telah disemak melalui API sebelum setiap pertimbangan retry.

## 4. Jawapan pertama dan transkrip satu giliran (UI hingga hasil)
Transkrip lengkap diambil melalui `GET /api/copilotkit/threads/020d24f9-fd15-8c8f-a51d-201695b11947/messages?agentId=general-assistant` pada 2026-11-29T00:28:15+08:00.

**Mesej pengguna** (id `57f7d322-0396-43ef-a092-031abe25e9ba`, role user): brief §6 di atas.

**Jawapan assisten pertama** (id `595b91e3-6161-450b-9427-9d3724121995`, role assistant):

> Saya mula dengan menyemak apa yang sudah ada dalam akaun Commerce anda dan mencari data terkini (syarat monetisasi YouTube, kadar RPM/CPM Malaysia, dan program afiliasi) supaya angka dalam pelan ini boleh disahkan.

Panggilan tool yang berikutnya: `mcp__commerce-marketing__commerce_list_staged` (kind all), `mcp__parallel__web_search` (YouTube YPP syarat 2026, RPM/CPM Malaysia, affiliate).

**Progres assisten lanjutan** (belum gabungan akhir):
- `aitxt-mjniKcwrnYaRswmNM5mBpP3e`: "Skor kemasukan YPP semasa dan perubahan 1 Feb 2027 sudah disahkan. Sekarang saya cari kadar RPM/CPM sebenar untuk Malaysia dan kadar komisen afiliasi tempatan supaya sasaran views dapat dikira dengan angka yang boleh disahkan."
- `aitxt-uVFCUl3T1TMj3mqLepqWFK5T`: "Data asas siap: kadar bacaan RPM sebenar...-short RPM, dan syarat YPP. Saya kini semak butiran niche dan inventori produk sedia ada untuk meng groundwork pelan ini."
- `aitxt-9tzDyIaplP9Q56e8bLNfHHtM`: "Angka kunci sudah masuk: RPM spectators Malaysia hanya USD 0.87 per 1,000 views, manakala Singapura USD 4.22 dan Australia USD 6.41 — jadi lokasi audiens adalah tuas utama. Saya semak butiran niche dan inventori produk sedia ada untuk meng groundwork pelan ini."

**Data yang dikumpulkan bot (soalan niche/angka):**
- Syarat YPP: 1,000 pelanggan + 4,000 jam layak dalam 12 bulan, atau 1,000 pelanggan + 10 juta tontongan Shorts layak dalam 90 hari; dari 1 Feb 2027 pemohon baru 8,000 jam/365 hari atau 20 juta Shorts/90 hari.
- RPM Malaysia (Dynamoi, Nov 2025–Nov 2026): USD 0.87/1,000 views (≈USD 870/1 juta views), CPM USD 1.56; ranking 37/83 pasaran.
- Shorts RPM: USD 0.02–1.48/1,000 views (≈3–14% long-form).
- Afiliasi tempatan: Shopee 3–10%, Lazada 2–8%, Amazon Associates 1–10%, TikTok Shop 5–20%.

**GABUNGAN AKHIR / SARAN PELAN: BELUM DITERIMA.** Transkrip berakhir pada keputusan tool (katalog shopping kosong 0 hasil; Google Drive ditolak akaun belum disambung; fetch Dynamoi Malaysia selesai) tanpa mesej assisten penutup yang merumuskan pelan RM5,000/bulan.

## 5. Masa respons
- Mesej dihantar: 2026-11-29T00:21:50.243+08:00.
- Respons assisten pertama muncul dalam masa tunggu (status "Thinking" → awaljawapan dalam saat).
- **Waktu tamat / gabungan akhir: belum direkod** — respons tidak tamat (tiada mesej penutup assisten dalam transkrip).

## 6. Jejak room/thread yang selamat
- Channel: `channel_fceebf6a-80ba-4d72-8962-30485d7c929b` (`/channel/channel_fceebf6a-80ba-4d72-8962-30485d7c929b`)
- Thread: `020d24f9-fd15-8c8f-a51d-201695b11947`
- Agen: `general-assistant` (GangNiaga General Assistant), akses publik, pemilik `team-lead-gangniaga` (preview).

## 7. Gap dan halangan (catat tepat)
1. **Hasil akhir tidak terbuka semula:** gabungan akhir pelan YouTube RM5,000/bulan belum diterima dari assisten. Transkrip berhenti pada keputusan tool, tidak ada jawapan penutup. P0 kriteria "hasil boleh dibuka semula" **belum dipenuhi sepenuhnya** untuk canduan akhir.
2. **Laluran real-time putus:** WebSocket `ws://127.0.0.1:3001/api/channels/events` ditutup sebelum hubungan terbentuk (console warn); `GET /api/copilotkit/threads/.../messages` pada peramban `net::ERR_ABORTED`; UI papar "Couldn't load earlier messages. You can keep using this conversation." API tetap mengembalikan transkrip (pulihan melalui API).
3. **Akaun tidak tersambung:** Google Drive ditolak (`connect-app` google-drive belum disambung); katalog shopping GangNiaga `count: 0` (tiada inventori untuk groundwork pelan).
4. Respons yang tersedia ialah jawapan awal + progres risikan sahaja, bukan saran pelaksanaan.

## 8. Matriks fungsi P0 (kemas kini)
| Perkara | Titik mulanya | Status | Bukti ujian |
|---|---|---|---|
| Pintu masuk cepat | `app/src/lib/fast-lane.ts`, `server/src/fast-lane.ts`, `shared/fast-lane.ts` | Tersedia, kod sahaja | 17 ujian lulus |
| Composer saluran cepat | `app/src/components/channels/channel-chat.tsx:1548` | Tersedia, kod sahaja; aliran pelayar diuji parsial (hantar berhasil, respons tidak tamat) | 1 brief dihantar |
| General Assistant channel | `/channel/new?agent=general-assistant` | Diuji via UI | channel `channel_fceebf6a...` |
| Bot-to-bot handoff | `server/src/agents/handoff.ts` | Tersedia, kod sahaja | Board F01/F08 verified |
| Kelulusan | `server/src/approvals/service.ts` | Tersedia, kod sahaja | Board SEC-01 verified |
| Capaian hasil/ulangbuka | `server/src/channels/attachments.ts`, `app/src/components/channels/channel-work.tsx` | Tersedia, kod sahaja; **ulangbuka gagal melalui UI** (history muat gagal) | API pulihkan transkrip |
| Cadangan Rencana RM0 / YouTube | Tiada padanan `plan`/`YouTube`/`iklan` | **Jurang** (belum ada capaian) | `rg` tiada padanan |

## 9. Cadangan fast-lane terdahulu — TANDANYA BELUM DISOKONKAN
Usulan P1 sebelumnya (tambah perintah fast-lane `plan <topik>` ke `shared/fast-lane.ts`, `server/src/fast-lane.ts`, `app/src/lib/fast-lane.ts`) **dianoterikan sebagai belum disokong dan tidak akan diimplementasikan dalam P0/P1 ini**. Tiada perubahan kod P1, tiada ubah board, tiada dakwaan side effect tanpa bukti. P1–P5 anggaran ditangguhkan hingga baseline P0 (jawapan akhir + ulangbuka) direkodkan.

## 10. Handoff ringkas — status akhir P0
- **Fasa/kad/pemilik:** P0 (audit & baseline), bukan kad kanban; checkout `implementation/openbot-consolidation-acp` @ `92e0037062505ec6b694c57017bef9f214c65182`, working tree kotor.
- **Disahkan:** preview tempatan hidup (server 3001 PID 9148, app 3010, agent-computer 4100 PID 30528, DB 55439); `/api/access-context` HTTP 200 pada server dan app; seeder preview idempoten lulus; brief §6 dihantar tepat sekali ke General Assistant; transkrip satu giliran dipulihkan melalui API (channel `channel_fceebf6a...`, thread `020d24f9...`).
- **Penerimaan:** hantar UI = lulus; jawapan pertama = diterima (awal + progres risikan); gabungan akhir pelan RM5,000/bulan = **belum diuji / tidak tersedia**; ulangbuka hasil via UI = **gagal** (WebSocket gagal, history muat gagal).
- **Keputusan:** lanjut P1 **tidak lagi disarankan sekarang** (cadangan fast-lane ditandai belum disokong). Tindakan seterusnya: (a) pastikan assisten menyampaikan gabungan akhir atau sebutkan respons tidak lengkap sebagai blocker P0, (b) perbaiki laluran WebSocket/history channel sebelum P5 rollback-comparison, (c) anggaran P1–P5 hanya selepas baseline P0 lengkap.
- **Pid/port yang dimulakan P0 ini:** server PID 9148 port 3001, agent-computer PID 30528 port 4100 (app 3010 sudah hidup, tidak di-restart); preview DB Podman port 55439.
