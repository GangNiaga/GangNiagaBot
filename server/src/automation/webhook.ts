/**
 * Signed webhook verification for F80 event rules. A webhook delivery is authenticated over the raw
 * request bytes before any parsing: either the Standard Webhooks HMAC scheme
 * (`webhook-id`, `webhook-timestamp`, `webhook-signature`) or a bearer token (`Authorization:
 Bearer <secret>`). Nothing here touches the database; it returns whether the delivery is authentic
 * and, when it is, the event id to deduplicate on.
 */

import {
  verifyBearer,
  verifyStandardWebhook,
} from "../responsibilities/signatures";

export interface WebhookAuth {
  ok: boolean;
  /** The idempotency event id: the signed webhook-id when present, otherwise a fresh id. */
  eventId: string | null;
  reason?: string;
}

export function verifyWebhookDelivery(
  secret: string | null,
  raw: string,
  headers: Record<string, string | undefined>,
  nowSeconds = Math.floor(Date.now() / 1000),
): WebhookAuth {
  if (!secret || !secret.trim())
    return {
      ok: false,
      eventId: null,
      reason: "This rule has no signing secret.",
    };

  const header = (name: string) => headers[name] ?? undefined;
  const signed = header("webhook-signature");
  const bearer = header("authorization");

  let ok: boolean;
  let webhookId: string | undefined;
  if (signed) {
    ok = verifyStandardWebhook(
      secret,
      raw,
      {
        id: header("webhook-id"),
        timestamp: header("webhook-timestamp"),
        signature: signed,
      },
      nowSeconds,
    );
    webhookId = header("webhook-id");
  } else if (bearer) {
    ok = verifyBearer(secret, bearer);
    webhookId = undefined;
  } else {
    return {
      ok: false,
      eventId: null,
      reason: "No webhook-signature or Authorization header.",
    };
  }

  if (!ok) return { ok: false, eventId: null, reason: "Invalid signature." };

  const idempotency = (webhookId ?? header("idempotency-key"))?.trim();
  if (idempotency && idempotency.length > 200)
    return { ok: false, eventId: null, reason: "Idempotency-Key is too long." };

  return { ok: true, eventId: idempotency ?? null };
}

export function parseEventPayload(
  raw: string,
): { type: string; payload: Record<string, unknown> } | null {
  if (!raw.trim()) return { type: "received", payload: {} };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  return {
    type:
      typeof record.type === "string"
        ? record.type
        : typeof record.event === "string"
          ? record.event
          : "received",
    payload: record,
  };
}
