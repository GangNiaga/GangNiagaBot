import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { startRecording, transcribeRecording } from "@/lib/dictation/recording";
import { speakWithProvider } from "@/lib/voice/provider-tts";
import { localVoices, speakOnDevice, TurnVoice } from "@/lib/voice/turn-based";

export function TurnVoiceWidget({
  ask,
  onClose,
}: {
  ask(text: string, signal: AbortSignal): Promise<string>;
  onClose(): void;
}) {
  const [voices, setVoices] = useState(localVoices);
  const [voiceId, setVoiceId] = useState("");
  const [providerAvailable, setProviderAvailable] = useState(false);
  const [providerSelected, setProviderSelected] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/tts/config", {
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then(async (response) => (response.ok ? await response.json() : null))
      .then((body) => {
        if (!controller.signal.aborted)
          setProviderAvailable(
            body?.available === true && body.provider === "gemini",
          );
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const voice =
    voices.find((item) => item.voiceURI === voiceId) ??
    voices.find((item) => item.lang.toLowerCase().startsWith("ms")) ??
    voices.find((item) => item.lang === navigator.language) ??
    voices[0];
  const callbacks = useRef({ ask, voice, providerSelected });
  callbacks.current = { ask, voice, providerSelected };
  const [controller] = useState(
    () =>
      new TurnVoice({
        record: startRecording,
        transcribe: transcribeRecording,
        ask: (text, signal) => callbacks.current.ask(text, signal),
        speak: (text, signal) =>
          callbacks.current.providerSelected
            ? speakWithProvider(text, signal)
            : speakOnDevice(text, callbacks.current.voice, signal),
      }),
  );
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  useEffect(() => {
    if (typeof speechSynthesis !== "undefined")
      speechSynthesis.addEventListener("voiceschanged", refresh);
    function refresh() {
      setVoices(localVoices());
    }
    window.addEventListener("pagehide", controller.cancel);
    return () => {
      if (typeof speechSynthesis !== "undefined")
        speechSynthesis.removeEventListener("voiceschanged", refresh);
      window.removeEventListener("pagehide", controller.cancel);
      controller.cancel();
    };
  }, [controller]);
  return (
    <section
      aria-label="Turn-based voice conversation"
      className="absolute top-2 right-2 z-20 max-h-[calc(100%-1rem)] w-[min(23rem,calc(100%-1rem))] overflow-auto rounded-xl border bg-card p-4 shadow-lg space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Voice conversation</h2>
        <Button type="button" size="sm" variant="outline" onClick={onClose}>
          End call
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Turn-based mode. Record a message, review the transcription, then send
        it to this Bot. Audio goes to your configured transcription provider.
        Choose local speech or explicitly opt into the configured Gemini
        free-tier TTS. Provider speech sends up to 1000 characters of the reply
        to Google.
      </p>
      <p role="status" className="text-sm">
        {state.phase}
      </p>
      {providerAvailable ? (
        <label className="flex gap-2 items-start text-sm">
          <input
            type="checkbox"
            checked={providerSelected}
            onChange={(event) => setProviderSelected(event.target.checked)}
            disabled={state.phase === "working" || state.phase === "speaking"}
          />{" "}
          Use Gemini Flash TTS (free-tier project; sends reply text to Google)
        </label>
      ) : (
        <p className="text-xs text-muted-foreground">
          Gemini TTS needs a dedicated free-tier API key. Local speech remains
          available.
        </p>
      )}
      <label className="block text-sm">
        Speech voice
        <select
          className="mt-1 w-full rounded-md border bg-background p-2"
          value={voice?.voiceURI ?? ""}
          onChange={(event) => setVoiceId(event.target.value)}
          disabled={!voices.length || state.phase === "speaking"}
        >
          {voices.length ? (
            voices.map((item) => (
              <option key={item.voiceURI} value={item.voiceURI}>
                {item.name} ({item.lang})
              </option>
            ))
          ) : (
            <option value="">No on-device TTS voice found</option>
          )}
        </select>
      </label>
      {!voices.length ? (
        <p className="text-xs text-muted-foreground">
          Text replies remain available. Install a Windows speech voice or use a
          supported browser for spoken replies.
        </p>
      ) : null}
      {state.phase === "idle" || state.phase === "error" ? (
        <Button type="button" onClick={() => void controller.start()}>
          Record message
        </Button>
      ) : null}
      {state.phase === "recording" ? (
        <Button type="button" onClick={() => void controller.finish()}>
          Stop and transcribe
        </Button>
      ) : null}
      {state.phase === "review" ? (
        <>
          <label className="block text-sm">
            Review transcript
            <textarea
              className="mt-1 w-full rounded-md border bg-background p-2"
              rows={4}
              maxLength={4000}
              value={state.transcript}
              onChange={(event) => controller.edit(event.target.value)}
            />
          </label>
          <div className="flex gap-2">
            <Button
              type="button"
              disabled={!state.transcript.trim()}
              onClick={() => void controller.send()}
            >
              Send to Bot
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void controller.start()}
            >
              Record again
            </Button>
          </div>
        </>
      ) : null}
      {[
        "preparing",
        "recording",
        "transcribing",
        "review",
        "speaking",
      ].includes(state.phase) ? (
        <Button type="button" variant="outline" onClick={controller.cancel}>
          Cancel turn
        </Button>
      ) : null}
      {state.phase === "working" ? (
        <p className="text-xs text-muted-foreground">
          The Bot is working. Use Stop in chat to stop its task; ending this
          call only stops audio and local playback.
        </p>
      ) : null}
      {state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
      {state.reply ? (
        <p className="whitespace-pre-wrap text-sm">{state.reply}</p>
      ) : null}
    </section>
  );
}
