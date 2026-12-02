import { describe, expect, test } from "bun:test";
import type { RemoteControlConfig } from "../src/recorder/remote-control-config";
import {
  createRemoteControlProvider,
  isRemoteControlCapabilities,
  isRemoteControlTarget,
} from "../src/recorder/remote-control-provider";

const config: RemoteControlConfig = {
  provider: "webrtc",
  controlUrl: "wss://control.example.com",
  sharedSecret: "remote-control-secret",
};
const input = {
  capabilities: { pointer: true, keyboard: false, clipboard: false },
  target: "install-abc123",
  signal: new AbortController().signal,
};
const answer = "session-1\nwss://control.example.com/control";

describe("remote-control target and capability validation", () => {
  test("accepts a valid target and rejects invalid ones", () => {
    expect(isRemoteControlTarget("install-abc123")).toBe(true);
    expect(isRemoteControlTarget("install")).toBe(true);
    for (const bad of ["", "   ", "install id", "a".repeat(129)]) {
      expect(isRemoteControlTarget(bad)).toBe(false);
    }
  });
  test("requires at least one opted-in capability", () => {
    expect(
      isRemoteControlCapabilities({
        pointer: true,
        keyboard: false,
        clipboard: false,
      }),
    ).toBe(true);
    expect(
      isRemoteControlCapabilities({
        pointer: false,
        keyboard: true,
        clipboard: false,
      }),
    ).toBe(true);
    expect(
      isRemoteControlCapabilities({
        pointer: false,
        keyboard: false,
        clipboard: true,
      }),
    ).toBe(true);
    expect(
      isRemoteControlCapabilities({
        pointer: false,
        keyboard: false,
        clipboard: false,
      }),
    ).toBe(false);
    expect(isRemoteControlCapabilities(null)).toBe(false);
    expect(isRemoteControlCapabilities({ pointer: true })).toBe(false);
  });
});

test("creates a remote control session with authenticated signaling using only the control key", async () => {
  const provider = createRemoteControlProvider(config, async (url, init) => {
    expect(url).toBe("wss://control.example.com");
    expect(init.method).toBe("POST");
    expect(init.redirect).toBe("error");
    expect(init.signal).toBe(input.signal);
    expect(new Headers(init.headers).get("authorization")).toBe(
      "Bearer remote-control-secret",
    );
    if (!(init.body instanceof FormData)) throw new Error("Expected multipart");
    expect([...init.body.keys()]).toEqual(["capabilities", "target"]);
    expect(init.body.get("capabilities")).toBe(
      JSON.stringify(input.capabilities),
    );
    expect(init.body.get("target")).toBe(input.target);
    return new Response("session-1\nwss://control.example.com/control", {
      headers: { "content-type": "text/plain" },
    });
  });
  expect(await provider.connect(input)).toEqual({
    transport: "webrtc",
    sessionId: "session-1",
    controlUrl: "wss://control.example.com/control",
  });
});

test("provider failures and malformed successes are safe and bounded", async () => {
  const answer = "session-1\nwss://control.example.com/control";
  for (const response of [
    new Response("remote-control-secret", { status: 401 }),
    new Response("remote-control-secret", { status: 429 }),
    new Response('{"secret":"remote-control-secret"}'),
    new Response(`${answer}${"x".repeat(128 * 1024)}`),
  ]) {
    const provider = createRemoteControlProvider(config, async () => response);
    try {
      await provider.connect(input);
      throw new Error("Expected rejection");
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
      expect(String(error)).not.toContain("remote-control-secret");
      expect(String(error)).toContain("control service");
    }
  }
  const provider = createRemoteControlProvider(config, async () => {
    throw new Error("remote-control-secret");
  });
  await expect(provider.connect(input)).rejects.toThrow("control service");
});

test("aborted requests never start an upstream call", async () => {
  const controller = new AbortController();
  controller.abort();
  let calls = 0;
  const provider = createRemoteControlProvider(config, async () => {
    calls++;
    return new Response(answer);
  });
  await expect(
    provider.connect({ ...input, signal: controller.signal }),
  ).rejects.toThrow();
  expect(calls).toBe(0);
});

test("rejects a session with no capability opted in", async () => {
  const provider = createRemoteControlProvider(
    config,
    async () => new Response(answer),
  );
  await expect(
    provider.connect({
      ...input,
      capabilities: { pointer: false, keyboard: false, clipboard: false },
    }),
  ).rejects.toThrow("opt in to pointer, keyboard, or clipboard");
});

test("rejects an invalid target", async () => {
  const provider = createRemoteControlProvider(
    config,
    async () => new Response(answer),
  );
  await expect(
    provider.connect({ ...input, target: "bad id" }),
  ).rejects.toThrow("valid machine identifier");
});
