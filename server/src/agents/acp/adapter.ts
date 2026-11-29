import { randomUUID } from "node:crypto";
import type {
  AcpRuntimeDefinition,
  RuntimeInspectInput,
  RuntimeInspectResult,
  RuntimeStartInput,
  RuntimeStartResult,
} from "./capabilities";
import { runRuntimeProcess, startRuntimeSession } from "./process";

/** No runtime with that id is configured in this deployment. */
export class RuntimeNotConfiguredError extends Error {
  constructor(runtimeId: string) {
    super(`No runtime adapter is configured as "${runtimeId}".`);
    this.name = "RuntimeNotConfiguredError";
  }
}

const VERSION_PATTERN = /\b(\d+\.\d+(?:\.\d+)?)\b/;

const CAPABILITY_NAMES = [
  "stream",
  "cancel",
  "resume",
  "tools",
  "governed",
] as const;

/**
 * The runtime adapters this deployment allows.
 *
 * A runtime is named by the deployment, not by the request: the executable and its arguments are
 * configuration, so a caller can choose which of the configured runtimes to use and cannot name a
 * program of its own.
 */
export function createAcpAdapter(runtimes: readonly AcpRuntimeDefinition[]) {
  const registry = new Map(runtimes.map((runtime) => [runtime.id, runtime]));

  const definitionFor = (runtimeId: string): AcpRuntimeDefinition => {
    const definition = registry.get(runtimeId);
    if (!definition) throw new RuntimeNotConfiguredError(runtimeId);
    return definition;
  };

  return {
    /**
     * Ask a configured runtime what it is.
     *
     * The answer is what the runtime printed, not what this code decided: a version is read from the
     * output when the output carries one, and the capability names are the ones the output mentions.
     * A runtime that says nothing useful gives a null version and no names, which is a fact about
     * the runtime rather than a guess.
     */
    async inspect(input: RuntimeInspectInput): Promise<RuntimeInspectResult> {
      const definition = definitionFor(input.runtimeId);
      const result = await runRuntimeProcess(definition, definition.args, {
        signal: input.signal,
        timeoutMs: definition.timeoutMs,
        outputLimitBytes: 64 * 1024,
      });
      const output = `${result.stdout}\n${result.stderr}`;
      const version = VERSION_PATTERN.exec(output)?.[1] ?? null;
      const lowered = output.toLowerCase();
      return {
        runtimeId: definition.id,
        protocolVersion: version,
        advertised: CAPABILITY_NAMES.filter((name) => lowered.includes(name)),
      };
    },

    /**
     * Start a configured runtime as a session.
     *
     * The process is the runtime's own; this code starts it, bounds it, and records that it was
     * started. Whether the run behind it may act is decided by the grant and approval boundary
     * before this is reached.
     */
    async start(input: RuntimeStartInput): Promise<RuntimeStartResult> {
      const definition = definitionFor(input.runtimeId);
      const sessionId = randomUUID();
      const args = [
        ...definition.args,
        ...(input.runId ? ["--run-id", input.runId] : []),
        ...(input.threadId ? ["--thread-id", input.threadId] : []),
      ];
      const metadataEnv: Record<string, string> = {
        OPENBOT_ACP_SESSION_ID: sessionId,
        ...(input.runId ? { OPENBOT_ACP_RUN_ID: input.runId } : {}),
        ...(input.threadId ? { OPENBOT_ACP_THREAD_ID: input.threadId } : {}),
      };
      const started = await startRuntimeSession(definition, args, {
        signal: input.signal,
        timeoutMs: definition.timeoutMs,
        sessionId,
        env: metadataEnv,
      });
      return {
        runtimeId: definition.id,
        sessionId,
        pid: started.pid,
        ...(input.runId ? { runId: input.runId } : {}),
        ...(input.threadId ? { threadId: input.threadId } : {}),
      };
    },
  };
}

export type AcpAdapter = ReturnType<typeof createAcpAdapter>;
