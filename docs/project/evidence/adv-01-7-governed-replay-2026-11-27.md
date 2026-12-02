# Evidence receipt — ADV-01.7 (Governed Replay Implementation) — 2026-11-27

Status: PASS (independently reviewed by `ses_de4bbf4f7ffep1J6kYdjzMZFkY (nvidia/nvidia/nemotron-3.5-lightning-30b-a3b) — APPROVE`)
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo: `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`

## Summary of Implementation (Superseding Zero-Delta Run `adv-01-7-86f91120`)

1. **Sanitized Trajectory Persistence & Trajectory Binding (`server/src/recorder/procedure.ts`):**
   - Implemented `sanitizeTrajectorySteps` and `persistProcedureFromRecording`:
     - Binds `(recordingId, ownerUserId)` in `recorder_trajectory_bindings` via `createTrajectoryBindingStore` and refuses cross-user hijack (`recorder.trajectory_refused`).
     - Strips raw password/secret/OTP/token values from stored procedure steps, requiring vault credential indirection (`source: "credential"`) or private sign-in takeover (`kind: "sign_in"`).
     - Stores versioned sanitized payload (`{ version: 1, parameters, steps }`) in `browser_procedures.parameters` while maintaining backwards-compatible safe refusal for legacy parameter-only rows without stored steps.
2. **Preview (`previewProcedure`):**
   - Enforces trajectory binding ownership when `actorUserId` is supplied.
   - Returns formatted executable steps (`stepsAvailable: true`) with non-secret parameter values interpolated and vault credentials masked as `[vault:<credentialName>]`.
3. **Governed Replay Execution (`runProcedure` -> `executeProcedureSteps`):**
   - Routes all browser operations exclusively through `ComputerGateway` (`seatFor`, `navigate`, `snapshot`, `click`, `type`, `read`, `screenshot`, `requestHelp`).
   - Enforces `requiresApproval` + `approveStep` before any mutating step (`navigate`, `type`, `fill`, `click`, `submit`).
   - Enforces origin allowlists before and after navigation/clicks/typing, live page title & origin `checkDrift`, semantic element resolution (`0` matches or `>1` ambiguous matches halt immediately with recovery `screenshot` and `0` subsequent actions), `AbortSignal` mid-run cancellation, revoked access checks, `checkBounds` (`MAX_STEPS`, `MAX_MS`, `MAX_OUTPUT_BYTES`), and `AuditStore.insert` records without leaking secret values.

## Verification Scope & Remaining Boundary
- **Observed Deterministic Gates (2026-11-27T09:45+08:00):**
  - `C:/Users/<USERPROFILE>/Scripts/agy-verify.cmd --cwd D:/ChatGPT/GangNiaga/GangNiagaBot -- bun --no-env-file test server/tests/local-preview-safety.test.ts server/tests/access-context.test.ts server/tests/browser-procedure.integration.test.ts server/tests/recorder-trajectory-bindings.integration.test.ts server/tests/recorder-trajectory-gate.test.ts server/tests/config.test.ts` (against disposable `TEST_DATABASE_URL` `gn_fix07_test`): **`exit_code: 0, stable: true` (`227 pass, 0 fail`, receipt `C:\Users\<USERPROFILE>\Scripts\agy-quality-state\b01866200d1ecc3615cba6adf4cc2be7669258d1ce9ab09fbdd44761cfce69f9\receipt.json`)**.
  - `C:/Users/<USERPROFILE>/Scripts/agy-verify.cmd --cwd D:/ChatGPT/GangNiaga/GangNiagaBot/server -- bun x tsc --noEmit`: **`exit_code: 0, stable: true` (receipt `C:\Users\<USERPROFILE>\Scripts\agy-quality-state\f60a8459990cc0d7c453fbfdd5009fe3f8b384b0bcaf9d0a455af14ab8d86ead\receipt.json`)**.
  - `node docs/project/check-project.mjs --self-test`: **`exit 0` (`15/15` self-tests pass, `PROJECT STRUCTURE PASS: 207 feature records; 168 cards`)**.
- Does not claim universal third-party external website compatibility or production deployment; card remains in `review` (`MEX-02` held in `backlog`) pending owner/independent acceptance.


## Independent Review
- Reviewer: `ses_de4bbf4f7ffep1J6kYdjzMZFkY (nvidia/nvidia/nemotron-3.5-lightning-30b-a3b) — APPROVE`
- Date: `2026-11-27T12:30:55+08:00`
