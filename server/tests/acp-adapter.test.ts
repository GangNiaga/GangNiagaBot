import { describe, expect, test } from "bun:test";
import {
  createAcpAdapter,
  RuntimeNotConfiguredError,
} from "../src/agents/acp/adapter";
import { RuntimeProcessError } from "../src/agents/acp/process";
import { acpRuntimesFromEnvironment } from "../src/agents/acp/registry";

const definition = {
  id: "echo-runtime",
  executablePath: process.execPath,
  args: ["-e", "console.log('agent-runtime 1.2.3')"],
  timeoutMs: 5000,
};

describe("ACP adapter", () => {
  test("a runtime the deployment did not configure is refused", async () => {
    const adapter = createAcpAdapter([definition]);
    await expect(
      adapter.inspect({
        runtimeId: "other-runtime",
        signal: new AbortController().signal,
      }),
    ).rejects.toBeInstanceOf(RuntimeNotConfiguredError);
  });

  test("inspection reports what the runtime printed, not a guess", async () => {
    const adapter = createAcpAdapter([definition]);
    const result = await adapter.inspect({
      runtimeId: definition.id,
      signal: new AbortController().signal,
    });
    expect(result.runtimeId).toBe("echo-runtime");
    expect(result.protocolVersion).toBe("1.2.3");
  });

  test("a run that was cancelled before it started never spawns a process", async () => {
    const adapter = createAcpAdapter([definition]);
    const controller = new AbortController();
    controller.abort();
    await expect(
      adapter.start({
        runtimeId: definition.id,
        runId: "run-1",
        threadId: "thread-1",
        signal: controller.signal,
      }),
    ).rejects.toBeInstanceOf(RuntimeProcessError);
  });

  test("a runtime that says nothing about its version reports no version", async () => {
    const adapter = createAcpAdapter([
      {
        id: "quiet-runtime",
        executablePath: process.execPath,
        args: ["-e", "console.log('hello')"],
        timeoutMs: 5000,
      },
    ]);
    const result = await adapter.inspect({
      runtimeId: "quiet-runtime",
      signal: new AbortController().signal,
    });
    expect(result.protocolVersion).toBeNull();
    expect(result.advertised).toEqual([]);
  });
});

describe("ACP runtime configuration", () => {
  test("no configuration means no runtime is available", () => {
    expect(acpRuntimesFromEnvironment({})).toEqual([]);
    expect(acpRuntimesFromEnvironment({ OPENBOT_ACP_RUNTIMES: "  " })).toEqual(
      [],
    );
  });

  test("a configured runtime keeps its arguments as a list", () => {
    const runtimes = acpRuntimesFromEnvironment({
      OPENBOT_ACP_RUNTIMES: JSON.stringify([
        { id: "cli", executablePath: "C:/tools/cli.exe", args: ["--serve"] },
      ]),
    });
    expect(runtimes).toHaveLength(1);
    expect(runtimes[0].args).toEqual(["--serve"]);
    expect(runtimes[0].timeoutMs).toBeGreaterThan(0);
  });

  test("malformed configuration is refused rather than half applied", () => {
    expect(() =>
      acpRuntimesFromEnvironment({ OPENBOT_ACP_RUNTIMES: "{" }),
    ).toThrow();
    expect(() =>
      acpRuntimesFromEnvironment({
        OPENBOT_ACP_RUNTIMES: JSON.stringify([{ executablePath: "x" }]),
      }),
    ).toThrow();
    expect(() =>
      acpRuntimesFromEnvironment({
        OPENBOT_ACP_RUNTIMES: JSON.stringify([
          { id: "cli", executablePath: "x", args: [1] },
        ]),
      }),
    ).toThrow();
  });
});
