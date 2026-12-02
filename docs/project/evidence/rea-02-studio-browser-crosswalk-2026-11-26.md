# REA-02 Studio Browser & Control Lease Crosswalk (F12–F19)

**Date:** 2026-11-26
**Source:** static source-code reading only. No shell commands run. No tests executed. All classifications below are based on reading the listed files; nothing in this document is a verified test result.
**Status of evidence:** static. Every file, symbol, and line anchor below was read from the working tree; every test anchor was read from the test files. "Verified" means nothing — nothing was run.

## Scope

Read-only evidence for features F12–F19 from `docs/project/feature-registry.json` (lines 105–180), cross-mapped against the Studio Browser & control-lease surface.

Files read:

| # | File |
|---|------|
| 1 | `docs/project/feature-registry.json` (lines 105–180 only) |
| 2 | `app/src/routes/_authed/_app/studio.tsx` |
| 3 | `app/src/components/studio/studio-canvas.tsx` |
| 4 | `app/src/components/studio/studio-stage.tsx` |
| 5 | `app/src/components/studio/studio-browser-pane.tsx` |
| 6 | `app/src/lib/computers/use-control.ts` |
| 7 | `server/src/computer/routes.ts` |
| 8 | `server/src/computer/gateway.ts` |
| 9 | `app/tests/bot-browser.test.tsx` |
| 10 | `server/tests/bot-browser-routes.integration.test.ts` |

Files NOT read (per instruction): `START-HERE.md`, `KANBAN.md`, `HANDOVER.md`, `kanban.json`.

## Classification legend

| Class | Meaning |
|-------|---------|
| `expand` | Feature exists in the Studio surface as an extension of the base browser/control surface. |
| `alternative` | Feature is an alternative control/render mode, not the default Studio path. |
| `missing` | Referenced anchor/symbol not found in any file read. |
| `conditional` | Present only under a gate (agentId, control holder, ready state, isolation mode). |
| `static` | Evidence is source code only; runtime behaviour not exercised or verified. |

## Crosswalk summary (F12–F19)

| ID | Title | Registry classification | Anchors in registry | Evidence status | Crosswalk classification | Primary file anchors |
|----|-------|------------------------|---------------------|-----------------|--------------------------|----------------------|
| F12 | Browser automation | alternative | `server/src/computer; agent-computer` | static read | `conditional` + `expand` | `server/src/computer/routes.ts:334` (navigate), `:392` (click), `:400` (type), `:420` (key), `:438` (scroll); `server/src/computer/gateway.ts:691` (`govern`); `app/src/lib/computers/use-control.ts:185` (`useComputerControl`); `app/src/components/studio/studio-browser-pane.tsx:31` (`BotBrowserPane`) |
| F13 | Browser dock | expand | `BrowserDock renderer` | static read | `missing` | No `BrowserDock` symbol found in any file read. Studio tab system exists at `app/src/components/studio/studio-stage.tsx:821` (`role="tablist"`) but no dock renderer. |
| F14 | Browser picture-in-picture | alternative | `browserPip renderer` | static read | `missing` | No `browserPip` / PiP symbol found in any file read. |
| F15 | Browser live view | expand | `BrowserLiveView renderer; app/src/components/studio` | static read | `expand` + `conditional` | `app/src/components/studio/studio-browser-pane.tsx:162` (`LiveScreen`); `app/src/components/studio/studio-stage.tsx:922` (`WebPreviewPanel` iframe preview, lines 117–391); `ComputerViewPanel`/`ComputerTerminal` imported at lines 22–23 but gated behind `computerConnected` (line 925). |
| F16 | Browser profiles | expand | `server/src/computer; BrowserProfileColor renderer` | static read | `partial` + `missing` | `server/src/computer` routes exist (`routes.ts`, `gateway.ts`) but no `BrowserProfileColor` renderer found in any file read. |
| F17 | Native computer use | alternative | `resources/cua-driver; server/src/computer/desktop-uia.ts` | static read | `missing` | No `desktop-uia.ts`, `cua-driver`, or native-computer symbol found in any file read. |
| F18 | Remote desktop | alternative | `resources/remote-desktop-runtime; RemoteDesktopWorkspace renderer` | static read | `missing` | No remote-desktop-runtime or `RemoteDesktopWorkspace` symbol found in any file read. |
| F19 | Sunshine/Moonlight | alternative | `resources/remote-desktop-runtime/source-manifest.json` | static read | `missing` | No `source-manifest.json` or Sunshine/Moonlight symbol found in any file read. |

## F12 — Browser automation (registry: alternative, unverified)

Registry acceptance: "Select supported engine; perform authorized fixture navigation and interaction; prove egress and cancellation."

### Server surface (authoritative governance seam)

`server/src/computer/routes.ts` — every acting route is gated by the `/:botId/*` middleware at line 110 (`requireUser` + `canUseBot`), then funnels through `gateway.*` calls:

- `GET /:botId/status` — line 169 → `gateway.status(seat)` (line 170). Read-only, never wakes the computer (comment block lines 174–190).
- `GET /:botId/screenshot` — line 191 → `gateway.screenshot(seat)` (line 202), after a `status` readiness check (line 195). Returns `ready: false` when not ready rather than erroring.
- `GET /:botId/read` — line 208 → `gateway.read(await seatOf(context))`.
- `POST /:botId/navigate` — line 334 → `gateway.navigate(...)` (line 351), then `keepFrameOf(...)` (line 284, called at line 362). Refusals mapped: `ActionRefusedError` → 403 (line 365), `NavigationRefusedError` → 403 (line 371).
- `POST /:botId/snapshot` — line 378 → `gateway.snapshot(await seatOf(context))`.
- Acting routes via `act(...)` helper (line 1120): `click` (line 392), `type` (line 400), `key` (line 420), `scroll` (line 438), plus control routes `take` (line 599), `release` (line 610), `cancel` (line 625), `secret` (line 640), `human/secret` (line 672), `human/:kind` (line 688), file routes (lines 797–902), `exec` (line 853).
- `GET /:botId/control` — line 451 → `gateway.control(...)` (line 454), polled by the surface next to the screen (comment line 448).
- `POST /:botId/control/request` — line 464 → `gateway.requestHelp(...)` (line 466).
- Fleet/admin routes: `GET /fleet` (line 495, `requireAdmin`), `POST /fleet` (line 514), `GET /:botId/computers` (line 561), `stop/reset/update` computer routes (lines 576–597).
- `GET /:botId/page-frame/:toolCallId` — line 764, read-only frame lookup scoped to the asker's own seat.
- Policy routes: `GET /policy` (line 911), `PUT /policy` (line 916), `POST /policy-dry-run` (line 1013).

`server/src/computer/gateway.ts` — `createComputerGateway` (line 377) returns the `ComputerGateway` interface (line 215). Central governance is `govern(...)` (line 691): resolve ref against stored snapshot → evaluate action policy (`evaluateActionPolicy`, line 786) → approval gate (line 854) → write audit attempt row (line 915) → act → write failure/stop row on error (line 935). All acting methods (`navigate` line 1408, `click` line 1429, `type` line 1502, `key` line 1531, `scroll` line 1554, file/command methods) pass through `govern`. Control methods (`requestHelp` line 1047, `takeControl` line 1067, `releaseControl` line 1088, `cancelControl` line 1103, `control` line 1118) write control-audit events via `writeControlEvent` (line 1958) but are **not** policy-gated (comment lines 1039–1045). Egress/navigation target guard is applied by the transport (`checkComputerAddress`, `target.ts`, referenced at routes.ts line 61 and gateway.ts lines 457–464).

### Client/Studio surface

`app/src/lib/computers/use-control.ts`:
- `createControlStore(computerId)` (line 31): one authoritative poll + mutation gate per visible Bot, shared by chat/sidebar/modal. Polls `readControl` every 1000 ms when visible (line 142), pauses input after `MISSED_READS_BEFORE_PAUSE = 2` missed reads (line 28).
- `useComputerControl(computerId, enabled = true)` (line 185): returns `{ control, busy, problem, someoneElse, change, refresh }`. `someoneElse` computed by `heldByOther(...)` (line 173) — true when `control.holder === "human"` and `control.heldBy !== me`.
- `change(action)` (line 84): guards against `snapshot.busy || snapshot.control?.transitioning` (line 85); dispatches `takeControl` / `releaseControl` / `cancelControl` (lines 100–110).

`app/src/components/studio/studio-browser-pane.tsx`:
- `StudioBrowserPane` (line 22): returns "Select a Bot to open its browser." when `!agentId` (line 23); otherwise delegates to `BotBrowserPane` keyed by `agentId` (line 30).
- `BotBrowserPane` (line 33): reads `botBrowserStateQueryOptions(agentId)` (line 41), `botBrowserTabsMutationOptions(cache, agentId)` (line 44), `useComputerControl(agentId)` (line 45).
- `driving` (line 51): true only when `state?.mine && !browser.isError && ownership.control.holder === "human" && !ownership.control.transitioning && !ownership.someoneElse && !ownership.busy`.
- `openTab()` (line 61): guarded by `if (!driving || tabs.isPending) return` (line 62); submits `initialUrl` once via `setSubmitted(pending)` + `onInitialUrlConsumed?.()` (lines 63–67) so a failed navigation is never replayed on reopen; mutates tabs `{ action: "new", url: pending }` or `{ action: "new" }` (line 68).
- Render: `ComputerControlButton` in header (line 80); "Someone else has control." when `ownership.someoneElse` (line 85); retry connection on `browser.isError` (line 90); "Take control above..." prompt when `!driving` (line 107); open-browser tab bar when `state?.open` (line 141) with `BotBrowserBar` + `LiveScreen` (lines 142–169), `driving` passed to `LiveScreen` (line 165), `retryKey={retry}` (line 166), `onProblem={setStreamProblem}` (line 167).

`app/src/components/studio/studio-stage.tsx`:
- `StudioStage` (line 944) wraps `StudioStageInner` (line 679) in a `QueryClientProvider` when no existing client (line 948); stage keyed by `agentId ?? "__none__"` (line 947) so tabs persist across first-message creation but reset on Bot change.
- `StudioStageInner` queries `computerStatusQueryOptions(agentId ?? "")` (line 720); `computerConnected` (line 727) requires `agentId && !isError && (state === "ready" || state === "starting")`.
- Status dot/label derived from `computerState` (lines 732–751): absent/starting/ready/unreachable/offline.
- `renderComputerUnavailable(surfaceLabel)` (line 773): no Bot / checking / unreachable / offline cards.
- Tabs: `activeTab === "browser"` renders `StudioBrowserPane` (lines 890–897) with `agentId`, `agentName`, `initialUrl={pendingUrl}`, `onInitialUrlConsumed`. `activeTab === "terminal"` renders `ComputerTerminal computerId={agentId}` (line 927) only when `computerConnected && agentId` (line 925). `activeTab === "vision"` renders `ComputerViewPanel agentId={agentId} name={agentName}` (line 935) under the same gate. `activeTab === "preview"` renders `WebPreviewPanel` (line 922) — iframe preview, unconditionally present (not control-gated), with recursion guard for `/studio` targets (lines 181–193).
- `StudioLauncher` (line 878) for `activeTab === "new"`: `openAddress` sets `pendingUrl` and opens "browser" tab (line 882); `searchFiles` opens "files" tab (line 886).

`app/src/components/studio/studio-canvas.tsx`:
- `StudioCanvas` (line 47): left pane (chat + approvals + composer, lines 189–413) and right pane (`StudioStage`, line 449). Resizable split 25–65% (lines 44–45, 61, 424–433). `StudioStage` receives `activeTab`, `agentId={effectiveAgentId}`, `agentName`, `parentChannelId={selectedChannelId}`, `onTabChange` (lines 449–461).
- `studio.tsx` (line 9): route `/_authed/_app/studio`, validates `agent`/`channel`/`tab` search params, renders `StudioCanvas`.

### Test anchors

`app/tests/bot-browser.test.tsx`:
- "Studio waits for explicit control and opens the launcher's URL once in the selected Bot's tabs" (line 445): renders `StudioBrowserPane` with `agentId`, `agentName`, `initialUrl`; asserts "Open in new tab" is disabled until "Take control" clicked (lines 461–470); asserts exactly one `tabs` POST `{ action: "new", url }` (lines 473–480); asserts `onInitialUrlConsumed` fired once (line 481); asserts no `/api/browser` requests (line 482).
- "Studio does not connect a browser without a selected Bot" (line 486): renders `<StudioBrowserPane />` with no `agentId`; asserts "Select a Bot" text and zero requests (lines 487–490).
- Remaining tests (lines 492–1375) exercise `ComputerView` (the shared browser screen, not Studio): take/hand-back control, Record, narration, tabs keyboard navigation, clear browser data, multi-person isolation. These validate the underlying control-lease contract that Studio's `StudioBrowserPane` consumes.

`server/tests/bot-browser-routes.integration.test.ts`:
- Real routes + real database against a stand-in computer (`Bun.serve` at line 209). `createComputerGateway` wired with `provider`, `auditStore`, `policy: () => undefined`, `token: COMPUTER_TOKEN`, `seats` resolver (lines 467–478). `botBrowser` mount with `pushPolicy` (lines 500–513); `refusingApp` variant with `recordRefused` (lines 516–524).
- "who reaches a Bot's browser" (line 601): 404 for `cy` (cannot use Bot), 404 for person's own browser id, 404 for old `/api/demonstrations` routes; nothing reaches the computer.
- "the bar" (line 649): refuse navigate/tabs for non-wheel holder (409, "Take control of the Bot's browser first."); after `takeWheel("ada")`, only Ada can navigate/tabs; Ben gets 409; `file://` and `javascript:` URLs refused 400 ("Only web addresses open here."); after `handBack`, navigate returns 409.
- "through OpenBot's own HTTP server" (line 723): route timeouts exceed Bun's 10 s idle close; slow page/Stop answered never-empty; stuck browser → 504 in < 10 s.
- "recording in a Bot's browser" (line 854): Record mints connection only for wheel holder; nobody else stops/narrates; Stop revokes connection; `recorder.revoked` audit rows; shared-computer Record refusal (`SHARED_COMPUTER_RECORD`); computer-refused start leaves no connection/policy.
- "a Bot on each person's own seat" (line 1258): per-person seats, `personSeat(personId, botId)`; one person's hand-back ends only their own recording.
- "clearing a Bot's browser" (line 1324): wheel-holder only; Cancel does nothing; Clear wipes and shows fresh browser.

### Classification & remaining acceptance items (F12)

- Crosswalk class: `conditional` (drive requires `agentId` + wheel held + ready state) + `expand` (Studio layers browser pane onto the shared computer surface).
- Remaining acceptance items (unverified, static only):
  - Select supported engine: engine/provider selection not visible in files read; `provider` is injected into `createComputerGateway` (gateway.ts line 151) but no engine-selection UI found in Studio files.
  - Perform authorized fixture navigation and interaction: covered structurally by `/navigate`, `/click`, `/type`, `/key`, `/scroll` routes and `StudioBrowserPane.openTab()`, but not executed.
  - Prove egress and cancellation: egress target guard exists (`checkComputerAddress`, gateway.ts lines 457–464; routes.ts line 61 import); cancellation exists (`cancelControl` route line 625, gateway.ts line 1103) but not proven by test execution.
- Status: `unverified` (per registry). Evidence is static source reading.

## F13 — Browser dock (registry: expand, unverified)

Registry acceptance: "Dock and reopen same session; verify navigation and keyboard."

- Anchor `BrowserDock renderer`: **not found** in any file read. Studio uses a tab strip (`role="tablist"`, studio-stage.tsx line 821) with `STUDIO_VIEWS` from `./studio-launcher` (imported line 29), not a dock.
- Crosswalk class: `missing`.
- Remaining acceptance items: dock renderer, dock/reopen session persistence, navigation+keyboard verification in a docked context. All unverified/static.

## F14 — Browser picture-in-picture (registry: alternative, unverified)

Registry acceptance: "Open/close PiP, preserve session, deny unauthorized view."

- Anchor `browserPip renderer`: **not found** in any file read. No PiP symbol, no `pictureInPicture` reference, no unauthorized-view denial for PiP in files read.
- Crosswalk class: `missing`.
- Remaining acceptance items: PiP renderer, open/close, session preservation across PiP, unauthorized-view denial. All unverified/static.

## F15 — Browser live view (registry: expand, unverified)

Registry acceptance: "Stream authorized session and handle disconnect/takeover."

- `app/src/components/studio/studio-browser-pane.tsx` line 162: `LiveScreen` from `@/components/computer/live-screen`, rendered when `state?.open` (line 141), driven only when `driving` (line 165), with `retryKey={retry}` (line 166) and `onProblem={setStreamProblem}` (line 167); "Retry screen" button (lines 147–160) resets `retry` and clears `streamProblem`.
- `app/src/components/studio/studio-stage.tsx` line 922: `WebPreviewPanel initialPreviewUrl={initialPreviewUrl}` for `activeTab === "preview"` — iframe-based preview (lines 366–387), sandboxed (`allow-scripts allow-same-origin allow-forms allow-popups allow-modals`, line 371), recursion guard for `/studio` targets (lines 181–193), viewport presets desktop/tablet/mobile (lines 161–178).
- `studio-stage.tsx` lines 22–23: imports `ComputerViewPanel` and `ComputerTerminal` from `@/components/computer`; `ComputerViewPanel` rendered for `activeTab === "vision"` (line 935) only when `computerConnected && agentId` (line 934).
- `studio-stage.tsx` lines 720–751: `computerStatus` query drives `computerConnected` and the status dot/label; `renderComputerUnavailable` (line 773) covers no-Bot/checking/unreachable/offline states — this is the disconnect/takeover surface.
- Crosswalk class: `expand` (LiveScreen + WebPreviewPanel in Studio) + `conditional` (live screen only when `state?.open` and `driving`; ComputerView/ComputerTerminal only when `computerConnected`).
- Remaining acceptance items: stream authorized session (present structurally via LiveScreen/WebPreviewPanel), handle disconnect (retry button + `onProblem`, status dot), handle takeover (control hand-back via `ComputerControlButton` line 80, `useControl.change`). All unverified/static.

## F16 — Browser profiles (registry: expand, unverified)

Registry acceptance: "Separate profiles; persisted chosen identity; no cookie/token leak."

- `server/src/computer` routes exist (`routes.ts`, `gateway.ts`) and `computer-key.ts` concepts (`personSeat`, `botSeat`, `seatFor`) are referenced in routes.ts lines 14–18 and used in gateway.ts seat resolver default (line 404–406) and test seat wiring (integration test lines 474–477). `resetComputer`/`resetTarget` wipe profiles (gateway.ts lines 1231–1252, 1290–1309) with audit rows (`computer.reset`, `computer.browser_cleared` line 1258).
- Anchor `BrowserProfileColor renderer`: **not found** in any file read. No profile-color symbol, no persisted-identity UI, no cookie/token-leak test surface in files read.
- Crosswalk class: `partial` (server seat/profile infrastructure present) + `missing` (renderer and profile UI absent from files read).
- Remaining acceptance items: separate profiles, persisted chosen identity, no cookie/token leak, `BrowserProfileColor` renderer. All unverified/static.

## F17 — Native computer use (registry: alternative, unverified)

Registry acceptance: "Select native vs sandbox; consent, scoped action fixture, cancel and audit."

- Anchors `resources/cua-driver` and `server/src/computer/desktop-uia.ts`: **not found** in any file read. No native-computer, CUA, or desktop-UI-automation symbol in files read. The computer surface here is browser automation (navigate/click/type/key/scroll against a headless browser), not native desktop control.
- Crosswalk class: `missing`.
- Remaining acceptance items: native-vs-sandbox selection, consent, scoped action fixture, cancel, audit. All unverified/static.

## F18 — Remote desktop (registry: alternative, unverified)

Registry acceptance: "Authorize remote session and stream, disconnect/reconnect; deny foreign desktop."

- Anchors `resources/remote-desktop-runtime` and `RemoteDesktopWorkspace renderer`: **not found** in any file read. No remote-desktop symbol in files read.
- Crosswalk class: `missing`.
- Remaining acceptance items: authorize remote session, stream, disconnect/reconnect, deny foreign desktop, `RemoteDesktopWorkspace` renderer. All unverified/static.

## F19 — Sunshine/Moonlight (registry: alternative, unverified)

Registry acceptance: "License review; optional independently configured backend, no public default ports; test stream and takeover."

- Anchor `resources/remote-desktop-runtime/source-manifest.json`: **not found** in any file read. No Sunshine/Moonlight symbol, no manifest reference in files read.
- Crosswalk class: `missing`.
- Remaining acceptance items: license review, optional backend config, no public default ports, test stream, test takeover. All unverified/static.

## Control lease capability map (Studio surface)

| Capability | Symbol / file:line | Gate | Notes |
|------------|-------------------|------|-------|
| Read control state | `useComputerControl` → `readControl`, `app/src/lib/computers/use-control.ts:48` | polls every 1s when visible | shared store per `computerId` |
| Take control | `gateway.takeControl`, `routes.ts:599`; client `useControl.change("take")`, `use-control.ts:102` | `!busy && !transitioning` | audited `computer.control_taken` |
| Release control | `gateway.releaseControl`, `routes.ts:610`; client `change("release")` | requires `requestId` | audited `computer.control_released`; `wheelReturned`/`wheelMayHaveReturned` (routes.ts lines 620, 631) |
| Cancel control | `gateway.cancelControl`, `routes.ts:625`; client `change("cancel")` | requires `requestId` | audited `computer.help_cancelled` |
| Request help | `gateway.requestHelp`, `routes.ts:464` | none beyond seat | audited `computer.help_requested`; not policy-gated (gateway.ts lines 1039–1045) |
| Drive browser (navigate/tabs) | `StudioBrowserPane.openTab`, `studio-browser-pane.tsx:61` | `driving` (line 51) | `driving` = mine + holder human + not transitioning + not someoneElse + not busy |
| Live screen | `LiveScreen`, `studio-browser-pane.tsx:162` | `state?.open` + `driving` | retry via `retryKey`, `onProblem` |
| Computer status | `gateway.status`, `routes.ts:169`; `computerStatusQueryOptions`, `studio-stage.tsx:720` | read-only, never wakes | states: absent/starting/ready/unreachable |
| Screenshot | `gateway.screenshot`, `routes.ts:191` | after status ready check | read-only |
| Page frame | `GET /:botId/page-frame/:toolCallId`, `routes.ts:764` | asker's own seat candidates | read-only |

## Test-anchor index

| File | What it covers | Relevant lines |
|------|---------------|----------------|
| `app/tests/bot-browser.test.tsx` | `StudioBrowserPane` unit rendering: control-gated open, no-Bot guard, URL-once submission | 445–484, 486–490 |
| `app/tests/bot-browser.test.tsx` | Underlying screen contract (take/hand-back, Record, narration, tabs, clear, multi-person) — consumed by Studio, not Studio-specific | 492–1375 |
| `server/tests/bot-browser-routes.integration.test.ts` | Real routes + stand-in computer: access control, bar, recording, egress policy, timeouts, per-person seats, clearing | 601–1375+ |

## Remaining acceptance items (all F12–F19, unverified/static)

Per registry, every F12–F19 feature has `status: "unverified"` and `evidence: []`. Nothing in this document changes that. Items below are read from registry acceptance text and file structure only; none were executed.

- F12: engine selection; authorized fixture navigation/interaction; egress proof; cancellation proof.
- F13: dock renderer; dock/reopen same session; navigation+keyboard in dock.
- F14: PiP renderer; open/close PiP; session preserved; unauthorized view denied.
- F15: stream authorized session; disconnect handling; takeover handling.
- F16: separate profiles; persisted chosen identity; no cookie/token leak; `BrowserProfileColor` renderer.
- F17: native-vs-sandbox selection; consent; scoped action fixture; cancel; audit.
- F18: authorize remote session; stream; disconnect/reconnect; deny foreign desktop; `RemoteDesktopWorkspace` renderer.
- F19: license review; optional independently configured backend; no public default ports; test stream; test takeover.

## Honesty note on static evidence

This document records file paths, symbols, and line anchors read from the working tree on 2026-11-26. It does not assert that any feature works, that any test passes, or that any acceptance item is met. `unverified` registry statuses are unchanged. No shell commands were run and no tests were executed as part of producing this evidence.
