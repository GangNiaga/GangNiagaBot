import { afterEach, expect, test } from "bun:test";
import {
  MAX_EDGE_WEB_AI_INPUT_CHARS,
  probeEdgeWebAiCapabilities,
  summarizeOnDevice,
  translateOnDevice,
} from "@/lib/web-ai/edge-web-ai";

type GlobalWebAiSlots = typeof globalThis & {
  Translator?: unknown;
  LanguageDetector?: unknown;
  Summarizer?: unknown;
  Rewriter?: unknown;
};

const g = globalThis as GlobalWebAiSlots;

afterEach(() => {
  delete g.Translator;
  delete g.LanguageDetector;
  delete g.Summarizer;
  delete g.Rewriter;
});

test("probeEdgeWebAiCapabilities returns unavailable everywhere when browser APIs are absent", async () => {
  const caps = await probeEdgeWebAiCapabilities();
  expect(caps).toEqual({
    translatorEnMs: "unavailable",
    translatorMsEn: "unavailable",
    summarizer: "unavailable",
    rewriter: "unavailable",
  });
});

test("translateOnDevice runs fake Translator, returns translated text, and always destroys instance", async () => {
  let destroyed = 0;
  g.Translator = {
    async availability(opts: {
      sourceLanguage: string;
      targetLanguage: string;
    }) {
      return opts.sourceLanguage === "ms" && opts.targetLanguage === "en"
        ? "available"
        : "downloadable";
    },
    async create(opts: { sourceLanguage: string; targetLanguage: string }) {
      expect(opts.sourceLanguage).toBe("ms");
      expect(opts.targetLanguage).toBe("en");
      return {
        async translate(text: string) {
          return `[EN] ${text}`;
        },
        destroy() {
          destroyed += 1;
        },
      };
    },
  };

  const caps = await probeEdgeWebAiCapabilities();
  expect(caps.translatorMsEn).toBe("available");
  expect(caps.translatorEnMs).toBe("downloadable");

  const result = await translateOnDevice("Laporan jualan mingguan", {
    sourceLanguage: "ms",
    targetLanguage: "en",
  });
  expect(result).toEqual({ ok: true, text: "[EN] Laporan jualan mingguan" });
  expect(destroyed).toBe(1);
});

test("summarizeOnDevice returns clean failure on abort/error and still destroys instance", async () => {
  let destroyed = 0;
  g.Summarizer = {
    async availability() {
      return "available";
    },
    async create() {
      return {
        async summarize() {
          throw new Error("synthetic model error");
        },
        destroy() {
          destroyed += 1;
        },
      };
    },
  };

  const failed = await summarizeOnDevice("Cadangan bajet RM0 untuk jualan.");
  expect(failed.ok).toBe(false);
  expect(destroyed).toBe(1);

  const ac = new AbortController();
  ac.abort();
  const aborted = await summarizeOnDevice("Cadangan bajet RM0.", {
    signal: ac.signal,
  });
  expect(aborted).toEqual({ ok: false, reason: "aborted" });
});

test("on-device helpers reject empty or oversized inputs cleanly without touching browser APIs", async () => {
  expect(
    await translateOnDevice("   ", {
      sourceLanguage: "ms",
      targetLanguage: "en",
    }),
  ).toEqual({ ok: false, reason: "input_out_of_bounds" });

  expect(
    await summarizeOnDevice("a".repeat(MAX_EDGE_WEB_AI_INPUT_CHARS + 1)),
  ).toEqual({ ok: false, reason: "input_out_of_bounds" });
});
