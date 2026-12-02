import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { AppVariables } from "../auth/guards";

export type TtsConfig = { apiKey: string };
const MODEL = "gemini-2.5-flash-preview-tts";
const MAX_AUDIO = 8 * 1024 * 1024;
const MAX_JSON = Math.ceil((MAX_AUDIO * 4) / 3) + 65536;
const MAX_TEXT = 1000;

/** Operator must confirm a dedicated free-tier project, not a general chat key. */
export function ttsConfig(
  env: Record<string, string | undefined>,
): TtsConfig | undefined {
  const apiKey = env.TTS_API_KEY?.trim();
  return env.TTS_PROVIDER === "gemini" &&
    env.TTS_FREE_TIER_CONFIRMED === "true" &&
    apiKey
    ? { apiKey }
    : undefined;
}

function wav(pcm: Buffer): Buffer {
  if (!pcm.length || pcm.length % 2 || pcm.length > MAX_AUDIO)
    throw new Error("Invalid audio");
  const header = Buffer.alloc(44);
  header.write("RIFF");
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(24000, 24);
  header.writeUInt32LE(48000, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}
const resultSchema = z.object({
  candidates: z.array(
    z.object({
      content: z.object({
        parts: z.array(
          z.object({
            inlineData: z
              .object({ mimeType: z.string(), data: z.string().max(MAX_JSON) })
              .optional(),
          }),
        ),
      }),
    }),
  ),
});
type Transport = (url: string, init: RequestInit) => Promise<Response>;
export async function synthesize(
  config: TtsConfig,
  text: string,
  signal: AbortSignal,
  transport: Transport = fetch,
): Promise<Buffer> {
  if (!text.trim() || text.length > MAX_TEXT)
    throw new Error("Invalid speech text");
  const response = await transport(
    "https://generativelanguage.googleapis.com/v1beta/models/" +
      MODEL +
      ":generateContent",
    {
      method: "POST",
      headers: {
        "x-goog-api-key": config.apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text:
                  "Read the following text verbatim in its original language, with natural pronunciation.\n" +
                  text,
              },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } },
          },
        },
      }),
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
    },
  );
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new Error("Speech provider unavailable");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_JSON) {
        await reader.cancel();
        throw new Error("Audio too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const parsed = resultSchema.parse(
    JSON.parse(Buffer.concat(chunks).toString("utf8")),
  );
  const part = parsed.candidates[0]?.content.parts.find(
    (p) => p.inlineData,
  )?.inlineData;
  if (
    !part ||
    !/^audio\/(?:L16|pcm)(?:;\s*codec=pcm)?(?:;\s*rate=24000)?$/i.test(
      part.mimeType,
    ) ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(part.data)
  )
    throw new Error("Unexpected speech format");
  return wav(Buffer.from(part.data, "base64"));
}

export function createTtsRoutes(
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>,
  config: TtsConfig | undefined,
  transport: Transport = fetch,
) {
  const app = new Hono<{ Variables: AppVariables }>();
  const active = new Set<string>();
  const attempts = new Map<string, number>();
  let windowStart = Date.now();
  app.use("*", requireUser);
  app.get("/config", (c) => {
    c.header("Cache-Control", "no-store");
    return c.json({
      available: Boolean(config),
      ...(config ? { model: MODEL, provider: "gemini" } : {}),
    });
  });
  app.post("/speech", bodyLimit({ maxSize: 8192 }), async (c) => {
    if (c.req.header("x-openbot-tts") !== "1")
      return c.json({ error: "Invalid speech request." }, 403);
    if (!config)
      return c.json(
        { error: "Free-tier speech provider is not configured." },
        503,
      );
    const body = z
      .object({ text: z.string().trim().min(1).max(MAX_TEXT) })
      .strict()
      .safeParse(await c.req.json().catch(() => null));
    if (!body.success)
      return c.json(
        { error: "Speech text must contain 1–1000 characters." },
        400,
      );
    const actor = c.var.actor.id;
    if (Date.now() - windowStart >= 60000) {
      attempts.clear();
      windowStart = Date.now();
    }
    if (
      active.has(actor) ||
      active.size >= 2 ||
      (attempts.get(actor) ?? 0) >= 3 ||
      (!attempts.has(actor) && attempts.size >= 128)
    )
      return c.json({ error: "Speech rate limit reached." }, 429);
    attempts.set(actor, (attempts.get(actor) ?? 0) + 1);
    active.add(actor);
    try {
      const audio = await synthesize(
        config,
        body.data.text,
        c.req.raw.signal,
        transport,
      );
      return new Response(new Uint8Array(audio), {
        headers: {
          "content-type": "audio/wav",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        },
      });
    } catch {
      return c.json(
        { error: "Speech generation failed. No paid fallback was attempted." },
        502,
      );
    } finally {
      active.delete(actor);
    }
  });
  return app;
}
