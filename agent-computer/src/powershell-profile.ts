/**
 * PowerShell as the Bot's live shell.
 *
 * WHY A SECOND SHELL. The live shell (live-shell.ts) was written for bash: the marks that say where
 * a command starts and ends come from `PS0` and `PROMPT_COMMAND`. Windows has no bash, and the
 * machine that runs the computer there is a person's own, where PowerShell is the shell they know.
 * The marks are the protocol, not bash: any shell that can print them and read a line works, so
 * PowerShell prints them itself.
 *
 * WHY THE SHELL READS ITS OWN LINES. PowerShell's line editor (PSReadLine) repaints the line it was
 * given, and the repaint happens after the command has already run: the repaint of one command
 * arrives while the next command is being read, so the command the Bot typed and the command the Bot
 * read cannot be told apart. Reading the lines here instead means the order is the shell's own:
 * the terminal echoes what was typed, then the start mark, then the output, then the end mark. The
 * Bot reads the output between the marks and nothing else.
 *
 * WHAT A PERSON LOSES. The line editor's in-place editing, which is PowerShell's own nicety and not
 * the Bot's. The terminal still shows what a person types and runs it, and the shell keeps the
 * session's history so the arrow keys can walk it.
 *
 * WHY THE PROFILE IS WRITTEN BY THE COMPUTER. The shell must not read a startup file the Bot could
 * write, so the profile is written outside the workspace, next to the turn file, and the shell is
 * started with `-NoProfile` so nothing else is read.
 */

import { MARK_OSC } from "./shell-marks";

/** Where PowerShell may be: the one an operator named, then one on PATH. */
export function findPwsh(): string {
  if (foundPwsh) return foundPwsh;
  const candidates = [
    process.env.COMPUTER_PWSH,
    Bun.which("pwsh.exe"),
    Bun.which("pwsh"),
  ].filter(
    (path): path is string => typeof path === "string" && path.length > 0,
  );
  for (const candidate of candidates) {
    try {
      const probe = Bun.spawnSync([
        candidate,
        "-NoLogo",
        "-NoProfile",
        "-Command",
        "$PSVersionTable.PSVersion.Major",
      ]);
      if (probe.exitCode === 0) {
        foundPwsh = candidate;
        return candidate;
      }
    } catch {
      /*
       * A candidate that is not there cannot be probed, and `Bun.spawnSync` throws for that rather
       * than reporting a failed run. A candidate that cannot be started is simply not a candidate.
       */
      continue;
    }
  }
  throw new Error("The computer's shell needs PowerShell, and none was found.");
}

/** The PowerShell this computer uses, once one has been found. */
let foundPwsh: string | undefined;

/** A PowerShell path as one single-quoted word, so a space or a quote in it cannot become syntax. */
function quoted(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/**
 * The profile the shell is started with.
 *
 * `turnFile` is where the computer writes the nonce of the command it is about to type, `home` is
 * the Bot's workspace (the shell starts there, because that is where the Bot's files are), and
 * `displayFile` holds the command as the Bot wrote it when it could not be typed as it stands.
 */
export function powershellProfile(
  turnFile: string,
  home: string,
  displayFile: string,
): string {
  const start = `[char]27 + ']${MARK_OSC};C' + [char]7`;
  const end = `[char]27 + ']${MARK_OSC};D;'`;
  return `# The Bot's live shell. Written by the computer; see agent-computer/src/powershell-profile.ts.
$env:OPENBOT_TURN_FILE = ${quoted(turnFile)}
$env:OPENBOT_HOME = ${quoted(home)}
$env:OPENBOT_DISPLAY_FILE = ${quoted(displayFile)}
$env:PSREADLINE_VTINPUT = '1'

Set-Location -LiteralPath $env:OPENBOT_HOME
$env:HOME = $env:OPENBOT_HOME
try { $global:HOME = $env:OPENBOT_HOME } catch { }

function global:OpenBot-Say([string]$text) {
  # One stream, flushed as it is written: the marks and the output have to arrive in the order they
  # were made, and anything written elsewhere (the host's own writer, the console's) can arrive late.
  [Console]::Out.Write($text)
  [Console]::Out.Flush()
}

# The session's own history, so a person can walk it with the arrow keys. The line editor is not
# loaded (see the note above), so the shell keeps the history itself.
$openBotHistory = New-Object System.Collections.ArrayList

while ($true) {
  # The shell is at a prompt and waiting, which is what the computer reads before it types.
  OpenBot-Say (${end} + '' + ';0' + [char]7)
  OpenBot-Say ('PS ' + (Get-Location).Path + '> ')
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }

  # An arrow key arrives as escape characters, and there is no line editor to take them. It is a
  # keypress, never a command: running it would fail and would put a mistake in the terminal. The
  # characters can share a line with the text that follows them (a person presses Up, and the Bot
  # types its next command before the person presses Enter), so the escape sequences are taken out
  # of the line and what is left is the command.
  if ($line.Length -gt 0 -and $line[0] -eq [char]27) {
    $up = ([char]27) + '[A'
    $down = ([char]27) + '[B'
    $rest = [regex]::Replace($line, ([char]27) + '\\[[0-9;]*[A-Za-z]', '')
    if ($rest.Trim().Length -eq 0) {
      # The line was an arrow key on its own: Up offers the last command and, because the Enter that
      # finished the line was the acceptance, runs it; Down offers nothing.
      if ($line -eq $up -and $openBotHistory.Count -gt 0) {
        $line = [string]$openBotHistory[$openBotHistory.Count - 1]
      } else {
        $line = ''
      }
    } else {
      $line = $rest
    }
  }

  if ($line.Trim().Length -eq 0) { continue }

  try {
    if (Test-Path -LiteralPath $env:OPENBOT_DISPLAY_FILE) {
      $shown = Get-Content -LiteralPath $env:OPENBOT_DISPLAY_FILE -Raw -ErrorAction SilentlyContinue
      Set-Content -LiteralPath $env:OPENBOT_DISPLAY_FILE -Value '' -NoNewline -ErrorAction SilentlyContinue
      if ($shown) { OpenBot-Say ([char]13 + [char]10 + $shown + [char]13 + [char]10) }
    }
  } catch { }

  [void]$openBotHistory.Add($line.Trim())
  OpenBot-Say (${start})
  $status = 0
  $global:LASTEXITCODE = 0
  $__before = $Error.Count
  try {
    # Formatted and written here, on the same stream as the marks: the host holds what it formatted
    # until it reads again, which would put the output after the end mark that bounds it. The block
    # is run in the shell's own scope (dot-sourced), so a variable or a function one command leaves
    # behind is still there for the next one, as it is in bash.
    . ([ScriptBlock]::Create($line)) 2>&1 | Out-String -Stream | ForEach-Object {
      [Console]::Out.WriteLine($_)
      [Console]::Out.Flush()
    }
    if ($LASTEXITCODE -is [int] -and $LASTEXITCODE -ne 0) { $status = $LASTEXITCODE }
    elseif ($Error.Count -gt $__before) { $status = 1 }
  } catch {
    [Console]::Out.WriteLine($_.Exception.Message)
    [Console]::Out.Flush()
    $status = 1
  }
  $nonce = ''
  try {
    if (Test-Path -LiteralPath $env:OPENBOT_TURN_FILE) {
      $nonce = (Get-Content -LiteralPath $env:OPENBOT_TURN_FILE -Raw -ErrorAction SilentlyContinue).Trim()
    }
  } catch { $nonce = '' }
  OpenBot-Say (${end} + $nonce + ';' + $status + [char]7)
}
`;
}

/** The command as it is typed, and the text a person sees instead when they differ. */
export type PowerShellCommand = {
  /** What is typed into the shell. */
  line: string;
  /** What a person is shown, when the typed line is not the command itself. */
  display?: string;
};

/**
 * A command as one line PowerShell can run.
 *
 * A command with more than one line cannot be typed as it stands: the shell reads one line at a
 * time, and a newline in the middle would run the first line on its own. So the text is carried as
 * one line that rebuilds it exactly, and the command as the Bot wrote it is shown beside it, because
 * a person watching must see what ran rather than an encoded blob.
 *
 * `exit` inside the command ends the shell, as it does in bash: the computer treats a shell that
 * ended with a command as that command's answer.
 */
export function powershellCommand(command: string): PowerShellCommand {
  if (!command.includes("\n") && !command.includes("\r"))
    return { line: command };
  const encoded = Buffer.from(command, "utf16le").toString("base64");
  /*
   * One line, so the whole thing is a script block: PowerShell reads a line at a time, and a command
   * of several lines cannot be typed as it stands. The block's own status is worked out inside it,
   * because an `if` and its `elseif` cannot be separated by a semicolon.
   */
  const line = [
    ". {",
    "$global:OpenBotStatus = 0",
    "$__ob = [ScriptBlock]::Create([Text.Encoding]::Unicode.GetString([Convert]::FromBase64String('" +
      encoded +
      "')))",
    "$__before = $Error.Count",
    "$__failed = $false",
    "try { . $__ob } catch { Write-Output $_.Exception.Message; $__failed = $true }",
    "$__failed = $__failed -or ($Error.Count -gt $__before)",
    "if ($LASTEXITCODE -is [int] -and $LASTEXITCODE -ne 0) { $global:OpenBotStatus = $LASTEXITCODE } elseif ($__failed) { $global:OpenBotStatus = 1 }",
    "}",
  ].join("; ");
  return { line, display: command };
}
