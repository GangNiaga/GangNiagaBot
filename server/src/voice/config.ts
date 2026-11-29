import {
  GROQ_WHISPER_BASE_URL,
  GROQ_WHISPER_DEFAULT_MODEL,
} from "../dictation/config";

export type VoiceTranscriptionAccelerator = {
  provider: "groq";
  baseUrl: string;
  model: string;
  apiKey: string;
  language?: string;
};

export type VoiceConfig = {
  provider: "openai-realtime" | "xai-realtime";
  model: string;
  apiKey: string;
  voice: string;
  transcription?: VoiceTranscriptionAccelerator;
};

/** Live voice is separately opted in; chat and dictation credentials never enable it. */
export function voiceConfig(
  environment: Record<string, string | undefined>,
): VoiceConfig | undefined {
  const provider = environment.VOICE_PROVIDER?.trim();
  const model = environment.VOICE_MODEL?.trim();
  const apiKey = environment.VOICE_API_KEY?.trim();
  const voice = environment.VOICE_NAME?.trim();
  if (!provider && !model && !apiKey && !voice) return undefined;
  if (provider !== "openai-realtime" && provider !== "xai-realtime") {
    throw new Error("VOICE_PROVIDER must be openai-realtime or xai-realtime.");
  }
  if (!model || !apiKey) {
    throw new Error("VOICE_MODEL and VOICE_API_KEY are required.");
  }
  const sttProvider = environment.VOICE_TRANSCRIPTION_PROVIDER?.trim();
  const groqKey = (
    environment.VOICE_TRANSCRIPTION_API_KEY ||
    environment.GROQ_API_KEY ||
    environment.TRANSCRIPTION_API_KEY
  )?.trim();
  const language = environment.VOICE_LANGUAGE?.trim();
  const transcription: VoiceTranscriptionAccelerator | undefined =
    sttProvider === "groq" && groqKey
      ? {
          provider: "groq",
          baseUrl:
            environment.VOICE_TRANSCRIPTION_BASE_URL?.trim().replace(
              /\/+$/,
              "",
            ) || GROQ_WHISPER_BASE_URL,
          model:
            environment.VOICE_TRANSCRIPTION_MODEL?.trim() ||
            GROQ_WHISPER_DEFAULT_MODEL,
          apiKey: groqKey,
          ...(language ? { language } : {}),
        }
      : undefined;
  return {
    provider,
    model,
    apiKey,
    voice: voice || (provider === "openai-realtime" ? "marin" : "ara"),
    ...(transcription ? { transcription } : {}),
  };
}
