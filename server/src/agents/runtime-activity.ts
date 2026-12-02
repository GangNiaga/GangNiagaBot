import type { MiddlewareFunction, RunAgentInput } from "@ag-ui/client";
import { defer, finalize, tap } from "rxjs";

/**
 * Positive, replica-local activity evidence from the actual AG-UI stream.
 * Not a connection/presence indicator, a durable job ledger, or an authorization source.
 * The resolver binds the authenticated actor and reachable agent before this is installed.
 */
export function createRuntimeActivity(
  now = Date.now,
  ttlMs = 10 * 60_000,
  capacity = 2048,
  onCapacityDrop?: (info: { size: number; capacity: number }) => void,
  capacityWarnCooldownMs = 60_000,
) {
  const active = new Map<
    symbol,
    { actorId: string; agentId: string; expiresAt: number }
  >();
  let lastCapacityWarnAt = Number.NEGATIVE_INFINITY;
  function prune() {
    const time = now();
    for (const [key, entry] of active) {
      if (entry.expiresAt <= time) active.delete(key);
    }
  }
  function reportCapacityDrop() {
    const time = now();
    if (time - lastCapacityWarnAt < capacityWarnCooldownMs) return;
    lastCapacityWarnAt = time;
    const info = { size: active.size, capacity };
    if (onCapacityDrop) {
      onCapacityDrop(info);
      return;
    }
    console.warn(
      JSON.stringify({
        type: "runtime-activity-capacity-reached",
        size: info.size,
        capacity: info.capacity,
        scope: "replica-local",
        timestamp: new Date(time).toISOString(),
      }),
    );
  }

  return {
    hasActive(actorId: string, agentId: string): boolean {
      prune();
      for (const entry of active.values()) {
        if (entry.actorId === actorId && entry.agentId === agentId) return true;
      }
      return false;
    },

    middleware(
      actorId: string,
      agentId: string,
      asked?: (input: RunAgentInput) => boolean,
    ): MiddlewareFunction {
      return (input, next) =>
        defer(() => {
          if (asked && !asked(input)) return next.run(input);
          const key = Symbol("observed-runtime");
          let started = false;
          let ended = false;
          return next.run(input).pipe(
            tap((event) => {
              // Nested subagent events must not start or terminate the parent record.
              if ("subagentRunId" in event && event.subagentRunId) return;
              if (
                event.type === "RUN_STARTED" &&
                !started &&
                !ended &&
                "runId" in event &&
                event.runId === input.runId &&
                "threadId" in event &&
                event.threadId === input.threadId
              ) {
                started = true;
                prune();
                if (active.size < capacity) {
                  active.set(key, {
                    actorId,
                    agentId,
                    expiresAt: now() + ttlMs,
                  });
                } else {
                  reportCapacityDrop();
                }
              }
              if (
                event.type === "RUN_ERROR" ||
                (event.type === "RUN_FINISHED" &&
                  "runId" in event &&
                  event.runId === input.runId)
              ) {
                ended = true;
                active.delete(key);
              }
            }),
            // Cancellation, disconnect, stream failure and normal completion all release evidence.
            finalize(() => active.delete(key)),
          );
        });
    },
  };
}

export const runtimeActivity = createRuntimeActivity();
