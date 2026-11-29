import { expect, test } from "bun:test";
import { TuningBridge, type TuningTweak } from "../src/computer/tuning";

const TWEAKS: readonly TuningTweak[] = [
  {
    id: "game_speed",
    name: "Game speed",
    description: "How fast the game runs.",
    kind: "number",
    min: 0.5,
    max: 3,
    step: 0.5,
    defaultValue: 1,
  },
  {
    id: "fullscreen",
    name: "Fullscreen",
    description: "Whether the preview fills the screen.",
    kind: "boolean",
    defaultValue: false,
  },
  {
    id: "difficulty",
    name: "Difficulty",
    description: "Easy, normal or hard.",
    kind: "string",
    options: ["easy", "normal", "hard"],
    defaultValue: "normal",
  },
];

function freshBridge() {
  const bridge = new TuningBridge();
  bridge.registerTweaks("bot-1", TWEAKS);
  return bridge;
}

test("issues a single-use nonce", () => {
  const bridge = freshBridge();
  const first = bridge.issueNonce();
  const second = bridge.issueNonce();
  expect(typeof first).toBe("string");
  expect(first.length).toBeGreaterThan(0);
  expect(first).not.toBe(second);
});

test("connect accepts a fresh nonce, session and origin", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  const result = bridge.connect(
    "bot-1",
    "session-1",
    "https://preview.example.com",
    nonce,
  );
  expect(result).toEqual({ ok: true, sessionId: "session-1" });
});

test("connect rejects a reused nonce", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  expect(
    bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce),
  ).toEqual({
    ok: true,
    sessionId: "session-1",
  });
  const again = bridge.connect(
    "bot-1",
    "session-2",
    "https://preview.example.com",
    nonce,
  );
  expect(again).toEqual({
    error: "The nonce is unknown or has already been used.",
  });
});

test("connect rejects an unknown nonce", () => {
  const bridge = freshBridge();
  const result = bridge.connect(
    "bot-1",
    "session-1",
    "https://preview.example.com",
    "not-a-nonce",
  );
  expect(result).toEqual({
    error: "The nonce is unknown or has already been used.",
  });
});

test("connect rejects an invalid origin", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  for (const origin of [
    undefined,
    "",
    "ftp://preview.example.com",
    "not a url",
  ]) {
    const result = bridge.connect("bot-1", "session-1", origin, nonce);
    expect(result).toEqual({
      error: "A valid http or https origin is required.",
    });
  }
});

test("connect rejects a missing session id", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  for (const sessionId of [undefined, "", "   "]) {
    const result = bridge.connect(
      "bot-1",
      sessionId,
      "https://preview.example.com",
      nonce,
    );
    expect(result).toEqual({ error: "A session id is required." });
  }
});

test("connect rejects a session already open", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce);
  const nonce2 = bridge.issueNonce();
  const result = bridge.connect(
    "bot-1",
    "session-1",
    "https://preview.example.com",
    nonce2,
  );
  expect(result).toEqual({ error: "That session is already open." });
});

test("describe before connect is refused", () => {
  const bridge = freshBridge();
  expect(bridge.describe("session-1")).toEqual({ error: "No such session." });
  expect(bridge.describe(undefined)).toEqual({
    error: "A session id is required.",
  });
  expect(bridge.describe("")).toEqual({ error: "A session id is required." });
});

test("describe lists registered tweaks after connect", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce);
  const result = bridge.describe("session-1");
  if ("error" in result) throw new Error(result.error);
  expect(result.tweaks).toEqual(TWEAKS);
});

test("read returns empty values before any apply", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce);
  const result = bridge.read("session-1");
  if ("error" in result) throw new Error(result.error);
  expect(result.tweaks).toEqual({});
});

test("apply stores a valid number tweak", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce);
  const result = bridge.apply("session-1", "game_speed", 2);
  if ("error" in result) throw new Error(result.error);
  expect(result.capture.tweakId).toBe("game_speed");
  expect(result.capture.value).toBe(2);
  expect(result.capture.diagnostics).toEqual([]);
  const read = bridge.read("session-1");
  if ("error" in read) throw new Error(read.error);
  expect(read.tweaks.game_speed).toBe(2);
});

test("apply stores a valid boolean tweak", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce);
  const result = bridge.apply("session-1", "fullscreen", true);
  if ("error" in result) throw new Error(result.error);
  expect(result.capture.value).toBe(true);
  const read = bridge.read("session-1");
  if ("error" in read) throw new Error(read.error);
  expect(read.tweaks.fullscreen).toBe(true);
});

test("apply stores a valid string option tweak", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce);
  const result = bridge.apply("session-1", "difficulty", "hard");
  if ("error" in result) throw new Error(result.error);
  expect(result.capture.value).toBe("hard");
});

test("apply rejects an unknown tweak id", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce);
  const result = bridge.apply("session-1", "nonexistent", 1);
  expect(result).toEqual({ error: "No such tweak for this game." });
});

test("apply rejects a value out of range", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce);
  const result = bridge.apply("session-1", "game_speed", 10);
  expect(result).toEqual({ error: "The value is not valid for Game speed." });
});

test("apply rejects a wrongly typed value", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce);
  const result = bridge.apply("session-1", "fullscreen", "yes");
  expect(result).toEqual({ error: "The value is not valid for Fullscreen." });
});

test("apply rejects a missing tweak id", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce);
  for (const tweakId of [undefined, "", "   "]) {
    const result = bridge.apply("session-1", tweakId, 1);
    expect(result).toEqual({ error: "A tweak id is required." });
  }
});

test("apply refuses an unknown or disconnected session", () => {
  const bridge = freshBridge();
  expect(bridge.apply("ghost", "game_speed", 1)).toEqual({
    error: "No such session.",
  });
  expect(bridge.apply("", "game_speed", 1)).toEqual({
    error: "A session id is required.",
  });

  const nonce = bridge.issueNonce();
  bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce);
  bridge.disconnect("session-1");
  expect(bridge.apply("session-1", "game_speed", 1)).toEqual({
    error: "That session is disconnected.",
  });
  expect(bridge.describe("session-1")).toEqual({
    error: "That session is disconnected.",
  });
  expect(bridge.read("session-1")).toEqual({
    error: "That session is disconnected.",
  });
});

test("disconnect closes a session and captures list remains readable", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce);
  bridge.apply("session-1", "game_speed", 2);
  expect(bridge.disconnect("session-1")).toEqual({ ok: true });
  expect(bridge.disconnect("session-1")).toEqual({
    error: "That session is disconnected.",
  });
  expect(
    bridge.connect(
      "bot-1",
      "session-1",
      "https://preview.example.com",
      bridge.issueNonce(),
    ),
  ).toEqual({
    error: "That session is already open.",
  });
});

test("captures records every applied tweak with diagnostics", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce);
  bridge.apply("session-1", "game_speed", 2, {
    "main.ts": "const x: any = 1;\n",
  });
  bridge.apply("session-1", "fullscreen", true);
  const result = bridge.captures("session-1");
  if ("error" in result) throw new Error(result.error);
  expect(result.captures).toHaveLength(2);
  expect(result.captures[0].tweakId).toBe("game_speed");
  expect(result.captures[0].diagnostics.length).toBeGreaterThan(0);
  expect(result.captures[0].diagnostics[0].source).toBe("typescript");
  expect(result.captures[1].tweakId).toBe("fullscreen");
  expect(result.captures[1].diagnostics).toEqual([]);
});

test("disconnect before captures returns an empty list", () => {
  const bridge = freshBridge();
  const nonce = bridge.issueNonce();
  bridge.connect("bot-1", "session-1", "https://preview.example.com", nonce);
  bridge.disconnect("session-1");
  const result = bridge.captures("session-1");
  expect(result).toEqual({ error: "That session is disconnected." });
});
