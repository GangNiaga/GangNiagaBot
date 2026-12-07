# Seni bina dan sempadan akses

GangNiagaBot menggabungkan antara muka web, API dan pekerja tugasan. Antara muka boleh sihat walaupun fungsi yang memerlukan runtime belum tersedia. Semak setiap laluan kerja, bukan hanya halaman utama.

```text
Pengguna → Web / PWA → API dan identiti → barisan tugasan / pekerja
                           ↓                         ↓
                   PostgreSQL dan audit       runtime bot dan alatan
                           ↑                         ↓
                      Boardroom ← Room Projek ← draf atau hasil
```

Rajah ini menerangkan tanggungjawab komponen, bukan topologi hos atau jaminan semua sambungan aktif.

| Lapisan | Apa yang dilakukan | Apa yang tidak dibuktikan |
| --- | --- | --- |
| Web / PWA | Memaparkan UI, bot, ruang kerja dan keputusan. | Halaman terbuka tidak membuktikan kerja berakhir atau login berjaya. |
| API, data dan identiti | Memeriksa akses, menyimpan projek, cadangan, keputusan dan jejak audit. | Respons kesihatan OK bukan keputusan ujian bagi setiap pengguna. |
| Pekerja dan runtime | Mengendalikan tugas, giliran bot dan penggunaan alatan yang tersedia. | Model, komputer, suara dan penyedia luar memerlukan konfigurasi dan bukti berasingan. |
| Boardroom | Membentangkan cadangan serta keputusan manusia bagi versi tertentu. | Penerimaan laporan sahaja tidak memberi kelulusan pelaksanaan, wang atau penerbitan. |

## Edisi dan siapa boleh berbuat apa

- **Team:** ruang kerja organisasi dengan identiti pengguna. Tetapan pentadbir, polisi edisi, hak akaun dan geran bot bersama-sama menentukan apa yang disediakan.
- **Personal:** pilihan pemasangan untuk seorang pengguna pada peranti sendiri. Ia tidak sama dengan Team, bukan cara menggunakan produksi tanpa log masuk, dan tidak menawarkan menu pentadbir Team.
- **Bot:** menjalankan kerja dalam skop pengguna serta geran yang sah. Peranan dalaman atau penjenamaan **THE BOSS** tidak memberi akses automatik ke data semua orang.

## Empat perkara yang sering disamakan

1. **Sambungan** menyediakan laluan kepada servis.
2. **Kemahiran** menerangkan cara melaksanakan kerja.
3. **Geran** membenarkan bot menggunakan alatan tertentu.
4. **Kelulusan** membenarkan tindakan yang diterangkan, dalam had yang dipaparkan.

Contoh: kemahiran laporan boleh wujud tanpa sambungan Drive, dan sambungan Drive bukan izin untuk berkongsi fail. Cipta draf terlebih dahulu; semak akaun, penerima dan skop sebelum memberi kelulusan. Asingkan data operasi daripada contoh dan ujian. Obsidian, jika digunakan oleh pasukan, berfungsi sebagai rujukan dan log keputusan; ia bukan pangkalan data transaksi apl atau bukti pelaksanaan dengan sendirinya.

[Muka utama dokumentasi](README.md) · [Panduan pembangun](developers.md)
