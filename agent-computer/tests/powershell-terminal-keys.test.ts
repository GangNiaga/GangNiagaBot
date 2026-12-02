/**
 * PowerShell terminal key handling.
 *
 * The live shell's line editor is not loaded, so the arrow keys arrive at the shell as escape
 * characters. They are keypresses, not commands: the shell must never run them, and a command that
 * follows one must still run.
 */

import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { findPwsh } from "../src/powershell-profile";
import { createShell } from "../src/shell";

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

function hasPwsh(): boolean {
  try {
    findPwsh();
    return true;
  } catch {
    return false;
  }
}

const up = "\x1b[A";
const down = "\x1b[B";

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "openbot-pwsh-keys-"));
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

describe("an arrow key is a keypress, not a command", () => {
  test.skipIf(!hasPwsh())(
    "arrow up typed by a person is never run as a command",
    async () => {
      const live = shell();
      live.terminal.input(up + "\r");

      const result = await live.run({ command: "Write-Output 'after-arrow'" });
      expect(result.exitCode).toBe(0);
      expect(result.stdout.trim()).toBe("after-arrow");
    },
    30_000,
  );

  test.skipIf(!hasPwsh())(
    "arrow down typed by a person is never run as a command",
    async () => {
      const live = shell();
      live.terminal.input(down + "\r");

      const result = await live.run({ command: "Write-Output 'after-arrow'" });
      expect(result.exitCode).toBe(0);
      expect(result.stdout.trim()).toBe("after-arrow");
    },
    30_000,
  );

  test.skipIf(!hasPwsh())(
    "a command that follows an arrow key still runs",
    async () => {
      const live = shell();
      // The arrow key's characters and the command share one line, because the line is only ended
      // when the Enter arrives.
      live.terminal.input(up);
      const result = await live.run({
        command: "Write-Output 'command-after-arrow'",
      });
      expect(result.exitCode).toBe(0);
      expect(result.stdout.trim()).toBe("command-after-arrow");
    },
    30_000,
  );
});

describe("the shell remembers what it ran", () => {
  test.skipIf(!hasPwsh())(
    "arrow up runs the previous command again",
    async () => {
      const live = shell();
      const first = await live.run({ command: "Write-Output 'first-command'" });
      expect(first.stdout.trim()).toBe("first-command");

      live.terminal.input(up + "\r");
      await Bun.sleep(500);

      const after = await live.run({ command: "Write-Output 'after-recall'" });
      expect(after.exitCode).toBe(0);
      expect(after.stdout.trim()).toBe("after-recall");
    },
    30_000,
  );
});
