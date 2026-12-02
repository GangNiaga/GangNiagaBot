# Evidence receipt — MOB-01.1 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MOB-01-1` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`fastpath-mob-01-1-5fba5faf`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_de2278a6effeR8iHMVXMWBIwVq`), run `mob-01-1-5fba5faf`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test desktop/src/Recorder.test.tsx`: exit `0` (`6 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on 2 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `desktop/src/Recorder.test.tsx`: `72c3420d11e07d9311a7d2167bae9c27e6bde9f10b130c2ef8f3bd73aa6b2bc5`
- `desktop/src/Recorder.tsx`: `fb9527702451647ff477e33c335924abd8e137b24414d012974e23510e5bd63b`
- `desktop/src/styles.css`: `2c95df4c8df39fdae3b68137a2a5b60581591e96a35a47afc53bf5808c941186`
- `docs/project/evidence/mob-01-1-native-recorder-2026-11-27.md`: `59e66cdfd1f5e8a2c74381ad00c483744387e03ac64d8d5017533e1ba5f8b4b8`

## Independent Review Excerpt
```text
**VERDICT: APPROVE**

All automated gates pass:
- `bun --no-env-file test desktop/src/Recorder.test.tsx`: exit 0 (6 pass, 0 skip)
- `bun run --filter server typecheck`: exit 0
- `biome lint --diagnostic-level=error` on 2 new file(s): exit 0

Acceptance criteria verified:
- **Explicit opt-in**: Consent checkbox at `desktop/src/Recorder.tsx:256` must be ticked before "Start recording" enables (`startable = consent && status === "idle" && ownerUserId !== undefined`). Tests at `Recorder.test.tsx:35-47` assert this gate.
- **Visible recording indicator**: Pulse keyframe `recorder-pulse` added in `styles.css`; status element with `aria-live="polite"` and "OpenBot is visibly capturing this demonstration" label at `Recorder.tsx:219-245`.
- **Scoped UI actions**: Captures navigate, click, type, fill, read steps. `recordType` at `Recorder.tsx:107-128` redacts password fields via `SECRET_TARGET_RE` regex, replacing with `sign_in` step ("Private sign-in required") — never stores raw secrets.
- **stop/cancel/preview**: Stop recording transitions to "previewing" state; Cancel resets to idle; "Record again" in preview; Save as versioned skill buttons at each stage.
- **safe package to versioned skill**: `handleSave` at `Recorder.tsx:154-198` packages payload with `recordingId`, `name`, `ownerUserId`, `allowedOrigins`, `preconditions`, `rawSteps` — posts to `/api/recorder/procedures` or calls `onSave` callback.
- **Existing services reused**: Server-side `server/src/recorder/` (`persistProcedureFromRecording`, `runProcedure`, `previewProcedure`, `sanitizeTrajectorySteps`) is unchanged; desktop Recorder posts to that endpoint. Voice/dictation remain separate owned services.
- **All existing behavior tested**: Integration tests at `server/tests/browser-procedure.integration.test.ts` cover sanitize, persist/preview/run, approval, drift, cancel, vault credential indirection. Existing desktop conventions (`StatusWindow.test.tsx`, `CheckForUpdates.tsx`) followed.
- **Source/license/readiness evidence**: Evidence receipt `docs/project/evidence/mob-01-1-native-recorder-2026-11-27.md` documents all changed files, references (`feature-registry.json`, `manus-studio-v2.1.5/RESEARCH.md`), and inspector files inspected.
```

## What this proves
Scoped implementation/verification for `MOB-01.1` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_de2278a6effeR8iHMVXMWBIwVq` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-28T00:32:35+08:00, `MOB-01.1`
