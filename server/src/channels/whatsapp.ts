import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import {
  DeliveryProviderError,
  type ProviderFetch,
  providerJson,
} from "../delivery/types";
import { DELIVERY_REQUEST_TIMEOUT_MS } from "../timeouts";

/**
 * WhatsApp Business Cloud API transport.
 *
 * WhatsApp verifies webhooks two ways: a GET challenge (hub.verify_token) at setup, and an
 * HMAC-SHA256 signature (X-Hub-Signature-256 keyed by the app secret) on every POST. Outbound
 * messages go to the Graph API with a Bearer access token. Nothing here touches the delivery
 * engine's `BindingTransport` discriminant: it is a standalone transport the delivery layer can
 * adopt when a deployment configures WhatsApp credentials.
 */

export type WhatsAppConfig = {
  phoneNumberId: string;
  accessToken: string;
  appSecret: string;
  verifyToken: string;
  apiVersion: string;
  webhookUrl: string;
  fetch?: ProviderFetch;
};

export type WhatsAppInbound = {
  externalId: string;
  senderId: string;
  text: string | null;
  timestamp: string;
};

export type WhatsAppSendResult = { id: string; status: "queued" | "sent" };

const WHATSAPP_MESSAGE_LIMIT = 4096;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The signed body WhatsApp sends, as raw bytes, for signature verification. */
export function verifyWhatsAppSignature(input: {
  body: string | Uint8Array;
  signature: string | null;
  appSecret: string;
}): boolean {
  if (!input.signature || !/^sha256=[0-9a-f]{64}$/.test(input.signature))
    return false;
  const bytes =
    typeof input.body === "string"
      ? Buffer.from(input.body, "utf8")
      : Buffer.from(input.body);
  const expected = createHmac("sha256", input.appSecret)
    .update(bytes)
    .digest("hex");
  const presented = input.signature.slice("sha256=".length);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(presented, "hex");
  const padded = Buffer.alloc(a.length);
  b.copy(padded);
  return timingSafeEqual(a, padded) && a.length === b.length;
}

/** WhatsApp webhook verification challenge (GET /webhook). Returns the challenge to echo, or null. */
export function verifyWhatsAppChallenge(input: {
  mode: string | null;
  challenge: string | null;
  token: string | null;
  verifyToken: string;
}): string | null {
  if (input.mode !== "subscribe") return null;
  if (!input.challenge || !input.token) return null;
  if (input.token !== input.verifyToken) return null;
  return input.challenge;
}

/** Normalise one WhatsApp webhook into the messages it carries, newest first. Returns null when the webhook has no messages. */
export function parseWhatsAppInbound(
  body: unknown,
  expectedPhoneNumberId?: string,
): WhatsAppInbound[] | null {
  if (!isRecord(body)) return null;
  const entry = body.entry;
  if (!Array.isArray(entry)) return null;
  const messages: WhatsAppInbound[] = [];
  for (const entryItem of entry) {
    if (!isRecord(entryItem)) continue;
    const changes = entryItem.changes;
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      if (!isRecord(change)) continue;
      const value = change.value;
      if (!isRecord(value)) continue;
      if (value.messaging_product !== "whatsapp") continue;
      if (
        expectedPhoneNumberId &&
        (!isRecord(value.metadata) ||
          value.metadata.phone_number_id !== expectedPhoneNumberId)
      )
        continue;
      const messagesList = value.messages;
      if (!Array.isArray(messagesList)) continue;
      for (const message of messagesList) {
        if (!isRecord(message)) continue;
        if (message.type !== "text") continue;
        const text = message.text;
        messages.push({
          externalId: String(message.id),
          senderId: String(message.from),
          text:
            isRecord(text) && typeof text.body === "string" ? text.body : null,
          timestamp: String(message.timestamp),
        });
      }
    }
  }
  return messages.length > 0 ? messages.reverse() : null;
}

export function createWhatsAppTransport(config: WhatsAppConfig) {
  const wire = config.fetch ?? fetch;
  const graph = `https://graph.facebook.com/${config.apiVersion}`;
  const messagesUrl = `${graph}/${encodeURIComponent(config.phoneNumberId)}/messages`;
  return {
    config,
    /**
     * Constant-time check of the `X-Hub-Signature-256` header WhatsApp signs the webhook body with.
     * Fails closed on a missing or malformed signature.
     */
    authenticates(input: {
      body: string | Uint8Array;
      signature: string | null;
    }): boolean {
      return verifyWhatsAppSignature({
        body: input.body,
        signature: input.signature,
        appSecret: config.appSecret,
      });
    },
    /**
     * Send a text message to one WhatsApp address. Returns the provider message id and a queued
     * status; WhatsApp confirms delivery separately through status webhooks.
     */
    async send(input: {
      id: string;
      address: string;
      text: string;
    }): Promise<WhatsAppSendResult> {
      if (!input.address.startsWith("+"))
        throw new DeliveryProviderError("WhatsApp", "invalid_address");
      const body = input.text.slice(0, WHATSAPP_MESSAGE_LIMIT);
      let response: Response;
      try {
        response = await wire(messagesUrl, {
          method: "POST",
          signal: AbortSignal.timeout(DELIVERY_REQUEST_TIMEOUT_MS),
          headers: {
            authorization: `Bearer ${config.accessToken}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: input.address,
            type: "text",
            text: { body },
          }),
        });
      } catch {
        throw new DeliveryProviderError("WhatsApp", "network_error", true);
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
          "WhatsApp",
          code,
          response.status >= 500,
        );
      }
      const result = await providerJson("WhatsApp", response);
      let id: string | null = null;
      const messages = result.messages;
      if (Array.isArray(messages)) {
        for (const entry of messages) {
          if (isRecord(entry) && typeof entry.id === "string") {
            id = entry.id;
            break;
          }
        }
      }
      if (!id && typeof result.id === "string") id = result.id;
      if (!id)
        throw new DeliveryProviderError("WhatsApp", "missing_message_id", true);
      return { id, status: "queued" };
    },
  };
}

export type WhatsAppTransport = ReturnType<typeof createWhatsAppTransport>;

/** Inbound request validation for WhatsApp pairing and webhook endpoints. */
export const whatsappPairingSchema = z.strictObject({
  phone: z.string().regex(/^\+[1-9]\d{7,14}$/),
});
export const whatsappConfirmSchema = z.strictObject({
  challengeId: z.string().uuid(),
  code: z.string().regex(/^\d{6,10}$/),
});
