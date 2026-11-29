import { describe, expect, test } from "bun:test";
import {
  createHostAccessBroker,
  HostAccessRefusedError,
} from "../src/host-access/broker";
import type { HostAccessDesktopOperation } from "../src/host-access/schema";
import {
  HOST_ACCESS_MAX_TERMINALS,
  validateHostRelativePath,
} from "../src/host-access/schema";

function terminalGrant(
  overrides: Partial<{
    id: string;
    botId: string;
    actorId: string;
    displayName: string;
    writable: boolean;
    terminal: boolean;
  }> = {},
) {
  return {
    id: "grant-1",
    botId: "bot-a",
    actorId: "user-a",
    displayName: "Project",
    revoked: false,
    ...overrides,
  };
}

/** Poll the desktop once for the queued create_terminal, resolve it, and return the session id. */
function createAndConfirm(broker: ReturnType<typeof createHostAccessBroker>) {
  const lease = broker.nextDesktopOperation();
  const terminalId = (lease!.operations[0] as HostAccessDesktopOperation)
    .terminalId!;
  broker.resolveDesktopOperation({
    operationId: lease!.operations[0]!.operationId,
    ok: true,
  });
  return terminalId;
}

describe("host access path validation", () => {
  test("rejects absolute paths", () => {
    expect(() => validateHostRelativePath("/etc/passwd")).toThrow(
      HostAccessRefusedError,
    );
    expect(() => validateHostRelativePath("C:\\Windows")).toThrow(
      HostAccessRefusedError,
    );
  });

  test("rejects path traversal and null bytes", () => {
    expect(() => validateHostRelativePath("../notes.txt")).toThrow(
      HostAccessRefusedError,
    );
    expect(() => validateHostRelativePath("a/../../b")).toThrow(
      HostAccessRefusedError,
    );
    expect(() => validateHostRelativePath("a\0b")).toThrow(
      HostAccessRefusedError,
    );
  });

  test("rejects empty and current-folder segments", () => {
    expect(() => validateHostRelativePath("")).toThrow(HostAccessRefusedError);
    expect(() => validateHostRelativePath("a/./b")).toThrow(
      HostAccessRefusedError,
    );
  });

  test("accepts plain relative paths", () => {
    expect(validateHostRelativePath("notes.txt")).toBe("notes.txt");
    expect(validateHostRelativePath("sub/notes.txt")).toBe("sub/notes.txt");
  });
});

describe("host access terminal sessions", () => {
  test("create terminal is refused without the terminal grant permission", async () => {
    const broker = createHostAccessBroker();
    broker.rememberGrant(terminalGrant({ terminal: false }));

    await expect(
      broker.createTerminal({
        grantId: "grant-1",
        botId: "bot-a",
        actorId: "user-a",
      }),
    ).rejects.toBeInstanceOf(HostAccessRefusedError);
    expect(broker.nextDesktopOperation()).toBeNull();
  });

  test("create terminal queues a native operation and returns the session id", async () => {
    const broker = createHostAccessBroker();
    broker.rememberGrant(terminalGrant({ terminal: true }));

    const creating = broker.createTerminal({
      grantId: "grant-1",
      botId: "bot-a",
      actorId: "user-a",
      cwd: "scripts",
      rows: 40,
      cols: 120,
    });

    const lease = broker.nextDesktopOperation();
    expect(lease?.operations[0]).toMatchObject({
      kind: "create_terminal",
      botId: "bot-a",
      actorId: "user-a",
      grantId: "grant-1",
      terminalId: expect.any(String),
      relativePath: "scripts",
      rows: 40,
      cols: 120,
    } satisfies Partial<HostAccessDesktopOperation>);

    const terminalId = (lease!.operations[0] as HostAccessDesktopOperation)
      .terminalId!;
    broker.resolveDesktopOperation({
      operationId: lease!.operations[0]!.operationId,
      ok: true,
    });
    const terminal = await creating;
    expect(terminal).toMatchObject({
      id: terminalId,
      grantId: "grant-1",
      botId: "bot-a",
      actorId: "user-a",
      rows: 40,
      cols: 120,
      status: "open",
    });
    expect(broker.terminalsForGrant("grant-1")).toHaveLength(1);
  });

  test("create terminal rejects path traversal in the working folder", async () => {
    const broker = createHostAccessBroker();
    broker.rememberGrant(terminalGrant({ terminal: true }));

    await expect(
      broker.createTerminal({
        grantId: "grant-1",
        botId: "bot-a",
        actorId: "user-a",
        cwd: "../../outside",
      }),
    ).rejects.toBeInstanceOf(HostAccessRefusedError);
    expect(broker.nextDesktopOperation()).toBeNull();
  });

  test("create terminal caps the number of open sessions per grant", async () => {
    const broker = createHostAccessBroker();
    broker.rememberGrant(terminalGrant({ terminal: true }));
    for (let index = 0; index < HOST_ACCESS_MAX_TERMINALS; index++) {
      const creating = broker.createTerminal({
        grantId: "grant-1",
        botId: "bot-a",
        actorId: "user-a",
      });
      createAndConfirm(broker);
      await creating;
    }
    await expect(
      broker.createTerminal({
        grantId: "grant-1",
        botId: "bot-a",
        actorId: "user-a",
      }),
    ).rejects.toBeInstanceOf(HostAccessRefusedError);
    expect(broker.nextDesktopOperation()).toBeNull();
  });

  test("attach, resize, write and close act on an open terminal", async () => {
    const broker = createHostAccessBroker();
    broker.rememberGrant(terminalGrant({ terminal: true, writable: true }));
    const creating = broker.createTerminal({
      grantId: "grant-1",
      botId: "bot-a",
      actorId: "user-a",
    });
    const terminalId = createAndConfirm(broker);
    await creating;

    const attached = broker.attachTerminal({ terminalId });
    const attachLease = broker.nextDesktopOperation();
    expect(attachLease?.operations[0]).toMatchObject({
      kind: "attach_terminal",
      terminalId,
    });
    broker.resolveDesktopOperation({
      operationId: attachLease!.operations[0]!.operationId,
      ok: true,
      result: { output: "shell-ready" },
    });
    expect(await attached).toEqual({ output: "shell-ready" });

    const resizing = broker.resizeTerminal({
      terminalId,
      rows: 60,
      cols: 200,
    });
    const resizeLease = broker.nextDesktopOperation();
    expect(resizeLease?.operations[0]).toMatchObject({
      kind: "resize_terminal",
      terminalId,
      rows: 60,
      cols: 200,
    });
    broker.resolveDesktopOperation({
      operationId: resizeLease!.operations[0]!.operationId,
      ok: true,
    });
    await resizing;

    const writing = broker.writeTerminal({
      terminalId,
      data: "echo hello\r",
    });
    const writeLease = broker.nextDesktopOperation();
    expect(writeLease?.operations[0]).toMatchObject({
      kind: "write_terminal",
      terminalId,
      data: "echo hello\r",
    });
    broker.resolveDesktopOperation({
      operationId: writeLease!.operations[0]!.operationId,
      ok: true,
    });
    await writing;

    const closing = broker.closeTerminal({ terminalId });
    const closeLease = broker.nextDesktopOperation();
    expect(closeLease?.operations[0]).toMatchObject({
      kind: "close_terminal",
      terminalId,
    });
    broker.resolveDesktopOperation({
      operationId: closeLease!.operations[0]!.operationId,
      ok: true,
    });
    await closing;
    expect(broker.terminalsForGrant("grant-1")).toEqual([]);
  });

  test("write terminal is refused without the writable grant permission", async () => {
    const broker = createHostAccessBroker();
    broker.rememberGrant(terminalGrant({ terminal: true, writable: false }));
    const creating = broker.createTerminal({
      grantId: "grant-1",
      botId: "bot-a",
      actorId: "user-a",
    });
    const terminalId = createAndConfirm(broker);
    await creating;

    await expect(
      broker.writeTerminal({ terminalId, data: "echo x\r" }),
    ).rejects.toBeInstanceOf(HostAccessRefusedError);
  });

  test("terminal operations are refused on a closed or unknown session", async () => {
    const broker = createHostAccessBroker();
    await expect(
      broker.attachTerminal({ terminalId: "no-such-terminal" }),
    ).rejects.toBeInstanceOf(HostAccessRefusedError);
    await expect(
      broker.resizeTerminal({
        terminalId: "no-such-terminal",
        rows: 24,
        cols: 80,
      }),
    ).rejects.toBeInstanceOf(HostAccessRefusedError);

    // A closed terminal is no longer listed and cannot be acted on.
    broker.rememberGrant(terminalGrant({ terminal: true, writable: true }));
    const creating = broker.createTerminal({
      grantId: "grant-1",
      botId: "bot-a",
      actorId: "user-a",
    });
    const terminalId = createAndConfirm(broker);
    await creating;
    expect(broker.terminalsForGrant("grant-1")).toHaveLength(1);
    const closing = broker.closeTerminal({ terminalId });
    const closeLease = broker.nextDesktopOperation();
    broker.resolveDesktopOperation({
      operationId: closeLease!.operations[0]!.operationId,
      ok: true,
    });
    await closing;
    expect(broker.terminalsForGrant("grant-1")).toEqual([]);
    await expect(broker.attachTerminal({ terminalId })).rejects.toBeInstanceOf(
      HostAccessRefusedError,
    );
  });
});

describe("host access call host permission guards", () => {
  test("write file is refused without the writable grant permission", async () => {
    const broker = createHostAccessBroker();
    broker.rememberGrant(terminalGrant({ terminal: false, writable: false }));

    await expect(
      broker.callHost({
        version: 1,
        requestId: "req-1",
        kind: "write_file",
        botId: "bot-a",
        actorId: "user-a",
        grantId: "grant-1",
        relativePath: "notes.txt",
        content: "draft",
      }),
    ).rejects.toBeInstanceOf(HostAccessRefusedError);
    expect(broker.nextDesktopOperation()).toBeNull();
  });

  test("call host rejects traversal paths before reaching the desktop", async () => {
    const broker = createHostAccessBroker();
    broker.rememberGrant(terminalGrant({ terminal: true, writable: true }));

    await expect(
      broker.callHost({
        version: 1,
        requestId: "req-1",
        kind: "read_file",
        botId: "bot-a",
        actorId: "user-a",
        grantId: "grant-1",
        relativePath: "../../etc/passwd",
      }),
    ).rejects.toBeInstanceOf(HostAccessRefusedError);
    expect(broker.nextDesktopOperation()).toBeNull();
  });
});
