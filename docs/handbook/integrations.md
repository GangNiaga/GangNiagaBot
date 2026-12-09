# Sambungan, kemahiran dan MCP

Buka **Sambungan** (*Connections*) untuk melihat apa yang tersedia pada pemasangan kau. Katalog bukan senarai sambungan aktif. Semak status, akaun yang dipilih dan geran bot sebelum menguji.

## Sambung secara berperingkat

1. Pilih satu servis yang ruang kerja benarkan. Gunakan akaun yang diluluskan, dengan akses minimum.
2. Selesaikan persetujuan di laman penyedia. Jangan kongsi token, kata laluan atau kod sekali guna dalam chat.
3. Semak status sambungan dan berikan hanya geran alatan yang diperlukan kepada bot tertentu.
4. Uji satu bacaan yang selamat. Sahkan hasil dan sumbernya sebelum membenarkan tugasan berulang atau operasi tulis.
5. Jika menukar atau memutuskan sambungan, semak kesannya kepada bot dan rutin yang menggunakannya. Tarik balik geran lama jika tak diperlukan.

Contoh kategori yang berasingan: capaian dokumen, saluran mesej, automasi dan runtime komputer. Sokongan kod atau kewujudan butang bukan bukti servis tertentu sudah dikonfigurasi. Untuk suara, sesi, penyedia dan sambungan runtime perlu disahkan selain kebenaran mikrofon.

## MCP: dua arah integrasi

| Arah | Maksud |
| --- | --- |
| GangNiagaBot menggunakan alatan luar | Sambungan dibuat melalui sistem plugin dan geran ruang kerja, tertakluk pada polisi. |
| Klien luar menggunakan GangNiagaBot | Adapter MCP calon membenarkan klien luar memanggil alatan yang sengaja disenaraikan; ia bukan akses penuh ke semua fungsi produk. |

**Stdio.** Calon adapter proses tempatan boleh digunakan oleh klien yang menyokong stdio, seperti Kilo atau Codex, apabila operator menyediakan backend dan token terdelegasi yang diluluskan. Stdio bukan URL yang boleh ditampal ke laman web. Ujian sementara terdahulu menggunakan empat alatan Room Projek baca sahaja pada data contoh. Jangan guna kuki pengguna, token Owner atau rahsia sambungan bagi menggantikan token terdelegasi.

**Streamable HTTP.** Calon web baca sahaja telah lulus ujian HTTPS dengan akaun contoh. OAuth dan endpoint awam belum dilancarkan. Jangan buka port komputer sendiri atau sambungkan endpoint tanpa pengesahan identiti dan skop.

**Gemini Web.** [Google menyatakan Custom Apps memerlukan akaun peribadi pengguna layak di AS](https://support.google.com/gemini/answer/17209137?hl=en). Kemas kini adapter di pihak GangNiagaBot tidak mengubah kelayakan Google atau menjadikan Gemini Web sedia disambungkan di Malaysia. Lihat [status](status.md) untuk keadaan pelancaran.

[Muka utama dokumentasi](README.md) · [Penyelesaian masalah](troubleshooting.md)
