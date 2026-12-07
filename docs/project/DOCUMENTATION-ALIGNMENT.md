# Audit penyelarasan dokumentasi

**7 Disember 2026 (MYT).** Semakan repository GangNiagaBot pada asas calon PR #11, f136298. Ini rekod skop dokumentasi, bukan resit penerimaan produk atau keizinan deploy.

## Skop dan kaedah

Inventori sebelum perubahan: **568 Markdown/MDX dijejak Git**. Daripadanya, 500 berada di bawah docs/project/: 45 dokumen aras atas, 240 bukti, 186 handover, 14 rujukan, 10 ADR dan 5 templat. Lagi 68 berada di luar docs/project/. Inventori hanya meliputi repository ini, bukan fail tempatan tidak dijejak, vault atau repository saudara.

Semua fail dijejak disaring mengikut kelompok istilah yang bertindih. Bilangan padanan ini digunakan untuk menentukan bacaan lanjut, bukan mengesahkan setiap kenyataan:

| Kelompok | Fail sepadan |
| --- | ---: |
| Release / deployment | 256 |
| Bahasa / roster / sidebar | 45 |
| Handoff / Boardroom | 270 |
| MCP / Gemini | 60 |
| Pemasangan mobile | 6 |
| Creative Studio | 37 |

## Dokumen dan autoriti

| Kelas | Cara pengendalian |
| --- | --- |
| Muka masuk pembaca | README repo dan [handbook](../handbook/README.md) menerangkan produk. [Status ciri](../handbook/status.md) ialah rujukan pembaca bagi skop yang disahkan, calon dan perkara belum terbukti. |
| Panduan kejuruteraan aktif | [START-HERE](START-HERE.md), [SESSION-PROMPT](SESSION-PROMPT.md), [HANDOVER](HANDOVER.md) dan [checklist](RELEASE-CHECKLIST.md) membezakan kerja semasa daripada bukti sejarah. [Board](kanban.json) kekal autoriti tugasan. |
| Panduan skop | [Bahasa dan roster](../handbook/everyday-use.md), [UI acceptance](UI-SURFACE-ALIGNMENT.md), [Android](ANDROID-PWA.md), [pelan CEO](CEO-ORCHESTRATION-PLAN.md) dan [Company Brain](COMPANY-BRAIN.md) merujuk had bukti terkini tanpa mengubah keputusan produk. [Konsep semasa](CURRENT-PRODUCT-CONCEPT.md) membezakan tujuan produk daripada status deploy. |
| Rujukan lama | [Panduan operasi 29 November](../GANGNIAGA.md), bukti, handover bertarikh, ADR, snapshot upstream dan semakan vendor dikekalkan; jangan gunakan semula angka atau arahan bertarikh sebagai keadaan kini. |
| Fail dilindungi | Perlembagaan, kontrak seni bina, reka bentuk dan fail yang disenaraikan dalam contract-lock.json kekal byte-identical. Jangan menukar digest, status card, ID skop atau bukti lama untuk membetulkan copy. |
| Penerbitan | Guna senarai halaman yang dibenarkan daripada handbook sahaja. Dokumen engineering, nota operasi, Obsidian, fail konfigurasi sebenar dan keseluruhan direktori docs/project/ bukan bahan eksport awam. |

PWA produksi, pemasangan Android pada preview, binaan calon UI, laporan model tempatan dalam staging, kesiapsiagaan MCP/OAuth dan ujian produksi ialah tahap bukti yang berbeza. Setiap kemas kini status mesti merekodkan skop dan revisi sasaran, dan mesti disokong CI serta pemerhatian deployment apabila menulis bahawa sesuatu sudah live.

## Semakan perubahan

Bandingkan diff dengan revisi asas dan kekalkan sejarah. Jalankan pemeriksaan projek dan semak pautan baharu terhadap fail sedia ada. Jalankan pemeriksaan penerbitan terhadap senarai fail handbook, bukan keseluruhan direktori docs/. Inventori dan audit ini tidak menggantikan pengujian peranan, sambungan sebenar, pemulihan data atau release gate.
