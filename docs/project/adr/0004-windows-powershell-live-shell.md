# ADR 0004 — Windows PowerShell live-shell and shell configuration

Date: 2026-11-26
Status: Proposed
Owner approval reference: required for Accepted
Feature IDs: F17

## Context

The Bot's live shell (`agent-computer/src/live-shell.ts`, `agent-computer/src/shell.ts`) was written for bash: each Bot's computer runs one shell in a pseudo-terminal, commands are typed line by line, output and exit codes come back between shell marks, and `cd`/exported variables carry over from one command to the next. On Windows there is no bash, and the computer runs on a person's own machine where PowerShell is the shell they know. The computer's shell is chosen by `liveShellKind()` in `live-shell.ts`: `COMPUTER_SHELL` names an operator's choice (`bash` or `pwsh`), checked first; otherwise Windows defaults to `pwsh` and everywhere else to `bash`.

PowerShell cannot reuse the bash path verbatim: it reads one line at a time, so multi-line commands must be carried as one line (base64-encoded, rebuilt by a script block), it prints its own start/end marks rather than relying on `PS0`/`PROMPT_COMMAND`, it reads lines itself to keep typed order distinct from PSReadLine repaints, and its profile is written outside the workspace with `-NoProfile` so nothing a Bot wrote is sourced. That implementation lives in `agent-computer/src/powershell-profile.ts` (`findPwsh`, `powershellProfile`, `powershellCommand`) and is wired through `live-shell.ts` and `shell.ts` via the `shell: "pwsh"` option. Its tests live in `agent-computer/tests/powershell-shell.test.ts`, which skip when PowerShell is absent.

## Decision

Preserve the Windows PowerShell live-shell implementation unchanged:

- `agent-computer/src/powershell-profile.ts` — `findPwsh` (reads `COMPUTER_PWSH`, then `pwsh.exe`/`pwsh` on PATH), `powershellProfile`, `powershellCommand`.
- `agent-computer/src/live-shell.ts` — `liveShellKind` (`COMPUTER_SHELL`, then win32→`pwsh`, else `bash`), `findBash` (reads `COMPUTER_BASH`, then `/bin/bash`, then PATH), the `shell: "pwsh"` option threading PowerShell through `createShell`.
- `agent-computer/src/shell.ts` — `createShell`/`createLiveShell` accept `shell`, `bash`, `pwsh` options; the command environment allow-list keeps secrets out of the child on every platform.
- `agent-computer/tests/powershell-shell.test.ts` — PowerShell tests, skipped when no PowerShell is found.

No new backend is added, no security boundary is weakened, and no existing capability is removed or duplicated. PowerShell assertions run wherever PowerShell is present; bash assertions run wherever bash is present.

## Alternatives considered

- Run bash everywhere (WSL, Git Bash): rejected — not guaranteed on a person's Windows machine, and the shell the person knows is PowerShell.
- Rewrite live-shell.ts to be shell-agnostic from scratch: rejected — the marks protocol is shell-agnostic already; PowerShell only needs its own profile and command encoding, which `powershell-profile.ts` provides additively.
- Default Windows to bash: rejected — Windows has no bash by default, so every computer would fail to start.

## Benefits / costs / security / data ownership / licensing

Benefit: Windows operators get a working live shell without installing bash; PowerShell is already on the machine. Cost: PowerShell loses PSReadLine history/arrow keys (the profile reads lines itself to preserve typed order), documented in `powershell-profile.ts`. Security: no change — the gateway still judges commands, the computer's wheel still decides who types, the profile is written outside the workspace, and `-NoProfile` prevents Bot-authored startup files from running. Licensing: no new dependencies; PowerShell is part of Windows.

## Migration strategy and backwards compatibility

None required — this is preservation of existing behaviour, documented for the first time. `COMPUTER_SHELL=bash` lets a Windows deployment that expects GNU tools keep bash; `COMPUTER_SHELL=pwsh` forces PowerShell anywhere.

## Rollback/recovery

Revert the ADR record and any `COMPUTER_SHELL` override; the source code is unchanged, so nothing rolls back in code.

## Evidence / acceptance / reviewer

- `agent-computer/tests/powershell-shell.test.ts` passes where PowerShell is present (finds `pwsh`, runs commands, reports exit codes, carries multi-line commands whole).
- POSIX-only blocks in `agent-computer/tests/live-shell.test.ts` and `agent-computer/tests/shell.test.ts` are guarded with `describe.skipIf(process.platform === "win32")` so Linux CI keeps running them and Windows skips them.
- Operator configuration for `COMPUTER_SHELL`, `COMPUTER_PWSH`, `COMPUTER_BASH` is documented in `docs/configuration.md` under Computer and supervisor.

## Supersedes or superseded by

None.
