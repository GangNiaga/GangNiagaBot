import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";

export const KEEP_AWAKE = "plugin:openbot-desktop|keep-awake";

/** How the activity reports its keep-awake state. */
export type ActivityIndicatorStatus = "idle" | "awake" | "stopped";

export type ActivityIndicatorProps = {
  /** What is keeping the system awake, said beside the indicator while awake. */
  label?: string;
  /** Whether the indicator stays visible when idle. */
  pinned?: boolean;
  /** Fired when the person starts the activity, before keep-awake is requested. */
  onAwake?: () => void | Promise<void>;
  /** Fired when the person stops or resets the activity, before keep-awake is released. */
  onRelease?: () => void | Promise<void>;
  /** Fired whenever the status changes, so several views share one state. */
  onStatusChange?: (status: ActivityIndicatorStatus) => void;
};

/**
 * One indicator that stays awake while an activity runs and releases on reset.
 *
 * keep-awake is requested when the activity starts and released when it stops or resets.
 * A desktop that cannot keep the system awake never crashes the view: the UI still reports
 * the state, and starting or stopping is not blocked by it.
 */
export function ActivityIndicator({
  label,
  pinned = false,
  onAwake,
  onRelease,
  onStatusChange,
}: ActivityIndicatorProps) {
  const [status, setStatus] = useState<ActivityIndicatorStatus>("idle");

  const announce = useCallback(
    (next: ActivityIndicatorStatus) => {
      setStatus(next);
      onStatusChange?.(next);
    },
    [onStatusChange],
  );

  /** Ask the desktop to keep the system awake or release it. Never throws. */
  const keepAwake = useCallback(async (active: boolean): Promise<void> => {
    try {
      await invoke(KEEP_AWAKE, { active });
    } catch {
      // The desktop cannot keep the system awake here: the UI still reports the state,
      // and starting or stopping the activity is not blocked by it.
    }
  }, []);

  const startAwake = useCallback(async () => {
    if (status !== "idle") return;
    announce("awake");
    await keepAwake(true);
    try {
      await onAwake?.();
    } catch {
      announce("idle");
    }
  }, [status, announce, keepAwake, onAwake]);

  const release = useCallback(async () => {
    if (status === "idle") return;
    announce("stopped");
    await keepAwake(false);
    try {
      await onRelease?.();
    } catch {
      // Reported by the caller's own UI; the indicator still shows released.
    }
  }, [status, announce, keepAwake, onRelease]);

  const reset = useCallback(async () => {
    if (status === "idle") return;
    announce("idle");
    await keepAwake(false);
  }, [status, announce, keepAwake]);

  // Keyboard: start with Space or Enter, reset with Escape.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        reset();
        return;
      }
      if ((event.key === " " || event.key === "Enter") && status === "idle") {
        event.preventDefault();
        void startAwake();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [status, reset, startAwake]);

  // Report the initial idle status so multiple views share one state from the start.
  const onStatusChangeRef = useRef(onStatusChange);
  onStatusChangeRef.current = onStatusChange;
  useEffect(() => {
    onStatusChangeRef.current?.("idle");
  }, []);

  const awakeIndicator = (
    <div className="row" role="status" aria-live="polite" aria-label="Awake">
      <span
        style={{
          display: "inline-block",
          width: 10,
          height: 10,
          borderRadius: "50%",
          background: "var(--destructive)",
          animation: "recorder-pulse 1.2s infinite",
          marginRight: 8,
        }}
      />
      <strong>Awake</strong>{" "}
      <span
        style={{
          fontSize: "var(--text-sm)",
          color: "var(--text-secondary)",
        }}
      >
        {label ?? "Keeping the system awake while the activity runs."}
      </span>
    </div>
  );

  if (status === "idle") {
    if (!pinned) return null;
    return (
      <div className="row" role="status" aria-live="polite" aria-label="Idle">
        <span
          style={{
            display: "inline-block",
            width: 10,
            height: 10,
            borderRadius: "50%",
            background: "var(--text-disabled)",
            marginRight: 8,
          }}
        />
        <span
          style={{
            fontSize: "var(--text-sm)",
            color: "var(--text-secondary)",
          }}
        >
          Idle
        </span>
        <button type="button" onClick={startAwake}>
          Start
        </button>
      </div>
    );
  }

  const controls = (
    <div className="row">
      {status === "awake" ? (
        <button type="button" className="quiet" onClick={release}>
          Stop
        </button>
      ) : (
        <button type="button" className="quiet" onClick={reset}>
          Reset
        </button>
      )}
    </div>
  );

  return (
    <section className="sheet" aria-label="Activity indicator">
      {awakeIndicator}
      {controls}
    </section>
  );
}
