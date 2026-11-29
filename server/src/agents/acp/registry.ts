import type { AcpRuntimeDefinition } from "./capabilities";

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_TIMEOUT_MS = 600_000;

/**
 * The runtime adapters this deployment allows, read from its own configuration.
 *
 * `OPENBOT_ACP_RUNTIMES` is a JSON array of `{ id, executablePath, args, timeoutMs }`. It is
 * configuration rather than a request body because the executable path decides what can be run on
 * this machine: a caller who could name it could name any program.
 *
 * An unset or empty value means no runtime is configured, and the surface then says so instead of
 * pretending there is one.
 */
export function acpRuntimesFromEnvironment(
  environment: Readonly<Record<string, string | undefined>>,
): AcpRuntimeDefinition[] {
  const raw = environment.OPENBOT_ACP_RUNTIMES;
  if (!raw || raw.trim() === "") return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(
      "OPENBOT_ACP_RUNTIMES must be a JSON array of runtime definitions.",
    );
  }
  if (!Array.isArray(parsed)) {
    throw new Error(
      "OPENBOT_ACP_RUNTIMES must be a JSON array of runtime definitions.",
    );
  }

  return parsed.map((entry, index) => {
    if (typeof entry !== "object" || entry === null) {
      throw new Error(
        `OPENBOT_ACP_RUNTIMES entry ${index + 1} must be an object.`,
      );
    }
    const candidate = entry as Record<string, unknown>;
    const id = candidate.id;
    const executablePath = candidate.executablePath;
    const args = candidate.args;
    const timeoutMs = candidate.timeoutMs;
    const env = candidate.env;

    if (typeof id !== "string" || id.trim() === "") {
      throw new Error(
        `OPENBOT_ACP_RUNTIMES entry ${index + 1} needs a non-empty id.`,
      );
    }
    if (typeof executablePath !== "string" || executablePath.trim() === "") {
      throw new Error(
        `OPENBOT_ACP_RUNTIMES entry ${index + 1} needs an executablePath.`,
      );
    }
    if (args !== undefined && !Array.isArray(args)) {
      throw new Error(
        `OPENBOT_ACP_RUNTIMES entry ${index + 1} needs args to be an array.`,
      );
    }
    const parsedArgs = (args ?? []).map((value) => {
      if (typeof value !== "string") {
        throw new Error(
          `OPENBOT_ACP_RUNTIMES entry ${index + 1} has a non-string argument.`,
        );
      }
      return value;
    });
    const parsedTimeout =
      timeoutMs === undefined ? DEFAULT_TIMEOUT_MS : Number(timeoutMs);
    if (
      !Number.isInteger(parsedTimeout) ||
      parsedTimeout < 1000 ||
      parsedTimeout > MAX_TIMEOUT_MS
    ) {
      throw new Error(
        `OPENBOT_ACP_RUNTIMES entry ${index + 1} needs a timeoutMs between 1000 and ${MAX_TIMEOUT_MS}.`,
      );
    }

    let parsedEnv: Record<string, string> | undefined;
    if (env !== undefined) {
      if (typeof env !== "object" || env === null || Array.isArray(env)) {
        throw new Error(
          `OPENBOT_ACP_RUNTIMES entry ${index + 1} needs env to be an object of string values.`,
        );
      }
      parsedEnv = {};
      for (const [k, v] of Object.entries(env as Record<string, unknown>)) {
        if (typeof v !== "string") {
          throw new Error(
            `OPENBOT_ACP_RUNTIMES entry ${index + 1} has a non-string env value for ${k}.`,
          );
        }
        parsedEnv[k] = v;
      }
    }

    return {
      id: id.trim(),
      executablePath: executablePath.trim(),
      args: parsedArgs,
      timeoutMs: parsedTimeout,
      ...(parsedEnv ? { env: parsedEnv } : {}),
    };
  });
}
