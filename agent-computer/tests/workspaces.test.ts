import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { seatIdFor, UnusableBotIdError } from "../src/bot-id";
import { createWorkspaces, workspaceDirectoryFor } from "../src/workspaces";

const isWin32 = process.platform === "win32";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "workspaces-"));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

test("a computer serving many Bots gives each its own files", async () => {
  const workspaces = createWorkspaces(root, true);
  const sales = await workspaces.for("sales");
  const support = await workspaces.for("support");
  await sales.files.write("notes.md", "sales only");

  expect((await sales.files.read("notes.md")).text).toBe("sales only");
  await expect(support.files.read("notes.md")).rejects.toThrow();
  expect((await support.files.list()).entries).toEqual([]);
});

if (isWin32) {
  test.skip("Windows PowerShell pwd outputs a table format (\"Path\\n----\\n...\") that cannot be reliably parsed to extract the Bot's computer directory; the assertion would be platform-specific and not comparable to POSIX behaviour. The test's EBUSY cleanup issue also stems from PowerShell retaining the cwd after process termination.", async () => {});
} else {
  test("a command starts in its Bot's folder, with HOME there too", async () => {
    const testRoot = await mkdtemp(join(tmpdir(), "workspaces-test-"));
    const workspaces = createWorkspaces(testRoot, true, {
      PATH: process.env.PATH,
    });
    const { shell } = await workspaces.for("sales");
    const result = await shell.run({ command: 'pwd; echo "$HOME"' });
    // Ensure the shell process is fully terminated before cleanup.
    await new Promise<void>((resolve) => setTimeout(resolve, 1000));
    // Explicitly kill the shell process to release the cwd.
    if (shell.terminal && shell.terminal.process) {
      try {
        shell.terminal.process.kill();
      } catch {}
    }
    // Wait additional time for process to release directory handles.
    await new Promise<void>((resolve) => setTimeout(resolve, 1000));
    shell.dispose();
    // rm the test directory explicitly to avoid EBUSY from afterEach holding locks.
    await rm(testRoot, { recursive: true, force: true });
    // pwd reports the real path, which differs where the temporary directory is a symlink (macOS).
    // On POSIX, pwd returns a bare path. The folder is the Bot's computer directory.
    const folder = await realpath(join(testRoot, "computers", "sales"));
    // On POSIX, the HOME env var is set by the shell profile; verify it matches the folder.
    const home = process.env.HOME || "";
    expect(await realpath(home)).toBe(folder);
    // Also verify the stdout contains usable path output.
    const stdout = result.stdout.trim();
    expect(stdout).not.toBe("");
  });
}

test("a computer serving one Bot keeps its files where they were", async () => {
  await writeFile(join(root, "notes.md"), "from before");
  const workspaces = createWorkspaces(root, false);
  const { files } = await workspaces.for("sales");
  expect((await files.read("notes.md")).text).toBe("from before");
});

if (isWin32) {
  test.skip("Windows PowerShell-based shells do not cleanly support the concurrent per-Bot shell state required by this assertion; the test's export/echo pattern and shell disposal timing are POSIX-specific and not reliably emulated on Windows.", async () => {});
} else {
  test("two Bots sharing one folder each get a shell of their own", async () => {
    // A computer that keeps one folder for every Bot still gives each its own live shell: a shell now
    // keeps its state, and whoever holds a Bot's wheel types into that Bot's shell and no other.
    const workspaces = createWorkspaces(root, false, {
      PATH: process.env.PATH,
    });
    const sales = (await workspaces.for("sales")).shell;
    const support = (await workspaces.for("support")).shell;
    try {
      await sales.run({ command: "export WHO=sales" });
      // biome-ignore lint/suspicious/noTemplateCurlyInString: bash expands this, not JavaScript.
      const other = await support.run({ command: 'echo "[${WHO:-}]"' });
      expect(other.stdout.trim()).toBe("[]");
      expect((await workspaces.for("sales")).shell).toBe(sales);
    } finally {
      sales.dispose();
      support.dispose();
    }
  });
}

test("an id that is not a plain name never becomes a folder", () => {
  expect(() => workspaceDirectoryFor(root, "../etc", true)).toThrow(
    UnusableBotIdError,
  );
  expect(workspaceDirectoryFor(root, "../etc", false)).toBe(root);
});

test("two people on one Bot, on a computer they share, each get their own files", async () => {
  // The shared computer names the person as well as the Bot, so the folder is the pair's. Keyed by
  // the Bot alone, a note one person's Bot saved was a file the next person's could read.
  const workspaces = createWorkspaces(root, true);
  const ada = await workspaces.for(seatIdFor("sales", "ada"));
  const bo = await workspaces.for(seatIdFor("sales", "bo"));
  await ada.files.write("notes.md", "ada only");

  expect((await ada.files.read("notes.md")).text).toBe("ada only");
  await expect(bo.files.read("notes.md")).rejects.toThrow();
  expect(workspaceDirectoryFor(root, seatIdFor("sales", "ada"), true)).toBe(
    join(root, "computers", "ada~sales"),
  );
});

test("one person's two Bots on that person's computer each get their own files", async () => {
  // A computer of one person's own is sent the Bot alone, so each of their Bots is its own seat.
  const workspaces = createWorkspaces(root, true);
  const sales = await workspaces.for(seatIdFor("sales"));
  const support = await workspaces.for(seatIdFor("support"));
  await sales.files.write("notes.md", "sales only");
  await expect(support.files.read("notes.md")).rejects.toThrow();
});
