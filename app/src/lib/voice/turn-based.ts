import type { Recording } from "@/lib/dictation/recording";

export type TurnPhase =
  | "idle"
  | "preparing"
  | "recording"
  | "transcribing"
  | "review"
  | "working"
  | "speaking"
  | "error";
export type TurnState = {
  phase: TurnPhase;
  transcript: string;
  reply: string;
  error?: string;
};

type Dependencies = {
  record(onError: (error: Error) => void): Promise<Recording>;
  transcribe(audio: Blob, signal: AbortSignal): Promise<string>;
  ask(text: string, signal: AbortSignal): Promise<string>;
  speak(text: string, signal: AbortSignal): Promise<void>;
};

/** One interactive, explicitly confirmed turn at a time. No additional agent or audio provider. */
export class TurnVoice {
  private state: TurnState = { phase: "idle", transcript: "", reply: "" };
  private listeners = new Set<() => void>();
  private generation = 0;
  private recording?: Recording;
  private abort?: AbortController;
  private deadline?: ReturnType<typeof setTimeout>;
  constructor(private readonly deps: Dependencies) {}
  getSnapshot = () => this.state;
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private set(patch: Partial<TurnState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }
  cancel = () => {
    this.generation++;
    clearTimeout(this.deadline);
    this.abort?.abort();
    this.abort = undefined;
    this.recording?.cancel();
    this.recording = undefined;
    this.set({ phase: "idle", transcript: "", reply: "", error: undefined });
  };
  private fail(generation: number, message: string) {
    if (generation !== this.generation) return;
    this.cancel();
    this.set({ phase: "error", error: message });
  }
  start = async () => {
    if (!["idle", "error", "review"].includes(this.state.phase)) return;
    this.cancel();
    const generation = this.generation;
    this.abort = new AbortController();
    this.set({ phase: "preparing" });
    try {
      const recording = await this.deps.record((error) =>
        this.fail(generation, error.message),
      );
      if (generation !== this.generation) {
        recording.cancel();
        return;
      }
      this.recording = recording;
      this.set({ phase: "recording" });
      this.deadline = setTimeout(() => {
        void this.finish();
      }, 60_000);
    } catch {
      this.fail(
        generation,
        "Microphone access failed. Check browser permission and try again.",
      );
    }
  };
  finish = async () => {
    const recording = this.recording;
    const signal = this.abort?.signal;
    if (!recording || !signal || this.state.phase !== "recording") return;
    const generation = this.generation;
    clearTimeout(this.deadline);
    this.set({ phase: "transcribing" });
    try {
      const blob = await recording.finish();
      if (generation !== this.generation) return;
      this.recording = undefined;
      const transcript = await this.deps.transcribe(blob, signal);
      if (generation !== this.generation) return;
      if (!transcript.trim() || transcript.length > 4000)
        throw new Error(
          "Record a shorter, clear message (up to 4000 characters).",
        );
      this.set({ phase: "review", transcript: transcript.trim() });
    } catch (error) {
      this.fail(
        generation,
        error instanceof Error ? error.message : "Transcription failed.",
      );
    }
  };
  edit = (text: string) => {
    if (this.state.phase === "review")
      this.set({ transcript: text.slice(0, 4000) });
  };
  send = async () => {
    const text = this.state.transcript.trim();
    const signal = this.abort?.signal;
    if (this.state.phase !== "review" || !text || !signal) return;
    const generation = this.generation;
    this.set({ phase: "working", error: undefined });
    try {
      const reply = await this.deps.ask(text, signal);
      if (generation !== this.generation) return;
      this.set({ reply, phase: "speaking" });
      try {
        await this.deps.speak(reply, signal);
        if (generation === this.generation) this.set({ phase: "idle" });
      } catch {
        if (generation === this.generation)
          this.set({
            phase: "idle",
            error:
              "Speech playback unavailable. Your reply is still in the chat.",
          });
      }
    } catch (error) {
      if (generation === this.generation)
        this.set({
          phase: "review",
          error:
            error instanceof Error ? error.message : "Agent request failed.",
        });
    }
  };
}

export function localVoices(): SpeechSynthesisVoice[] {
  return typeof speechSynthesis === "undefined"
    ? []
    : speechSynthesis.getVoices().filter((voice) => voice.localService);
}

export function speakOnDevice(
  text: string,
  voice: SpeechSynthesisVoice | undefined,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (
      signal.aborted ||
      !voice?.localService ||
      typeof SpeechSynthesisUtterance === "undefined" ||
      typeof speechSynthesis === "undefined"
    ) {
      reject(new Error("Local speech voice unavailable."));
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 4000));
    utterance.voice = voice;
    utterance.lang = voice.lang;
    let timer: ReturnType<typeof setTimeout>;
    const settle = (error?: Error) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      utterance.onend = utterance.onerror = null;
      if (error) reject(error);
      else resolve();
    };
    const abort = () => {
      settle(new Error("Playback cancelled."));
      speechSynthesis.cancel();
    };
    utterance.onend = () => settle();
    utterance.onerror = () => settle(new Error("Speech playback failed."));
    signal.addEventListener("abort", abort, { once: true });
    timer = setTimeout(abort, 120_000);
    try {
      speechSynthesis.speak(utterance);
    } catch {
      settle(new Error("Speech playback failed."));
    }
  });
}
