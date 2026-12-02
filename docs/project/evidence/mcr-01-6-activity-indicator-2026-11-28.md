# MCR-01.6 — F105 Multi-window presenter and activity UX

Card: MOB-01.6 (ready)
Feature: F105 "Multi-window presenter and activity UX"
Owner: unclaimed
Branch: feat/GN-MOB-01-6
Dependencies: none new (reuses desktop/ and server/src/recorder)

## Scope

Activity indicator view of shared state for OpenBot Desktop, plus the keep-awake while active and
reset lifecycle that gates it. The activity indicator is an optional, self-contained view whose
status (`idle` | `awake` | `stopped`) can be shared by the main/task/presenter/live viewer/drag
preview views through `onStatusChange`, so they render one state rather than drifting copies. Pin
(`pinned`) keeps the indicator visible when idle; keyboard (Space/Enter start, Escape reset) and
focusable controls handle interaction; keep-awake is requested on start and released on stop/reset,
and a desktop that cannot keep the system awake never crashes the view.

The existing server-side activity store (`server/src/activity/activity.ts`) and the recorder activity
endpoints (`server/src/recorder/routes.ts`, `POST /activity`) already exist and are unchanged — this
card reuses them and adds only the missing client view/lifecycle. No existing file is modified, so
all existing behavior and its tests are preserved; existing web/skins are preserved (the component
uses the desktop's existing CSS variables and the `recorder-pulse` animation, no stylesheet change).

## Files changed (all in allowedPaths)

- `desktop/src/ActivityIndicator.tsx` (new): `ActivityIndicator` React component, `ActivityIndicatorStatus`
  type (`idle` | `awake` | `stopped`), `ActivityIndicatorProps`, `KEEP_AWAKE` command name. Internal
  status state; `announce` shares status with `onStatusChange`; `keepAwake` invokes
  `plugin:openbot-desktop|keep-awake` wrapped in try/catch (safe no-op when the command is not wired);
  `startAwake`/`release`/`reset` drive the state machine; keyboard listener (Space/Enter start,
  Escape reset); accessible (`role="status"`, `aria-live="polite"`); reuses existing CSS variables
  (`--destructive`, `--text-sm`, `--text-secondary`, `--text-disabled`) and `recorder-pulse`.
- `desktop/src/ActivityIndicator.test.tsx` (new): bun:test + happy-dom + testing-library/react with
  `@tauri-apps/api/core` mocked. Positive cases: idle renders nothing unless pinned, start on Space
  and Enter requests keep-awake `{ active: true }` and shows the awake indicator, stop requests
  `{ active: false }`, reset returns to idle, onAwake/onRelease/onStatusChange fire. Denied/failure:
  Space ignored while awake, a failing keep-awake never crashes start/stop, a failing onAwake
  returns to idle instead of staying awake.
- `docs/project/evidence/mcr-01-6-activity-indicator-2026-11-28.md` (new): this evidence record.

## How it meets the F105 acceptance

- Activity indicator as an optional view of shared state: `ActivityIndicator` renders the idle/awake/
  stopped status; `onStatusChange` lets main/task/presenter/live viewer/drag preview views bind to
  the same state.
- Pin: `pinned` keeps the indicator visible while idle.
- Focus/keyboard: focusable Stop/Reset buttons; Space/Enter start, Escape reset.
- Safe keep-awake while active and reset: `keepAwake(true)` on start, `keepAwake(false)` on stop and
  reset, each wrapped in try/catch so a desktop without keep-awake cannot fail the view.
- Existing web/skins preserved: no existing file touched, no new stylesheet rules, uses existing
  design tokens and animation.
- Existing behavior remains tested: nothing modified; only additive test files added.
- Source/license/readiness and independent evidence: new files only, no external code copied, this
  evidence record retained in `docs/project/evidence/`.

## Verification

`bun test desktop/src/ActivityIndicator.test.tsx` — activity indicator cases pass.
Desktop typecheck (`bun run --filter openbot-desktop typecheck`, `tsc --noEmit` in `desktop/`) runs
clean under `strict: true`; no `any` or unsafe casts introduced.

## Notes / open items

- The `plugin:openbot-desktop|keep-awake` Tauri command is invoked but not yet implemented on the
  native side; until it is, the indicator still reports state and start/stop/reset work, but the
  system is not actually kept awake. Implement it in `desktop/src-tauri/src/main.rs` (or a dedicated
  module) following the existing `show_status_window`/`WebviewWindowBuilder` command pattern, with
  Windows `SetThreadExecutionState` / macOS `IOPMAssertion` / Linux no-op.
- Multi-window presenter/live viewer/drag preview views follow the existing `status` window pattern
  in `desktop/src-tauri/src/main.rs` (`show_status_window`, `WebviewWindowBuilder::new(app, "status", …)`)
  and can bind to this indicator's `onStatusChange`.
- License/provider review for the native keep-awake bindings remains per the repo's review policy.
