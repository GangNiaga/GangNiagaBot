import { describe, expect, test } from "bun:test";
import { transcriptionConfig } from "../src/dictation/config";
import { createTranscriptionProvider } from "../src/dictation/provider";

const environment = {
  TRANSCRIPTION_PROVIDER: "openai-compatible",
  TRANSCRIPTION_BASE_URL: "https://speech.example/v1/",
  TRANSCRIPTION_MODEL: "speech-model",
};

describe("independent transcription configuration", () => {
  test("chat credentials and endpoints never enable dictation", () => {
    expect(
      transcriptionConfig({
        OPENAI_API_KEY: "chat-key",
        OPENAI_BASE_URL: "https://chat.example/v1",
      }),
    ).toBeUndefined();
  });
  test("requires an explicit provider, endpoint, and model", () => {
    expect(() => transcriptionConfig({ TRANSCRIPTION_API_KEY: "key" })).toThrow(
      "TRANSCRIPTION_PROVIDER",
    );
    expect(() =>
      transcriptionConfig({ TRANSCRIPTION_PROVIDER: "openai-compatible" }),
    ).toThrow("TRANSCRIPTION_BASE_URL");
    expect(() =>
      transcriptionConfig({
        ...environment,
        TRANSCRIPTION_BASE_URL: "https://user:password@speech.example/v1",
      }),
    ).toThrow("without credentials");
    expect(() =>
      transcriptionConfig({
        ...environment,
        TRANSCRIPTION_BASE_URL: "file:///tmp/audio",
      }),
    ).toThrow("HTTP(S)");
  });
  test("supports explicitly configured local services without a key", () => {
    expect(
      transcriptionConfig({
        ...environment,
        TRANSCRIPTION_BASE_URL: "http://localhost:8000/v1",
      }),
    ).toEqual({
      provider: "openai-compatible",
      baseUrl: "http://localhost:8000/v1",
      model: "speech-model",
    });
  });
});

test("sends only audio and the configured model to the independent endpoint", async () => {
  const signal = new AbortController().signal;
  const provider = createTranscriptionProvider(
    {
      provider: "openai-compatible",
      baseUrl: "https://speech.example/v1",
      model: "speech-model",
      apiKey: "speech-key",
    },
    async (url, init) => {
      expect(url).toBe("https://speech.example/v1/audio/transcriptions");
      expect(init.signal).toBe(signal);
      expect(init.redirect).toBe("error");
      expect(new Headers(init.headers).get("authorization")).toBe(
        "Bearer speech-key",
      );
      expect(init.body).toBeInstanceOf(FormData);
      if (!(init.body instanceof FormData))
        throw new Error("Expected multipart");
      expect(init.body.get("model")).toBe("speech-model");
      expect(init.body.get("file")).toBeInstanceOf(File);
      expect([...init.body.keys()].sort()).toEqual(["file", "model"]);
      return Response.json({ text: " Hola mundo. " });
    },
  );
  expect(
    await provider.transcribe(new File(["audio"], "recording.webm"), signal),
  ).toBe("Hola mundo.");
});

test("upstream errors do not leak provider response bodies", async () => {
  const provider = createTranscriptionProvider(
    {
      provider: "openai-compatible",
      baseUrl: "https://speech.example/v1",
      model: "speech-model",
    },
    async () => new Response("secret-key", { status: 401 }),
  );
  await expect(
    provider.transcribe(
      new File(["audio"], "audio.webm"),
      new AbortController().signal,
    ),
  ).rejects.toThrow("Try again, or ask an admin if it keeps happening.");
});

test("malformed success is a visible failure", async () => {
  const provider = createTranscriptionProvider(
    {
      provider: "openai-compatible",
      baseUrl: "https://speech.example/v1",
      model: "speech-model",
    },
    async () => Response.json({ message: "wrong shape" }),
  );
  await expect(
    provider.transcribe(
      new File(["audio"], "audio.webm"),
      new AbortController().signal,
    ),
  ).rejects.toThrow("invalid response");
});

describe("Groq Whisper in-place dictation upgrade", () => {
  test("resolves groq / groq-whisper provider with turbo default and multi-key pool", () => {
    const single = transcriptionConfig({
      TRANSCRIPTION_PROVIDER: "groq-whisper",
      GROQ_API_KEY: "gsk_primary",
      TRANSCRIPTION_LANGUAGE: "ms",
    });
    expect(single).toEqual({
      provider: "groq",
      baseUrl: "https://api.groq.com/openai/v1",
      model: "whisper-large-v3-turbo",
      apiKey: "gsk_primary",
      apiKeys: ["gsk_primary"],
      language: "ms",
    });

    const pool = transcriptionConfig({
      TRANSCRIPTION_PROVIDER: "groq",
      GROQ_API_KEYS: "gsk_a, gsk_b, gsk_a",
    });
    expect(pool?.apiKey).toBe("gsk_a");
    expect(pool?.apiKeys).toEqual(["gsk_a", "gsk_b"]);
  });

  test("chat-only GROQ_API_KEY without TRANSCRIPTION_PROVIDER never enables dictation", () => {
    expect(
      transcriptionConfig({
        GROQ_API_KEY: "gsk_chat_only",
      }),
    ).toBeUndefined();
  });

  test("rotates keys on 429 and returns verbose metadata when supported", async () => {
    const authHeaders: string[] = [];
    const config = transcriptionConfig({
      TRANSCRIPTION_PROVIDER: "groq",
      GROQ_API_KEYS: "gsk_rate_limited,gsk_healthy",
    });
    if (!config) throw new Error("Expected Groq config");
    const provider = createTranscriptionProvider(config, async (url, init) => {
      expect(url).toBe("https://api.groq.com/openai/v1/audio/transcriptions");
      const auth = new Headers(init.headers).get("authorization") ?? "";
      authHeaders.push(auth);
      if (auth === "Bearer gsk_rate_limited") {
        return new Response("rate limited", { status: 429 });
      }
      if (!(init.body instanceof FormData))
        throw new Error("Expected FormData");
      expect(init.body.get("model")).toBe("whisper-large-v3-turbo");
      expect(init.body.get("language")).toBe("ms");
      expect(init.body.get("prompt")).toBe("GangNiaga POS");
      return Response.json({
        text: "  Sila semak invois.  ",
        language: "ms",
        duration: 1.8,
      });
    });
    const detailed = await provider.transcribeDetailed!(
      new File(["audio"], "memo.webm", { type: "audio/webm" }),
      new AbortController().signal,
      { language: "ms", prompt: "GangNiaga POS" },
    );
    expect(authHeaders).toEqual([
      "Bearer gsk_rate_limited",
      "Bearer gsk_healthy",
    ]);
    expect(detailed).toEqual({
      text: "Sila semak invois.",
      language: "ms",
      durationSeconds: 1.8,
      provider: "groq",
      model: "whisper-large-v3-turbo",
    });
  });
});
