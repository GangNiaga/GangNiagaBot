import { useCallback, useState } from "react";

export type RemoteControlStatus = "idle" | "connecting" | "active" | "stopped";

export type RemoteControlCapabilities = {
  pointer: boolean;
  keyboard: boolean;
  clipboard: boolean;
};

export type RemoteControlProps = {
  /** Base URL of the OpenBot server that brokers the remote control session. */
  apiBaseUrl?: string;
  /** Fired when the person starts or ends a takeover. Receives the opted-in capabilities and the
   * target machine when a session begins, and `null` when it ends. */
  onChange?: (
    payload: {
      capabilities: RemoteControlCapabilities;
      target: string;
    } | null,
  ) => void | Promise<void>;
};

const DEFAULT_API_BASE_URL = "http://127.0.0.1:3010";

export type RemoteControlStep = {
  kind: "pair" | "revoke" | "emergency-stop";
  target: string;
  capabilities: RemoteControlCapabilities;
  at: string;
};

export function RemoteControl({
  apiBaseUrl = DEFAULT_API_BASE_URL,
  onChange,
}: RemoteControlProps) {
  const [status, setStatus] = useState<RemoteControlStatus>("idle");
  const [capabilities, setCapabilities] = useState<RemoteControlCapabilities>({
    pointer: false,
    keyboard: false,
    clipboard: false,
  });
  const [target, setTarget] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [_history, setHistory] = useState<RemoteControlStep[]>([]);

  const _origin = (() => {
    try {
      return new URL(apiBaseUrl).origin;
    } catch {
      return DEFAULT_API_BASE_URL;
    }
  })();

  const optedIn =
    capabilities.pointer || capabilities.keyboard || capabilities.clipboard;
  const targetValid =
    target.length > 0 && target.length <= 128 && !/\s/.test(target);
  const startable = optedIn && targetValid && status === "idle";

  const toggleCapability = useCallback(
    (kind: keyof RemoteControlCapabilities) => {
      setError(null);
      setCapabilities((current) => ({
        ...current,
        [kind]: !current[kind],
      }));
    },
    [],
  );

  const setTargetValue = useCallback((value: string) => {
    setError(null);
    setTarget(value);
  }, []);

  const startTakeover = useCallback(async () => {
    if (!startable) return;
    setError(null);
    setStatus("connecting");
    try {
      const response = await fetch(`${apiBaseUrl}/api/remote-control/session`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-openbot-remote-control": "1",
        },
        body: JSON.stringify({ capabilities, target }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          body?.error ?? "The server could not start the session.",
        );
      }
      setStatus("active");
      const step: RemoteControlStep = {
        kind: "pair",
        target,
        capabilities,
        at: new Date().toISOString(),
      };
      setHistory((current) => [step, ...current]);
      if (onChange) {
        await onChange({ capabilities, target });
      }
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not start the session.",
      );
      setStatus("idle");
    }
  }, [apiBaseUrl, capabilities, target, startable, onChange]);

  const revoke = useCallback(async () => {
    setStatus("stopped");
    setHistory((current) => [
      { kind: "revoke", target, capabilities, at: new Date().toISOString() },
      ...current,
    ]);
    setStatus("idle");
    if (onChange) {
      await onChange(null);
    }
  }, [target, capabilities, onChange]);

  const emergencyStop = useCallback(() => {
    setError(null);
    setStatus("stopped");
    setHistory((current) => [
      {
        kind: "emergency-stop",
        target,
        capabilities,
        at: new Date().toISOString(),
      },
      ...current,
    ]);
    setStatus("idle");
    if (onChange) {
      void onChange(null);
    }
  }, [target, capabilities, onChange]);

  const restart = useCallback(() => {
    setCapabilities({ pointer: false, keyboard: false, clipboard: false });
    setTarget("");
    setError(null);
    setStatus("idle");
  }, []);

  const capabilityLabel = (kind: keyof RemoteControlCapabilities) => {
    switch (kind) {
      case "pointer":
        return "Pointer (move, click, scroll)";
      case "keyboard":
        return "Keyboard (type, hotkeys)";
      case "clipboard":
        return "Clipboard (read and write)";
    }
  };

  const takeoverIndicator = (
    <div
      className="row"
      role="status"
      aria-live="polite"
      aria-label="Remote control"
    >
      <span
        style={{
          display: "inline-block",
          width: 10,
          height: 10,
          borderRadius: "50%",
          background:
            status === "active"
              ? "var(--destructive)"
              : "var(--text-secondary)",
          animation:
            status === "active" ? "recorder-pulse 1.2s infinite" : undefined,
          marginRight: 8,
        }}
      />
      <strong>
        {status === "active" ? "Takeover active" : "Remote control"}
      </strong>{" "}
      <span
        style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)" }}
      >
        {status === "active"
          ? "This machine is being remote controlled. Stop or emergency stop at any time."
          : "Opt in to pointer, keyboard, or clipboard, name the target machine, then start a scoped takeover."}
      </span>
    </div>
  );

  if (status === "idle") {
    return (
      <section className="sheet" aria-label="Remote control">
        <h1>Remote control and takeover</h1>
        <p className="lede">
          Start a scoped, person-initiated remote control session on another
          machine. Choose which input classes the session may use&mdash;pointer,
          keyboard, clipboard&mdash;and name the target machine. A takeover is
          always visible and always revocable.
        </p>
        <div className="field">
          <label htmlFor="remote-control-target">Target machine</label>
          <input
            id="remote-control-target"
            value={target}
            onChange={(event) => setTargetValue(event.target.value)}
            placeholder="install-abc123"
            disabled={!targetValid}
          />
          <p className="footnote">
            A valid machine identifier: no spaces, up to 128 characters.
          </p>
        </div>
        <fieldset className="picker" aria-label="Control opt-ins">
          <legend className="footnote">
            Opt in to the input classes this session may use. A session with no
            opt-in cannot start.
          </legend>
          {(["pointer", "keyboard", "clipboard"] as const).map((kind) => (
            <label key={kind} className="tile">
              <input
                type="checkbox"
                className="tile-input"
                readOnly
                defaultChecked={capabilities[kind]}
                onChange={() => toggleCapability(kind)}
              />
              <span className="mark-tile mark-icon" aria-hidden="true">
                {capabilities[kind] ? "✓" : "⬜"}
              </span>
              <div>
                <div className="tile-name">{capabilityLabel(kind)}</div>
                <div className="tile-summary">
                  {capabilities[kind] ? "Opted in" : "Not opted in"}
                </div>
              </div>
            </label>
          ))}
        </fieldset>
        {!optedIn && (
          <p className="caution" role="alert">
            Opt in to at least one of pointer, keyboard, or clipboard.
          </p>
        )}
        {!targetValid && target.length > 0 && (
          <p className="caution" role="alert">
            The target machine identifier is not valid.
          </p>
        )}
        <div className="row">
          <button type="button" disabled={!startable} onClick={startTakeover}>
            Start takeover
          </button>
          <button type="button" className="quiet" onClick={restart}>
            Cancel
          </button>
        </div>
      </section>
    );
  }

  if (status === "connecting") {
    return (
      <section className="sheet" aria-label="Remote control">
        <h1>Starting takeover</h1>
        <p className="lede">
          Establishing a scoped remote control session on {target}. Opted in:
          {capabilityLabel("pointer")} {capabilities.pointer ? "yes" : "no"},
          {capabilityLabel("keyboard")} {capabilities.keyboard ? "yes" : "no"},
          {capabilityLabel("clipboard")} {capabilities.clipboard ? "yes" : "no"}
          .
        </p>
        <div className="row">
          <button type="button" className="quiet" onClick={restart}>
            Cancel
          </button>
        </div>
        {error && (
          <p className="caution" role="alert">
            {error}
          </p>
        )}
      </section>
    );
  }

  if (status === "active") {
    return (
      <section className="sheet" aria-label="Remote control">
        {takeoverIndicator}
        <h1>Takeover active on {target}</h1>
        <p className="lede">
          A scoped remote control session is running. The person at the target
          machine sees a visible indicator, and can revoke the session or use
          emergency stop at any time.
        </p>
        <ul className="status-list">
          <li>
            <span>Target</span>
            <span>{target}</span>
          </li>
          <li>
            <span>Pointer</span>
            <span>{capabilities.pointer ? "on" : "off"}</span>
          </li>
          <li>
            <span>Keyboard</span>
            <span>{capabilities.keyboard ? "on" : "off"}</span>
          </li>
          <li>
            <span>Clipboard</span>
            <span>{capabilities.clipboard ? "on" : "off"}</span>
          </li>
        </ul>
        <div className="row">
          <button type="button" className="quiet" onClick={revoke}>
            Revoke session
          </button>
          <button type="button" onClick={emergencyStop}>
            Emergency stop
          </button>
        </div>
        {error && (
          <p className="caution" role="alert">
            {error}
          </p>
        )}
      </section>
    );
  }

  // stopped
  return (
    <section className="sheet" aria-label="Remote control">
      <h1>Takeover ended</h1>
      <p className="lede">
        The remote control session on {target} has ended. No input class remains
        opted in for a new session unless you opt in again.
      </p>
      <div className="row">
        <button type="button" className="quiet" onClick={restart}>
          Record another
        </button>
      </div>
    </section>
  );
}
