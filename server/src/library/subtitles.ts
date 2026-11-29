import type { TranscriptSegment, TranscriptWord } from "./transcripts";

export type SubtitleFormat = "srt" | "vtt";

export interface SubtitleCue {
  index: number;
  start: number;
  end: number;
  text: string;
}

export interface SubtitleResult {
  format: SubtitleFormat;
  content: string;
  cues: SubtitleCue[];
}

function formatSrtTimestamp(seconds: number): string {
  const totalMs = Math.round(seconds * 1000);
  const hours = Math.floor(totalMs / 3600000);
  const minutes = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;
  return (
    String(hours).padStart(2, "0") +
    ":" +
    String(minutes).padStart(2, "0") +
    ":" +
    String(secs).padStart(2, "0") +
    "," +
    String(millis).padStart(3, "0")
  );
}

function formatVttTimestamp(seconds: number): string {
  const totalMs = Math.round(seconds * 1000);
  const hours = Math.floor(totalMs / 3600000);
  const minutes = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;
  return (
    String(hours).padStart(2, "0") +
    ":" +
    String(minutes).padStart(2, "0") +
    ":" +
    String(secs).padStart(2, "0") +
    "." +
    String(millis).padStart(3, "0")
  );
}

/**
 * Build subtitle cues from segments, sorted by start time and filtered
 * to keep only cues with positive duration (end > start).
 */
function buildCues(segments: TranscriptSegment[]): SubtitleCue[] {
  const rawCues = segments
    .filter((s) => s.text && s.text.trim())
    .map((segment, index) => {
      const start = Math.max(0, segment.start);
      const end = segment.end > start ? segment.end : start + 1;
      return {
        index: index + 1,
        start,
        end,
        text: segment.text.trim(),
      };
    });

  // Sort by start time, then filter out non-positive-duration cues
  const sorted = rawCues.sort((a, b) => a.start - b.start);
  return sorted.filter((cue) => cue.end > cue.start);
}

export function generateSubtitles(
  segments: TranscriptSegment[],
  format: SubtitleFormat = "srt",
): SubtitleResult {
  if (!Array.isArray(segments) || segments.length === 0) {
    throw new Error("Subtitle generation requires at least one segment.");
  }

  const cues = buildCues(segments);

  if (cues.length === 0) {
    throw new Error(
      "Subtitle generation requires at least one segment with text and positive duration.",
    );
  }

  const lines: string[] = [];
  if (format === "vtt") {
    lines.push("WEBVTT");
    lines.push("");
  }

  for (const cue of cues) {
    if (format === "srt") {
      lines.push(String(cue.index));
    }
    const start =
      format === "srt"
        ? formatSrtTimestamp(cue.start)
        : formatVttTimestamp(cue.start);
    const end =
      format === "srt"
        ? formatSrtTimestamp(cue.end)
        : formatVttTimestamp(cue.end);
    lines.push(`${start} --> ${end}`);
    lines.push(cue.text);
    lines.push("");
  }

  return {
    format,
    content: lines.join("\n").trimEnd() + "\n",
    cues,
  };
}

export function generateSubtitlesFromTranscript(
  transcript: { segments: TranscriptSegment[]; transcript: string },
  format: SubtitleFormat = "srt",
): SubtitleResult {
  return generateSubtitles(transcript.segments, format);
}
