import {
  IconAlertTriangle,
  IconDeviceGamepad2,
  IconPlug,
  IconRefresh,
  IconSettings,
} from "@/components/edition/niaga-icons";
import { useCallback, useRef, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { client } from "@/lib/client";
import { cn } from "@/lib/utils";

type TweakValue = number | boolean | string;

type TuningCapture = {
  tweakId: string;
  value: TweakValue;
  appliedAt: string;
  diagnostics: Array<{
    severity: number;
    range: {
      startLine: number;
      startColumn: number;
      endLine: number;
      endColumn: number;
    };
    message: string;
    code?: string;
    source: string;
    language: string;
  }>;
};

const nonceResponse = z.object({
  nonce: z.string(),
});

const connectResponse = z.object({
  ok: z.literal(true),
  sessionId: z.string(),
});

const deniedResponse = z.object({
  error: z.string(),
});

const tweakSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  kind: z.enum(["number", "boolean", "string"]),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().optional(),
  options: z.array(z.string()).optional(),
  defaultValue: z.union([z.number(), z.boolean(), z.string()]),
});

const tweaksResponse = z.object({
  tweaks: z.array(tweakSchema),
});

const readResponse = z.object({
  tweaks: z.record(z.string(), z.union([z.number(), z.boolean(), z.string()])),
});

const captureSchema = z.object({
  tweakId: z.string(),
  value: z.union([z.number(), z.boolean(), z.string()]),
  appliedAt: z.string(),
  diagnostics: z.array(
    z.object({
      severity: z.number(),
      range: z.object({
        startLine: z.number(),
        startColumn: z.number(),
        endLine: z.number(),
        endColumn: z.number(),
      }),
      message: z.string(),
      code: z.string().optional(),
      source: z.string(),
      language: z.string(),
    }),
  ),
});

type Tweak = z.infer<typeof tweakSchema>;

function severityLabel(severity: number): string {
  if (severity === 1) return "Error";
  if (severity === 2) return "Warning";
  if (severity === 3) return "Info";
  return "Hint";
}

export function GameTweakPanel({ agentId }: { agentId?: string }) {
  if (!agentId) {
    return (
      <section className="flex h-full min-h-0 flex-col items-center justify-center p-4 text-center">
        <IconDeviceGamepad2
          className="mb-2 size-6 text-muted-foreground"
          aria-hidden
        />
        <p className="text-sm text-muted-foreground">
          Select a Bot to tune its game preview.
        </p>
      </section>
    );
  }
  return <Tweaks agentId={agentId} />;
}

function Tweaks({ agentId }: { agentId: string }) {
  const [session, setSession] = useState<{ sessionId: string } | null>(null);
  const [tweaks, setTweaks] = useState<readonly Tweak[]>([]);
  const [values, setValues] = useState<Record<string, TweakValue>>({});
  const [captures, setCaptures] = useState<readonly TuningCapture[]>([]);
  const [notice, setNoticeRaw] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const base = `/api/computers/${encodeURIComponent(agentId)}/tuning`;

  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const setNotice = useCallback((kind: "ok" | "error", text: string) => {
    if (clearTimer.current) clearTimeout(clearTimer.current);
    setNoticeRaw({ kind, text });
    clearTimer.current = setTimeout(() => setNoticeRaw(null), 3000);
  }, []);

  const clearNotice = useCallback(() => {
    if (clearTimer.current) clearTimeout(clearTimer.current);
    setNoticeRaw(null);
  }, []);

  const connect = async () => {
    clearNotice();
    setLoading(true);
    try {
      const nonceBody = await client(`${base}/nonce`);
      const { nonce } = nonceResponse.parse(await nonceBody.json());
      const sessionId = `tune-${agentId}-${crypto.randomUUID()}`;
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      const connected = await client(`${base}/connect`, {
        method: "POST",
        body: { sessionId, origin, nonce },
      });
      const connectedJson = await connected.json();
      const parsed = connectResponse.safeParse(connectedJson);
      if (!parsed.success) {
        const denied = deniedResponse.safeParse(connectedJson);
        if (denied.success) throw new Error(denied.data.error);
        throw new Error("Connect was not accepted.");
      }
      const { ok, sessionId: connectedId } = parsed.data;
      if (!ok) throw new Error("Connect was not accepted.");
      setSession({ sessionId: connectedId });
      await describe(connectedId);
      setNotice("ok", "Connected to the preview tuning bridge.");
    } catch (caught) {
      setNotice(
        "error",
        caught instanceof Error ? caught.message : "Couldn't connect.",
      );
    } finally {
      setLoading(false);
    }
  };

  const describe = async (sessionId: string) => {
    const response = await client(
      `${base}/describe?sessionId=${encodeURIComponent(sessionId)}`,
    );
    const { tweaks: listed } = tweaksResponse.parse(await response.json());
    setTweaks(listed);
    await read(sessionId);
  };

  const read = async (sessionId: string) => {
    const response = await client(
      `${base}/read?sessionId=${encodeURIComponent(sessionId)}`,
    );
    const { tweaks: current } = readResponse.parse(await response.json());
    setValues(current);
  };

  const apply = async (tweak: Tweak, value: TweakValue) => {
    if (!session) return;
    clearNotice();
    setLoading(true);
    try {
      const applied = await client(`${base}/apply`, {
        method: "POST",
        body: { sessionId: session.sessionId, tweakId: tweak.id, value },
      });
      const { capture } = z
        .object({ capture: captureSchema })
        .parse(await applied.json());
      setValues((previous) => ({ ...previous, [tweak.id]: value }));
      setCaptures((previous) => [...previous, capture]);
      setNotice("ok", `Applied ${tweak.name}.`);
    } catch (caught) {
      setNotice(
        "error",
        caught instanceof Error ? caught.message : "Couldn't apply that tweak.",
      );
    } finally {
      setLoading(false);
    }
  };

  const disconnect = async () => {
    if (!session) return;
    clearNotice();
    setLoading(true);
    try {
      await client(`${base}/disconnect`, {
        method: "POST",
        body: { sessionId: session.sessionId },
      });
      setSession(null);
      setTweaks([]);
      setValues({});
      setCaptures([]);
      setNotice("ok", "Disconnected from the preview tuning bridge.");
    } catch (caught) {
      setNotice(
        "error",
        caught instanceof Error ? caught.message : "Couldn't disconnect.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-label="Game tweak panel"
      className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto p-4"
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 border-b border-border bg-card/80 px-3 py-2 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <IconSettings className="size-4 text-primary" aria-hidden />
            <h2 className="text-sm font-semibold text-foreground">
              Game tweak panel
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Preview only — nothing here reaches the web export.
          </p>
        </div>

        {notice && (
          <div
            className={cn(
              "rounded border p-3 text-xs",
              notice.kind === "ok"
                ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-700"
                : "border-destructive/50 bg-destructive/10 text-destructive",
            )}
          >
            {notice.text}
          </div>
        )}

        {!session ? (
          <div className="flex min-h-0 flex-col items-center justify-center gap-3 p-6 text-center">
            <IconAlertTriangle
              className="mb-2 size-6 text-muted-foreground"
              aria-hidden
            />
            <p className="text-sm text-muted-foreground">
              The preview tuning bridge is not connected.
            </p>
            <Button
              disabled={loading}
              onClick={connect}
              className="flex items-center gap-2"
            >
              {loading ? (
                <>
                  <IconRefresh className="size-3.5 animate-spin" aria-hidden />
                  Connecting…
                </>
              ) : (
                <>
                  <IconPlug className="size-3.5" aria-hidden />
                  Connect to preview
                </>
              )}
            </Button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/50 px-3 py-2 rounded">
              <span className="text-xs font-medium text-muted-foreground">
                Connected to preview
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={loading}
                onClick={disconnect}
              >
                Disconnect
              </Button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
              {tweaks.length === 0 && (
                <p role="status" className="text-xs text-muted-foreground">
                  No tweaks registered for this game preview.
                </p>
              )}
              {tweaks.map((tweak) => (
                <div
                  key={tweak.id}
                  className="flex items-center justify-between gap-2 rounded border p-3"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{tweak.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {tweak.kind}
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground line-clamp-1">
                      {tweak.description}
                    </p>
                    <p className="text-[10px] text-muted-foreground">
                      Default:{" "}
                      <span className="font-mono">
                        {String(tweak.defaultValue)}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {tweak.kind === "boolean" ? (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => apply(tweak, values[tweak.id] !== true)}
                        className={cn(
                          "rounded-md border px-3 py-1.5 text-xs font-medium transition",
                          values[tweak.id] === true
                            ? "bg-primary text-primary-foreground shadow-sm"
                            : "bg-background hover:bg-muted",
                        )}
                      >
                        {values[tweak.id] === true ? "On" : "Off"}
                      </button>
                    ) : tweak.kind === "string" && tweak.options ? (
                      <select
                        disabled={loading}
                        value={String(values[tweak.id] ?? tweak.defaultValue)}
                        onChange={(event) =>
                          apply(tweak, event.target.value as TweakValue)
                        }
                        className="h-7 min-w-[120px] rounded-md border border-border bg-background px-2 font-mono text-xs outline-none focus:border-ring"
                      >
                        {tweak.options.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        disabled={loading}
                        type="number"
                        value={
                          values[tweak.id] === undefined
                            ? ""
                            : String(values[tweak.id])
                        }
                        onChange={(event) => {
                          const parsed = Number(event.target.value);
                          if (Number.isFinite(parsed)) {
                            void apply(tweak, parsed);
                          }
                        }}
                        placeholder={String(tweak.defaultValue)}
                        className="h-7 min-w-[120px] rounded-md border border-border bg-background px-2 font-mono text-xs outline-none focus:border-ring"
                        aria-label={tweak.name}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-border pt-3 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                <IconAlertTriangle className="size-3.5" aria-hidden />
                Captured diagnostics
              </div>
              {captures.length === 0 ? (
                <p className="text-[10px] text-muted-foreground">
                  Apply a tweak to capture diagnostics from the preview source.
                </p>
              ) : (
                <ul className="space-y-1">
                  {captures.map((capture) => (
                    <li key={`${capture.tweakId}-${capture.appliedAt}`}>
                      <div className="flex items-center justify-between gap-1 px-2 py-1 rounded border text-[10px]">
                        <div className="flex items-center gap-1">
                          <span className="font-medium">{capture.tweakId}</span>
                          <span className="text-muted-foreground">
                            = {String(capture.value)}
                          </span>
                        </div>
                        <span className="text-muted-foreground">
                          {capture.diagnostics.length} diagnostic
                          {capture.diagnostics.length !== 1 ? "s" : ""}
                        </span>
                      </div>
                      {capture.diagnostics.map(
                        (diagnostic: TuningCapture["diagnostics"][number]) => (
                          <div
                            key={`${diagnostic.source}:${diagnostic.code}:${diagnostic.range.startLine}:${diagnostic.range.startColumn}`}
                            className="ml-4 pl-2 border-l border-border/40"
                          >
                            <div className="flex gap-1 text-[10px]">
                              <span
                                className={`font-mono font-semibold ${
                                  diagnostic.severity === 1
                                    ? "text-destructive"
                                    : diagnostic.severity === 2
                                      ? "text-amber-700 dark:text-amber-400"
                                      : "text-muted-foreground"
                                }`}
                              >
                                {severityLabel(diagnostic.severity)}
                              </span>
                              <span className="text-muted-foreground">
                                {diagnostic.source}:{diagnostic.code ?? ""}
                              </span>
                            </div>
                            <div className="text-[10px] text-muted-foreground truncate">
                              {diagnostic.message}
                            </div>
                          </div>
                        ),
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
