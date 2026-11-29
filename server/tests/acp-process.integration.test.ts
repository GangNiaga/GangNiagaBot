import { describe, expect, test } from "bun:test";
import {
  RuntimeProcessError,
  runRuntimeProcess,
  startRuntimeSession,
} from "../src/agents/acp/process";

const definition = {
  id: "node-runtime",
  executablePath: process.execPath,
  args: [],
  timeoutMs: 5000,
};

describe("ACP process", () => {
  test("arguments are passed as separate entries, not as a shell string", async () => {
    const result = await runRuntimeProcess(
      definition,
      ["-e", "console.log(process.argv[1])", "a b; echo pwned"],
      {
        signal: new AbortController().signal,
        timeoutMs: 5000,
        outputLimitBytes: 64 * 1024,
      },
    );
    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim()).toBe("a b; echo pwned");
  });

  test("a runtime that never ends is stopped at its timeout", async () => {
    await expect(
      runRuntimeProcess(definition, ["-e", "setInterval(() => {}, 1000)"], {
        signal: new AbortController().signal,
        timeoutMs: 1000,
        outputLimitBytes: 64 * 1024,
      }),
    ).rejects.toBeInstanceOf(RuntimeProcessError);
  });

  test("more output than the limit is refused rather than collected", async () => {
    await expect(
      runRuntimeProcess(
        definition,
        ["-e", "process.stdout.write('x'.repeat(200000))"],
        {
          signal: new AbortController().signal,
          timeoutMs: 5000,
          outputLimitBytes: 1024,
        },
      ),
    ).rejects.toBeInstanceOf(RuntimeProcessError);
  });

  test("a session starts as a process and can be cancelled", async () => {
    const controller = new AbortController();
    const session = await startRuntimeSession(
      definition,
      ["-e", "setInterval(() => {}, 1000)"],
      { signal: controller.signal, timeoutMs: 5000, sessionId: "session-1" },
    );
    expect(session.pid).toBeGreaterThan(0);
    controller.abort();
  });

  test("a session cancelled before it starts never spawns anything", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      startRuntimeSession(definition, [], {
        signal: controller.signal,
        timeoutMs: 5000,
        sessionId: "session-2",
      }),
    ).rejects.toBeInstanceOf(RuntimeProcessError);
  });
});
