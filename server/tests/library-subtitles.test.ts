import { describe, expect, test } from "bun:test";
import { generateSubtitles } from "../src/library/subtitles";
import type { TranscriptSegment } from "../src/library/transcripts";

const segments: TranscriptSegment[] = [
  { text: "Hello world", start: 0, end: 1.5 },
  { text: "This is a test", start: 1.5, end: 4.0 },
];

describe("library subtitles core", () => {
  test("generates SRT subtitles with cues and timestamps", () => {
    const result = generateSubtitles(segments, "srt");
    expect(result.format).toBe("srt");
    expect(result.cues).toHaveLength(2);
    expect(result.cues[0].index).toBe(1);
    expect(result.cues[0].start).toBe(0);
    expect(result.cues[0].end).toBe(1.5);
    expect(result.cues[0].text).toBe("Hello world");
    expect(result.cues[1].index).toBe(2);
    expect(result.cues[1].start).toBe(1.5);
    expect(result.cues[1].end).toBe(4.0);
    expect(result.cues[1].text).toBe("This is a test");
    expect(result.content).toContain("00:00:00,000 --> 00:00:01,500");
    expect(result.content).toContain("Hello world");
    expect(result.content).toContain("This is a test");
  });

  test("generates VTT subtitles with WEBVTT header", () => {
    const result = generateSubtitles(segments, "vtt");
    expect(result.format).toBe("vtt");
    expect(result.content.startsWith("WEBVTT")).toBe(true);
    expect(result.content).toContain("00:00:00.000 --> 00:00:01.500");
    expect(result.content).toContain("Hello world");
  });

  test("default format is SRT", () => {
    const result = generateSubtitles(segments);
    expect(result.format).toBe("srt");
  });

  test("rejects empty segments", () => {
    expect(() => generateSubtitles([], "srt")).toThrow();
    expect(() =>
      generateSubtitles([{ text: "", start: 0, end: 1 }], "srt"),
    ).toThrow();
  });

  test("clips negative start times and infers missing ends", () => {
    const result = generateSubtitles(
      [{ text: "clip", start: -1, end: -1 }],
      "srt",
    );
    expect(result.cues[0].start).toBeGreaterThanOrEqual(0);
    expect(result.cues[0].end).toBeGreaterThan(result.cues[0].start);
  });
});
