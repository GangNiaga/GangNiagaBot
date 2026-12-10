/**
 * Progressive, zero-dependency wrapper for Microsoft Edge / Chromium on-device
 * Built-in Web AI APIs (Translator, Summarizer, Rewriter).
 *
 * Strictly opt-in client UX helpers at RM0: never fails loudly on unsupported
 * browsers and never replaces server governance or persisted state.
 */

export const MAX_EDGE_WEB_AI_INPUT_CHARS = 12_000;

export type WebAiAvailability =
  | "available"
  | "downloadable"
  | "downloading"
  | "unavailable";

export type EdgeWebAiCapabilities = {
  translatorEnMs: WebAiAvailability;
  translatorMsEn: WebAiAvailability;
  summarizer: WebAiAvailability;
  rewriter: WebAiAvailability;
};

export type EdgeWebAiResult =
  | { ok: true; text: string }
  | { ok: false; reason: string };

type TranslatorInstance = {
  translate: (
    text: string,
    options?: { signal?: AbortSignal },
  ) => Promise<string>;
  destroy?: () => void;
};

type TranslatorNamespace = {
  availability?: (options: {
    sourceLanguage: string;
    targetLanguage: string;
  }) => Promise<unknown>;
  create?: (options: {
    sourceLanguage: string;
    targetLanguage: string;
    signal?: AbortSignal;
  }) => Promise<TranslatorInstance>;
};

type SummarizerInstance = {
  summarize: (
    text: string,
    options?: { context?: string; signal?: AbortSignal },
  ) => Promise<string>;
  destroy?: () => void;
};

type SummarizerNamespace = {
  availability?: (options?: {
    type?: string;
    format?: string;
    length?: string;
  }) => Promise<unknown>;
  create?: (options?: {
    type?: string;
    format?: string;
    length?: string;
    signal?: AbortSignal;
  }) => Promise<SummarizerInstance>;
};

type RewriterNamespace = {
  availability?: () => Promise<unknown>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function normalizeAvailability(value: unknown): WebAiAvailability {
  if (
    value === "available" ||
    value === "downloadable" ||
    value === "downloading"
  ) {
    return value;
  }
  return "unavailable";
}

function readGlobalNamespace<T>(name: string): T | null {
  const root = globalThis as Record<string, unknown>;
  const candidate = root[name];
  return isRecord(candidate) ? (candidate as T) : null;
}

export function isUsableWebAiAvailability(status: WebAiAvailability): boolean {
  return status === "available" || status === "downloadable";
}

export async function probeEdgeWebAiCapabilities(): Promise<EdgeWebAiCapabilities> {
  const translator = readGlobalNamespace<TranslatorNamespace>("Translator");
  const summarizer = readGlobalNamespace<SummarizerNamespace>("Summarizer");
  const rewriter = readGlobalNamespace<RewriterNamespace>("Rewriter");

  const safeCheck = async (
    fn: () => Promise<unknown>,
  ): Promise<WebAiAvailability> => {
    try {
      return normalizeAvailability(await fn());
    } catch {
      return "unavailable";
    }
  };

  const [translatorEnMs, translatorMsEn, summarizerState, rewriterState] =
    await Promise.all([
      translator?.availability
        ? safeCheck(
            () =>
              translator.availability?.({
                sourceLanguage: "en",
                targetLanguage: "ms",
              }) ?? Promise.resolve("unavailable"),
          )
        : Promise.resolve<WebAiAvailability>("unavailable"),
      translator?.availability
        ? safeCheck(
            () =>
              translator.availability?.({
                sourceLanguage: "ms",
                targetLanguage: "en",
              }) ?? Promise.resolve("unavailable"),
          )
        : Promise.resolve<WebAiAvailability>("unavailable"),
      summarizer?.availability
        ? safeCheck(
            () =>
              summarizer.availability?.({
                type: "key-points",
                format: "plain-text",
                length: "short",
              }) ?? Promise.resolve("unavailable"),
          )
        : Promise.resolve<WebAiAvailability>("unavailable"),
      rewriter?.availability
        ? safeCheck(
            () => rewriter.availability?.() ?? Promise.resolve("unavailable"),
          )
        : Promise.resolve<WebAiAvailability>("unavailable"),
    ]);

  return {
    translatorEnMs,
    translatorMsEn,
    summarizer: summarizerState,
    rewriter: rewriterState,
  };
}

function validateInput(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > MAX_EDGE_WEB_AI_INPUT_CHARS) return null;
  return trimmed;
}

export async function translateOnDevice(
  text: string,
  opts: {
    sourceLanguage: "en" | "ms";
    targetLanguage: "en" | "ms";
    signal?: AbortSignal;
  },
): Promise<EdgeWebAiResult> {
  if (opts.signal?.aborted) return { ok: false, reason: "aborted" };
  const input = validateInput(text);
  if (!input) return { ok: false, reason: "input_out_of_bounds" };

  const translator = readGlobalNamespace<TranslatorNamespace>("Translator");
  if (!translator?.create) return { ok: false, reason: "unavailable" };

  let instance: TranslatorInstance | undefined;
  try {
    instance = await translator.create({
      sourceLanguage: opts.sourceLanguage,
      targetLanguage: opts.targetLanguage,
      ...(opts.signal ? { signal: opts.signal } : {}),
    });
    if (opts.signal?.aborted) return { ok: false, reason: "aborted" };
    const translated = await instance.translate(
      input,
      opts.signal ? { signal: opts.signal } : undefined,
    );
    return typeof translated === "string" && translated.trim()
      ? { ok: true, text: translated.trim() }
      : { ok: false, reason: "empty_output" };
  } catch (caught) {
    if (opts.signal?.aborted) return { ok: false, reason: "aborted" };
    return {
      ok: false,
      reason: caught instanceof Error ? caught.message : "translate_failed",
    };
  } finally {
    try {
      instance?.destroy?.();
    } catch {
      // Ignore cleanup errors from experimental browser runtimes.
    }
  }
}

export async function summarizeOnDevice(
  text: string,
  opts: { context?: string; signal?: AbortSignal } = {},
): Promise<EdgeWebAiResult> {
  if (opts.signal?.aborted) return { ok: false, reason: "aborted" };
  const input = validateInput(text);
  if (!input) return { ok: false, reason: "input_out_of_bounds" };

  const summarizer = readGlobalNamespace<SummarizerNamespace>("Summarizer");
  if (!summarizer?.create) return { ok: false, reason: "unavailable" };

  let instance: SummarizerInstance | undefined;
  try {
    instance = await summarizer.create({
      type: "key-points",
      format: "plain-text",
      length: "short",
      ...(opts.signal ? { signal: opts.signal } : {}),
    });
    if (opts.signal?.aborted) return { ok: false, reason: "aborted" };
    const summary = await instance.summarize(input, {
      ...(opts.context ? { context: opts.context } : {}),
      ...(opts.signal ? { signal: opts.signal } : {}),
    });
    return typeof summary === "string" && summary.trim()
      ? { ok: true, text: summary.trim() }
      : { ok: false, reason: "empty_output" };
  } catch (caught) {
    if (opts.signal?.aborted) return { ok: false, reason: "aborted" };
    return {
      ok: false,
      reason: caught instanceof Error ? caught.message : "summarize_failed",
    };
  } finally {
    try {
      instance?.destroy?.();
    } catch {
      // Ignore cleanup errors from experimental browser runtimes.
    }
  }
}
