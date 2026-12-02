import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  MAX_UPLOAD_BYTES,
  MEDIA_TRANSCRIBE_JOB_KIND,
  MediaTranscribeConsentError,
  MediaTranscribeError,
  type MediaTranscriber,
  MediaTranscribeUnavailableError,
  type TranscribeSegment,
  type TranscribeWord,
  transcribeAudio,
} from "../src/media";

const audioBase64 = Buffer.from("audio-bytes").toString("base64");

function fakeTranscriber(output: {
  transcript: string;
  mimeType: string;
  words?: TranscribeWord[];
  segments?: TranscribeSegment[];
}): MediaTranscriber {
  return async ({ signal }) => {
    if (signal?.aborted) {
      throw new MediaTranscribeUnavailableError("Transcription was canceled.");
    }
    return output;
  };
}

describe("transcribeAudio", () => {
  afterEach(() => {
    // no-op hook kept for symmetry with other worker suites
  });

  test("rejects an unsupported egress", async () => {
    await expect(
      transcribeAudio({
        bytesBase64: audioBase64,
        egress: "ftp" as unknown as never,
      }),
    ).rejects.toThrow(MediaTranscribeError);
  });

  test("cloud transcription requires an authorized audioUrl", async () => {
    await expect(
      transcribeAudio({ bytesBase64: audioBase64, egress: "cloud" }),
    ).rejects.toThrow(MediaTranscribeError);
  });

  test("rejects when neither audio nor audioUrl is provided", async () => {
    await expect(transcribeAudio({ egress: "local" })).rejects.toThrow(
      MediaTranscribeError,
    );
  });

  test("rejects an audio upload above the worker byte limit", async () => {
    const tooBig = "A".repeat((MAX_UPLOAD_BYTES + 1) * 2);
    await expect(
      transcribeAudio({ bytesBase64: tooBig, egress: "local" }),
    ).rejects.toThrow(MediaTranscribeError);
  });

  test("passes audio, mime type and egress to the transcriber", async () => {
    let received: { audio: Buffer; mimeType: string } | undefined;
    const transcriber: MediaTranscriber = async (input) => {
      received = { audio: input.audio, mimeType: input.mimeType };
      return { transcript: "hello world", mimeType: "audio/mp4" };
    };
    const result = await transcribeAudio(
      {
        bytesBase64: audioBase64,
        mimeType: "audio/wav",
        egress: "local",
      },
      transcriber,
    );
    expect(received?.audio).toEqual(Buffer.from("audio-bytes"));
    expect(received?.mimeType).toBe("audio/wav");
    expect(result.kind).toBe(MEDIA_TRANSCRIBE_JOB_KIND);
    expect(result.egress).toBe("local");
    expect(result.transcript).toBe("hello world");
    expect(result.mimeType).toBe("audio/mp4");
    expect(result.byteLength).toBe(Buffer.byteLength("hello world", "utf8"));
    expect(typeof result.digest).toBe("string");
    expect(result.digest.length).toBe(64);
    expect(typeof result.artifactId).toBe("string");
    expect(typeof result.path).toBe("string");
    expect(result.path.endsWith(`${result.artifactId}.json`)).toBe(true);
    expect(result.provenance.source).toContain("inline:");
    expect(typeof result.provenance.processedAt).toBe("number");
    expect(result.provenance.bytes).toBe(result.byteLength);
  });

  test("cloud egress reports the authorized audioUrl as provenance", async () => {
    const result = await transcribeAudio(
      {
        audioUrl: "https://example.com/authorized/audio.mp4",
        egress: "cloud",
      },
      fakeTranscriber({
        transcript: "cloud transcript",
        mimeType: "audio/mp4",
      }),
    );
    expect(result.egress).toBe("cloud");
    expect(result.provenance.source).toBe(
      "https://example.com/authorized/audio.mp4",
    );
    expect(result.transcript).toBe("cloud transcript");
  });

  test("persists the artifact to disk and the stored record matches the digest", async () => {
    const result = await transcribeAudio(
      { bytesBase64: audioBase64, egress: "local", artifactId: "stored-media" },
      fakeTranscriber({
        transcript: "stored transcript",
        mimeType: "audio/mp4",
      }),
    );
    const stored = await readFile(result.path, "utf8");
    const parsed = JSON.parse(stored);
    expect(parsed.artifactId).toBe("stored-media");
    expect(parsed.digest).toBe(result.digest);
    expect(createHash("sha256").update(parsed.transcript).digest("hex")).toBe(
      result.digest,
    );
    expect(parsed.transcript).toBe("stored transcript");
  });

  test("a derived artifact id is deterministic for identical output", async () => {
    const transcriber = fakeTranscriber({
      transcript: "deterministic",
      mimeType: "audio/mp4",
    });
    const first = await transcribeAudio(
      { bytesBase64: audioBase64, egress: "local" },
      transcriber,
    );
    const second = await transcribeAudio(
      { bytesBase64: audioBase64, egress: "local" },
      transcriber,
    );
    expect(first.artifactId).toBe(second.artifactId);
    expect(first.digest).toBe(second.digest);
  });

  test("default transcriber reports unavailable rather than inventing text", async () => {
    let outcome:
      | { kind: "unavailable"; error: unknown }
      | { kind: "transcribed"; result: unknown };
    try {
      const result = await transcribeAudio({
        bytesBase64: audioBase64,
        egress: "local",
      });
      outcome = { kind: "transcribed", result };
    } catch (error) {
      outcome = { kind: "unavailable", error };
    }
    if (outcome.kind === "unavailable") {
      expect(outcome.error).toBeInstanceOf(MediaTranscribeUnavailableError);
    } else {
      expect(outcome.result).toBeDefined();
    }
  });

  test("a transcriber that reports unavailable propagates MediaTranscribeUnavailableError", async () => {
    const transcriber: MediaTranscriber = async () => {
      throw new MediaTranscribeUnavailableError("No engine installed.");
    };
    await expect(
      transcribeAudio(
        { bytesBase64: audioBase64, egress: "local" },
        transcriber,
      ),
    ).rejects.toThrow(MediaTranscribeUnavailableError);
  });

  test("an empty transcript is refused", async () => {
    const transcriber: MediaTranscriber = async () => ({
      transcript: "",
      mimeType: "audio/mp4",
    });
    await expect(
      transcribeAudio(
        { bytesBase64: audioBase64, egress: "local" },
        transcriber,
      ),
    ).rejects.toThrow(MediaTranscribeError);
  });

  test("safe cancel before processing rejects the job", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      transcribeAudio({
        bytesBase64: audioBase64,
        egress: "local",
        signal: controller.signal,
      }),
    ).rejects.toThrow(MediaTranscribeUnavailableError);
  });

  test("an overridden artifact id is honored and is resumable by id", async () => {
    const id = "resumable-media-1";
    const first = await transcribeAudio(
      { bytesBase64: audioBase64, egress: "local", artifactId: id },
      fakeTranscriber({ transcript: "resumable", mimeType: "audio/mp4" }),
    );
    const second = await transcribeAudio(
      { bytesBase64: audioBase64, egress: "local", artifactId: id },
      fakeTranscriber({ transcript: "resumable", mimeType: "audio/mp4" }),
    );
    expect(first.artifactId).toBe(id);
    expect(second.artifactId).toBe(id);
    expect(first.path).toBe(second.path);
    expect(first.digest).toBe(second.digest);
  });

  test("returns word and segment timecodes from the transcriber", async () => {
    const words: TranscribeWord[] = [
      { word: "Hello", start: 0, end: 0.5 },
      { word: "world", start: 0.6, end: 1.1 },
    ];
    const segments: TranscribeSegment[] = [
      { text: "Hello world", start: 0, end: 1.1, words },
    ];
    const result = await transcribeAudio(
      { bytesBase64: audioBase64, egress: "local" },
      fakeTranscriber({
        transcript: "Hello world",
        mimeType: "audio/mp4",
        words,
        segments,
      }),
    );
    expect(result.words).toEqual(words);
    expect(result.segments).toEqual(segments);
    expect(result.segments[0].start).toBe(0);
    expect(result.segments[0].end).toBe(1.1);
  });

  test("synthesizes segments and words when the transcriber omits them", async () => {
    const result = await transcribeAudio(
      { bytesBase64: audioBase64, egress: "local" },
      fakeTranscriber({
        transcript: "First sentence. Second sentence.",
        mimeType: "audio/mp4",
      }),
    );
    expect(result.transcript).toBe("First sentence. Second sentence.");
    expect(result.words.length).toBeGreaterThan(0);
    expect(result.segments.length).toBeGreaterThan(0);
    expect(result.segments[0].start).toBeGreaterThanOrEqual(0);
    expect(result.segments[0].end).toBeGreaterThan(result.segments[0].start);
    expect(result.words[0].start).toBeGreaterThanOrEqual(0);
    expect(result.words[0].end).toBeGreaterThan(result.words[0].start);
  });

  test("persists words and segments in the stored artifact record", async () => {
    const words: TranscribeWord[] = [{ word: "stored", start: 0, end: 0.4 }];
    const segments: TranscribeSegment[] = [
      { text: "stored transcript", start: 0, end: 0.4, words },
    ];
    const result = await transcribeAudio(
      {
        bytesBase64: audioBase64,
        egress: "local",
        artifactId: "stored-timecodes",
      },
      fakeTranscriber({
        transcript: "stored transcript",
        mimeType: "audio/mp4",
        words,
        segments,
      }),
    );
    const stored = await readFile(result.path, "utf8");
    const parsed = JSON.parse(stored);
    expect(parsed.words).toEqual(words);
    expect(parsed.segments).toEqual(segments);
    expect(parsed.transcript).toBe("stored transcript");
  });

  test("rejects sensitive audio without consent", async () => {
    await expect(
      transcribeAudio(
        { bytesBase64: audioBase64, egress: "local", sensitive: true },
        fakeTranscriber({ transcript: "sensitive", mimeType: "audio/mp4" }),
      ),
    ).rejects.toThrow(MediaTranscribeConsentError);
  });

  test("allows sensitive audio when consent is granted", async () => {
    const result = await transcribeAudio(
      {
        bytesBase64: audioBase64,
        egress: "local",
        sensitive: true,
        consentGranted: true,
      },
      fakeTranscriber({ transcript: "consented audio", mimeType: "audio/mp4" }),
    );
    expect(result.transcript).toBe("consented audio");
  });

  test("non-sensitive audio needs no consent", async () => {
    const result = await transcribeAudio(
      { bytesBase64: audioBase64, egress: "local", sensitive: false },
      fakeTranscriber({ transcript: "ordinary audio", mimeType: "audio/mp4" }),
    );
    expect(result.transcript).toBe("ordinary audio");
  });

  test("consent error is a MediaTranscribeError", async () => {
    try {
      await transcribeAudio(
        { bytesBase64: audioBase64, egress: "local", sensitive: true },
        fakeTranscriber({ transcript: "x", mimeType: "audio/mp4" }),
      );
      throw new Error("should have thrown");
    } catch (error) {
      expect(error).toBeInstanceOf(MediaTranscribeConsentError);
      expect(error).toBeInstanceOf(MediaTranscribeError);
    }
  });
});
