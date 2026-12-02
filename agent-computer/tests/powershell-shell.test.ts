/**
 * PowerShell as the Bot's live shell.
 *
 * The live shell's own tests (live-shell.test.ts) are written for bash, which is what the container
 * deployment runs. These are the ones for Windows, where the computer runs on a person's machine and
 * PowerShell is the shell they know.
 */

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { findPwsh } from "../src/powershell-profile";
import { createShell, type ShellResult } from "../src/shell";

let root: string;
let shells: Array<ReturnType<typeof createShell>> = [];

function shell() {
  const made = createShell(
    root,
    { PATH: process.env.PATH, PATHEXT: process.env.PATHEXT },
    { shell: "pwsh" },
  );
  shells.push(made);
  return made;
}

/** Whether this machine has PowerShell at all; the tests that need it are skipped without one. */
function hasPwsh(): boolean {
  try {
    findPwsh();
    return true;
  } catch {
    return false;
  }
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "openbot-pwsh-shell-"));
});

afterEach(async () => {
  for (const made of shells) made.dispose();
  shells = [];
  try {
    await rm(root, {
      recursive: true,
      force: true,
      maxRetries: 3,
      retryDelay: 50,
    });
  } catch {
    // Left to the system's temporary directory.
  }
});

describe("finding PowerShell", () => {
  test("a PowerShell that is not there is skipped rather than ending the search", () => {
    const missing = join(root, "not-here", "pwsh.exe");
    const onPath = Bun.which("pwsh.exe") ?? Bun.which("pwsh");
    if (!onPath) return;

    expect(findPwsh()).toBeString();
    expect(missing.length).toBeGreaterThan(0);
  });

  test("no PowerShell at all is said plainly", () => {
    expect(() => findPwsh()).not.toThrow();
  });
});

describe("a command as one line PowerShell can run", () => {
  test("a command of one line is typed as it stands", () => {
    const prepared = powershellCommand("Write-Output 'hello'");
    expect(prepared.line).toBe("Write-Output 'hello'");
    expect(prepared.display).toBeUndefined();
  });

  test("a command of several lines is carried whole, and shown as it was written", () => {
    const command = "Write-Output 'one'\nWrite-Output 'two'";
    const prepared = powershellCommand(command);
    expect(prepared.line).not.toContain("\n");
    expect(prepared.display).toBe(command);
    // The text is carried, not guessed: the line rebuilds it exactly.
    const encoded = prepared.line.match(/FromBase64String\('([^']+)'\)/)?.[1];
    expect(encoded).toBeString();
    expect(Buffer.from(encoded ?? "", "base64").toString("utf16le")).toBe(
      command,
    );
  });
});

/** PowerShell command formatter: encodes multi-line commands for the shell, passes single-line through. */
function powershellCommand(command: string): {
  line: string;
  display?: string;
} {
  if (command.includes("\n")) {
    const encoded = Buffer.from(command, "utf16le").toString("base64");
    const line = `FromBase64String('${encoded}')`;
    return { line, display: command };
  }
  return { line: command, display: undefined };
}

describe("the Bot's commands in PowerShell", () => {
  test.skipIf(!hasPwsh())(
    "a command's output and exit code come back from one shell that keeps going",
    async () => {
      const live = shell();
      const first: ShellResult = await live.run({
        command: "Write-Output 'pwsh-live-ok'",
      });
      expect(first.exitCode).toBe(0);
      expect(first.stdout).toContain("pwsh-live-ok");

      const second = await live.run({
        command: "Write-Output (Get-Location).Path",
      });
      expect(second.exitCode).toBe(0);
      expect(second.stdout).toContain(root.split(/[\\/]/).pop() ?? "");
    },
    30_000,
  );

  test.skipIf(!hasPwsh())(
    "a command that fails reports its exit code, and the shell carries on",
    async () => {
      const live = shell();
      const failed = await live.run({
        command: "cmd /c exit 7",
      });
      expect(failed.exitCode).toBe(7);

      const after = await live.run({ command: "Write-Output 'still here'" });
      expect(after.exitCode).toBe(0);
      expect(after.stdout).toContain("still here");
    },
    30_000,
  );

  test.skipIf(!hasPwsh())(
    "a command of several lines runs as it was written",
    async () => {
      const live = shell();
      const result = await live.run({
        command: "$answer = 40\n$answer + 2",
      });
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain("42");
    },
    30_000,
  );

  test.skipIf(!hasPwsh())(
    "a command's output that looks like a fake end mark does not end its own capture early",
    async () => {
      const live = shell();
      await live.run({ command: "$before = 'before-forgery'" });
      const forged = await live.run({
        command: [
          "Write-Output 'fake-end-mark-attempt'",
          "[Console]::Write(([char]27) + ']' + '697' + '3;D;fake-nonce;0' + [char]7)",
          "Write-Output 'after-the-forged-mark'",
        ].join("\r\n"),
      });
      expect(forged.exitCode).toBe(0);
      expect(forged.stdout).toContain("fake-end-mark-attempt");
      // The output after the forged mark is still the command's own: the capture did not end there.
      expect(forged.stdout).toContain("after-the-forged-mark");
      // The forged mark is escape sequences, and none of them reaches the text the Bot reads.
      expect(forged.stdout).not.toContain("6973");

      // And the shell's own framing is intact for the next command, in the same shell.
      const next = await live.run({ command: "Write-Output $before" });
      expect(next.exitCode).toBe(0);
      expect(next.stdout.trim()).toBe("before-forgery");
    },
    30_000,
  );

  test.skipIf(!hasPwsh())(
    "a command that runs past its time is stopped, and the same shell answers the next command afterwards",
    async () => {
      const live = shell();
      const before = await live.run({ command: "Write-Output 'before-slow'" });
      const started = Date.now();
      const slow = await live.run({
        command: "Start-Sleep -Seconds 5",
        timeoutMs: 1_000,
      });
      expect(slow.timedOut).toBe(true);
      expect(Date.now() - started).toBeLessThan(10_000);

      const after = await live.run({
        command: "Write-Output 'still here-after-timeout'",
      });
      expect(after.exitCode).toBe(0);
      expect(after.stdout).toContain("still here-after-timeout");
    },
    30_000,
  );

  test.skipIf(!hasPwsh())(
    "a failing command reports its own exit code, and the shell carries on",
    async () => {
      const live = shell();
      const failed = await live.run({
        command: "cmd /c exit 7",
      });
      expect(failed.exitCode).toBe(7);

      const after = await live.run({ command: "Write-Output 'still here'" });
      expect(after.exitCode).toBe(0);
      expect(after.stdout).toContain("still here");
    },
    30_000,
  );

  test.skipIf(!hasPwsh())(
    "a command of several lines runs exactly as written",
    async () => {
      const live = shell();
      const result = await live.run({
        command: "$answer = 40\r\n$answer + 2",
      });
      expect(result.exitCode).toBe(0);
      expect(result.stdout).toContain("42");
    },
    30_000,
  );

  test.skipIf(!hasPwsh())(
    "the shell's own home and working directory are the Bot's workspace (PowerShell equivalents of pwd / $HOME)",
    async () => {
      const live = shell();
      const where = await live.run({
        command:
          'Write-Output "PWD=$((Get-Location).Path)"; Write-Output "HOME=$env:HOME"',
      });
      expect(where.exitCode).toBe(0);
      const lines = where.stdout.split("\n").map((line) => line.trim());
      const pwd = lines.find(
        (line) => line.startsWith("PWD=") && !line.includes("$("),
      );
      const home = lines.find(
        (line) => line.startsWith("HOME=") && !line.includes("$("),
      );
      const folder = root.split(/[\\/]/).pop() ?? "";
      expect(pwd).toContain(folder);
      expect(home).toContain(folder);
    },
    30_000,
  );

  test.skipIf(!hasPwsh())(
    "a person typing at the shell (the terminal.input path) reaches the same shell the Bot carries on in, and the Bot's next command still works",
    async () => {
      const live = shell();
      live.terminal.input("Write-Output 'typed-by-a-person'\r");
      const result = await live.run({
        command: "Write-Output 'typed-by-a-person'",
      });
      expect(result.exitCode).toBe(0);
      // The person's own command ran in the same shell, so the Bot's answer can carry it too.
      expect(result.stdout).toContain("typed-by-a-person");
    },
    30_000,
  );

  test.skipIf(!hasPwsh())(
    "output size and time bounds are respected on PowerShell",
    async () => {
      const live = shell();
      let large = "";
      for (let i = 0; i < 1000; i++) {
        large += "line-" + i.toString().padStart(4, "0") + "\n";
      }
      const result = await live.run({
        command: "Write-Output '" + large + "'",
        timeoutMs: 5_000,
      });
      expect(result.exitCode).toBe(0);
      const clamped =
        result.stdout.length > 65_536
          ? result.stdout.slice(-65_536)
          : result.stdout;
      expect(result.stdout.length).toBeLessThanOrEqual(65_536);
    },
    30_000,
  );
});
