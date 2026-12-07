# Panduan pembangun

Panduan ini untuk pembangun yang sudah ada akses kepada repo dan ruang ujian. Jika hanya mahu guna produk, lihat [Mula guna GangNiagaBot](quickstart.md).

## Pemeriksaan awal

Jalankan dari akar repo menggunakan versi Bun dalam `package.json`. Perintah di bawah tidak memerlukan login produksi atau API model berbayar:

```sh
bun install --frozen-lockfile
bun run format:check
bun run lint
bun run typecheck
node docs/project/check-project.mjs --self-test
```

Ujian terpilih yang tidak memerlukan pangkalan data boleh dijalankan mengikut fail:

```sh
bun test app/tests/user-preferences.test.tsx
bun test app/tests/living-gang-panel.test.tsx
bun test tests/no-composio-in-user-copy.test.ts
```

Ujian modul yang mengganti fungsi global mungkin perlu proses berasingan seperti dalam contoh. Laporan struktur projek menyemak kontrak fail, bukan penerimaan produk.

## Binaan web GANGNIAGA

Pada shell POSIX, gunakan perintah sepadan dengan konfigurasi binaan web:

```sh
TENANT_PACKAGE_DIR=../examples/gangniaga bun --no-env-file run --filter app build
```

Untuk menjana konfigurasi tenant sebelum ujian UI:

```sh
TENANT_PACKAGE_DIR=../examples/gangniaga bun run generate:app-config
```

Tetapan tenant boleh mengubah penjenamaan dan jangkaan ujian. Laluan tenant itu relatif kepada ruang kerja pilihan yang menentukannya. Jangan sunting fail konfigurasi terjana secara manual.

## Setup pembangunan dan data ujian

- Kerja pada branch atau worktree khusus. Gunakan konfigurasi contoh repo sebagai rujukan; simpan nilai sebenar secara peribadi. Jangan mengisi kunci contoh di produksi.
- `bun run dev` memulakan web dan pelayan pembangunan. Ia tidak dengan sendirinya melengkapkan PostgreSQL, pekerja, model atau komputer bot. Pengendali pemasangan mengesahkan prasyarat dan runtime pilihan dahulu.
- Ujian integrasi guna pangkalan data boleh lupus melalui `TEST_DATABASE_URL`, dengan migrasi daripada revisi yang sama. Jangan guna sambungan produksi. Jalankan `bun run test:ci` selepas prasyarat bagi skop suite dipenuhi.
- Asingkan konfigurasi web daripada pelepasan API. Binaan web yang boleh dibuka bukan alasan untuk jalankan migrasi atau mengemas kini backend tanpa gerbangnya sendiri.

## Semakan sebelum merge

1. Semak diff dan tetapkan had skop. Tambah ujian yang membezakan akses dibenarkan dengan akses ditolak.
2. Uji laluan pada saiz mobile dan desktop serta tetapan bahasa yang terlibat. Jangan hitung alihan ke halaman log masuk sebagai kejayaan bagi halaman sasaran.
3. Sahkan CI dan preview untuk SHA yang hendak dilepaskan; jika SHA berubah, semak semula. Bezakan ujian fixture, ujian sebenar di staging dan ujian produksi.
4. Selepas pelepasan, sahkan binaan yang benar-benar dilayan oleh domain dan catat bukti tepat. Rancang pemulihan sebelum membuat perubahan yang mempengaruhi data atau backend.

[Muka utama dokumentasi](README.md) · [Seni bina dan sempadan akses](architecture.md)
