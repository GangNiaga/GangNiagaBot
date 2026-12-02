import type { EngineDescriptor } from "@openbot/shared/engines";
import { selectEngines } from "@openbot/shared/engines";

type BuiltInAgent = {
  id: string;
  name: string;
  type: "built_in";
  credentialRef: string;
};
type RemoteAgent = {
  id: string;
  name: string;
  /**
   * How the endpoint is dialled. Both kinds are a URL this deployment posts a run to, and both are
   * available on the same condition, which is why availability below does not branch on it.
   */
  type: "remote_ag_ui" | "remote_mastra";
  endpoint: string;
};
type SeededAgent = BuiltInAgent | RemoteAgent;

export function createAgentRegistry(
  agents: SeededAgent[],
  activeCredentials: Set<string>,
) {
  return agents.map((agent) => {
    if (agent.type === "built_in") {
      return activeCredentials.has(agent.credentialRef)
        ? { id: agent.id, name: agent.name, type: agent.type, available: true }
        : {
            id: agent.id,
            name: agent.name,
            type: agent.type,
            available: false,
            reason: "Model credential is not configured.",
          };
    }
    const available = isHttpUrl(agent.endpoint);
    return available
      ? { id: agent.id, name: agent.name, type: agent.type, available: true }
      : {
          id: agent.id,
          name: agent.name,
          type: agent.type,
          available: false,
          reason: "AG-UI endpoint is invalid.",
        };
  });
}

function isHttpUrl(value: string) {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/**
 * Select every engine this deployment may run, from real runtime readiness.
 *
 * Combines built-in and AG-UI agent availability (from credentials and endpoints)
 * with ACP runtime readiness (from the acp adapter's inspect, which honours the
 * shared AbortSignal for cancellation). The result is a canonical list of
 * `EngineDescriptor`s covering `built-in`, `ag-ui`, and `acp` kinds.
 *
 * Idempotent: the same input always yields the same output.
 * Cancellation: `signal` is passed through to every acp inspect call.
 */
export async function createEngineSelector(
  agents: SeededAgent[],
  activeCredentials: Set<string>,
  options: {
    /** Configured acp runtime ids. Absent means none. */
    acpRuntimes?: readonly string[];
    /** Acp readiness probe. Absent means acp engines are reported as not configured. */
    acpProbe?: {
      inspect: (input: { runtimeId: string; signal: AbortSignal }) => Promise<{
        runtimeId: string;
        protocolVersion: string | null;
        advertised: string[];
      }>;
    };
    /** Cancellation signal, passed through to every acp inspect call. */
    signal?: AbortSignal;
  },
): Promise<EngineDescriptor[]> {
  const builtIn: { id: string; name: string; credentialRef: string }[] = [];
  const agUi: { id: string; name: string; endpoint: string }[] = [];

  for (const agent of agents) {
    if (agent.type === "built_in") {
      builtIn.push({
        id: agent.id,
        name: agent.name,
        credentialRef: agent.credentialRef,
      });
    } else {
      agUi.push({ id: agent.id, name: agent.name, endpoint: agent.endpoint });
    }
  }

  return selectEngines({
    builtIn,
    agUi,
    activeCredentials,
    acpRuntimes: options.acpRuntimes ?? [],
    acpProbe: options.acpProbe,
    signal: options.signal,
  });
}
