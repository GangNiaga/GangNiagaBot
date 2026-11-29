import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { newId } from "@/lib/new-id";

export type RuntimeMode = "builtin" | "acp";

interface RuntimeCapabilities {
  runtimeId: string;
  protocolVersion: string | null;
  advertised: string[];
}

interface RuntimeSession {
  runtimeId: string;
  sessionId: string;
  pid?: number;
}

export function RuntimeSettings({
  initialMode = "builtin",
}: {
  initialMode?: RuntimeMode;
} = {}) {
  const [mode, setMode] = useState<RuntimeMode>(initialMode);
  const [runtimeId, setRuntimeId] = useState("");
  const [capabilities, setCapabilities] = useState<RuntimeCapabilities | null>(
    null,
  );
  const [session, setSession] = useState<RuntimeSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleModeChange = (nextMode: RuntimeMode) => {
    setMode(nextMode);
    setError(null);
  };

  const handleInspect = async () => {
    setBusy(true);
    setError(null);
    setSession(null);
    try {
      const response = await fetch("/api/acp/inspect", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ runtimeId: runtimeId.trim() }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          body && typeof body === "object" && "error" in body
            ? String((body as { error: unknown }).error)
            : "Inspection failed";
        setError(message);
        return;
      }
      setCapabilities(body as RuntimeCapabilities);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Inspection failed");
    } finally {
      setBusy(false);
    }
  };

  const handleStart = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/acp/start", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          runtimeId: runtimeId.trim(),
          runId: newId(),
          threadId: newId(),
        }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          body && typeof body === "object" && "error" in body
            ? String((body as { error: unknown }).error)
            : "Start failed";
        setError(message);
        return;
      }
      setSession(body as RuntimeSession);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Start failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <h3>Runtime Settings</h3>

      <div
        role="radiogroup"
        aria-label="Runtime mode"
        className="flex flex-wrap gap-2"
      >
        <Button
          type="button"
          role="radio"
          aria-checked={mode === "builtin"}
          variant={mode === "builtin" ? "default" : "outline"}
          onClick={() => handleModeChange("builtin")}
        >
          Built-in
        </Button>
        <Button
          type="button"
          role="radio"
          aria-checked={mode === "acp"}
          variant={mode === "acp" ? "default" : "outline"}
          onClick={() => handleModeChange("acp")}
        >
          ACP
        </Button>
      </div>

      {mode === "builtin" ? (
        <p className="text-muted-foreground text-xs">
          Uses the built-in OpenBot runtime managed by this deployment. Switch
          to ACP to probe or start a configured external runtime adapter.
        </p>
      ) : (
        <>
          <div className="space-y-2">
            <Input
              value={runtimeId}
              onChange={(event) => setRuntimeId(event.target.value)}
              placeholder="Runtime id"
              aria-label="Runtime id"
            />
            <p className="text-muted-foreground text-xs">
              The runtime must already be configured for this deployment
              (OPENBOT_ACP_RUNTIMES). This screen names a configured runtime; it
              cannot name a program.
            </p>
          </div>

          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy || runtimeId.trim().length === 0}
              onClick={handleInspect}
            >
              Inspect Runtime
            </Button>
            <Button
              type="button"
              disabled={busy || runtimeId.trim().length === 0}
              onClick={handleStart}
            >
              Start Runtime
            </Button>
          </div>

          {capabilities ? (
            <pre className="text-muted-foreground overflow-x-auto text-xs">
              {JSON.stringify(capabilities, null, 2)}
            </pre>
          ) : null}

          {session ? (
            <p className="text-sm">
              Session {session.sessionId}
              {session.pid ? ` (pid ${session.pid})` : ""}
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
