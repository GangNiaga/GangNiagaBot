import { describe, expect, test } from "bun:test";
import {
  type ScreenStreamConfig,
  screenStreamConfig,
} from "../src/recorder/screen-stream-config";
import { createScreenStreamProvider } from "../src/recorder/screen-stream-provider";

const config: ScreenStreamConfig = {
  provider: "webrtc",
  signalingUrl: "wss://stream.example.com",
  sharedSecret: "screen-stream-secret",
};
const offer = "v=0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\n";
const input = {
  sdp: offer,
  signal: new AbortController().signal,
};

describe("independent screen-stream configuration", () => {
  test("chat, dictation and voice credentials never enable screen streaming", () => {
    expect(
      screenStreamConfig({
        OPENAI_API_KEY: "chat-secret",
        TRANSCRIPTION_API_KEY: "dictation-secret",
        VOICE_API_KEY: "voice-secret",
      }),
    ).toBeUndefined();
    expect(() =>
      screenStreamConfig({ SCREEN_STREAM_PROVIDER: "webrtc" }),
    ).toThrow("SCREEN_STREAM_SIGNALING_URL");
    expect(() =>
      screenStreamConfig({
        SCREEN_STREAM_PROVIDER: "webrtc",
        SCREEN_STREAM_SIGNALING_URL: "wss://stream.example.com",
      }),
    ).toThrow("SCREEN_STREAM_SHARED_SECRET");
  });
  test("requires complete configuration and accepts only webrtc", () => {
    expect(screenStreamConfig({})).toBeUndefined();
    expect(() =>
      screenStreamConfig({ SCREEN_STREAM_PROVIDER: "other" }),
    ).toThrow("SCREEN_STREAM_PROVIDER");
    expect(
      screenStreamConfig({
        SCREEN_STREAM_PROVIDER: "webrtc",
        SCREEN_STREAM_SIGNALING_URL: "wss://stream.example.com",
        SCREEN_STREAM_SHARED_SECRET: "screen-stream-secret",
      }),
    ).toEqual(config);
    expect(
      screenStreamConfig({
        SCREEN_STREAM_PROVIDER: "webrtc",
        SCREEN_STREAM_SIGNALING_URL: "wss://stream.example.com/",
        SCREEN_STREAM_SHARED_SECRET: "secret",
      })?.signalingUrl,
    ).toBe("wss://stream.example.com");
  });
  test("refuses unencrypted signaling and any address with credentials, query, fragment or path", () => {
    for (const url of [
      "ws://stream.example.com",
      "http://stream.example.com",
      "wss://user:pass@stream.example.com",
      "wss://stream.example.com?token=1",
      "wss://stream.example.com#frag",
      "wss://stream.example.com/screen",
    ]) {
      expect(() =>
        screenStreamConfig({
          SCREEN_STREAM_PROVIDER: "webrtc",
          SCREEN_STREAM_SIGNALING_URL: url,
          SCREEN_STREAM_SHARED_SECRET: "secret",
        }),
      ).toThrow();
    }
    // Loopback ws is the only exception, and stays local.
    expect(
      screenStreamConfig({
        SCREEN_STREAM_PROVIDER: "webrtc",
        SCREEN_STREAM_SIGNALING_URL: "ws://127.0.0.1:9001",
        SCREEN_STREAM_SHARED_SECRET: "secret",
      })?.signalingUrl,
    ).toBe("ws://127.0.0.1:9001");
  });
});

test("creates a screen session with authenticated signaling using only the screen key", async () => {
  const provider = createScreenStreamProvider(config, async (url, init) => {
    expect(url).toBe("wss://stream.example.com");
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("error");
    expect(init.signal).toBe(input.signal);
    expect(new Headers(init.headers).get("authorization")).toBe(
      "Bearer screen-stream-secret",
    );
    if (!(init.body instanceof FormData)) throw new Error("Expected multipart");
    expect([...init.body.keys()]).toEqual(["sdp"]);
    expect(init.body.get("sdp")).toBe(offer);
    return new Response(offer, {
      headers: { "content-type": "application/sdp" },
    });
  });
  expect(await provider.connect(input)).toEqual({
    transport: "webrtc",
    sdp: offer,
  });
});

test("provider failures and malformed successes are safe and bounded", async () => {
  for (const response of [
    new Response("screen-stream-secret", { status: 401 }),
    new Response("screen-stream-secret", { status: 429 }),
    new Response('{"secret":"screen-stream-secret"}'),
    new Response(`${offer}${"x".repeat(128 * 1024)}`),
  ]) {
    const provider = createScreenStreamProvider(config, async () => response);
    try {
      await provider.connect(input);
      throw new Error("Expected rejection");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect(String(error)).not.toContain("screen-stream-secret");
      expect(String(error)).toContain("screen service");
    }
  }
  const provider = createScreenStreamProvider(config, async () => {
    throw new Error("screen-stream-secret");
  });
  await expect(provider.connect(input)).rejects.toThrow("screen service");
});

test("aborted requests never start an upstream call", async () => {
  const controller = new AbortController();
  controller.abort();
  let calls = 0;
  const provider = createScreenStreamProvider(config, async () => {
    calls++;
    return new Response(offer);
  });
  await expect(
    provider.connect({ ...input, signal: controller.signal }),
  ).rejects.toThrow();
  expect(calls).toBe(0);
});

test("rejects an audio SDP offer: screen streaming carries video, not voice", async () => {
  const provider = createScreenStreamProvider(
    config,
    async () => new Response(offer),
  );
  await expect(
    provider.connect({
      ...input,
      sdp: "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n",
    }),
  ).rejects.toThrow("video SDP offer");
});
