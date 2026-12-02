export async function speakWithProvider(
  text: string,
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch("/api/tts/speech", {
    method: "POST",
    credentials: "same-origin",
    signal: AbortSignal.any([signal, AbortSignal.timeout(35000)]),
    headers: { "content-type": "application/json", "x-openbot-tts": "1" },
    body: JSON.stringify({ text: text.slice(0, 1000) }),
  });
  if (!response.ok || response.headers.get("content-type") !== "audio/wav")
    throw new Error("Provider speech unavailable.");
  const blob = await response.blob();
  if (!blob.size || blob.size > 8 * 1024 * 1024 + 44)
    throw new Error("Invalid audio.");
  signal.throwIfAborted();
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  try {
    await new Promise<void>((resolve, reject) => {
      let timer: ReturnType<typeof setTimeout>;
      const done = (error?: Error) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
        audio.onended = audio.onerror = null;
        if (error) reject(error);
        else resolve();
      };
      const abort = () => {
        audio.pause();
        done(new Error("Speech cancelled."));
      };
      signal.addEventListener("abort", abort, { once: true });
      audio.onended = () => done();
      audio.onerror = () => done(new Error("Speech playback failed."));
      timer = setTimeout(abort, 120000);
      void audio
        .play()
        .catch(() => done(new Error("Browser blocked playback.")));
    });
  } finally {
    audio.pause();
    URL.revokeObjectURL(url);
  }
}
