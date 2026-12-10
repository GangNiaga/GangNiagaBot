import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useUiLanguage } from "@/lib/ui-language";
import {
  type EdgeWebAiCapabilities,
  isUsableWebAiAvailability,
  probeEdgeWebAiCapabilities,
  summarizeOnDevice,
  translateOnDevice,
} from "@/lib/web-ai/edge-web-ai";

const EMPTY_CAPS: EdgeWebAiCapabilities = {
  translatorEnMs: "unavailable",
  translatorMsEn: "unavailable",
  summarizer: "unavailable",
  rewriter: "unavailable",
};

/**
 * Progressive on-device (RM0) translation & summarization helper for Boardroom
 * proposals/reports. Renders nothing on browsers without Edge/Chromium Web AI
 * APIs and never mutates server state.
 */
export function BoardroomWebAiHelper({ text }: { text: string }) {
  const bm = useUiLanguage() === "bm";
  const t = (en: string, ms: string) => (bm ? ms : en);
  const [caps, setCaps] = useState<EdgeWebAiCapabilities>(EMPTY_CAPS);
  const [busy, setBusy] = useState<"translate" | "summarize" | null>(null);
  const [preview, setPreview] = useState<{
    kind: "translate" | "summarize";
    text: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    void probeEdgeWebAiCapabilities().then((next) => {
      if (active) setCaps(next);
    });
    return () => {
      active = false;
      abortRef.current?.abort();
    };
  }, []);

  const canTranslate = bm
    ? isUsableWebAiAvailability(caps.translatorEnMs)
    : isUsableWebAiAvailability(caps.translatorMsEn);
  const canSummarize = isUsableWebAiAvailability(caps.summarizer);

  if (!text.trim() || (!canTranslate && !canSummarize)) {
    return null;
  }

  async function runTranslate() {
    if (busy) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy("translate");
    setError(null);
    const result = await translateOnDevice(text, {
      sourceLanguage: bm ? "en" : "ms",
      targetLanguage: bm ? "ms" : "en",
      signal: controller.signal,
    });
    if (controller.signal.aborted) return;
    setBusy(null);
    if (result.ok) {
      setPreview({ kind: "translate", text: result.text });
    } else {
      setError(
        t(
          "On-device translation is currently unavailable.",
          "Terjemahan atas peranti tidak tersedia buat masa ini.",
        ),
      );
    }
  }

  async function runSummarize() {
    if (busy) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy("summarize");
    setError(null);
    const result = await summarizeOnDevice(text, {
      context: "Boardroom proposal review",
      signal: controller.signal,
    });
    if (controller.signal.aborted) return;
    setBusy(null);
    if (result.ok) {
      setPreview({ kind: "summarize", text: result.text });
    } else {
      setError(
        t(
          "On-device summary is currently unavailable.",
          "Ringkasan atas peranti tidak tersedia buat masa ini.",
        ),
      );
    }
  }

  return (
    <div className="space-y-2 border-t border-border/60 pt-2">
      <div className="flex flex-wrap items-center gap-2">
        {canTranslate && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 sm:min-h-0"
            disabled={busy !== null}
            onClick={() => void runTranslate()}
          >
            {busy === "translate"
              ? t("Translating (RM0)…", "Menterjemah (RM0)…")
              : t("Translate RM0", "Terjemah RM0")}
          </Button>
        )}
        {canSummarize && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 sm:min-h-0"
            disabled={busy !== null}
            onClick={() => void runSummarize()}
          >
            {busy === "summarize"
              ? t("Summarizing (RM0)…", "Meringkaskan (RM0)…")
              : t("Summarize RM0", "Ringkas RM0")}
          </Button>
        )}
      </div>
      {error && (
        <p role="status" className="text-xs text-muted-foreground">
          {error}
        </p>
      )}
      {preview && (
        <div
          data-testid="boardroom-web-ai-preview"
          className="space-y-1 rounded-sm border border-border/70 bg-muted/40 p-2.5 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono uppercase text-muted-foreground">
              {preview.kind === "translate"
                ? t(
                    "On-device (RM0) · Translation",
                    "Atas peranti (RM0) · Terjemahan",
                  )
                : t(
                    "On-device (RM0) · Summary",
                    "Atas peranti (RM0) · Ringkasan",
                  )}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 sm:min-h-0"
              onClick={() => setPreview(null)}
            >
              {t("Dismiss", "Tutup")}
            </Button>
          </div>
          <p className="whitespace-pre-wrap break-words text-sm text-foreground">
            {preview.text}
          </p>
        </div>
      )}
    </div>
  );
}
