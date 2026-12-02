# Prompt handoff — implement seluruh baki consolidation OpenBot

> **HISTORICAL REFERENCE ? not current execution instructions.** Retained for evidence/acceptance history. Resume through docs/project/START-HERE.md, HANDOVER.md and canonical kanban.json; legacy IDs require LEGACY: prefix. Do not assume earlier test or permission claims apply to current source.

Salin kandungan di bawah ke agent/controller baharu yang mempunyai akses workspace ini.

---

Anda mengambil alih pelaksanaan GangNiagaBot. Teruskan implementasi SELURUH baki task dalam plan sedia ada sehingga acceptance setiap task dipenuhi, atau nyatakan blocker sebenar bagi gate yang memerlukan prasyarat luar. Jangan berhenti pada audit, scaffolding, delegasi atau cadangan. Jangan ulang brainstorming dan bina plan baharu untuk menggantikan plan yang sudah dipersetujui.

## Matlamat dan keputusan pengguna

- Expand atau merge feature sedia ada dahulu. Cipta domain baharu hanya apabila tanggungjawabnya berbeza; elakkan menu, execution engine, credential store dan approval system yang bertindih.
- Kekalkan brand sedia ada: orange `#ff7a00`, neutral light/dark, semantic status colours, responsive dan accessible. Semua UI yang disentuh perlu English/Bahasa Malaysia.
- Bina capability equivalents OpenBot melalui architecture GangNiagaBot. Jangan salin kod/assets daripada bundle OpenBot: lineage dan lesen berbeza.
- Implementasi tempatan dan delegasi melalui **Kilo ACP** sudah dibenarkan. Commits, push, deployment, production migrations, external sends dan perbelanjaan tidak termasuk dalam kebenaran itu.
- Berkomunikasi ringkas dalam Bahasa Melayu. Pengguna mahukan hasil dan bukti; jangan ambil masa panjang pada repeated preflight atau tanya semula kebenaran yang sudah diberikan.

## Workspace dan bacaan wajib

Workspace: `D:\ChatGPT\GangNiaga`
Repo utama: `D:\ChatGPT\GangNiaga\GangNiagaBot`
Branch semasa ketika handoff: `implementation/openbot-consolidation-acp`.
Baseline HEAD yang direkod sebelum kerja: `92e0037`; semak HEAD semasa semula.

Baca `AGENTS.md` workspace dan arahan yang lebih khusus, kemudian:

1. `research/OPENBOT-GANGNIAGABOT-COMPARISON-2026-11-18.md` dari workspace root.
2. `GangNiagaBot/docs/superpowers/specs/2026-11-18-openbot-capability-consolidation.md`.
3. `GangNiagaBot/docs/superpowers/plans/2026-11-18-openbot-consolidation-master.md`.
4. Keenam-enam subplan di direktori sama:
   - `2026-11-18-openbot-01-foundation.md`
   - `2026-11-18-openbot-02-automation.md`
   - `2026-11-18-openbot-03-business.md`
   - `2026-11-18-openbot-04-connections.md`
   - `2026-11-18-openbot-05-runtime.md`
   - `2026-11-18-openbot-06-intelligence.md`
5. `2026-11-18-openbot-checklist-audit.md` dalam direktori plan.
6. Ledger `.superpowers/sdd/2026-11-18-openbot-consolidation-master/progress.md`, `task-queue.json`, `baseline-status.txt`, `baseline-hashes.json`.
7. `app/PRODUCT.md`, `docs/architecture.md` dan integration contracts berkaitan sebelum mengubah ownership rentas repo.

Subplan ialah sumber terperinci untuk fail, interfaces, acceptance dan limits setiap task. Baca spesifikasi bersama subplan; tajuk ringkas dalam handoff ini bukan pengganti acceptance asal. Dokumen `docs/superpowers/` diabaikan oleh `.gitignore` sedia ada: fail wujud secara lokal tetapi jangan anggap tersedia daripada Git clone. Preserve atau sertakan secara eksplisit jika berpindah mesin.

## Status sebenar ketika handoff

Tiada satu pun daripada 24 task telah diterima sebagai lengkap keseluruhan.

**F01 partial:** lapan subitem ditick berdasarkan audit terdahulu. Audit merekod 224 tests lulus dalam sembilan fail dan server typecheck lulus pada snapshot itu. App typecheck pernah tergantung; desktop kehilangan resolusi `bun-types`/`vite/client`. Ini bukti sejarah, bukan keputusan fresh untuk keseluruhan working tree sekarang. Baca checklist bagi baki tepat.

**F02 bounded source slice accepted:**

- `server/src/search/types.ts`, `server/src/search/sources.ts`, `server/tests/search-sources.test.ts`, `docs/search-sources.md`.
- Primary verification ketika penerimaan: 25 pass, 0 fail, 105 assertions; focused TypeScript config `tsconfig.search.json` exit 0; independent code review menerima slice ini.
- Group-message adapter menggunakan membership/channel checks, parameterized bounded query, canonical ResourceRef, sourceRevision dan semakan akses semula. Cancellation hanya antara query; jangan dakwa SQL yang sedang berjalan dibatalkan.
- Direct-message history masih explicitly unavailable kerana API history terpasang belum membuktikan indexed/paged/cancellable search. Jangan scan semua history bagi setiap query atau cipta message ID/timestamp.
- Full F02 masih terbuka: API, index/pagination mengikut spec, direct/file coverage, UI dan original-source reopen/ACL acceptance belum selesai.

**F02 route draft belum diterima:** `server/src/search/routes.ts`, `server/tests/search-routes.test.ts` dan perubahan search wiring dalam `server/src/app.ts`. Worker Kilo dihentikan oleh controller untuk handoff; jangan anggap draft stabil atau tests lulus. Review defects yang mesti disemak dan diperbaiki:

1. Adapter menukar dependency failure menjadi `unavailableSources`; route jangan pulangkan success kosong selepas operational failure. Bezakan unsupported coverage daripada safe dependency 503.
2. Guna resolver `resolveAccessContext` sebenar; jangan reka context atau percaya scope/owner/company daripada client. Preserve resolver requestId dan reject scope yang tidak disokong.
3. Default message search mesti mendedahkan direct-history coverage unavailable, bukan seolah semua mesej dicari.
4. Validate keseluruhan limit string: `1.5`, `1x`, `1e2` bukan integer sah. `cursor=` perlu ditolak apabila pagination tidak disokong.
5. Propagate request AbortSignal termasuk pre-aborted request; bersihkan listeners jika mencipta bridge signal.
6. Selaraskan tests/imports dengan resolver sebenar; jangan export helper obsolete hanya untuk memuaskan test.
7. Trace composition root dan semua positional `createApp` callers sebelum wiring database. Jangan menambah parameter di tengah atau mengandaikan argumen salah tanpa membaca signature penuh.

**I04 draft gagal acceptance dan memerlukan pembetulan:**

- `server/src/evaluation/{types,cases,runner,results}.ts`
- `server/tests/evaluation.test.ts`, `tests/evaluation/cases.json`.
- Worker I04 telah dihentikan; primary belum menulis pembetulan selepas mengambil ownership. Reports worker bukan bukti penerimaan.
- Fresh source check semasa handoff menjumpai DUA deklarasi `releaseReady`; salah satu recursive, dan penggunaan `new AbortSignal()` yang tidak sah masih wujud.
- Passing/release gate mesti memerlukan evidence resolver yang benar-benar mengesahkan reference dan bind kepada sourceRevision, datasetRevision, caseId, fixtureVersion serta mode. Path string sahaja tidak membuktikan evidence. Optional resolver tidak boleh membenarkan pass.
- Bound handler DAN evidence verification dengan timeout/cancellation. Bersihkan timer/listeners pada semua exit; handle parent abort sebelum dispatch dan semasa await. `Promise.race` tidak menghentikan operasi yang tidak cooperative.
- Snapshot seluruh validated case list dan handler Map sebelum await pertama; jangan benarkan handler mengubah expected atau identiti case seterusnya. Snapshot release inputs sebelum async evidence checks.
- Validate unknown/null/non-object fixtures, IDs, duplicate normalized IDs, enum, revisions, plain input dan nonempty plain expected tanpa throw tidak terkawal. Guna satu validator konsisten. Exact deep equality boleh guna `node:util` `isDeepStrictEqual`.
- Betulkan types test helpers termasuk `Partial<EvaluationContext>` apabila menerima handlers. Tambah regression tests sebelum fix dan kekalkan assertions yang sah.
- `results.ts` mempunyai explicit safe metadata allowlist; preserve prinsip ini. Jangan log payload atau secrets.
- Synthetic fixtures bukan dataset benchmark sebenar. Provider metrics, labelled EN/BM dataset, heldout set, scoped evidence store dan telemetry integration masih perlu acceptance dalam subplan.

**F03–F05, A01–A05, B01–B03, C01–C02, R01–R05, I01–I03:** semua acceptance masih terbuka. Sahkan existing foundations sebelum menambah implementasi; jangan menyamakan kewujudan fail dengan task selesai.

## Seluruh task yang mesti ditutup

| ID | Deliverable |
| --- | --- |
| F01 | Consolidate UI/navigation, truthful readiness dan server access contracts |
| F02 | Authorized unified history/message/file search dan reopen sumber asal |
| F03 | Library atas file authorities sedia ada: folders, favourites, recent, move/undo |
| F04 | Provider accounts, fallback order, limits, atomic budgets/cost preview |
| F05 | Localization EN/BM menyeluruh pada consolidated surfaces |
| A01 | Immutable versioned workflow definitions dan canvas |
| A02 | Queue-backed execution, per-step controls, restart/recovery |
| A03 | Dry-run dan trace replay tanpa external side effects |
| A04 | Media-generation workflow nodes, cancellation dan persisted artifacts |
| A05 | Business templates yang menjalankan journeys sebenar |
| B01 | Customers/CRM, tags/status/activity, ledger references, duplicate review/merge lineage |
| B02 | Governed structured tables dengan typed bounded queries dan write approval |
| B03 | Portable Bot packages, inspect/remap/import/export, Hermes adapter |
| C01 | WhatsApp, Telegram, Discord: authenticated inbound, dedupe, delivery/attachments |
| C02 | Vault CSV imports, TOTP dan password-manager connectors |
| R01 | Governed ACP/custom CLI runtime adapters |
| R02 | Session/context recovery tanpa replay mutation |
| R03 | Multiserver connections dengan server-scoped identity/revocation |
| R04 | Hosted artifacts, staged publishing, preview/promotion/reconcile/rollback |
| R05 | Optional desktop dock/backdrop, real notifications dan reduced motion |
| I01 | Typed triage, evidence ranking dan citation verification |
| I02 | Document extraction/OCR dengan source locations dan review/corrections |
| I03 | Recorded browser procedures sebagai skills, drift/credential/approval controls |
| I04 | Evaluation harness, source-bound release evidence dan safe traces |

Tutup semua requirement G01–G16, X01–X10 dan C-UI1–C-UI7 dalam master ledger dengan evidence link atau blocker spesifik. Jangan hilangkan advanced tools apabila memecahkan task.

## Cara menyambung dengan cepat dan selamat

1. Lakukan bounded inspection: branch/status, relevant source dan ownership proses. Jangan ulang full-repo preflight sebelum setiap slice.
2. Stabilkan I04 dan F02 API dahulu dengan regression tests serta independent review. Kekalkan accepted F02 source slice kecuali perubahan diperlukan dan diterangkan.
3. Selesaikan F01 remainder dan F02–F04; F05 bergerak bersama semua UI changes. I04 offline harness boleh berjalan selari pada fail berasingan.
4. A01 → A02 → A03. B01/B02/B03 dan C01/C02 selepas prerequisites masing-masing; kemudian R01–R05. I01–I03 selepas foundations/evaluation. A04/A05 mengikut dependencies subplan. Dependency dalam spec mengatasi urutan ringkas ini.
5. Untuk setiap slice: tulis ownership dan acceptance ringkas, regression test dahulu, implement semua callers, focused verification, independent review, perbaiki findings, barulah tick subitem. Jangan tick aggregate task kerana satu slice lulus.
6. Sekiranya prerequisite luaran menghalang satu integration, teruskan kerja bebas yang lain; rekod blocker tepat dan langkah reproduksi. Jangan guna dummy endpoint/sample result untuk menjadikan readiness hijau.

## Delegasi Kilo ACP dan ownership

User meminta Kilo ACP. Gunakan Kilo sebagai implementer dan controller untuk integration, verification serta review. Jangan senyap menggantikan provider/model atau mendakwa agent dijalankan tanpa handshake/tool output.

- CLI yang telah disahkan: `~\AppData\Roaming\npm\node_modules\@kilocode\cli\bin\kilo`, melalui Node, `kilo acp`, v7.8.27, ACP v1.
- Configured model ketika handshake: `nvidia/nvidia/nemotron-3-ultra-550b-a55b`. Semak current config; jika unavailable, lapor observed failure dan dapatkan fallback choice apabila diperlukan.
- Controller scripts temp yang mungkin masih ada: `%TEMP%\gangniaga-kilo-acp-controller.py` dan `%TEMP%\gangniaga-kilo-acp-i04.py`. Inspect dahulu; scripts bukan repository dependency dan jangan anggap portable.
- ACP source session terdahulu: `ses_e13404ac1ffeYRlZ2Qgjm4iThp`; route session: `ses_e132e53d9ffe6DXeXuYhOjgGET`; I04 session: `ses_e133ab606ffe7FPhpA8jbP0II6`. Session load mungkin replay events lama; bezakan replay daripada execution baharu.
- Controller artifacts di `.superpowers/sdd/2026-11-18-openbot-consolidation-master/`; I04 artifacts dalam `I04-worker/`.
- Kedua-dua owned ACP implementation worker trees dihentikan sebelum handoff. Semak proses semasa sebelum restart; PIDs dalam artifacts boleh stale. Jangan taskkill menggunakan PID lama tanpa verifikasi command line/ownership.
- Berikan implementer fail milik sendiri, acceptance konkrit, commands terhad dan reminder bahawa mereka berkongsi workspace serta tidak boleh revert perubahan orang lain. Elakkan dua writers pada `app.ts`, shared schemas atau contract yang sama.
- Native reviewers boleh digunakan untuk architecture/TypeScript/security/database review. Primary boleh membetulkan draft yang gagal review dengan ownership eksplisit, tanpa mendakwa perubahan itu hasil Kilo.

## Guardrails yang mesti dikekalkan

- Working tree mengandungi banyak inherited edits (baseline merekod sekitar 125 entries). Branch ini berkongsi checkout; ini BUKAN filesystem-isolated worktree. Jangan reset/stash/clean atau sweep semua fail ke commit.
- Preserve junctions/node_modules/package stores. Jangan reinstall/purge untuk menutup type-resolution failures tanpa diagnosis topology.
- Bot, OpenMuse dan PILOTKIT ialah repos berasingan. Jangan merge database atau memperkenalkan shared admin token. Actor/tenant/Bot/thread/resource authorization mesti disemak server-side pada execution.
- Reuse auth/policy/grants/approvals/audit, tool factories, queue, file authorities dan payment ledger. Catalog bukan authorization. Shared UI tidak menyatukan authority.
- Baca SQL guidance dan current migration journal sebelum schema change. Guna forward migrations dengan snapshots/journal konsisten; hanya disposable `TEST_DATABASE_URL` untuk integration, tiada fallback `DATABASE_URL` aplikasi.
- Preserve idempotency, integer minor-unit money, source identity, unknown outcomes selepas dispatch, cancellation dan replay semantics.
- Provider integration kekal unavailable/default-off jika belum configured/accepted; jangan fabricate inference, delivery, OCR, publish atau external receipt.

## Verification dan definition of done

Recheck package scripts dahulu. Dari `GangNiagaBot/`, entry points yang diketahui:

```powershell
bun test server/tests/search-sources.test.ts
bun test server/tests/search-routes.test.ts
bun test server/tests/evaluation.test.ts
bun run --filter server typecheck
bun run --filter app typecheck
bun run typecheck:tests
```

Focused configs sedia ada dalam artifact directory: `tsconfig.search.json` dan `tsconfig.slices.json`. Inspect files yang dicakupi; scoped tsc bukan full-server acceptance. Tambah integration/browser/security/recovery checks berdasarkan task. Jangan ulang mahal unrelated suites tanpa sebab. Ukur changed business/security coverage apabila sesuai; test count bukan coverage percentage.

User-facing integration mesti dibuktikan melalui user → identity → model/agent → authorized tool/data → approval jika diperlukan → persisted result → reopened oleh user yang betul. Uji revoked access, failure, cancellation, replay dan restart mengikut risiko. Unit mocks tidak menggantikan live authenticated journey.

Setiap task receipt menyatakan task ID, files, exact commands/cwd, source/diff identity, keputusan pass/fail/skipped, review findings, external prerequisites dan acceptance yang masih terbuka. Update plan checklist, `progress.md` dan `task-queue.json` secara konsisten. Queue lama mungkin masih menyebut owner I04 Kilo; ia telah diambil alih controller sebelum handoff dan belum diterima.

Laporkan source changes, focused tests, typecheck/build, local integration, authenticated E2E, remote CI dan production deployment sebagai bukti berasingan. Jangan claim semua selesai sehingga semua required gates mempunyai bukti fresh. Teruskan seluruh baki task tanpa meminta pengguna mengulang arahan; jika turn perlu diserah, tinggalkan status tepat dan next executable step.

**Tindakan pertama sekarang:** semak current I04 runner dan F02 route draft, tambah failing safety regressions, tetapkan ownership dua slice berasingan, kemudian implement pembetulan. Jangan mula semula daripada planning kosong.
