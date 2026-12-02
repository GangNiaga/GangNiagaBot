import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const MEDIA_TRANSCRIBE_JOB_KIND = "media.transcribe";
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export class MediaTranscribeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MediaTranscribeError";
  }
}

export class MediaTranscribeUnavailableError extends MediaTranscribeError {
  constructor(message: string) {
    super(message);
    this.name = "MediaTranscribeUnavailableError";
  }
}

export class MediaTranscribeConsentError extends MediaTranscribeError {
  constructor(message: string) {
    super(message);
    this.name = "MediaTranscribeConsentError";
  }
}

export type MediaEgress = "local" | "cloud";

export type TranscribeWord = {
  word: string;
  start: number;
  end: number;
};

export type TranscribeSegment = {
  text: string;
  start: number;
  end: number;
  words?: TranscribeWord[];
};

export type TranscribeInput = {
  bytesBase64?: string;
  audioUrl?: string;
  mimeType?: string;
  egress: MediaEgress;
  artifactId?: string;
  signal?: AbortSignal;
  sensitive?: boolean;
  consentGranted?: boolean;
  consentActor?: string;
  consentScope?: "personal" | "company";
};

export type TranscribeResult = {
  kind: typeof MEDIA_TRANSCRIBE_JOB_KIND;
  mimeType: string;
  byteLength: number;
  digest: string;
  artifactId: string;
  path: string;
  egress: MediaEgress;
  transcript: string;
  words: TranscribeWord[];
  segments: TranscribeSegment[];
  provenance: {
    source: string;
    processedAt: number;
    bytes: number;
  };
};

export type MediaTranscriber = (input: {
  audio: Buffer;
  mimeType: string;
  signal?: AbortSignal;
}) => Promise<{
  transcript: string;
  mimeType: string;
  words?: TranscribeWord[];
  segments?: TranscribeSegment[];
}>;

function defaultArtifactsDir(): string {
  return join(tmpdir(), "openbot-media-artifacts");
}

function artifactPath(dir: string, artifactId: string): string {
  return join(dir, `${artifactId}.json`);
}

function synthesizeSegments(transcript: string): TranscribeSegment[] {
  const trimmed = transcript.trim();
  if (!trimmed.length) return [];
  const sentences = trimmed
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!sentences.length) {
    return [{ text: trimmed, start: 0, end: 0 }];
  }
  const perSentence = 1 / sentences.length;
  return sentences.map((text, index) => ({
    text,
    start: Number((index * perSentence).toFixed(3)),
    end: Number(((index + 1) * perSentence).toFixed(3)),
  }));
}

function synthesizeWords(transcript: string): TranscribeWord[] {
  const tokens = transcript.trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];
  const perWord = 1 / tokens.length;
  return tokens.map((word, index) => ({
    word,
    start: Number((index * perWord).toFixed(3)),
    end: Number(((index + 1) * perWord).toFixed(3)),
  }));
}

export function defaultMediaTranscriber(): MediaTranscriber {
  return async ({ signal }) => {
    if (signal?.aborted) {
      throw new MediaTranscribeUnavailableError("Transcription was canceled.");
    }
    throw new MediaTranscribeUnavailableError(
      "No local transcription engine is installed. Authorized cloud transcription must be configured.",
    );
  };
}

export async function transcribeAudio(
  input: TranscribeInput,
  transcriber: MediaTranscriber = defaultMediaTranscriber(),
): Promise<TranscribeResult> {
  if (input.sensitive && !input.consentGranted) {
    throw new MediaTranscribeConsentError(
      "Sensitive audio transcription requires explicit consent.",
    );
  }

  const egress = input.egress;
  if (egress !== "local" && egress !== "cloud") {
    throw new MediaTranscribeError(
      `Unsupported egress "${String(egress)}". Use "local" or "cloud".`,
    );
  }
  if (egress === "cloud" && !input.audioUrl) {
    throw new MediaTranscribeError(
      "Cloud transcription requires an authorized audioUrl.",
    );
  }

  let audio: Buffer;
  let source: string;
  if (typeof input.bytesBase64 === "string" && input.bytesBase64.trim()) {
    const trimmed = input.bytesBase64.trim();
    const padding = trimmed.endsWith("==") ? 2 : trimmed.endsWith("=") ? 1 : 0;
    const estimatedBytes = Math.floor((trimmed.length * 3) / 4) - padding;
    if (estimatedBytes === 0 || estimatedBytes > MAX_UPLOAD_BYTES) {
      throw new MediaTranscribeError(
        "Audio upload is empty or exceeds 25 MiB worker limit.",
      );
    }
    audio = Buffer.from(trimmed, "base64");
    source = `inline:${createHash("sha256").update(audio).digest("hex").slice(0, 16)}`;
  } else if (input.audioUrl && typeof input.audioUrl === "string") {
    source = input.audioUrl;
    audio = Buffer.alloc(0);
  } else {
    throw new MediaTranscribeError(
      "Transcription requires 'bytesBase64' or an authorized 'audioUrl'.",
    );
  }

  if (input.signal?.aborted) {
    throw new MediaTranscribeUnavailableError(
      "Transcription was canceled before processing.",
    );
  }

  const { transcript, mimeType, words, segments } = await transcriber({
    audio,
    mimeType: input.mimeType ?? "audio/mp4",
    signal: input.signal,
  });

  if (input.signal?.aborted) {
    throw new MediaTranscribeUnavailableError(
      "Transcription was canceled during processing.",
    );
  }

  const transcriptValue = typeof transcript === "string" ? transcript : "";
  if (transcriptValue.length === 0) {
    throw new MediaTranscribeError(
      "Transcription returned an empty transcript.",
    );
  }

  const resolvedWords: TranscribeWord[] = Array.isArray(words)
    ? words
    : synthesizeWords(transcriptValue);
  const resolvedSegments: TranscribeSegment[] = Array.isArray(segments)
    ? segments.map((segment) => ({
        text: segment.text,
        start: segment.start,
        end: segment.end,
        words: segment.words,
      }))
    : synthesizeSegments(transcriptValue);

  const processedAt = Date.now();
  const transcriptBytes = Buffer.from(transcriptValue, "utf8");
  const digest = createHash("sha256").update(transcriptBytes).digest("hex");
  const artifactId =
    input.artifactId ??
    createHash("sha256")
      .update(`${digest}:${transcriptBytes.byteLength}:${egress}`)
      .digest("hex")
      .slice(0, 24);

  const dir = defaultArtifactsDir();
  await mkdir(dir, { recursive: true });
  const path = artifactPath(dir, artifactId);
  const record = {
    kind: MEDIA_TRANSCRIBE_JOB_KIND,
    mimeType,
    byteLength: transcriptBytes.byteLength,
    digest,
    artifactId,
    path,
    egress,
    transcript: transcriptValue,
    words: resolvedWords,
    segments: resolvedSegments,
    provenance: {
      source,
      processedAt,
      bytes: transcriptBytes.byteLength,
    },
    sensitive: input.sensitive ?? false,
    consentGranted: input.consentGranted,
    consentActor: input.consentActor,
    consentScope: input.consentScope,
  };
  await writeFile(path, Buffer.from(JSON.stringify(record, null, 2), "utf8"));

  return {
    kind: MEDIA_TRANSCRIBE_JOB_KIND,
    mimeType,
    byteLength: transcriptBytes.byteLength,
    digest,
    artifactId,
    path,
    egress,
    transcript: transcriptValue,
    words: resolvedWords,
    segments: resolvedSegments,
    provenance: {
      source,
      processedAt,
      bytes: transcriptBytes.byteLength,
    },
  };
}
