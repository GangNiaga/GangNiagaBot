import { expect, test } from "bun:test";
import { Hono } from "hono";
import type { AppVariables } from "../src/auth/guards";
import { createTtsRoutes, synthesize, ttsConfig } from "../src/voice/tts";
test("only dedicated explicit free-tier opt-in enables TTS", () => {
  expect(ttsConfig({ GEMINI_API_KEY: "secret" })).toBeUndefined();
  expect(
    ttsConfig({ TTS_PROVIDER: "gemini", TTS_API_KEY: "fixture" }),
  ).toBeUndefined();
  expect(
    ttsConfig({
      TTS_PROVIDER: "gemini",
      TTS_API_KEY: "fixture",
      TTS_FREE_TIER_CONFIRMED: "true",
    }),
  ).toEqual({ apiKey: "fixture" });
});
test("Gemini speech returns a real PCM WAV container without exposing key", async () => {
  const pcm = Buffer.from([0, 1, 2, 3]);
  const out = await synthesize(
    { apiKey: "fixture" },
    "Selamat pagi",
    new AbortController().signal,
    async (url, init) => {
      expect(url).toContain("gemini-2.5-flash-preview-tts:generateContent");
      expect(new Headers(init.headers).get("x-goog-api-key")).toBe("fixture");
      expect(
        JSON.parse(String(init.body)).generationConfig.responseModalities,
      ).toEqual(["AUDIO"]);
      return Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: "audio/L16;codec=pcm;rate=24000",
                    data: pcm.toString("base64"),
                  },
                },
              ],
            },
          },
        ],
      });
    },
  );
  expect(out.subarray(0, 4).toString()).toBe("RIFF");
  expect(out.readUInt32LE(24)).toBe(24000);
  expect(out.subarray(44)).toEqual(pcm);
});
test("speech route authenticates, requires CSRF header, bounds input and never retries a quota failure", async () => {
  const app = new Hono<{ Variables: AppVariables }>();
  let calls = 0;
  app.route(
    "/tts",
    createTtsRoutes(
      async (c, next) => {
        if (c.req.header("x-test-user") !== "owner")
          return c.json({ error: "auth" }, 401);
        c.set("actor", {
          id: "owner",
          email: "owner@example.test",
          role: "user",
        });
        await next();
      },
      { apiKey: "fixture" },
      async () => {
        calls++;
        return new Response("SECRET", { status: 429 });
      },
    ),
  );
  const send = (text: string, headers: Record<string, string> = {}) =>
    app.request("/tts/speech", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ text }),
    });
  expect((await send("hi")).status).toBe(401);
  expect((await send("hi", { "x-test-user": "owner" })).status).toBe(403);
  expect(
    (
      await send("x".repeat(1001), {
        "x-test-user": "owner",
        "x-openbot-tts": "1",
      })
    ).status,
  ).toBe(400);
  const failed = await send("hi", {
    "x-test-user": "owner",
    "x-openbot-tts": "1",
  });
  expect(failed.status).toBe(502);
  expect(await failed.text()).not.toContain("SECRET");
  expect(calls).toBe(1);
});
