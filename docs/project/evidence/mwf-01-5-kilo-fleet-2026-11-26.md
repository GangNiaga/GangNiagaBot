# Evidence receipt — MWF-01.5 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MWF-01-5` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`ses_de34839b8ffewg4jerU5JfpaQu`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_de3429404ffePnzeDiPlAJZOEa`), run `mwf-01-5-559ff112`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/automation-script.test.ts`: exit `0` (`25 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on 2 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `server/src/automation/event-routes.ts`: `77e6ddb7e01688dcd72a88ba7622a66418e22dd294f7f2cd8b471add52038e4d`
- `server/src/automation/event-rule.ts`: `20591df0277ac5d4660b649b9341280f2a5f77c64c461e76f7f8da52cf3dd8e6`
- `server/src/automation/index.ts`: `e40cf9d2a4a46acb9805f55daf6b177f8ce772b17282d33e48ec9a1f20099812`
- `server/src/automation/script-engine.ts`: `faa5c280271f8b5ea261235fcd7e3afdbc153f2a8a5fcb8458e2b59ca31dce83`
- `server/tests/automation-script.test.ts`: `31ffdaea0fb6575641a00c07d299a268b881cbabc2cd8ba539c342b28765c15f`

## Independent Review Excerpt
```text
After reviewing all the diff evidence and source files, here's my assessment:

**Implementation verification:**

- **Sandboxed script with scoped KV/read APIs** ✅ - `script-engine.ts` provides a strict `ScriptScope` interface with `kv.get/put`, `read` (read-only fetch), `log`, and `emit`. No module import, filesystem, or process access — the host injects all dependencies for deterministic testing.

- **Bounded schedule/rate/time and payload** ✅ - `ScriptBudget` with `maxSteps`, `maxTimeMs`, `maxPayloadBytes`. `ScriptBudgetExceededError` thrown on cap breach. Steps and payload bytes tracked at every evaluation step.

- **Dry-run no writes** ✅ - When `dryRun: true`, `kv.set` records writes to the result but never applies them to the scoped KV (tests verify `kv.get("k")` remains `undefined`). `emit` records events in the result array but never calls `scope.emit` — `emitted` stays length 0.

- **Preview and explicit external effects approval** ✅ - `previewScript` runs with `dryRun: true`; `preview` returns `matched: result.matched` without starting a run or recording history. `handleEvent` for script rules runs with `dryRun: false`; emitted events are checked against `matchesRule` and only matching events start a workflow run. Comments explicitly note: "Event emission is an external effect: outside dry-run the host must treat it as needing explicit approval."

- **Versioned state** ✅ - `ScriptResult` struct includes `dryRun`, `steps`, `output`, `events`, `writes`, `logs`.

- **All existing behavior tested** ✅ - 25 pass, 0 skip in `automation-script.test.ts`

- **All automated gates pass** ✅ - typecheck exit 0, biome lint exit 0 on 2 new files

- **TypeScript strict types** ✅ - Full structural typing across `EventRule`, `ScriptScope`, `ScriptBudget`, `ScriptResult`, with `kind: "webhook" | "poll" | "script"` throughout.

VERDICT: APPROVE
```

## What this proves
Scoped implementation/verification for `MWF-01.5` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_de3429404ffePnzeDiPlAJZOEa` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-27T19:22:07+08:00, `MWF-01.5`
