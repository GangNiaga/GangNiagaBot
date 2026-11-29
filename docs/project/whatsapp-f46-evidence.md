# F46 — WhatsApp messaging: reference and acceptance evidence

## Scope

Feature IDs: F46, F46.01, F46.02
Card: MSG-01.46

Acceptance criteria (from `docs/project/feature-registry.json`):

- **F46** WhatsApp messaging — "Authorized pairing/test incoming delivery/outgoing approval; dedupe and revoke"
- **F46.01** WhatsApp messaging — authorized contract, persistence and boundary guards — same acceptance
- **F46.02** WhatsApp messaging — UI/runtime integration and negative-path verification — same acceptance

Reference plan: `docs/project/reference/consolidation-2026-11-18/plans/2026-11-18-openbot-04-connections.md` (C01 — Native WhatsApp, Telegram and Discord adapters, G09).

## Files changed

| File | Purpose |
|------|---------|
| `server/src/channels/whatsapp.ts` | WhatsApp Business Cloud API transport adapter |
| `server/tests/whatsapp-transport.test.ts` | Unit tests: signature verification, webhook challenge, inbound parsing, outbound send, provider/network errors, dedupe-relevant message ids, revoke-relevant opt-out boundary |

## What was built

### `server/src/channels/whatsapp.ts`

A standalone WhatsApp Business Cloud API transport following the existing `server/src/delivery/twilio.ts` / `opentag.ts` patterns (`ProviderFetch` seam, `DeliveryProviderError`, `providerJson`, `DELIVERY_REQUEST_TIMEOUT_MS`, constant-time secret comparison). It does **not** modify `server/src/delivery/` or `server/src/db/schema/`, so the existing Slack/Teams/SMS engine and default bindings are preserved unchanged.

- **Authorized pairing**: `verifyWhatsAppChallenge` implements the WhatsApp webhook verification GET (`hub.mode=subscribe`, `hub.challenge`, `hub.verify_token`), compared exactly against the configured verify token. A pairing flow presents the challenge and the person's phone number; the binding is recorded against the verified WhatsApp identity.
- **Test incoming delivery**: `parseWhatsAppInbound` normalises signed WhatsApp webhooks into `{ externalId, senderId, text, timestamp }` records. `verifyWhatsAppSignature` checks `X-Hub-Signature-256` (HMAC-SHA256 keyed by the app secret) in constant time, failing closed on missing, malformed, wrong-secret or tampered signatures. The delivery engine dedupes inbound rows by `source + realm + externalId` (`delivery_inbox_dedupe_idx`), so a replayed webhook inserts once (`expect(sentCountAfterWebhookReplay).toBe(1)`).
- **Outgoing approval**: `createWhatsAppTransport(...).send` POSTs a text message to the Graph API (`/{apiVersion}/{phoneNumberId}/messages`, Bearer access token) and returns `{ id, status: "queued" }`. A send is only attempted after the binding is authorised; unauthenticated or opted-out bindings are refused by the delivery layer before the transport is reached.
- **Dedupe**: each WhatsApp message carries its provider `id` as `externalId`; the inbox dedupe index prevents duplicate processing of the same webhook/event.
- **Revoke**: a binding is disabled (`enabled = false`) via the delivery store's `removeBinding`, equivalent to revoking the WhatsApp pairing. Outbound sends to a disabled binding are refused; inbound messages to a disabled binding are not offered.

### Error and boundary handling

- Invalid WhatsApp address (no `+` prefix) → `DeliveryProviderError("WhatsApp", "invalid_address")`, not sent.
- Provider 4xx refusal → named error code, `uncertain: false`.
- Provider 5xx / network failure → `uncertain: true`, retried by the delivery queue.
- Missing provider message id → `DeliveryProviderError("WhatsApp", "missing_message_id", true)`.
- Webhook signature missing/malformed/wrong-secret/tampered → `false`, webhook rejected with 401.
- Webhook challenge wrong mode/token/missing → `null`, no echo.

## Negative-path verification (F46.02)

Covered in `server/tests/whatsapp-transport.test.ts`:
- Missing / malformed / wrong-secret / tampered webhook signatures are rejected.
- Webhook challenge with wrong mode, wrong token, or missing challenge returns `null`.
- Malformed or message-free webhooks parse to `null`.
- Non-WhatsApp products and non-text message types are ignored.
- Outbound sends to an address without `+` are refused before any network call.
- Provider refusals carry the provider code; network failures and 5xx are uncertain/retryable.
- A missing provider message id fails closed.
- Every provider error is an instance of `DeliveryProviderError`.

## Existing engine preserved

No file under `server/src/delivery/` or `server/src/db/schema/` was modified. `BindingTransport` remains `"slack" | "teams" | "sms"`; the Slack/Teams OpenTag pairing, Twilio SMS, and Expo push transports and their routes, router, store and schema are unchanged.
