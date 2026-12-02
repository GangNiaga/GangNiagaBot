/**
 * What kind of engine runs an agent.
 *
 * `built-in` runs inside OpenBot, on this deployment's own model and credential.
 * `ag-ui` runs at a remote AG-UI endpoint this deployment dials.
 * `acp` runs in a configured external runtime adapter, started as a live process.
 */
export type EngineKind = "built-in" | "ag-ui" | "acp";

/**
 * One engine's availability, as the selector sees it.
 *
 * `target` names what the engine connects to: the credential reference for built-in,
 * the endpoint URL for ag-ui, the runtime id for acp. `reason` explains why an
 * engine is unavailable; it is absent when available.
 */
export type EngineDescriptor = {
  id: string;
  name: string;
  kind: EngineKind;
  available: boolean;
  reason?: string;
  target?: string;
};

/**
 * What a selector needs to decide whether each acp runtime is ready.
 *
 * The selector calls `inspect` on the adapter for every configured acp runtime.
 * A runtime that answers is available; one that is not configured, or that
 * refuses inspection, is unavailable with a reason. Cancellation is honoured
 * through the shared `AbortSignal`.
 */
export type AcpReadinessProbe = {
  inspect: (input: { runtimeId: string; signal: AbortSignal }) => Promise<{
    runtimeId: string;
    protocolVersion: string | null;
    advertised: string[];
  }>;
};

/**
 * Input to the engine selector: what is configured, what credentials are active,
 * and an optional probe for acp runtimes.
 */
export type EngineSelectorInput = {
  /** Built-in agents, each with the credential reference they need. */
  builtIn: readonly { id: string; name: string; credentialRef: string }[];
  /** Remote AG-UI agents, each with the endpoint they dial. */
  agUi: readonly { id: string; name: string; endpoint: string }[];
  /** Configured credential references that are active. */
  activeCredentials: Set<string>;
  /** ACP runtime ids this deployment configured. Absent means none. */
  acpRuntimes: readonly string[];
  /** Probe for acp runtime readiness. Absent means acp engines are reported as not configured. */
  acpProbe?: AcpReadinessProbe;
  /** Signal for cancellation. Passed through to every acp inspect call. */
  signal?: AbortSignal;
};

function isHttpUrl(value: string): boolean {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/**
 * Select the engines this deployment may run, derived from real runtime readiness.
 *
 * Built-in engines are available when their credential reference is active.
 * AG-UI engines are available when their endpoint is a valid http(s) URL.
 * ACP engines are available when their runtime is configured and answers inspect;
 * without a probe, they are reported as not configured.
 *
 * The selector is idempotent: the same input always yields the same output.
 * Cancellation is honoured through `signal`, passed to every acp inspect call.
 */
export async function selectEngines(
  input: EngineSelectorInput,
): Promise<EngineDescriptor[]> {
  const engines: EngineDescriptor[] = [];

  for (const agent of input.builtIn) {
    const available = input.activeCredentials.has(agent.credentialRef);
    engines.push({
      id: agent.id,
      name: agent.name,
      kind: "built-in",
      available,
      ...(available ? {} : { reason: "Model credential is not configured." }),
      target: agent.credentialRef,
    });
  }

  for (const agent of input.agUi) {
    const available = isHttpUrl(agent.endpoint);
    engines.push({
      id: agent.id,
      name: agent.name,
      kind: "ag-ui",
      available,
      ...(available ? {} : { reason: "AG-UI endpoint is invalid." }),
      target: agent.endpoint,
    });
  }

  if (input.acpProbe) {
    for (const runtimeId of input.acpRuntimes) {
      try {
        await input.acpProbe.inspect({
          runtimeId,
          signal: input.signal ?? new AbortController().signal,
        });
        engines.push({
          id: runtimeId,
          name: runtimeId,
          kind: "acp",
          available: true,
          target: runtimeId,
        });
      } catch (caught) {
        engines.push({
          id: runtimeId,
          name: runtimeId,
          kind: "acp",
          available: false,
          reason:
            caught instanceof Error
              ? caught.message
              : "Runtime inspection failed.",
          target: runtimeId,
        });
      }
    }
  } else {
    for (const runtimeId of input.acpRuntimes) {
      engines.push({
        id: runtimeId,
        name: runtimeId,
        kind: "acp",
        available: false,
        reason: "No ACP runtime adapter is configured.",
        target: runtimeId,
      });
    }
  }

  return engines;
}
