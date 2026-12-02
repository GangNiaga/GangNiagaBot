import { expect, test } from "bun:test";
import { TurnVoice } from "@/lib/voice/turn-based";

function fixture() {
  const calls: string[] = [];
  let cancelled = 0;
  const voice = new TurnVoice({
    record: async () => ({
      finish: async () => new Blob(["fixture"], { type: "audio/webm" }),
      cancel: () => {
        cancelled++;
      },
    }),
    transcribe: async () => "Apa khabar?",
    ask: async (text) => {
      calls.push(text);
      return "Baik.";
    },
    speak: async (text) => {
      calls.push(`TTS:${text}`);
    },
  });
  return { voice, calls, cancelled: () => cancelled };
}
test("recording uses existing STT and only sends a confirmed transcript to the Bot", async () => {
  const { voice, calls } = fixture();
  await voice.start();
  expect(voice.getSnapshot().phase).toBe("recording");
  await voice.finish();
  expect(voice.getSnapshot().phase).toBe("review");
  expect(voice.getSnapshot().transcript).toBe("Apa khabar?");
  expect(calls).toEqual([]);
  voice.edit("Apa khabar hari ini?");
  await voice.send();
  expect(calls).toEqual(["Apa khabar hari ini?", "TTS:Baik."]);
  expect(voice.getSnapshot().phase).toBe("idle");
  voice.cancel();
});
test("cancellation during recording prevents dispatch", async () => {
  const { voice, calls, cancelled } = fixture();
  await voice.start();
  voice.cancel();
  await voice.finish();
  await voice.send();
  expect(cancelled()).toBe(1);
  expect(calls).toEqual([]);
  expect(voice.getSnapshot().phase).toBe("idle");
});
test("TTS failure preserves the agent reply without replaying the request", async () => {
  let calls = 0;
  const voice = new TurnVoice({
    record: async () => ({
      finish: async () => new Blob(["audio"]),
      cancel: () => {},
    }),
    transcribe: async () => "hello",
    ask: async () => {
      calls++;
      return "real reply";
    },
    speak: async () => {
      throw new Error("missing local voice");
    },
  });
  await voice.start();
  await voice.finish();
  await voice.send();
  await voice.send();
  expect(calls).toBe(1);
  expect(voice.getSnapshot().reply).toBe("real reply");
  expect(voice.getSnapshot().error).toContain("Speech playback unavailable");
  voice.cancel();
});
