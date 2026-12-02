import { afterEach, describe, expect, test } from "bun:test";
import {
  editTranscript,
  importTranscript,
  inspectTranscript,
  listTranscripts,
  resetTranscriptStore,
  type Transcript,
  TranscriptConflictError,
  TranscriptConsentError,
  TranscriptNotFoundError,
  type TranscriptSegment,
  TranscriptValidationError,
  type TranscriptWord,
  transcriptPreview,
} from "../src/library/transcripts";

const noDb = {} as unknown as Parameters<typeof importTranscript>[0];

const baseWords: TranscriptWord[] = [
  { word: "Hello", start: 0, end: 0.5 },
  { word: "world", start: 0.6, end: 1.1 },
];
const baseSegments: TranscriptSegment[] = [
  { text: "Hello world", start: 0, end: 1.1, words: baseWords },
];

describe("library transcripts core", () => {
  afterEach(() => {
    resetTranscriptStore();
  });

  test("importTranscript creates a transcript at revision 1 with timecodes", async () => {
    const transcript = await importTranscript(noDb, {
      projectId: "proj-1",
      mediaEntryId: "media-1",
      transcript: "Hello world",
      words: baseWords,
      segments: baseSegments,
      status: "completed",
    });

    expect(transcript.transcriptId).toStartWith("transcript-");
    expect(transcript.projectId).toBe("proj-1");
    expect(transcript.mediaEntryId).toBe("media-1");
    expect(transcript.revision).toBe(1);
    expect(transcript.transcript).toBe("Hello world");
    expect(transcript.words).toEqual(baseWords);
    expect(transcript.segments).toEqual(baseSegments);
    expect(transcript.status).toBe("completed");
    expect(typeof transcript.createdAt).toBe("string");
    expect(typeof transcript.updatedAt).toBe("string");
  });

  test("importTranscript requires projectId and transcript text", async () => {
    await expect(
      importTranscript(noDb, { projectId: "", transcript: "x" }),
    ).rejects.toThrow(TranscriptValidationError);
    await expect(
      importTranscript(noDb, { projectId: "proj-1", transcript: "" }),
    ).rejects.toThrow(TranscriptValidationError);
  });

  test("importTranscript rejects sensitive audio without consent", async () => {
    await expect(
      importTranscript(noDb, {
        projectId: "proj-1",
        transcript: "sensitive audio content",
        words: [],
        segments: [],
        sensitive: true,
      }),
    ).rejects.toThrow(TranscriptConsentError);
  });

  test("importTranscript rejects sensitive audio with consent denied", async () => {
    await expect(
      importTranscript(noDb, {
        projectId: "proj-1",
        transcript: "sensitive audio content",
        words: [],
        segments: [],
        sensitive: true,
        consentGranted: false,
      }),
    ).rejects.toThrow(TranscriptConsentError);
  });

  test("importTranscript allows sensitive audio when consent is granted", async () => {
    const transcript = await importTranscript(noDb, {
      projectId: "proj-1",
      transcript: "consented sensitive audio",
      words: [],
      segments: [],
      sensitive: true,
      consentGranted: true,
    });
    expect(transcript.sensitive).toBe(true);
    expect(transcript.consentGranted).toBe(true);
    expect(transcript.transcript).toBe("consented sensitive audio");
  });

  test("importTranscript does not require consent for non-sensitive audio", async () => {
    const transcript = await importTranscript(noDb, {
      projectId: "proj-1",
      transcript: "ordinary audio",
      words: [],
      segments: [],
    });
    expect(transcript.sensitive).toBe(false);
    expect(transcript.consentGranted).toBe(false);
    expect(transcript.transcript).toBe("ordinary audio");
  });

  test("inspectTranscript returns the imported transcript", async () => {
    const imported = await importTranscript(noDb, {
      projectId: "proj-1",
      transcript: "inspect me",
      words: [],
      segments: [{ text: "inspect me", start: 0, end: 2 }],
    });
    const found = await inspectTranscript(noDb, {
      transcriptId: imported.transcriptId,
    });
    expect(found).not.toBeNull();
    expect(found!.transcript).toBe("inspect me");
    expect(found!.revision).toBe(1);
  });

  test("inspectTranscript returns null for unknown id", async () => {
    const found = await inspectTranscript(noDb, {
      transcriptId: "transcript-missing",
    });
    expect(found).toBeNull();
  });

  test("listTranscripts returns transcripts for the project only", async () => {
    await importTranscript(noDb, {
      projectId: "proj-a",
      transcript: "one",
      words: [],
      segments: [],
    });
    await importTranscript(noDb, {
      projectId: "proj-a",
      transcript: "two",
      words: [],
      segments: [],
    });
    await importTranscript(noDb, {
      projectId: "proj-b",
      transcript: "three",
      words: [],
      segments: [],
    });

    const a = await listTranscripts(noDb, { projectId: "proj-a" });
    const b = await listTranscripts(noDb, { projectId: "proj-b" });

    expect(a).toHaveLength(2);
    expect(b).toHaveLength(1);
    expect(a.every((t) => t.projectId === "proj-a")).toBe(true);
    expect(b[0].transcript).toBe("three");
  });

  test("editTranscript bumps revision and updates content", async () => {
    const imported = await importTranscript(noDb, {
      projectId: "proj-1",
      transcript: "original",
      words: [],
      segments: [{ text: "original", start: 0, end: 1 }],
    });

    const updated = await editTranscript(noDb, {
      transcriptId: imported.transcriptId,
      transcript: "revised",
      words: [{ word: "revised", start: 0, end: 1 }],
      segments: [{ text: "revised", start: 0, end: 1 }],
      expectedRevision: imported.revision,
    });

    expect(updated.revision).toBe(imported.revision + 1);
    expect(updated.transcript).toBe("revised");
    expect(updated.words).toHaveLength(1);
    expect(updated.segments[0].text).toBe("revised");
  });

  test("editTranscript rejects unknown transcript", async () => {
    await expect(
      editTranscript(noDb, {
        transcriptId: "transcript-missing",
        transcript: "x",
        expectedRevision: 1,
      }),
    ).rejects.toThrow(TranscriptNotFoundError);
  });

  test("editTranscript rejects stale revision with conflict", async () => {
    const imported = await importTranscript(noDb, {
      projectId: "proj-1",
      transcript: "original",
      words: [],
      segments: [],
    });
    await expect(
      editTranscript(noDb, {
        transcriptId: imported.transcriptId,
        transcript: "stale edit",
        expectedRevision: 999,
      }),
    ).rejects.toThrow(TranscriptConflictError);
  });

  test("editTranscript requires non-empty transcript", async () => {
    const imported = await importTranscript(noDb, {
      projectId: "proj-1",
      transcript: "original",
      words: [],
      segments: [],
    });
    await expect(
      editTranscript(noDb, {
        transcriptId: imported.transcriptId,
        transcript: "",
        expectedRevision: imported.revision,
      }),
    ).rejects.toThrow(TranscriptValidationError);
  });

  test("transcriptPreview reports word count, segment count and duration", () => {
    const transcript: Transcript = {
      transcriptId: "t-1",
      projectId: "p-1",
      mediaEntryId: null,
      revision: 1,
      transcript: "Hello world again",
      words: [
        { word: "Hello", start: 0, end: 0.5 },
        { word: "world", start: 0.6, end: 1 },
      ],
      segments: [
        { text: "Hello world", start: 0, end: 1 },
        { text: "again", start: 1, end: 2 },
      ],
      status: "completed",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    };

    const preview = transcriptPreview(transcript);
    expect(preview.segmentCount).toBe(2);
    expect(preview.duration).toBe(2);
    expect(preview.wordCount).toBeGreaterThan(0);
  });
});
