# GANGNIAGA language and roster alignment

## Language and canonical Bot names

- Offer **Bahasa Melayu** and **English** from the same display-language setting. Preserve the selected language across navigation, reloads and other tabs on the same origin. Use `ms-MY` and `en` for the document language. Browser-local persistence is not account/device sync.
- Localize app-owned navigation, headings, action labels, status, empty states, validation and accessible names together. BM vocabulary: Ruang Kerja, Ruang Projek, Bilik Lembaga, Automasi, Aliran Kerja, Kemahiran, Sambungan, Tetapan. Do not put an English equivalent next to a BM label as a substitute for translation.
- Keep the locked tagline, proper product names, and THE GANG character names (THE BOSS, THE OPERATOR, THE BROKER, THE ENGINEER, THE ARCHIVIST, THE RUNNER) unchanged. Translate their supporting role and description. Use only the canonical identity mapping; do not rename user-created Bots, change identifiers, seed new Bots or grant access as part of a copy change.
- Preserve user input, conversation messages, saved reports and other content in their original language. Translating the UI does not translate artifacts, configure a Bot's response language, or control third-party sign-in screens. A surface not checked in both languages is not verified bilingual.

## Operational screens

- **Sambungan / Connections:** localize search, filters, counts, actions, availability and failure messages; keep vendor/app names and external catalogue content unchanged. Preserve the distinction between a catalogue entry, an installed connector, and a confirmed connection. A connector must not read as connected if the account-status read failed.
- **Automasi / Automation:** localize Aliran kerja / Workflows, Rutin berjadual / Scheduled Routines, Matlamat Bot / Bot Goals, and Sejarah pelaksanaan / Execution History. Translate known status and trigger codes for display only. Keep the actual schedule, zone, saved instructions, workflow definitions and user/agent output unchanged.
- A mobile preview must prove that the same setting applies after toggling in Settings, in already-open tabs, and after reload. Use fixture accounts and mocked responses, with no external sign-in, connection, scheduling, execution or production write. Include at least one real rendered state and one empty or error state; validate mobile reflow and accessible names.

## Administration and alternate themes

- Keep administrative navigation, role actions, plugin states and exact access/consent labels in the selected display language. Button text must not imply a grant or revocation succeeded before the service confirms it; translating a label does not change a permission, role or available action.
- OpenDots, OpenMuse and OpenDuet keep their brand names and use the same display preference for their navigation, menus and accessible labels. User conversation titles and provider names remain unchanged.
- Keep invalid-route and error recovery actions in the selected language. Actual diagnostic text remains available as technical detail.
- The Bot operating language in Organization is independent of display language. Switching the app chrome between Bahasa Melayu and English must not rewrite a Bot's language, saved configuration, or server-provided names.

## Administrative controls

- **Komputer / Computers:** translate fleet status and the descriptions of computer and network controls. Leave machine identifiers, destinations, port lists and provider diagnostics as supplied. Viewing a translation never starts, stops, resets or grants access to a computer.
- **Had tindakan / Boundaries:** translate rule editor controls, mode and recorded outcomes without changing the stored expression, rule order or action policy. A trial records a simulated outcome; it does not enforce the policy or authorize a live action.
- **Kelulusan / Approvals:** distinguish approval decisions, advisory automatic review and shared account permissions. Language changes must not change policy values, approval outcomes, scope, or audit evidence.
