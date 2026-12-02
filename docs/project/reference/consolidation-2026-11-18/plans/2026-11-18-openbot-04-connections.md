# Messaging and Private Sign-in Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add missing messaging transports and richer private sign-in through existing Connections and Channels.

**Architecture:** Extend current delivery inbox/outbox, pairing, routing and password service. Each provider is a transport adapter; secrets stay behind the private sign-in boundary.

**Tech Stack:** Existing Hono, delivery and credential stores; official provider API/protocol selected against current docs at implementation.

**Spec:** [Specification](../specs/2026-11-18-openbot-capability-consolidation.md) and [master](2026-11-18-openbot-consolidation-master.md).

## Global Constraints

F01/F03/F04 precede activation. Slack/Teams/SMS/push keep their existing behavior. Personal and company connections remain separately authorized. Optional providers stay disabled until configured and verified; catalogue entry is not pairing. No plaintext secret in prompt, transcript, log, export or ordinary tool result.

## Review Focus

- C01: spoofed/replayed webhook and shared contact across tenants.
- C01: remote accepted message but local process died before recording receipt.
- C01: attachment download redirects to private network or exceeds bounds.
- C02: TOTP interval rolls over during private fill; origin changes mid-sign-in.
- C02: CSV failure/duplicate import leaks secret or overwrites another user's credential.

## C01 — Native WhatsApp, Telegram and Discord adapters (G09)

**Files:** Modify `server/src/delivery/{types,store,router,routes}.ts`, `server/src/db/schema/delivery.ts`, existing connection rows and hooks. Create `server/src/delivery/{whatsapp,telegram,discord}.ts`, `server/tests/delivery-new-transports.test.ts`, `server/tests/delivery-new-transports.integration.test.ts`, `app/tests/delivery-connections.test.tsx`. Extend existing tests `delivery-router.test.ts`, `delivery-providers.test.ts`, `delivery-routes.test.ts`. Reuse channel identity and approvals; no parallel inbox.

**Interfaces:** Extend existing `BindingTransport` discriminant with the three transports and update every exhaustive consumer. Proposed normalized ingress: `InboundDelivery={provider:string;accountId:string;externalEventId:string;senderId:string;conversationId:string;text:string;attachments:ResourceRef[]}`. `ingestVerifiedDelivery(input):Promise<{inboxId:string;duplicate:boolean}>` accepts input only after provider verification and paired identity resolution. Extend `TextTransport` compatibly for attachments/receipts, retaining legacy callers and `unknown` state.

- [ ] Inspect current provider docs for official WhatsApp Business transport, Telegram Bot API and Discord app/bot scopes. Default WhatsApp design uses supported business APIs; a consumer-session/Baileys route requires a separate product/support decision, not silent inheritance from OpenBot. Record provider onboarding and attachment/rate/reply restrictions in `docs/delivery-provider-matrix.md` without assuming current limits.
- [ ] Add failing fixtures for signature verification, dedupe by provider+account+event, cross-company sender collisions, reconnect, edit/delete policy, opt-out and delivery state ordering. `expect(sentCountAfterWebhookReplay).toBe(1)`. Run `bun test server/tests/delivery-new-transports.test.ts app/tests/delivery-connections.test.tsx`.
- [ ] Implement adapters one at a time using existing delivery state machine, durable inbox/outbox, credential ownership and grant checks. Pair external identity explicitly; never infer account membership from display name/phone/email. Bounded attachment fetches use SSRF checks/MIME validation; persist through Library's authorized storage path. Queue throttling/retry respects provider response and cancellation.
- [ ] Run all affected delivery tests plus disposable DB integration. For each provider, verify authenticated receive->correct Bot->approval when needed->send->receipt->reopen, duplicate webhook, revoked pairing and crash-after-dispatch. If provider cannot reconcile unknown send, leave unknown and require a deliberate resend; never auto-send again.
- [ ] Update setup/readiness and docs per enabled provider, perform security/code review, prepare separate commits `feat: add <provider> delivery adapter`. Unavailable provider credentials block only that live acceptance, not existing transports.

## C02 — Vault imports, TOTP and password-manager connections (G06)

**Files:** Modify `server/src/passwords/{types,store,service,routes}.ts`, `server/src/db/schema/passwords.ts`, `app/src/components/passwords/passwords-page.tsx`, existing connection forms. Create `server/src/passwords/{import,totp,manager-adapter}.ts`, `server/tests/password-import.test.ts`, `server/tests/password-totp.test.ts`, `server/tests/password-manager.integration.test.ts`, `app/tests/password-import.test.tsx`. Reuse encryption/credential storage and existing `passwords-sign-in.test.ts`.

**Interfaces:** `previewLoginImport(ctx,csv:Uint8Array):Promise<{previewId:string;rows:{row:number;origin:string;username:string;action:"create"|"conflict"|"invalid"}[]}>`; `applyLoginImport(ctx,{previewId,selectedRows:number[]}):Promise<{created:number;skipped:number}>`. TOTP generator is private to sign-in service, `fillSavedOtp(ctx,{requestId,savedLoginId},signal):Promise<SignInRequestView>`; no API returns seed/OTP. `PasswordManagerAdapter` exposes metadata listing and one-origin secret retrieval to private fill only, with revocable per-user binding.

- [ ] Add failing tests for malformed CSV/UTF8, duplicate username+normalized origin, formula-like values in export, max upload10MiB/max10000 rows, cancelled preview and secret redaction. TOTP fixtures use RFC test vectors for supported algorithm/digits/period, plus rollover and wrong-origin denial. Run `bun test server/tests/password-import.test.ts server/tests/password-totp.test.ts app/tests/password-import.test.tsx`.
- [ ] Implement bounded preview/import; encrypt staged sensitive data, expire after15 minutes, delete on apply/cancel. Never overwrite a conflict without explicit selection. Validate HTTPS origins, seed encoding and supported TOTP parameters; use existing private sign-in form/fill path with current origin and owner checks.
- [ ] Expand existing 1Password integration only if it already supplies the required contract; otherwise add its missing adapter. Add Bitwarden as a separate connector under the same interface. Verify each provider's official SDK/API and requested scope before code; do not store manager master passwords.
- [ ] Run private sign-in regression tests and manager integration against disposable provider fixtures/accounts. Verify seed/OTP/password absent from network tool outputs, AG-UI events, logs and package export; revoke connection during fill, expire preview, clock rollover and concurrent submit must remain safe.
- [ ] Document supported import formats, secret lifecycle and recovery; security/code/database review, prepare `feat: expand private sign-in with reviewed imports and TOTP` plus provider-specific connector commits.
