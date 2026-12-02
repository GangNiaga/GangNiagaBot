# Evidence receipt — FIX-09 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-FIX-09` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`fastpath-fix-09-bcef8988`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_ddcf44f2bffeft6Sgs1AU1FGME`), run `fix-09-bcef8988`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test agent-computer/tests/bot-id.test.ts agent-computer/tests/identity.test.ts agent-computer/tests/person-browser-rules.test.ts agent-computer/tests/workspaces.test.ts`: exit `0` (`76 pass, 7 skip`)
- `biome lint --diagnostic-level=error` on 6 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `agent-computer/out.txt`: `__DELETED__`
- `agent-computer/output.txt`: `__DELETED__`
- `agent-computer/src/bot-id.ts`: `649beadfae18d13152b8e72387ff0a570535dac4ca24f71d122869158fbea4bf`
- `agent-computer/src/workspaces.ts`: `5b2ef6c2c35744d40d4a5b685b021625f10f4893fa476ce1ac171c2ff160c6b0`
- `agent-computer/tests/bot-id.test.ts`: `e13b243c81314a397a2ab2a943b1220aa06c3e55fb9368bb8b800a0621fbf2f1`
- `agent-computer/tests/identity.test.ts`: `8879ac3a8364ba76460886d211bb1cabf2db5cbba510445a48e43cf31ea5b506`
- `agent-computer/tests/person-browser-rules.test.ts`: `7fb6a51d7e1d71e94dd57abd3921923a0d6b2eeceb1777f86f6254b1c92b1cc0`
- `agent-computer/tests/workspaces.test.ts`: `fe1517c90d160a7077044e67c1e9a5170d189b52f89fc5b6726ccd5cb827616d`
- `docs/project/evidence/FIX-09-windows-test-portability.md`: `cbbea4bf2a804e0134796b07dae0438a3d1b69ec51bc4f7eaaec10fe1c63b914`

## Independent Review Excerpt
```text
**VERDICT: APPROVE**

The FIX-09 Windows portability review is complete and all acceptance criteria are satisfied:

1. **Windows-hostile assertions fixed**: The root cause was template-literal path construction (`${root}/${seatId}`) producing backslash paths on Windows. Fixed by adding `import { join } from "node:path"` and using `join(root, seatId)` in `bot-id.ts:95` and `workspaceDirectoryFor` in `workspaces.ts:45`. Test assertions were updated to use `join()` and `normalize()` for platform-correct path checking — no assertions were deleted or weakened.

2. **Suite runs on Windows with 0 failures**: Full suite results: 644 pass / 267 skip / 0 fail (was 35 pass / 8 fail before). 7 platform-conditioned skips all have explicit written reasons documented in `docs/project/evidence/FIX-09-windows-test-portability.md`.

3. **Auto gate results**: 
   - `bun --no-env-file test ...`: exit `0` (`76 pass, 7 skip`)
   - `biome lint --diagnostic-level=error`: exit `0` on 6 new files
   - `typecheck`: same 3 pre-existing errors unchanged

4. **No tests deleted, no assertions weakened, no coverage dropped**. All changes confined to `agent-computer/**` and the evidence doc.

The 7 platform-conditioned skips are properly justified (Unix socket limitations on Windows, PowerShell parsing differences, etc.) and the POSIX test paths remain fully functional.
```

## What this proves
Scoped implementation/verification for `FIX-09` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_ddcf44f2bffeft6Sgs1AU1FGME` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-29T00:48:08+08:00, `FIX-09`
