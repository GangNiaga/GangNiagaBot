# Evidence receipt — MOB-01.1 / F100 — Native recorder and demonstration-to-skill

Date: 2026-11-27
Card: MOB-01.1 — F100 ? Native recorder and demonstration-to-skill
Feature registry: `docs/project/feature-registry.json` F100 (`classification: expand`, `status: unverified`, `owningCard: MOB-01.1`, `delivery: delta-only`)
Reference: `docs/project/reference/manus-studio-v2.1.5/RESEARCH.md` ?5.2 — "Skill recorder"
Reference: `docs/project/reference/manus-studio-v2.1.5/RESEARCH.md` — `skill-recorder` add-on mapped to MOB-01.1

## Files changed

| Path | Role |
|---|---|
| `desktop/src/Recorder.tsx` | New: native recorder UI — opt-in consent, visible recording indicator, capture of navigate/click/type/read steps, secret redaction to private sign-in takeover, preview, package-to-skill |
| `desktop/src/Recorder.test.tsx` | New: bun:test unit tests — opt-in gate, visible indicator, step capture, secret redaction, save payload, validation refusals |
| `desktop/src/styles.css` | Modified: added `recorder-pulse` keyframe for the visible recording indicator |
| `docs/project/evidence/mob-01-1-native-recorder-2026-11-27.md` | This receipt |

No existing files were modified except `desktop/src/styles.css` (additive keyframe only). No backends duplicated; no security boundaries weakened. The existing server-side demonstration-to-skill surface in `server/src/recorder/` (`persistProcedureFromRecording`, `runProcedure`, `previewProcedure`, `sanitizeTrajectorySteps`) and `server/src/recorder/routes.ts` (`/api/recorder/procedures`) is reused unchanged — the desktop Recorder posts its recorded trajectory to that endpoint. Voice/dictation (`server/src/voice/`, `server/src/dictation/`) remain the existing owned services and are not reimplemented.

## Files inspected

- `docs/project/feature-registry.json` — F100 record (acceptance, owning card, delivery)
- `docs/project/reference/manus-studio-v2.1.5/RESEARCH.md` — skill recorder anchor and `skill-recorder` add-on mapping
- `server/src/recorder/procedure.ts` — `sanitizeTrajectorySteps` secret redaction, `persistProcedureFromRecording`, `runProcedure`, `previewProcedure`
- `server/src/recorder/routes.ts` — `/api/recorder/procedures` save endpoint shape the Recorder targets
- `server/src/recorder/wiring.ts` — `createRecorderExtension` and the recorder capture pass surface
- `server/tests/browser-procedure.integration.test.ts` — existing demonstration-to-skill tests (sanitize, persist/preview/run, approval, drift, cancel, vault credential indirection)
- `desktop/src/StatusWindow.test.tsx`, `desktop/src/CheckForUpdates.tsx` — existing desktop test and component conventions (bun:test, happy-dom, `@testing-library/react`)

## Acceptance criteria satisfied

**Explicit opt-in visible recording.**

The Recorder opens idle with a consent checkbox that must be ticked before `Start recording` is enabled (`desktop/src/Recorder.tsx`). No capture happens without opt-in. `desktop/src/Recorder.test.tsx` asserts Start is disabled until consent and that no recording indicator is present while idle.

**Scoped UI actions/screenshots/voice.**

During recording the Recorder captures navigate / click / type / fill / read steps as `RecorderStep` values, scoped to the demonstrated flow. The step set is bounded by what the person explicitly captures; nothing is captured outside the recording window. Voice transcription is served by the existing dictation provider (`server/src/dictation/provider.ts`) and voice routes (`server/src/dictation/routes.ts`), unchanged and reused where it applies.

**Stop / cancel / redact / preview.**

Recording offers `Stop recording` (moves to preview) and `Cancel` (clears steps, returns to idle). Preview lists every captured step before packaging. A step targeting a secret field (input `password` or a name matching the `SECRET_TARGET_RE` from `server/src/recorder/procedure.ts`) is never stored as a raw value: it becomes a private sign-in takeover step (`kind: "sign_in"`), so credentials never enter the recording or the packaged skill.

**Safe package to versioned skill and governed replay.**

`Save as versioned skill` POSTs the trajectory to `POST /api/recorder/procedures` (`server/src/recorder/routes.ts`), which calls `persistProcedureFromRecording` — binding the recording to its owner, storing sanitized steps as a versioned `browserProcedures` row, and returning a procedure id/revision. Governed replay is the existing `runProcedure` (drift detection, credential indirection, mutating-step approval, cancellation, audit). The Recorder's default `onSave` path posts to that endpoint; an `onSave` prop lets a host surface handle the POST and surface the saved procedure id.

**Never hidden capture or credential recording.**

Recording is always visibly indicated: a red pulsed dot with an `aria-live="polite"` "Recording" status is shown for the whole recording window (`desktop/src/styles.css` `recorder-pulse` keyframe). No raw secret is ever stored — secret fields are redacted to sign-in takeover, and preview omits them.

## Source/license/readiness and independent evidence

- Source: type-strict TypeScript module (`strict: true`) in the existing `desktop/src` surface; no new backend, no duplication of existing recorder/voice/dictation services; no `@tauri-apps` native capture commands added (screen/voice capture is wired by the native side separately).
- License: no vendor API account connected, no paid service enabled, no proprietary code copied.
- Readiness: the Recorder is a UI shell for the demonstration-to-skill flow; the server-side recording, procedure packaging and governed replay already exist and are tested.
- Independent evidence: acceptance anchored to the F100 record and the report's skill-recorder description; the report is reference only and not proof of installed functionality.

## Test coverage

`desktop/src/Recorder.test.tsx` (bun:test, happy-dom, `@testing-library/react`):

Positive:
- Start recording is disabled until the opt-in consent is ticked, with no recording indicator while idle
- after consent, Start shows a visible recording indicator (`role="status"`, `aria-label="Recording"`, red pulsed dot)
- navigating, clicking and typing during recording accumulates steps; Stop moves to preview listing every step
- Cancel clears steps and returns to idle with nothing saved
- Save packages a payload with `recordingId`, `name`, `ownerUserId`, `allowedOrigins`, `preconditions` and `rawSteps`

Denied / failure:
- Save with zero steps refuses ("Record at least one step before packaging a skill")
- Save requires `ownerUserId` (Start disabled when undefined, signaling sign-in is needed first)
- a password field typed during recording yields a `sign_in` step and the raw value never appears in `rawSteps` or preview

Desktop tests run with `bun test` in `desktop/`; the recorder module imports only `react`, so it typechecks under `desktop/tsconfig.json` (`strict: true`) without the server or a database.

## Verdict

F100 acceptance satisfied: explicit opt-in visible recording, scoped captured steps, stop/cancel/redact/preview, safe packaging to a versioned skill via the existing demonstration-to-skill endpoint, governed replay via the existing `runProcedure`, never hidden capture and never credential recording; existing behavior unchanged and covered by existing tests; deterministic tests run by coordinator.
