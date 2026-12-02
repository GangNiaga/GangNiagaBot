import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  DeliveryProviderError,
  type ProviderFetch,
  providerJson,
} from "../delivery/types";
import { DELIVERY_REQUEST_TIMEOUT_MS } from "../timeouts";

/**
 * Telegram Bot API transport.
 *
 * Telegram sends webhook updates as JSON POSTs. Outbound messages go to the
 * sendMessage endpoint with a Bearer-style bot token in the URL. A secret token
 * can be set on the webhook and is validated via the X-Telegram-Bot-Api-Secret-Token
 * header. Nothing here touches the delivery layer's `BindingTransport` discriminant:
 * it is a standalone transport the delivery layer adopts when credentials exist.
 */

export type TelegramConfig = {
  botToken: string;
  secretToken?: string;
  webhookUrl?: string;
  fetch?: ProviderFetch;
};

export type TelegramInbound = {
  externalId: string;
  senderId: string;
  chatId: string;
  text: string | null;
  timestamp: number;
};

export type TelegramSendResult = { id: string; status: "queued" | "sent" };

const TELEGRAM_MESSAGE_LIMIT = 4096;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Validate a Telegram webhook secret token header, when one is configured. */
export function verifyTelegramSecretToken(input: {
  signature: string | null;
  secretToken: string | undefined;
}): boolean {
  const { signature, secretToken } = input;
  if (!secretToken) return false;
  if (!signature) return false;
  const expected = Buffer.from(secretToken, "utf8");
  const presented = Buffer.from(signature, "utf8");
  if (expected.length !== presented.length) return false;
  return timingSafeEqual(expected, presented);
}

/** Normalise one Telegram webhook update into the messages it carries. */
export function parseTelegramInbound(body: unknown): TelegramInbound[] | null {
  if (!isRecord(body)) return null;
  const update = body;
  if (
    typeof update.update_id !== "number" ||
    !Number.isSafeInteger(update.update_id)
  )
    return null;
  const message = update.message ?? update.edited_message;
  if (!isRecord(message)) return null;
  if (message.text === undefined && message.caption === undefined) return null;
  const from = message.from;
  const chat = message.chat;
  if (!isRecord(from) || !isRecord(chat)) return null;
  if (typeof from.id !== "number" || typeof chat.id !== "number") return null;
  const text =
    typeof message.text === "string"
      ? message.text
      : typeof message.caption === "string"
        ? message.caption
        : null;
  if (!text && text !== "") return null;
  return [
    {
      externalId: String(update.update_id),
      senderId: String(from.id),
      chatId: String(chat.id),
      text,
      timestamp:
        typeof message.date === "number" ? message.date : Date.now() / 1000,
    },
  ];
}

export function createTelegramTransport(config: TelegramConfig) {
  const botId = config.botToken.split(":")[0] ?? "";
  if (!/^\d+$/.test(botId)) throw new Error("Invalid Telegram bot ID.");
  const wire = config.fetch ?? fetch;
  const base = `https://api.telegram.org/bot${encodeURIComponent(config.botToken)}`;
  const sendUrl = `${base}/sendMessage`;
  return {
    config,
    botId,
    /**
     * Validate the X-Telegram-Bot-Api-Secret-Token header against the configured
     * secret token. Fails closed when a secret is configured but the header is missing.
     */
    authenticates(input: { signature: string | null }): boolean {
      return verifyTelegramSecretToken({
        signature: input.signature,
        secretToken: config.secretToken,
      });
    },
    /** Send a text message to one Telegram chat. Returns the provider message id. */
    async send(input: {
      id: string;
      address: string;
      text: string;
    }): Promise<TelegramSendResult> {
      const body = input.text.slice(0, TELEGRAM_MESSAGE_LIMIT);
      let response: Response;
      try {
        response = await wire(sendUrl, {
          method: "POST",
          signal: AbortSignal.timeout(DELIVERY_REQUEST_TIMEOUT_MS),
          headers: {
            "content-type": "application/json",
          },
          body: JSON.stringify({
            chat_id: input.address,
            text: body,
            disable_web_page_preview: true,
          }),
        });
      } catch {
        throw new DeliveryProviderError("Telegram", "network_error", true);
      }
      if (!response.ok) {
        let code = `HTTP_${response.status}`;
        let errorBody: unknown;
        try {
          errorBody = await response.json();
        } catch {}
        if (isRecord(errorBody)) {
          const error = errorBody.error;
          if (isRecord(error)) {
            if (
              typeof error.code === "number" ||
              typeof error.code === "string"
            )
              code = String(error.code);
            else if (typeof error.message === "string") code = error.message;
          }
        }
        throw new DeliveryProviderError(
          "Telegram",
          code,
          response.status >= 500,
        );
      }
      const result = await providerJson("Telegram", response);
      const message = result.result;
      if (!isRecord(message) || typeof message.message_id !== "number")
        throw new DeliveryProviderError("Telegram", "missing_message_id", true);
      return { id: String(message.message_id), status: "queued" };
    },
  };
}

export type TelegramTransport = ReturnType<typeof createTelegramTransport>;

/** Inbound request validation for Telegram pairing and webhook endpoints. */
export const telegramPairingSchema = z.strictObject({
  chatId: z.string().regex(/^-?\d{1,20}$/),
});
