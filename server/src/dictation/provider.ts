import type { TranscriptionConfig } from "./config";

export type TranscriptionOptions = {
  language?: string;
  prompt?: string;
  responseFormat?: "json" | "verbose_json";
};

export type TranscriptionMetadataResult = {
  text: string;
  language?: string;
  durationSeconds?: number;
  provider: TranscriptionConfig["provider"];
  model: string;
};

export interface TranscriptionProvider {
  transcribe(
    file: File,
    signal: AbortSignal,
    options?: TranscriptionOptions,
  ): Promise<string>;
  transcribeDetailed?(
    file: File,
    signal: AbortSignal,
    options?: TranscriptionOptions,
  ): Promise<TranscriptionMetadataResult>;
}

/** A safe, actionable message; upstream response bodies can contain deployment secrets. */
export class TranscriptionError extends Error {}

type Transport = (url: string, init: RequestInit) => Promise<Response>;

const FAILOVER_STATUSES = new Set([429, 502, 503, 504]);

function resolvedApiKeys(config: TranscriptionConfig): (string | undefined)[] {
  const pool =
    config.apiKeys && config.apiKeys.length > 0
      ? config.apiKeys
      : config.apiKey
        ? [config.apiKey]
        : [];
  const unique = [...new Set(pool.map((k) => k.trim()).filter(Boolean))];
  return unique.length > 0 ? unique : [undefined];
}

function buildTranscriptionFormData(
  file: File,
  config: TranscriptionConfig,
  options?: TranscriptionOptions,
): FormData {
  const body = new FormData();
  body.set("file", file);
  body.set("model", config.model);
  const language = options?.language?.trim() || config.language?.trim();
  const prompt = options?.prompt?.trim();
  const responseFormat = options?.responseFormat ?? config.responseFormat;
  if (language) body.set("language", language);
  if (prompt) body.set("prompt", prompt);
  if (responseFormat) body.set("response_format", responseFormat);
  return body;
}

export function createTranscriptionProvider(
  config: TranscriptionConfig,
  transport: Transport = fetch,
): TranscriptionProvider {
  switch (config.provider) {
    case "openai-compatible":
    case "groq": {
      const keys = resolvedApiKeys(config);
      let cursor = 0;

      const transcribeDetailed = async (
        file: File,
        signal: AbortSignal,
        options?: TranscriptionOptions,
      ): Promise<TranscriptionMetadataResult> => {
        signal.throwIfAborted();
        const endpoint = `${config.baseUrl}/audio/transcriptions`;
        const startOffset = cursor;
        let lastStatus: number | undefined;

        for (let attempt = 0; attempt < keys.length; attempt += 1) {
          const idx = (startOffset + attempt) % keys.length;
          const key = keys[idx];
          const body = buildTranscriptionFormData(file, config, options);
          const response = await transport(endpoint, {
            method: "POST",
            headers: key ? { authorization: `Bearer ${key}` } : {},
            body,
            signal,
            // A redirect must never send a recording to an unconfigured destination.
            redirect: "error",
          });

          if (!response.ok) {
            lastStatus = response.status;
            await response.body?.cancel();
            if (
              FAILOVER_STATUSES.has(response.status) &&
              attempt + 1 < keys.length
            ) {
              cursor = (idx + 1) % keys.length;
              continue;
            }
            throw new TranscriptionError(
              response.status === 429
                ? "The transcription service is busy. Please retry shortly."
                : "Couldn't process this recording. Try again, or ask an admin if it keeps happening.",
            );
          }

          cursor = idx;
          const result: unknown = await response.json().catch(() => null);
          if (
            !result ||
            typeof result !== "object" ||
            !("text" in result) ||
            typeof result.text !== "string"
          ) {
            throw new TranscriptionError(
              "The transcription service returned an invalid response. Please retry.",
            );
          }
          const detectedLanguage =
            "language" in result && typeof result.language === "string"
              ? result.language.trim() || undefined
              : undefined;
          const durationSeconds =
            "duration" in result &&
            typeof result.duration === "number" &&
            Number.isFinite(result.duration)
              ? result.duration
              : undefined;
          return {
            text: result.text.trim(),
            ...(detectedLanguage ? { language: detectedLanguage } : {}),
            ...(durationSeconds !== undefined ? { durationSeconds } : {}),
            provider: config.provider,
            model: config.model,
          };
        }

        throw new TranscriptionError(
          lastStatus === 429
            ? "The transcription service is busy. Please retry shortly."
            : "Couldn't process this recording. Try again, or ask an admin if it keeps happening.",
        );
      };

      return {
        async transcribe(file, signal, options) {
          const detailed = await transcribeDetailed(file, signal, options);
          return detailed.text;
        },
        transcribeDetailed,
      };
    }
  }
}
