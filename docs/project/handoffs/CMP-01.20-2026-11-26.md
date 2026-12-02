# Handoff CMP-01.20 — 2026-11-26
Author/role: `kilo-fleet` (`ses_de7082431ffeM39LIgS7uDqq0o` via `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b`); branch `feat/GN-CMP-01-20`; base `92e0037062505ec6b694c57017bef9f214c65182`; worktree `D:/ChatGPT/GN-worktrees/GN-CMP-01-20`.
Goal and feature IDs: `CMP-01.20` — Windows PowerShell live-shell ADR, POSIX test platform guards, and operator docs (F17).
What was actually changed:
- `agent-computer/tests/live-shell.test.ts`: `7e5e494efbb1ced4520dfff14346889d332f6376d5b4c4c49c472e5e8b40f19d`
- `agent-computer/tests/shell.test.ts`: `375434009451d0828939bcc82997c2a3f20b4692ec06712c4f26e10c52f3636c`
- `docs/configuration.md`: `02f2023148de40df46a24c8fcfb21957fdaf39b2449f2c015774621dc989513a`
- `docs/project/adr/0004-windows-powershell-live-shell.md`: `eeb53fa8775f3467016194638463180e6cb8488e9b9f1c39fae3b83b7711dd7d`
What was inherited and left untouched: All files outside `CMP-01.20` delta preserved via snapshot CAS.
Evidence: `docs/project/evidence/cmp-01-20-kilo-fleet-2026-11-26.md`
- `bun --no-env-file test agent-computer/tests/live-shell.test.ts agent-computer/tests/shell.test.ts`: exit `0` (`15 pass, 27 skip`)
- `biome lint --error-on-warnings` on 1 new file(s): exit `0`
Review: `ses_de6fe0667ffePY4b4HlU5ZfHpr` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`) — `VERDICT: APPROVE`.
Status: `done` at verified local scope.
Exact next step: Continue downstream dependent cards on canonical board.
