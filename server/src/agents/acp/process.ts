import type { AcpRuntimeDefinition } from "./capabilities";

/**
 * A runtime that could not be started, was killed, or said more than it was allowed to.
 *
 * The message is written for somebody reading a log: it says what happened to the process, not what
 * the process said.
 */
export class RuntimeProcessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RuntimeProcessError";
  }
}

export type RuntimeProcessResult = {
  exitCode: number | null;
  stdout: string;
  stderr: string;
};

export type RuntimeProcessOptions = {
  signal: AbortSignal;
  timeoutMs: number;
  outputLimitBytes: number;
  env?: Readonly<Record<string, string>>;
};

const DEFAULT_OUTPUT_LIMIT = 1024 * 1024;

const ACP_ENV_ALLOWLIST = [
  "PATH",
  "PATHEXT",
  "SystemRoot",
  "WINDIR",
  "TEMP",
  "TMP",
  "HOME",
  "USERPROFILE",
  "NODE_ENV",
] as const;

function buildSafeRuntimeEnv(
  definitionEnv?: Readonly<Record<string, string>>,
  extraEnv?: Readonly<Record<string, string>>,
): NodeJS.ProcessEnv {
  const safeEnv: NodeJS.ProcessEnv = {};
  for (const key of ACP_ENV_ALLOWLIST) {
    const val = process.env[key];
    if (val !== undefined) {
      safeEnv[key] = val;
    }
  }
  if (definitionEnv) {
    Object.assign(safeEnv, definitionEnv);
  }
  if (extraEnv) {
    Object.assign(safeEnv, extraEnv);
  }
  return safeEnv;
}

/**
 * Run a configured runtime once, with its arguments as an argv array.
 *
 * Never a shell string: the arguments come from the deployment's own configuration and are passed
 * to the process as separate entries, so a value that happens to contain a space or a semicolon is
 * an argument and not a command.
 *
 * The run is bounded three ways: a timeout, an output limit, and the caller's signal. Each of them
 * ends the process rather than waiting for it, and a process that is killed this way ends in a
 * refusal rather than a partial answer.
 */
export async function runRuntimeProcess(
  definition: AcpRuntimeDefinition,
  argv: readonly string[],
  options: RuntimeProcessOptions,
): Promise<RuntimeProcessResult> {
  const { spawn } = await import("node:child_process");
  const outputLimit = options.outputLimitBytes ?? DEFAULT_OUTPUT_LIMIT;

  return new Promise<RuntimeProcessResult>((resolve, reject) => {
    if (options.signal.aborted) {
      reject(
        new RuntimeProcessError(
          "The runtime run was cancelled before it started.",
        ),
      );
      return;
    }

    const child = spawn(definition.executablePath, [...argv], {
      detached: false,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
      env: buildSafeRuntimeEnv(definition.env, options.env),
    });

    let stdout = "";
    let stderr = "";
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let settled = false;
    let timedOut = false;

    const finish = (action: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      options.signal.removeEventListener("abort", onAbort);
      action();
    };

    const kill = (reason: string) => {
      child.kill("SIGKILL");
      finish(() => reject(new RuntimeProcessError(reason)));
    };

    const timer = setTimeout(() => {
      timedOut = true;
      kill(
        `The runtime did not finish within ${options.timeoutMs}ms and was stopped.`,
      );
    }, options.timeoutMs);

    const onAbort = () => kill("The runtime run was cancelled.");

    options.signal.addEventListener("abort", onAbort, { once: true });

    child.stdout?.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      const bytes = Buffer.byteLength(text, "utf8");
      if (stdoutBytes + stderrBytes + bytes > outputLimit) {
        kill(
          "The runtime produced more output than it was allowed to and was stopped.",
        );
        return;
      }
      stdoutBytes += bytes;
      stdout += text;
    });

    child.stderr?.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      const bytes = Buffer.byteLength(text, "utf8");
      if (stdoutBytes + stderrBytes + bytes > outputLimit) {
        kill(
          "The runtime produced more output than it was allowed to and was stopped.",
        );
        return;
      }
      stderrBytes += bytes;
      stderr += text;
    });

    child.on("error", (error: Error) => {
      finish(() =>
        reject(
          new RuntimeProcessError(
            `The runtime could not be started: ${error.message}`,
          ),
        ),
      );
    });

    child.on("close", (code) => {
      if (timedOut) return;
      finish(() => resolve({ exitCode: code, stdout, stderr }));
    });
  });
}

/**
 * Start a runtime and keep it running.
 *
 * A session is a live process, so the promise settles when the process has started rather than when
 * it ends. The timeout and the caller's signal end it later; output is bounded while it runs.
 */
export async function startRuntimeSession(
  definition: AcpRuntimeDefinition,
  argv: readonly string[],
  options: {
    signal: AbortSignal;
    timeoutMs: number;
    sessionId: string;
    env?: Readonly<Record<string, string>>;
  },
): Promise<{ pid: number }> {
  const { spawn } = await import("node:child_process");

  return new Promise<{ pid: number }>((resolve, reject) => {
    if (options.signal.aborted) {
      reject(
        new RuntimeProcessError(
          "The runtime session was cancelled before it started.",
        ),
      );
      return;
    }

    const child = spawn(definition.executablePath, [...argv], {
      detached: false,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
      env: buildSafeRuntimeEnv(definition.env, options.env),
    });

    let settled = false;
    let cleanedUp = false;

    const cleanup = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      clearTimeout(timer);
      options.signal.removeEventListener("abort", onAbort);
    };

    const settle = (action: () => void) => {
      if (settled) return;
      settled = true;
      action();
    };

    const killChild = () => {
      try {
        child.kill();
      } catch {
        // Process may already have exited
      }
    };

    const timer = setTimeout(() => {
      killChild();
      settle(() =>
        reject(
          new RuntimeProcessError(
            `The runtime session did not start within ${options.timeoutMs}ms and was stopped.`,
          ),
        ),
      );
      cleanup();
    }, options.timeoutMs);
    if (timer.unref) timer.unref();

    const onAbort = () => {
      killChild();
      settle(() =>
        reject(new RuntimeProcessError("The runtime session was cancelled.")),
      );
      cleanup();
    };

    options.signal.addEventListener("abort", onAbort, { once: true });

    child.stdout?.resume();
    child.stderr?.resume();

    child.on("error", (error: Error) => {
      cleanup();
      settle(() =>
        reject(
          new RuntimeProcessError(
            `The runtime could not be started: ${error.message}`,
          ),
        ),
      );
    });

    child.on("exit", cleanup);
    child.on("close", cleanup);

    child.on("spawn", () => {
      settle(() => resolve({ pid: child.pid ?? 0 }));
    });
  });
}
