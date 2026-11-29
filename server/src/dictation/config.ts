export const GROQ_WHISPER_BASE_URL = "https://api.groq.com/openai/v1";
export const GROQ_WHISPER_DEFAULT_MODEL = "whisper-large-v3-turbo";

export type TranscriptionProviderKind = "openai-compatible" | "groq";

export type TranscriptionConfig = {
  provider: TranscriptionProviderKind;
  baseUrl: string;
  model: string;
  apiKey?: string;
  apiKeys?: readonly string[];
  language?: string;
  responseFormat?: "json" | "verbose_json";
};

function parseApiKeyPool(
  singleKey: string | undefined,
  pooledKeys: string | undefined,
): string[] {
  const seen = new Set<string>();
  const add = (raw: string | undefined) => {
    const trimmed = raw?.trim();
    if (trimmed && !seen.has(trimmed)) seen.add(trimmed);
  };
  add(singleKey);
  if (pooledKeys) {
    for (const part of pooledKeys.split(/[,\n\r;]+/)) add(part);
  }
  return [...seen];
}

function validateTranscriptionBaseUrl(rawUrl: string): string {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("TRANSCRIPTION_BASE_URL must be an HTTP(S) URL.");
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "TRANSCRIPTION_BASE_URL must be HTTP(S), without credentials, query, or fragment.",
    );
  }
  return url.href.replace(/\/+$/, "");
}

export function transcriptionConfig(
  environment: Record<string, string | undefined>,
): TranscriptionConfig | undefined {
  const rawProvider = environment.TRANSCRIPTION_PROVIDER?.trim();
  const baseUrl = environment.TRANSCRIPTION_BASE_URL?.trim();
  const model = environment.TRANSCRIPTION_MODEL?.trim();
  const apiKey = environment.TRANSCRIPTION_API_KEY?.trim();
  const language = environment.TRANSCRIPTION_LANGUAGE?.trim();
  const responseFormatRaw = environment.TRANSCRIPTION_RESPONSE_FORMAT?.trim();

  if (!rawProvider && !baseUrl && !model && !apiKey) return undefined;

  const provider = rawProvider === "groq-whisper" ? "groq" : rawProvider;

  if (provider !== "openai-compatible" && provider !== "groq") {
    throw new Error(
      "TRANSCRIPTION_PROVIDER must be openai-compatible or groq.",
    );
  }

  let responseFormat: "json" | "verbose_json" | undefined;
  if (responseFormatRaw) {
    if (responseFormatRaw !== "json" && responseFormatRaw !== "verbose_json") {
      throw new Error(
        "TRANSCRIPTION_RESPONSE_FORMAT must be json or verbose_json.",
      );
    }
    responseFormat = responseFormatRaw;
  }

  if (provider === "groq") {
    const keys = parseApiKeyPool(
      apiKey || environment.GROQ_API_KEY,
      environment.GROQ_API_KEYS,
    );
    if (keys.length === 0) {
      throw new Error(
        "TRANSCRIPTION_API_KEY or GROQ_API_KEY is required when TRANSCRIPTION_PROVIDER is groq.",
      );
    }
    const resolvedBaseUrl = validateTranscriptionBaseUrl(
      baseUrl || GROQ_WHISPER_BASE_URL,
    );
    return {
      provider: "groq",
      baseUrl: resolvedBaseUrl,
      model: model || GROQ_WHISPER_DEFAULT_MODEL,
      apiKey: keys[0],
      apiKeys: keys,
      ...(language ? { language } : {}),
      ...(responseFormat ? { responseFormat } : {}),
    };
  }

  if (!baseUrl || !model) {
    throw new Error(
      "TRANSCRIPTION_BASE_URL and TRANSCRIPTION_MODEL are required.",
    );
  }
  return {
    provider: "openai-compatible",
    baseUrl: validateTranscriptionBaseUrl(baseUrl),
    model,
    ...(apiKey ? { apiKey } : {}),
    ...(language ? { language } : {}),
    ...(responseFormat ? { responseFormat } : {}),
  };
}
