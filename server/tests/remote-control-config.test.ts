import { describe, expect, test } from "bun:test";
import {
  type RemoteControlConfig,
  remoteControlConfig,
} from "../src/recorder/remote-control-config";

const config: RemoteControlConfig = {
  provider: "webrtc",
  controlUrl: "wss://control.example.com",
  sharedSecret: "remote-control-secret",
};

describe("independent remote-control configuration", () => {
  test("chat, dictation and voice credentials never enable remote control", () => {
    expect(
      remoteControlConfig({
        OPENAI_API_KEY: "chat-secret",
        TRANSCRIPTION_API_KEY: "dictation-secret",
        VOICE_API_KEY: "voice-secret",
      }),
    ).toBeUndefined();
    expect(() =>
      remoteControlConfig({ REMOTE_CONTROL_PROVIDER: "webrtc" }),
    ).toThrow("REMOTE_CONTROL_URL");
    expect(() =>
      remoteControlConfig({
        REMOTE_CONTROL_PROVIDER: "webrtc",
        REMOTE_CONTROL_URL: "wss://control.example.com",
      }),
    ).toThrow("REMOTE_CONTROL_SHARED_SECRET");
  });
  test("requires complete configuration and accepts only webrtc", () => {
    expect(remoteControlConfig({})).toBeUndefined();
    expect(() =>
      remoteControlConfig({ REMOTE_CONTROL_PROVIDER: "other" }),
    ).toThrow("REMOTE_CONTROL_PROVIDER");
    expect(
      remoteControlConfig({
        REMOTE_CONTROL_PROVIDER: "webrtc",
        REMOTE_CONTROL_URL: "wss://control.example.com",
        REMOTE_CONTROL_SHARED_SECRET: "remote-control-secret",
      }),
    ).toEqual(config);
    expect(
      remoteControlConfig({
        REMOTE_CONTROL_PROVIDER: "webrtc",
        REMOTE_CONTROL_URL: "wss://control.example.com/",
        REMOTE_CONTROL_SHARED_SECRET: "secret",
      })?.controlUrl,
    ).toBe("wss://control.example.com");
  });
  test("refuses unencrypted signaling and any address with credentials, query, fragment or path", () => {
    for (const url of [
      "ws://control.example.com",
      "http://control.example.com",
      "wss://user:pass@control.example.com",
      "wss://control.example.com?token=1",
      "wss://control.example.com#frag",
      "wss://control.example.com/control",
    ]) {
      expect(() =>
        remoteControlConfig({
          REMOTE_CONTROL_PROVIDER: "webrtc",
          REMOTE_CONTROL_URL: url,
          REMOTE_CONTROL_SHARED_SECRET: "secret",
        }),
      ).toThrow();
    }
    // Loopback ws is the only exception, and stays local.
    expect(
      remoteControlConfig({
        REMOTE_CONTROL_PROVIDER: "webrtc",
        REMOTE_CONTROL_URL: "ws://127.0.0.1:9001",
        REMOTE_CONTROL_SHARED_SECRET: "secret",
      })?.controlUrl,
    ).toBe("ws://127.0.0.1:9001");
  });
});
