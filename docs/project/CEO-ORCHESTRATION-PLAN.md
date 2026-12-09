# GANGNIAGA — Pelan implementasi CEO Bot, Room Projek dan Business Proposal

> **Pengesahan terhad:** [resit keluaran 6 Disember](evidence/ceo-boardroom-pilot-release-2026-12-06.md) merekodkan pilot simulasi. Pada 7 Disember, ujian staging dengan data contoh menggunakan model tempatan bagi jawapan RM500 (Rabu RM250); akaun/inisiasi ujian dan semakan angka ujian tidak mewakili produksi. Laporan diterima dan dibuka semula tanpa memberi kuasa melaksana. Rujuk [panduan aliran](../handbook/workflows.md) dan [Status ciri](../handbook/status.md) sebelum mendakwa lebih daripada skop itu. Roster/senarai nama dalam pelan bertarikh di bawah tidak menamakan semula ID Bot.

**Execution alignment:** [Owner execution alignment](OWNER-EXECUTION-ALIGNMENT.md) maps P0-P6 to existing cards without marking the proposed pilot implemented. P0 is runtime identity and real authenticated SOP handoff; no new roles or grants before verification. Company Brain and Data Fabric remain scoped candidates under change control.

28 November 2026 · Cadangan untuk pelaksanaan · Pilot pertama: perancangan hasil iklan YouTube dengan modal tambahan RM0.

## 1. Keputusan produk

Owner bercakap dengan satu pintu masuk: GangNiaga General Assistant yang diberi tanggungjawab CEO. CEO memahami hasil yang diminta, menyiasat pilihan, memilih strategi, mengagihkan kerja, menyemak bukti dan memberi syor. Untuk arahan “plan”, hasil akhir ialah proposal untuk keputusan owner. Arahan itu sendiri tidak memberi mandat untuk menerbitkan kandungan, membelanjakan wang atau menghantar proposal kepada funder.

Owner menetapkan matlamat dan batas. Pemilihan niche, audiens, kaedah penyelidikan dan pembahagian kerja ialah tanggungjawab CEO. Jika data kurang, CEO buat andaian boleh ubah, nyatakan kesannya dan cadangkan ujian paling murah. Keputusan yang memerlukan kuasa manusia dikemukakan sebagai satu usul lengkap bersama alternatif dan akibatnya.

## 2. Asas semasa dan sempadan skop

Semakan roster terdahulu menemui empat profil teras dalam examples/gangniaga/agents.yaml: General Assistant, Kewangan & Invois, Pusat Ilmu, Risiko & Pematuhan. Deployment NIAGA-HUB turut menyenaraikan Jualan & CRM, Logistik & Inventori, Pakar Pengekodan & Automasi dan Hermes Agent. Pendaftaran profil tidak membuktikan tool atau akaunnya aktif. Profile `Content Creator`, `YouTube Agent` dan `Pereka Brand & Studio` berasal daripada pelan Marketing OS dan **belum disahkan dalam runtime**; jangan beri tugas kepada mereka sehingga routing, akaun dan kos disahkan. Khidmat Pelanggan ialah cadangan pengembangan.

GangNiagaBot kekal platform utama. Rujuk [coworkers](../coworkers.md), [peta workspace](WORKSPACE-MAP.md), [peraturan perubahan](CHANGE-CONTROL.md) dan [board](kanban.json). Snapshot terdahulu pada 28 November (154/168 kad done) sudah lapuk; live board kini 169 kad dengan `MCR-01.3` blocked dan empat kad backlog. Baca [kanban.json](kanban.json) untuk kiraan semasa. Pelan ini tidak mengubah gate release atau status kad. Hermes kekal peribadi sehingga ujian pengasingan pengguna dan thread lulus. KiloCode menjalankan tugas pembangunan melalui fleet; kehadiran worker tidak mendaftarkannya sebagai Bot chat.

### P0 · Workspace dan delegasi yang boleh diperiksa oleh Owner

1. Ikut [kontrak environment preview](../configuration.md). Padankan organisasi, ID lapan Bot, keahlian Project Rooms dan grant General Assistant kepada Pusat Ilmu. Grant pertama dilaporkan selepas audit awal. Semak pasangan sebenar dalam workspace yang digunakan API sebelum mempertimbangkan grant tambahan.
2. Sahkan akses Owner sebelum dan selepas restart terkawal. Owner mesti boleh membuka semula room yang sama dengan senarai Bot dan grants yang sepadan.
3. Dari UI Owner, minta General Assistant mendapatkan SOP aktif melalui Pusat Ilmu dan menyertakan rujukan. Jejaki arahan dan constraint, jawapan pakar, sintesis yang menggunakan rujukan itu, hasil selepas room dibuka semula dan audit handoff. Tiga kes [integrasi PostgreSQL](../../server/tests/agent-handoff-endtoend.integration.test.ts) menggunakan delivery tiruan. Bukti run dengan dua Bot sebenar masih diperlukan.

**Pembahagian workforce.** Sasaran 11 profil merangkumi CEO, enam pakar sedia ada, Hermes sebagai runtime luaran, serta tiga peranan cadangan. Independent QA menyemak revision artifak mengikut acceptance. Market Intelligence menyiasat pasaran luar. Growth & Content menghasilkan draf dan mengukur hasil kempen mengikut mandat. Audit awal melaporkan 40 tool bersama dan 22 skill assignments merentas empat profil. Uji satu tindakan dibenarkan dan satu tindakan ditolak mengikut role sebelum meluaskan grant. Mandat CEO mesti boleh ditarik balik, keahlian mengawal akses Room dan keputusan Boardroom terikat kepada revision yang disemak.

**Pilot Company Brain (cadangan).** Terbitkan satu research report yang diluluskan sebagai briefing Markdown dalam vault Owner. Paparan Bases menyediakan pautan ke sumber dan rekod approval GangNiaga, ID, revision dan masa penerbitan. Eksport semula revision yang sama mesti mengelakkan pendua. Paparkan penarikan balik pada eksport berikutnya dan asingkan private memory sebelum mengeksport. Suntingan Owner masuk sebagai cadangan. Kajian 15 kategori plugin, QMD dan arkib Drive boleh dinilai selepas aliran ini terbukti.

## 3. Aliran operasi

1. Daftar mandat dengan owner, organisasi, hasil, skop, had kos, akses, tempoh dan tindakan yang memerlukan keputusan. Bezakan pelan daripada pelaksanaan.
2. Soalan satu sumber dijawab terus. Penyelidikan berasingan diberi kepada worker jika ada nilai. Untuk usaha berbilang hasil atau berterusan, cipta atau guna semula Room Projek dan paparkan pautan kepada owner.
3. Setiap tugasan mempunyai seorang pemilik, input, hasil, kriteria siap dan rujukan bukti. CEO boleh meminta pembetulan. Percanggahan penting dan kesannya kekal pada rekod.
4. Guna Bot tersedia dahulu, kemudian pertimbang skill tambahan atau worker sementara. Penciptaan Bot tetap memerlukan kerja berulang, skop akses dan ujian kelayakan. Jika runtime gagal, rekod halangan atau tukar pelaksana yang dibenarkan.
5. Boardroom memegang usul, versi proposal, syor dan bantahan penasihat, keputusan manusia serta mandat baharu. Dalam bajet RM0, tiada fallback berbayar. Jalankan manual atau tangguh jika kuota sedia ada habis.
6. Owner mendapat paparan ringkas: keputusan diperlukan, mandat sedang berjalan dan hasil sebenar berbanding sasaran. Fail kerja, sumber dan keputusan dipautkan dari room.

## 4. Backlog cadangan dalam urutan pelaksanaan

Label di bawah hanya untuk pelan ini. Selepas semakan pertindihan, petakan kepada kad dan feature ID kanonik melalui proses projek.

| Fasa dan kebergantungan | Pemilik kerja dicadangkan | Deliverable dan ujian penerimaan |
|---|---|---|
| P0 · Audit dan baseline | Integrator + reviewer | Selesaikan semakan workspace dan satu delegasi SOP pada §2. Jejak satu arahan dari UI ke runtime. Inventori channel, registry, handoff, grants, approvals, routines dan rekod hasil. Semak kanban/registry untuk kerja bertindih. Simpan matriks tersedia, ada kod tetapi belum diuji, atau jurang. Jalankan satu proposal menggunakan General Assistant sahaja sebagai baseline. |
| P1 · Mandat CEO, selepas P0 | Backend + pemilik produk | Naik taraf entry point sedia ada. Simpan matlamat, bajet, skop plan/execute, owner dan keputusan. Ujian: arahan pendek dijawab terus; arahan plan RM0 menghasilkan syor tanpa pembelian, penerbitan atau pertanyaan niche. |
| P2 · Room dan delegasi, selepas P1 | Backend + UI | Guna model channel, keahlian dan rekod task sedia ada jika sesuai. Satu mandat boleh disambung pada room sama. Uji penghantaran permintaan serentak, retry selepas restart dan ahli luar organisasi. Hanya satu room dan satu tugasan logik per dispatch; rekod siapa buat apa. |
| P3 · Proposal dan semakan, selepas P2 | CEO + Kewangan + Risiko | Hasilkan ringkasan keputusan, proposal lengkap dan spreadsheet berformula. Pautkan sumber, andaian dan versi. Ubah input kos/hasil; ramalan serta syor mesti sepadan. Reviewer cabar sekurang-kurangnya andaian kritikal dan semak formula. |
| P4 · Boardroom dan kelulusan, selepas P3 | UI + pemilik kelulusan | Bawa satu usul dengan pilihan lulus, pinda, tangguh atau tolak; kaitkan keputusan dengan versi dan had tertentu. Uji penolakan, kelulusan luput, pindaan material dan replay keputusan. Hanya keputusan manusia yang sah boleh membuka tindakan di luar mandat asal. |
| P5 · Pilot hujung ke hujung, selepas P4 | Owner + reviewer bebas | Ulang brief YouTube dalam UI, banding hasil P0 dan CEO berpasukan. Lampirkan pautan room, proposal, keputusan, masa, kos dan ujian akses. Pulihkan laluan General Assistant asal jika pilot gagal. |
| P6 · Pengembangan bersyarat, selepas P5 | Integrator + owner | Aktifkan penciptaan Bot tetap hanya setelah ada kegunaan berulang dan ujian scope/credentials. Nilai Independent QA, Market Intelligence dan Growth & Content mengikut beban kerja dan keperluan izin setiap profil. Kemahiran platform dan reka bentuk boleh ditambah kepada profil yang memerlukannya. Uji canary dua thread dan dua pengguna sebelum meluaskan Hermes. |

P0 hingga P5 ialah pilot yang disyorkan. P2 menggunakan worker yang telah disahkan supaya pilot tidak bergantung pada penciptaan Bot automatik. Sebelum mengubah kontrak awam, polisi, runtime default atau kriteria kanonik, sediakan cadangan keputusan mengikut CHANGE-CONTROL. Rollout secara opt-in; kekalkan pautan dokumen dan sejarah keputusan walaupun pilot dinyahaktifkan.

## 5. Kontrak Business Proposal

Ringkasan satu halaman menyatakan keputusan diminta, pilihan disyorkan, alternatif, bukti, kos dan sebab untuk menangguh. Proposal penuh merangkumi pemohon, kemampuan produksi, kajian pasaran/pesaing, operasi, cara memperoleh pendapatan, aliran tunai 12 bulan, senario, risiko, milestone dan lampiran sumber. Workbook mengandungi input boleh diubah, formula, senario dan beza antara hasil dianggarkan dengan wang diterima. Untuk bank, tambah kemampuan bayar apabila terma sebenar tersedia; untuk geran, semak kelayakan skim dan kos layak; untuk pelabur, tunjuk daya tarikan, ekonomi dan penggunaan modal. Jangan isi fakta pemohon, cagaran, keputusan reviewer atau bukti permintaan yang belum diperoleh.

## 6. Pilot pertama dan ukuran kejayaan

Brief ujian: “Cadangkan cara menjana sekurang-kurangnya RM5,000 sebulan daripada iklan YouTube. Modal tunai tambahan RM0. Guna kemampuan sedia ada.” CEO membandingkan niche sendiri. Tutorial kerja digital BM ialah hipotesis awal. Semak permintaan pada peringkat topik, kemampuan penghasilan demo asli dan syarat YouTube semasa; sertakan sumber serta tarikh. Jangan campur pendapatan template, affiliate, sponsor atau Premium ke dalam sasaran iklan.

Contoh sensitiviti sahaja: kadar efektif iklan RM2/RM5/RM10 per 1,000 tontonan memerlukan 2.5 juta/1 juta/500,000 tontonan sebulan untuk RM5,000 pada kos tunai tambahan sifar, selepas layak monetisasi. Kadar sebenar belum diketahui. Rekod jam owner berasingan. Cadangan definisi “pasif”: pantau sumbangan video melebihi 90 hari dan jam kerja per bulan; nilai kestabilan hasil selama tiga bulan berturut-turut. Pendapatan ialah sasaran perniagaan. Penerimaan software ialah keupayaan menghasilkan dan menyemak pelan yang jujur.

Untuk A/B, beri brief, input dan had kos sama kepada satu Bot dan CEO dengan worker. Reviewer bandingkan ketepatan sumber, formula, usul yang boleh diputuskan, minit semakan owner, tempoh dan penggunaan model. Gagal terus jika ada perbelanjaan tambahan, pendedahan rentas pengguna, angka rekaan sebagai fakta atau pelaksanaan tanpa mandat. Jika kedua-dua hasil setara, gunakan laluan lebih ringkas. Ujian negatif lain: worker unavailable, keputusan board untuk versi lama, penghantaran task pendua dan kuota habis.

## 7. Arahan kerja pertama untuk agent pelaksana

Mulakan dengan P0. Hasil yang owner perlukan daripada P0 ialah satu keputusan kejuruteraan untuk P1: bahagian mana boleh digunakan terus, bahagian mana memerlukan perubahan, dan bukti yang menyokong pilihan itu.

1. Dari akar GangNiagaBot, baca [arahan permulaan](START-HERE.md), [handover](HANDOVER.md), [board](kanban.json) dan [registry](feature-registry.json). Catat branch, SHA, perubahan tempatan yang relevan, kad berkaitan serta pemilik aktif. P0–P6 ialah label fasa. Pautkan kerja kepada kad sedia ada atau serahkan jurang kepada penyelaras mengikut [change control](CHANGE-CONTROL.md).
2. Selepas ujian delegasi SOP di §2, dalam persekitaran pilot gunakan identiti ujian yang mempunyai akses setara dengan owner. Hantar brief tepat dalam §6 melalui General Assistant sedia ada. Simpan jawapan pertama termasuk pertanyaan balik, masa hingga jawapan dan hasil yang hilang. Jika laluan tersekat, simpan langkah terakhir yang berjaya, ralat yang disunting dan siapa boleh membuka halangan. Simulasi boleh membantu diagnosis. Perbandingan P5 memerlukan baseline melalui UI.
3. Jejak satu giliran daripada mesej pengguna sehingga hasil boleh dibuka semula. Gunakan pautan di bawah sebagai titik mula. Untuk setiap baris, simpan bukti berupa fail/simbol, ujian berkaitan, pemerhatian runtime dan keputusan guna semula, lanjutkan atau siasat.
4. Serahkan matriks audit, pakej baseline dan satu cadangan perubahan terkecil untuk P1. Nyatakan pemilik, fail sasaran, perilaku sedia ada yang mesti kekal dan satu ujian yang akan gagal sebelum perubahan. Koordinator boleh gunakan rekod ini untuk memilih kad pelaksanaan.

| Perkara yang dijejak | Titik mula dalam checkout | Soalan audit yang perlu dijawab |
|---|---|---|
| Mesej dan room | [Channel chat](../../app/src/components/channels/channel-chat.tsx), [mula channel](../../app/src/lib/channels/start.ts), [model coworker dan thread](../coworkers.md) | Identiti mana mencipta channel? Selepas muat semula, adakah owner kembali kepada thread dan hasil yang sama? |
| Pemilihan worker | [Roster untuk handoff](../../app/src/lib/agents/handoff-roster.ts), [keputusan handoff](../../server/src/agents/handoff.ts) | Bot mana kelihatan, layak menerima kerja dan benar-benar boleh memulangkan hasil di bawah akses peminta? Rekod ketiga-tiga pemerhatian secara berasingan. |
| Penghantaran dan pemulihan | [Runner](../../server/src/agents/handoff-runner.ts), [delivery](../../server/src/agents/handoff-delivery.ts), [ujian integrasi](../../server/tests/agent-handoff-endtoend.integration.test.ts) | Bolehkah satu dispatch dikaitkan dengan satu giliran dalam transkrip? Semak semantik lease, retry dan deduplikasi sebelum mencadangkan queue tambahan. |
| Kelulusan dan tindakan | [Servis kelulusan](../../server/src/approvals/service.ts), [pelaksanaan](../../server/src/approvals/execute.ts), [paparan keputusan](../../app/src/components/approvals/inline-approval.tsx) | Apa yang diikat oleh keputusan hari ini? Di mana perlu semak versi proposal, kuasa pengarah dan had mandat ketika tindakan dilaksanakan? |
| Hasil dan lampiran | [Lampiran channel](../../server/src/channels/attachments.ts), [paparan kerja](../../app/src/components/channels/channel-work.tsx) | Cuba buka semula hasil sebagai ahli yang sah. Semak akses setiap fail secara langsung selepas keahlian ditarik balik. Cari dahulu mekanisme versi dan eksport sedia ada. |

Format satu baris bukti P0: **keupayaan · pelaku · input · hasil dijangka · hasil diperhati · lokasi bukti · batas ujian · tindakan berikut**. Contohnya, jika worker menerima dispatch tetapi transkrip kosong selepas refresh, catat kedua-dua pemerhatian. Status “profil wujud” sahaja belum memenuhi syarat delegasi P2.

## 8. Mandat, pemilik dan perjalanan satu keputusan

Medan di bawah ialah maklumat minimum yang perlu boleh dijejak. Dalam P0, petakan setiap medan kepada model, event atau metadata yang sudah ada. Sebarang jadual atau API baharu memerlukan jurang yang ditunjukkan oleh pemetaan itu.

| Rekod dan pemilik | Maklumat untuk operasi | Peraturan apabila keadaan berubah |
|---|---|---|
| Mandat · owner memberi arahan, CEO menjaganya | Organisasi, peminta, matlamat, mode plan/execute, hasil diminta, had tunai serta mata wang, aset/akses yang dibenarkan, tempoh dan tindakan yang memerlukan keputusan | Simpan versi baharu apabila had, target atau skop berubah. “Teruskan kajian” menyambung kerja perancangan. Arahan menerbitkan atau berbelanja memerlukan skop pelaksanaan yang jelas. |
| Room · CEO bertanggungjawab | ID mandat stabil, channel/thread, ahli, hasil terkini dan soalan yang belum terjawab | Permintaan ulangan dengan identiti mandat sama membuka room asal. Dua mandat berbeza dengan tajuk sama boleh mempunyai room berlainan. Semak keahlian semasa untuk baca, muat turun dan sambung. |
| Tugasan · seorang worker bagi setiap hasil | ID kerja logik, mandat, input/versi, kebergantungan, pemilik, kriteria penerimaan, percubaan dan rujukan hasil | Retry mengekalkan ID kerja dan mendapat ID percubaan tersendiri. Pertukaran pemilik direkod. Hasil lewat daripada percubaan terdahulu disimpan untuk audit dan perlu disemak sebelum boleh menjadi hasil terkini. |
| Proposal · CEO, disemak Kewangan dan Risiko | Versi pakej, ringkasan, dokumen, workbook, sumber, andaian, bantahan terbuka dan rumusan CEO | Ketiga-tiga hasil merujuk versi sama. Pindaan angka, skop, sasaran atau penerima yang mempengaruhi keputusan menghasilkan versi baharu dengan ringkasan perubahan. |
| Usul dan keputusan · pengarah manusia berkuasa | Versi proposal dan mandat, keputusan diminta, pilihan, pelaku, sebab, had yang diluluskan, tempoh sah dan masa rekod | Simpan sejarah keputusan. Ketika dispatch, semak semula identiti, peranan, versi, tarikh luput, polisi dan baki bajet melalui laluan server sedia ada. |

**Contoh keputusan.** Owner meluluskan kajian tiga topik menggunakan akaun sedia ada dan had tunai RM0. CEO boleh mengagihkan kajian itu. Sekiranya worker mencadangkan pembelian aset RM30, CEO merekod opsyen tersebut dan membawa usul baharu jika masih relevan. Kelulusan kajian asal hanya meliputi kajian.

| Keadaan pada Boardroom | Perkara yang owner nampak | Sambungan kerja |
|---|---|---|
| Lulus | Versi, tindakan yang dibenarkan, had dan tempoh | Rekod keputusan sekali. Jika yang diluluskan ialah strategi perancangan, tamatkan proposal dengan syor dan keputusan. Buka dispatch hanya untuk tindakan pelaksanaan yang turut diberi mandat. |
| Pinda | Bahagian yang perlu disemak, sebab dan pemilik | Pulangkan kepada worker berkaitan, kira semula kesan, bawa versi baharu bersama beza daripada versi terdahulu. |
| Tangguh | Maklumat yang dinanti, pemilik dan syarat semakan semula | Simpan room dan bukti. Sambung apabila syarat dipenuhi atau owner menetapkan tarikh baharu. |
| Tolak | Sebab dan versi yang ditutup | Tamatkan kerja berkaitan dan batalkan dispatch yang masih menunggu. Simpan keputusan untuk rujukan owner. |

## 9. Cara CEO menghasilkan proposal pilot

| Langkah | Pemilik dan input | Hasil yang boleh disemak |
|---|---|---|
| Pilih calon | CEO menggunakan brief, bahasa sasaran, masa dan aset sedia ada yang diketahui | Senarai pendek sekurang-kurangnya tiga niche sebagai cadangan reka bentuk pilot. Bandingkan bukti permintaan, kebolehan menghasilkan kandungan asli, masa per video dan kebolehlaksanaan RM0. Nyatakan fakta yang belum ada. |
| Kumpul bukti | Pusat Ilmu atau worker penyelidikan yang lulus P0 | Bagi setiap tuntutan penentu, catat topik, sumber, tarikh capaian, apa yang diperhatikan dan had kesimpulan. Bezakan isyarat carian, tontonan pesaing dan data channel sendiri. Semak syarat hasil iklan YouTube yang terpakai pada masa pilot. |
| Bina model | Kewangan menggunakan bukti dan andaian berlabel | Workbook 12 bulan dengan tiga senario. Nyatakan asas tontonan dan definisi kadar bagi setiap senario. Jejak jam owner, kos tunai tambahan, tarikh layak, hasil dianggarkan dan tunai diterima. |
| Cabar pilihan | Risiko menerima bukti dan workbook versi sama | Uji sekurang-kurangnya satu andaian yang boleh membalikkan syor, contohnya volum tontonan boleh dicapai tetapi jumlah video memerlukan lebih jam daripada kapasiti owner. Rekod respons CEO dan baki ketidakpastian. |
| Bentangkan keputusan | CEO menyatukan tiga hasil | Buka ringkasan dengan satu niche disyorkan, sebab ia mengatasi calon kedua, bukti terkuat, halangan terbesar, ujian RM0 seterusnya dan keputusan yang diminta. Jika bukti terlalu lemah, syorkan tangguh bersama satu ujian khusus. |

**Susunan workbook.** Gunakan helaian Input, Senario, Unjuran 12 Bulan dan Ringkasan. Simpan unit pada setiap input. Bezakan input daripada formula. Satu set andaian bagi setiap senario mesti mengalir hingga ke ringkasan satu halaman. Apabila input berubah, jana semula atau tandakan ringkasan lama sebagai lapuk sebelum dibentangkan.

| Kuantiti | Formula atau peraturan semakan | Contoh fixture untuk reviewer |
|---|---|---|
| Tontonan yang diperlukan | Bundarkan ke atas: sasaran hasil iklan × 1,000 ÷ kadar efektif iklan bagi 1,000 tontonan pada asas yang sama | RM5,000 dan RM5 menghasilkan 1,000,000 tontonan. Tukar kadar kepada RM2 dan jangka 2,500,000. Kadar sifar atau kosong memaparkan “belum boleh dianggarkan”. |
| Hasil iklan bulanan | Tontonan yang menjadi asas kadar × kadar ÷ 1,000 bagi tempoh layak. Untuk bulan peralihan, kira hanya tempoh layak atau dedahkan anggaran prorata. | Sebelum kelayakan, hasil iklan dalam model ialah RM0. Asingkan CPM pengiklan serta hasil bukan iklan daripada kadar efektif pencipta yang dipakai dalam formula. |
| Kapasiti dan aliran tunai | Jam produksi = bilangan video × jam per video + jam kerja berkaitan. Baki akhir = baki awal + tunai diterima − bayaran tunai. | Tangguhkan bulan penerimaan bayaran dalam fixture: bulan hasil kekal, bulan tunai berubah. Kos tambahan RM1 melanggar mandat RM0 walaupun model meramal untung. |

Jika akaun belum mempunyai data hasil, labelkan kadar sebagai **andaian sensitiviti** dan catat pemerhatian yang boleh menggantikannya kemudian. Jika kemampuan produksi belum diketahui, tunjuk had jam yang diperlukan dan kesan jika kapasiti sebenar lebih rendah. Owner menerima pilihan serta akibatnya tanpa perlu memilih niche bagi pihak CEO.

## 10. Ujian penerimaan dan pemulihan

Gunakan rekod ujian yang boleh dipadam dalam persekitaran pilot. Untuk setiap kes, catat identiti ujian, versi, input, hasil dijangka, hasil sebenar dan pautan bukti. Tutup hanya fasa yang benar-benar diuji.

| Fasa | Perbuatan reviewer | Bukti lulus |
|---|---|---|
| P1 · routing | Hantar satu soalan ringkas, kemudian brief YouTube RM0. Cuba tindakan publish daripada mandat plan menggunakan adapter ujian. | Soalan ringkas dijawab dalam channel asal. Brief menghasilkan cadangan. Kiraan penghantaran luaran dan perbelanjaan tambahan kekal sifar. |
| P2 · retry dan restart | Hantar dua kali permintaan sama, hentikan worker ujian selepas dispatch diterima, kemudian sambung room. | Satu room, satu tugasan logik dan satu hasil diterima. Percubaan yang berbeza boleh dijejak. Jika status penghantaran tidak pasti, semak receipt sebelum penghantaran semula. |
| P2 · akses berubah | Cuba pautan terus ke room dan lampiran sebagai pengguna luar. Tarik akses ahli fixture ketika kerja menunggu, kemudian cuba baca hasil atau dispatch. | Server menolak operasi yang kehilangan akses. Room, kandungan lampiran dan hasil worker kekal terhad kepada ahli yang masih sah. |
| P2–P3 · worker atau kuota gagal | Jadikan worker pilihan tidak tersedia dan hadkan kuota percuma fixture. | CEO guna worker yang layak dalam mandat atau siapkan bahagian yang mampu sendiri. Jika terhalang, owner nampak bahagian belum disahkan, kesannya dan syarat sambung. Bil tambahan RM0. |
| P3 · konsistensi | Buka ketiga-tiga artifak sebagai owner. Tukar kadar RM5 kepada RM2, kemudian kosongkan input kritikal. | Nilai berubah mengikut §9. Versi, unit dan angka sepadan di semua hasil. Input kosong menghasilkan ketidakpastian yang boleh dibaca, tanpa ralat pembahagian. |
| P4 · keputusan bertindih | Dua pengarah ujian memutuskan usul yang sama secara serentak. Cuba semula kelulusan versi lama selepas pindaan material, selepas luput dan selepas peranan ditarik balik. | Satu keputusan efektif mengikut polisi semasa. Reviewer boleh melihat konflik. Tiada dispatch berganda atau penggunaan kuasa yang sudah tidak sah. |
| P5 · rollback | Nyahaktifkan pilot dalam konfigurasi ujian sambil ada tugasan menunggu dan buka semula channel. | Dispatch CEO baharu berhenti. Kerja sedang berjalan diselaraskan melalui status/receipt. General Assistant biasa boleh menjawab dan owner masih boleh membaca hasil serta keputusan terdahulu. |
| P6 · kelayakan Bot | Uji satu tugasan sebenar peranan, kegagalan terkawal, pembatalan dan dua pengguna dengan dua thread. Gunakan penanda berbeza di setiap thread. | Simpan bukti hasil dan pengasingan. Jika penanda muncul di konteks lain, kekalkan Hermes dalam skop peribadi dan rekod kegagalan sebelum mempertimbang akses berkongsi. |

## 11. Cara menilai pilot dan membuat keputusan rollout

Bekukan brief, data permulaan, kaedah akses sumber dan had RM0. Rekod model, worker, versi dokumen, tarikh sumber, masa mula/akhir dan kuota yang digunakan bagi setiap larian. Jika sumber atau konfigurasi berubah antara P0 dan P5, dedahkan perbezaannya. Jika tiada baseline yang boleh dibandingkan, ulang baseline sebelum membuat tuntutan peningkatan.

| Soalan reviewer | Cara menilai kedua-dua larian |
|---|---|
| Bolehkah owner membuat keputusan? | Baca ringkasan dahulu. Catat sama ada owner boleh memilih lulus, pinda, tangguh atau tolak, sebab keputusan itu dan minit hingga keputusan. Rekod maklumat tambahan yang terpaksa diminta. |
| Adakah syor boleh dipertahankan? | Semak sumber penentu dan kesesuaian tarikh, kesan cabaran Risiko, serta kira semula fixture §9. Catat kesalahan material dengan rujukan kepada halaman atau sel. |
| Apa kos koordinasi? | Bandingkan masa hingga pakej lengkap, jumlah dispatch, kerja logik pendua, penggunaan model, jam owner dan tunai tambahan. Jika penggunaan tidak dapat diukur, catat “tiada bacaan”. |
| Apa keputusan rollout? | Sebarang kegagalan kritikal §6 menutup pilihan peluasan. Jika CEO menambah nilai yang boleh dikenal pasti, kekalkan opt-in pada skop yang diuji. Jika setara, pilih laluan ringkas. Jika hasil bercampur, nyatakan satu pembaikan dan ujian semula yang akan mengubah keputusan. |

**Format handoff akhir setiap fasa**

- **Fasa, kad kanonik dan pemilik:** nyatakan padanan sebenar serta versi checkout yang diuji.
- **Hasil:** beri pautan kepada artefak, room atau ujian yang boleh dibuka oleh reviewer yang diberi akses.
- **Penerimaan:** untuk setiap kriteria, catat lulus, gagal, terhalang atau belum diuji bersama bukti. Bezakan fixture, integrasi tempatan dan ujian UI berautentikasi.
- **Keputusan:** teruskan, pinda atau hentikan. Nyatakan siapa membuat keputusan, satu tindakan seterusnya dan keadaan yang akan membolehkan fasa berikutnya bermula.

## 12. Asas penyelidikan

Replit menerangkan manager agent dan kerja boleh disahkan. Anthropic merekodkan manfaat penyelidikan selari serta kos koordinasi. GitLab menerangkan seorang pemilik keputusan. OpenAI mendokumentasikan acceptance criteria dan ujian melalui aplikasi. Google SRE mendokumentasikan semakan kesediaan pelancaran. Prinsip keputusan mengikut kesan dan kebolehbalikan diadaptasi daripada surat pemegang saham Amazon. Ini rujukan reka bentuk; keberkesanan di GANGNIAGA perlu dibuktikan melalui pilot.

- [Replit — The Self-Driving Company](https://replit.com/blog/self-driving-company)
- [Anthropic — Multi-agent research](https://www.anthropic.com/engineering/multi-agent-research-system)
- [OpenAI — Harness engineering](https://openai.com/index/harness-engineering/)
- [Google SRE — Reliable product launches](https://sre.google/sre-book/reliable-product-launches/)
- [YouTube — Kelayakan YPP](https://support.google.com/youtube/answer/72851)
- [YouTube — Metrik hasil iklan](https://support.google.com/youtube/answer/9314357)

<!-- gn-expansion-navigation-v1 -->
## Current expansion specifications (proposed)

- [DATA-FABRIC.md](DATA-FABRIC.md)
- [COMPANY-BRAIN.md](COMPANY-BRAIN.md)
- [OBSIDIAN-CAPABILITY-REGISTRY.md](OBSIDIAN-CAPABILITY-REGISTRY.md)
- [NIAGA-HUB-INFRASTRUCTURE.md](NIAGA-HUB-INFRASTRUCTURE.md)
- [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md)

These refine Owner alignment; they are not accepted ADRs or implementation evidence. Existing kanban.json, feature-registry.json, protected contracts and release gates remain authoritative. Register only verified approved gaps through change control; do not create another task queue.
