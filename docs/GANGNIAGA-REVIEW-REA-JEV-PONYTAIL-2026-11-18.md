---

# 🔍 Review GangNiagaBot (D:\ChatGPT\GangNiaga\GangNiagaBot) — REA + JEV + Ponytail

HUD: `[ █ █ █ █ █ ] 100%` — Tiga lane selesai. Tiada kod diubah.

## 🎯 Sasaran (terverify via probe)
- `D:\ChatGPT\GangNiaga\GangNiagaBot` ✅ wujud
- Bun monorepo (`gangniagabot` v1.0.1), workspaces: `app`, `server`, `worker`, `shared`, `toolkit`, `extension`, `desktop`, `mobile`
- Enterprise Autonomous Business OS / Multi-Agent Workforce Platform (OpenBot-based, AG-UI, Supabase PG17, Hono/Bun)
- `.env` wujud pada cakera (rahsia, gitignored) — **isi tidak dibaca/divulgasikan**
- Tidak ada zip release. `app/dist` wujud (build output, `**/dist/` gitignored)

---

## Lane 1 — Ponytail Review (betul, selamat, beban, ujian, ringkas)

**Apa yang kodbase ini buat:** Pelayan API Hono/Bun (port 3001) yang mengurus identity (Better Auth: Google/Entra/Okta/SAML), Bot lifecycle, tools/computer policy, approvals, audit, lejar pembayaran B2B (Stripe/DuitNow/FPX), dan persekitaran komputer kotak pasir (Docker/Podman/Kiri) untuk ejen AI. Extension + desktop + mobile sebagai surface tambahan.

### 🔴 Must fix

1. **`NODE_ENV` trailing-space bug di `server/src/config.ts` (L563-568).** `isProduction()` guna `optional(...)` yang trim, tetapi gate laluan enkripsi membanding `environment.NODE_ENV` mentah. `NODE_ENV=production ` (dengan spasi akhir, tak nampak dalam fail env) akan lolos satu gate tetapi gagal gate lain — suatu deployment boleh di-enkripsi dengan laluan contoh awam tanpa realized. → Sama-kan kedua-dua gate pada `isProduction()` yang sudah trim.
2. **`release-policy.json` menyatakan `rollbackCompatible: false`.** Satu upgrade gagal = pulih dari backup, tidak boleh rollback befar. Risiko operasi tinggi untuk produk enterprise. → Naikkan menjadi `true` atau dokumentasikan prosedur pulih paksa.
3. **`app/dist` wujud di cakera.** Build output boleh tertimpa/tercommit sekiranya `.gitignore` tidak dihormati pada semua pelarian CI. → Pastikan CI menjalani `git status --porcelook` after build dan blok jika dist tertangkap.
4. **`dev-actor.ts`: `DEV_ACTOR` id tetap (`dev-local-user`).** Dalam single-user mode semua permintaan dijulang sebagai satu administrator dengan id tetap — betul untuk laptop tunggal, tetapi berbahaya jika `OPENBOT_SINGLE_USER=true` nyalahidupkan pada mesin yang dijangkai orang lain. `config.ts` sudah tolak public URL, tapi peringatan private network hanya `console.warn`. → Ubah peringatan LAN menjadi penolakan atau paksa operator menandakan secara eksplisit.

### 🟡 Should fix

5. **Readiness panel menandai semua item `available` tanpa probe** (`docs/GANGNIAGA-REVIEW-2026-11-18.md` finding #1, `app/src/lib/admin/feature-readiness.ts`). Katalog fitur ≠ health check. → Tukar kepada `not_checked` atau tambah probe/receipt.
6. **Chat Studio menampilkan reply/langkah `completed` tanpa memanggil model** (`studio-canvas.tsx:177`, finding #2). Tampak sebagai operasi sebenar. → Sambungkan execution flow atau label demo.
7. **Brand badge statik** (`8 MCP SERVERS • 15 SKILLS • FULLY LOADED`, `gangniaga-brand.tsx`, finding #5). Angka perlu daripada katalog/runtime. → Susun dari sumber sebenar.
8. **Typecheck rumah belum hijau** — ketidakpadanan `string | undefined` vs `string | null` pada homepage, fixture `CatalogueItem`/`PluginServer` tidak sepadan (finding #6). Jangan sembunyikan dengan cast. → Baiki kontrak fixture dan nilai kosong.
9. **Dokumentasi brand bercanggah** — `app/PRODUCT.md` masih pakai palette CopilotKit lavender/mint, sementara keputusan semasa ialah brand oren (finding #7). → Sediakan ulang PRODUCT.md.

### 🟢 Nice to have

10. `studio-stage.tsx` vision ialah canvas simulasi (finding #3) — label sebagai simulation unless stream transport sebenar tersedia.
11. Diff/terminal Studio menggunakan `MOCK_DIFF_FILES` dan senarai tetap (finding #4) — guna nama "Status console" / "Example diff" sehingga backend nyata tersedia.

**Verdict: fix 1, 2, 4 dulu.** (1 adalah celah konfigurasi halus; 2 adalah risiko operasi; 4 adalah kontrol akses.) Lainnya boleh diurus dalam satu sprint pembersihan.

---

## Lane 2 — JEV / TypeSafe System-1

**Keterbalesan tegas:** TypeSafe/JEV **tidak terpasang** dalam projek ini. Grek menyeluruh untuk `typesafe|jev|TypeSafe|JEV` hanya jumpa:
- `docs/GANGNIAGA-REVIEW-2026-11-18.md:79` — TypeSafe live docs dibaca untuk memahami primitive judgments, tetapi **tiada provider/dependency dipasang dan tiada TypeSafe execution didakwa**.
- `mobile/package-lock.json:1670` — incidental (`...JEVTqRN...` dalam hash integrity, tidak relevan).

Tiada `typesafe_sdk` di `package.json`, tiada `TYPESAFE_API_KEY` penggunaan, tiada primitif `Choice`/`Score`/`Noul`, dan tiada panggilan JEV dalam kod server/client. Jadi **penilaian System-1 secara langsung tidak dapat dijalankan** — tidak ada apa-apa untuk di-rate.

**Apa yang bermakna ini:** Kod ini bergantung kepada CopilotKit Intelligence (`@copilotkit/runtime/v2`, `CopilotKitIntelligence`, `IntelligenceAgentRunner` di `server/src/index.ts`) untuk keputusan ejen, bukan JEV. Jika tujuan ialah menambahkan JEV sebagai lapisan keputusan mikro (routing, overlay classification, goal verification), perkara berikut diperlukan:
1. Pasang `@typesafe/sdk` (atau SDK terkini).
2. Tetapkan `TYPESAFE_API_KEY` di `.env` (jangan commit).
3. Bangun `JevLayer` yang serupa dengan WebBridge (`jev-layer.js` yang sudah ada di repositori WebBridge yang anda review semalam) — dengan degraded-mode heuristik <50ms jika API offline.
4. Daftarkan jalur JEV di `server/src/config.ts` dan panggil daripada `approvals/` atau `computer/policy.ts`.

Sekarang: **JEV lane = tidak ada data untuk dinilai; tiada sebarang penilaian JEV dibuat atas kod ini.** Jangan buat upaya penilaian palsu.

---

## Lane 3 — REA (artefak vs sumber)

Per panduan REA: untuk repositori sumber biasa, gunakan alat repositori biasa. Tiada zip/release artefact untuk diekstrak dan dibandingkan — output REA adalah observasi pada source tree itu sendiri:

| Item | Observasi | Status |
|---|---|---|
| Release artefact (zip/dist terpakai) | Tiada fail `.zip` di root. `app/dist` wujud (build output); `server/dist`, `worker/dist`, `toolkit/dist`, `extension/dist` tiada. | `app/dist` ada tetapi gitignored — bukan artefak terpakai yang boleh dibandingkan |
| `.env` | Wujud pada cakera, mengandungi rahsia sebenar | Gitignored ✅, isi tidak dibaca |
| Build artefacts Python | `__pycache__` di `shared/` dan `tests/` (agent paket Python di-compile pada mesin) | Gitignored ✅ |
| Source tree | Lengkap: `server/src`, `shared/*`, `app/src`, `extension/src`, `toolkit/src` | Sumber adalah kebenaran tunggal |
| `release-policy.json` | v1.0.2, DB migration 0077→0090, `rollbackCompatible: false` | Dokumen kebijakan, bukan kod |

**Kesimpulan REA:** Tidak ada artefact terpakai untuk dibandingkan terhadap source — source tree adalah satu-satunya kebenaran. Tiada ketidakpadanan release-vs-source untuk dilaporkan (berbeza dengan WebBridge sebelum ini yang had masalah zip). Namun, `rollbackCompatible: false` dalam kebijakan rilisan adalah observation yang berimplikasi operasi.

---

## 🔐 Keselamatan ringkas (rahsia tidak ditunjukkan)

- ✅ `config.ts`: tolak production dengan laluan contoh `KEY_ENCRYPTION_KEY`; tolak published dev secrets (`COMPUTER_TOKEN`, `SUPERVISOR_TOKEN`, `WORKER_SHARED_SECRET`, DB password `openbot`) jika dijangkai lebih jauh dari mesin.
- ✅ `singleUserAllowed`: tolak single-user (semua permintaan = admin) dengan public URL.
- ✅ `reachOf()`: klasifikasi loopback/private/public alamat, unparseable dihiraukan sebagai public.
- ✅ `recorder-masking.ts`: PII masking di browser sebelum apa-pa pun melawannya (service worker, content script, MAIN-world, offscreen, Bun); DOM-free, import-free.
- ⚠️ `NODE_ENV` trailing-space (L563-568) — celah konfigurasi halus (lihat Must fix #1).
- ⚠️ `.env` pada cakera — pastikan backup dan tidak pernah di-commit.
- ⚠️ `rollbackCompatible: false` — risiko operasi upgrade.

---

## ✅ Langkah seterusnya (urutan)

1. Sama-kan gate `NODE_ENV` di `config.ts` kepada `isProduction()` (trim kedua-dua).
2. Ubah `release-policy.json` `rollbackCompatible` kepada `true` atau dokumentasikan prosedur pulih paksa.
3. Pastikan CI gagal jika `app/dist` atau fail gitignored lain tertangkap selepas build.
4. Tukar peringatan single-user LAN daripada `console.warn` kepada penolakan atau acknowledge eksplisit.
5. Selesakan findings Ponytail #5–#11 (readiness probe, Studio demo label, brand badge, typecheck, dokumentasi brand).
6. (JEV) Jika mahu JEV: pasang TypeSafe SDK, tetapkan kunci, bina `JevLayer`, daftarkan di config.

Perlu saya bantu usapkan fixing mana-mana item ini?