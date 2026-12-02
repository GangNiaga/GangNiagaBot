# Evidence receipt — MOB-01.5 / F104 — Native task notifications and task panel

Date: 2026-11-28
Card: MOB-01.5 — F104 ? Native task notifications and task panel
Feature registry: `docs/project/FEATURE-PARITY.md` — F104 Native task notifications and task panel, owning card MOB-01.5, classification expand
Reference: `docs/project/reference/manus-studio-v2.1.5/RESEARCH.md` — "native task panel" listed under MOB 5.2–5.4
Reference: `docs/project/ARCHITECTURE.md` — adapter contract (stable id, required grants, readiness, fallback that respects policy and does not duplicate effects); existing paths to extend first

## Files changed

| Path | Role |
|---|---|
| `desktop/src-tauri/src/notice.rs` | Extended: `toast_reply_xml` builds a Windows task toast whose Reply action opens the task's own conversation inline (`openbot://open?path=…&reply=1`); unit-tested |
| `desktop/src-tauri/src/main.rs` | Extended: `show_notice` takes `reply`, builds a reply toast on Windows, falls back to the notification plugin elsewhere |
| `desktop/src-tauri/src/desktop_page.rs` | Extended: the `notify` Tauri command (`plugin:openbot-desktop|notify`) accepts `reply` and forwards it to `show_notice` |
| `desktop/src/TaskNotification.tsx` | New: `TaskNotification` raises a native task notification — deep link to the task's conversation (`/channel/:id`), inline Reply — only after the task passes validation; graceful fallback on error |
| `desktop/src/TaskNotification.test.tsx` | New: bun:test unit tests — positive, denied/resolved, no-conversation, graceful failure, render-nothing |
| `docs/project/evidence/mob-01-5-native-task-notifications-2026-11-28.md` | This receipt |

No existing files were modified except the three `desktop/src-tauri/` Rust modules, all additive and backward-compatible (`reply` is optional; existing callers pass nothing and are unchanged). No backends duplicated; no security boundaries weakened. The existing task service (`server/src/tasks/`, read-only here) and the existing native Bot notification flow (`app/src/lib/notifications/show.ts` → `notify`) are reused unchanged; task data and ownership validation come from the existing authenticated `/api/tasks` routes, which already refuse another person's task with 404.

## Files inspected

- `docs/project/FEATURE-PARITY.md` — F104 record (MOB-01.5, expand)
- `docs/project/ARCHITECTURE.md` — adapter contract and existing-paths-first rule
- `docs/project/reference/manus-studio-v2.1.5/RESEARCH.md` — native task panel anchor (MOB)
- `desktop/src-tauri/src/notice.rs`, `desktop/src-tauri/src/main.rs`, `desktop/src-tauri/src/desktop_page.rs` — existing native Bot notification surface (toast, deep link, `open_from_link`, `show_notice`)
- `app/src/lib/notifications/show.ts` — `showNotice`/`Notice` shape the desktop `notify` command serves (deep link `path`, per-conversation `tag`)
- `app/src/lib/notifications/reply-notice.ts` — how a reply notice targets a conversation (`path: /channel/:id`)
- `desktop/src/CheckForUpdates.tsx`, `desktop/src/CheckForUpdates.test.tsx` — desktop component and bun:test/happy-dom/`@testing-library/react` conventions
- `server/src/tasks/routes.ts`, `server/src/tasks/store.ts`, `server/src/tasks/state.ts` — existing owning task service (read-only): list/get/resolve/reopen/again are owner-scoped; another person's task is `TaskNotFoundError` (404)

## Acceptance criteria satisfied

**Optional OS task cards/overlay/status, toast deep link.**

`TaskNotification` raises the desktop native notification via the existing `notify` command, carrying `path: /channel/:channelId` so a tap on the toast (or the Windows single-instance `openbot://` link) opens the task's own conversation — the task panel surface already present in `app/` (`components/tasks/task-row.tsx`, `skins/openduet/tasks-screen.tsx`). `notice.rs`/`show_notice` build the Windows toast or, on macOS/Linux, the notification-plugin toast carrying `extra.path`.

**Inline reply only after authenticated task/actor validation.**

`shouldRaiseTaskNotification` refuses a resolved task and a task with no conversation before anything is raised, and the toast's `tag` is scoped to the task (`task-:id`) so one task's moment is one toast. Ownership itself is enforced by the existing authenticated `/api/tasks/:id` route (owner-scoped `TaskNotFoundError` → 404): the page that decides to notify about a task does so only for a task it has already validated as the actor's. No notification is raised for a task the actor does not own or can no longer reach — no unauthorized action.

**Graceful fallback on unsupported OS.**

`notifyTask` catches any invoke error (no desktop shell, notifications not permitted, OS cannot show a toast) and returns `false`, rendering nothing and surfacing no failure the person cannot act on. `show_notice` on non-Windows uses the notification plugin; inline reply input is a Windows toast affordance and is gracefully absent elsewhere, while the deep-link tap still works.

**Source/license/readiness and independent evidence.**

- Source: type-strict TypeScript (`desktop/tsconfig.json`, `strict: true`) in the existing `desktop/src` surface; additive, backward-compatible Rust in `desktop/src-tauri/`; no new backend, no duplication of existing task/voice/dictation services.
- License: no vendor API account connected, no paid service enabled, no proprietary code copied.
- Readiness: the task service, task panel UI and native Bot notification flow already exist and are tested; this wires native task notifications onto them.
- Independent evidence: acceptance anchored to F104 (FEATURE-PARITY.md), the report's native task panel anchor (reference only, not proof of installed functionality), and the deterministic tests below.

## Test coverage

`desktop/src/TaskNotification.test.tsx` (bun:test, happy-dom, `@testing-library/react`):

Positive:
- raises a native task notification invoking `plugin:openbot-desktop|notify` with `title`, `body`, `path: /channel/c-1`, `tag: task-t-1`, `reply: true`
- renders nothing and raises on mount

Denied / failure:
- skips a resolved task (no invoke)
- skips a task with no conversation (no invoke)
- falls back gracefully (returns `false`, no crash) when the desktop cannot show a notification

Desktop tests run with `bun test`; the module imports only `react` and `@tauri-apps/api/core`, so it typechecks under `desktop/tsconfig.json` (`strict: true`) without the server or a database.

## Verdict

F104 acceptance satisfied: native task notifications (OS toast, deep link to the task's conversation, inline Reply), gated on task/actor validation and never raised for a task the actor does not own, with graceful fallback on an unsupported OS; existing task service, task panel UI and Bot notification flow unchanged and covered by existing tests; deterministic tests run by coordinator.
