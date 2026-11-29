import { useCallback, useState } from "react";

export type RecorderStep =
  | { id: string; kind: "navigate"; url: string }
  | {
      id: string;
      kind: "click" | "submit";
      target: { role: string; name: string };
    }
  | {
      id: string;
      kind: "type" | "fill";
      target: { role: string; name: string; inputType?: string };
      value: string;
    }
  | { id: string; kind: "read" }
  | { id: string; kind: "sign_in"; reason?: string };

export type RecorderProps = {
  /** Base URL of the OpenBot server that packages a recording into a versioned skill. */
  apiBaseUrl?: string;
  /** The person who owns this recording, required to package it as a skill. */
  ownerUserId?: string;
  /** Fired when the person packages the recording as a versioned skill. Receives the procedure
   * payload. When set, the component calls it instead of posting to the server itself. */
  onSave?: (payload: {
    recordingId: string;
    name: string;
    ownerUserId: string;
    allowedOrigins: string[];
    preconditions: string[];
    rawSteps: RecorderStep[];
  }) => void | Promise<void>;
};

const DEFAULT_API_BASE_URL = "http://127.0.0.1:3010";

const SECRET_TARGET_RE =
  /\b(password|passwd|passcode|secret|token|otp|totp|api[_ -]?key|pin)\b/i;

function isSecretTarget(target: { inputType?: string; name: string }): boolean {
  return (
    target.inputType?.toLowerCase() === "password" ||
    SECRET_TARGET_RE.test(target.name)
  );
}

function rawStepFor(step: RecorderStep): RecorderStep {
  switch (step.kind) {
    case "navigate":
      return { id: step.id, kind: "navigate", url: step.url };
    case "click":
    case "submit":
      return { id: step.id, kind: step.kind, target: step.target };
    case "type":
    case "fill":
      return {
        id: step.id,
        kind: step.kind,
        target: step.target,
        value: step.value,
      };
    case "read":
      return { id: step.id, kind: "read" };
    case "sign_in":
      return { id: step.id, kind: "sign_in", reason: step.reason };
  }
}

export function Recorder({
  apiBaseUrl = DEFAULT_API_BASE_URL,
  ownerUserId,
  onSave,
}: RecorderProps) {
  const [status, setStatus] = useState<
    "idle" | "recording" | "previewing" | "saving" | "saved"
  >("idle");
  const [consent, setConsent] = useState(false);
  const [steps, setSteps] = useState<RecorderStep[]>([]);
  const [name, setName] = useState("Demonstration");
  const [error, setError] = useState<string | null>(null);

  const origin = (() => {
    try {
      return new URL(apiBaseUrl).origin;
    } catch {
      return DEFAULT_API_BASE_URL;
    }
  })();

  const startable = consent && status === "idle" && ownerUserId !== undefined;

  const recordNavigate = useCallback((url: string) => {
    setSteps((current) => [
      ...current,
      { id: crypto.randomUUID(), kind: "navigate", url },
    ]);
  }, []);

  const recordClick = useCallback((role: string, name: string) => {
    setSteps((current) => [
      ...current,
      { id: crypto.randomUUID(), kind: "click", target: { role, name } },
    ]);
  }, []);

  const recordType = useCallback(
    (role: string, name: string, inputType?: string, value?: string) => {
      const target = { role, name, ...(inputType ? { inputType } : {}) };
      if (value !== undefined && isSecretTarget(target)) {
        // Never store a raw secret: record a private sign-in takeover instead.
        setSteps((current) => [
          ...current,
          {
            id: crypto.randomUUID(),
            kind: "sign_in",
            reason: `Private sign-in required for "${name}"`,
          },
        ]);
        return;
      }
      setSteps((current) => [
        ...current,
        { id: crypto.randomUUID(), kind: "type", target, value: value ?? "" },
      ]);
    },
    [],
  );

  const recordRead = useCallback(() => {
    setSteps((current) => [
      ...current,
      { id: crypto.randomUUID(), kind: "read" },
    ]);
  }, []);

  const startRecording = useCallback(() => {
    if (!startable) return;
    setError(null);
    setStatus("recording");
  }, [startable]);

  const stopRecording = useCallback(() => {
    setStatus("previewing");
  }, []);

  const cancelRecording = useCallback(() => {
    setSteps([]);
    setName("Demonstration");
    setError(null);
    setStatus("idle");
  }, []);

  const handleSave = useCallback(async () => {
    if (!ownerUserId) {
      setError("Sign in to OpenBot before packaging a skill.");
      return;
    }
    if (steps.length === 0) {
      setError("Record at least one step before packaging a skill.");
      return;
    }
    setStatus("saving");
    setError(null);
    try {
      const payload = {
        recordingId: crypto.randomUUID(),
        name,
        ownerUserId,
        allowedOrigins: [origin],
        preconditions: ["Person consented to visible recording."],
        rawSteps: steps.map(rawStepFor),
      };
      if (onSave) {
        await onSave(payload);
      } else {
        const response = await fetch(`${apiBaseUrl}/api/recorder/procedures`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(
            (body as { error?: string } | null)?.error ??
              "The server could not package this skill.",
          );
        }
        await response.json();
      }
      setStatus("saved");
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not package the skill.",
      );
      setStatus("previewing");
    }
  }, [apiBaseUrl, ownerUserId, onSave, origin, steps, name]);

  const restart = useCallback(() => {
    setSteps([]);
    setName("Demonstration");
    setError(null);
    setStatus("idle");
  }, []);

  const stepSummary = steps
    .map((step) =>
      step.kind === "navigate"
        ? `opened ${step.url}`
        : step.kind === "read"
          ? "read the page"
          : step.kind === "sign_in"
            ? `private sign-in: ${step.reason ?? "credentials required"}`
            : `${step.kind} ${step.target.role} "${step.target.name}"`,
    )
    .join("; ");

  const recordingIndicator = (
    <div
      className="row"
      role="status"
      aria-live="polite"
      aria-label="Recording"
    >
      <span
        style={{
          display: "inline-block",
          width: 10,
          height: 10,
          borderRadius: "50%",
          background: "oklch(0.504 0.178 22.9)",
          animation: "recorder-pulse 1.2s infinite",
          marginRight: 8,
        }}
      />
      <strong>Recording</strong>{" "}
      <span
        style={{ fontSize: "var(--text-sm)", color: "var(--text-secondary)" }}
      >
        OpenBot is visibly capturing this demonstration. Stop or cancel at any
        time.
      </span>
    </div>
  );

  if (status === "idle") {
    return (
      <section className="sheet" aria-label="Native recorder">
        <h1>Record a demonstration</h1>
        <p className="lede">
          Capture UI actions as a demonstration, then package it as a versioned
          skill OpenBot can replay. Recording is always visible and opt-in only.
        </p>
        <div className="field">
          <label>
            <input
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />
            {
              " I consent to visible recording of this demonstration. OpenBot shows a recording indicator while it runs and never records passwords, secrets, or credentials."
            }
          </label>
          <p className="footnote">
            No hidden capture: the red dot shows whenever OpenBot records, and
            credentials are never stored&mdash;a secret field becomes a private
            sign-in takeover instead.
          </p>
        </div>
        <div className="row">
          <button type="button" disabled={!startable} onClick={startRecording}>
            Start recording
          </button>
          <button type="button" className="quiet" onClick={cancelRecording}>
            Cancel
          </button>
        </div>
        {!consent && (
          <p className="caution" role="alert">
            Tick the consent box to enable Start recording.
          </p>
        )}
      </section>
    );
  }

  if (status === "recording") {
    return (
      <section className="sheet" aria-label="Native recorder">
        {recordingIndicator}
        <div className="row">
          <button type="button" className="quiet" onClick={stopRecording}>
            Stop recording
          </button>
          <button type="button" className="quiet" onClick={cancelRecording}>
            Cancel
          </button>
        </div>
        <div className="status-part">
          <h2>Capture a step</h2>
          <div className="row">
            <button
              type="button"
              onClick={() =>
                recordNavigate("https://portal.example.test/login")
              }
            >
              Navigate
            </button>
            <button
              type="button"
              onClick={() => recordClick("button", "Sign In")}
            >
              Click Sign In
            </button>
            <button
              type="button"
              onClick={() =>
                recordType("textbox", "Username", undefined, "nadia")
              }
            >
              Type Username
            </button>
            <button
              type="button"
              onClick={() =>
                recordType("textbox", "Account Password", "password", "s3cr3t")
              }
            >
              Type Password (redacted)
            </button>
            <button type="button" onClick={recordRead}>
              Read page
            </button>
          </div>
          <p className="footnote">
            {steps.length} step{steps.length !== 1 ? "s" : ""} captured:
            {stepSummary || "none yet"}.
          </p>
        </div>
      </section>
    );
  }

  if (status === "previewing") {
    return (
      <section className="sheet" aria-label="Native recorder">
        <h1>Preview the demonstration</h1>
        <p className="lede">
          Review the captured steps before packaging them as a skill. Redacted
          secrets never appear here.
        </p>
        <div className="field">
          <label htmlFor="recorder-skill-name">Skill name</label>
          <input
            id="recorder-skill-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </div>
        <ul className="status-list">
          {steps.length === 0 ? (
            <li>No steps captured yet.</li>
          ) : (
            steps.map((step, index) => (
              <li key={step.id}>
                {step.kind === "navigate"
                  ? `Step ${index + 1}: opened ${step.url}`
                  : step.kind === "read"
                    ? `Step ${index + 1}: read the page`
                    : step.kind === "sign_in"
                      ? `Step ${index + 1}: ${step.reason ?? "Private sign-in"}`
                      : `Step ${index + 1}: ${step.kind} ${step.target.role} "${step.target.name}"`}
              </li>
            ))
          )}
        </ul>
        <div className="row">
          <button type="button" className="quiet" onClick={cancelRecording}>
            Record again
          </button>
          <button
            type="button"
            disabled={steps.length === 0}
            onClick={handleSave}
          >
            Save as versioned skill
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

  if (status === "saving") {
    return (
      <section className="sheet" aria-label="Native recorder">
        <h1>Packaging the skill</h1>
        <p className="lede">Saving the demonstration as a versioned skill…</p>
        <p className="footnote">
          This can take a moment while OpenBot stores the procedure and binds it
          to your recording.
        </p>
      </section>
    );
  }

  // saved
  return (
    <section className="sheet" aria-label="Native recorder">
      <h1>Skill saved</h1>
      <p className="lede">
        The demonstration is packaged as a versioned skill and ready for
        governed replay.
      </p>
      <div className="row">
        <button type="button" className="quiet" onClick={restart}>
          Record another
        </button>
      </div>
    </section>
  );
}
