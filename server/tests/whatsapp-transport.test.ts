import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import {
  createWhatsAppTransport,
  parseWhatsAppInbound,
  verifyWhatsAppChallenge,
  verifyWhatsAppSignature,
  type WhatsAppConfig,
} from "../src/channels/whatsapp";
import { DeliveryProviderError } from "../src/delivery/types";

const config: WhatsAppConfig = {
  phoneNumberId: "111222333",
  accessToken: "EAAT...token",
  appSecret: "app-secret-123",
  verifyToken: "verify-token-456",
  apiVersion: "v22.0",
  webhookUrl: "https://example.com/api/delivery/webhooks/whatsapp",
};

const http = (responses: unknown[]) => {
  const requests: { url: string; init?: RequestInit }[] = [];
  return {
    requests,
    fetch: async (url: string | URL | Request, init?: RequestInit) => {
      requests.push({ url: String(url), init });
      return Response.json(responses.shift());
    },
  };
};

describe("WhatsApp signed webhook ingress", () => {
  const body = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [],
  });
  const secret = config.appSecret;
  const signature = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

  test("accepts a valid X-Hub-Signature-256 over the raw body", () => {
    expect(
      verifyWhatsAppSignature({ body, signature, appSecret: secret }),
    ).toBe(true);
  });

  test("rejects a missing signature", () => {
    expect(
      verifyWhatsAppSignature({ body, signature: null, appSecret: secret }),
    ).toBe(false);
  });

  test("rejects a malformed signature", () => {
    expect(
      verifyWhatsAppSignature({
        body,
        signature: "sha1=abc",
        appSecret: secret,
      }),
    ).toBe(false);
  });

  test("rejects a signature made with a different app secret", () => {
    expect(
      verifyWhatsAppSignature({ body, signature, appSecret: "other-secret" }),
    ).toBe(false);
  });

  test("rejects a tampered body", () => {
    const tampered = `${body.slice(0, -2)}x}`;
    expect(
      verifyWhatsAppSignature({
        body: tampered,
        signature,
        appSecret: secret,
      }),
    ).toBe(false);
  });

  test("compares secrets in constant time without leaking length", () => {
    const short = `sha256=${createHmac("sha256", "s".repeat(5)).update(body).digest("hex")}`;
    expect(
      verifyWhatsAppSignature({
        body,
        signature: short,
        appSecret: "s".repeat(5),
      }),
    ).toBe(true);
    expect(
      verifyWhatsAppSignature({
        body,
        signature: short,
        appSecret: "s".repeat(6),
      }),
    ).toBe(false);
  });

  test("echoes the challenge only for subscribe with a matching verify token", () => {
    expect(
      verifyWhatsAppChallenge({
        mode: "subscribe",
        challenge: "123456",
        token: "verify-token-456",
        verifyToken: "verify-token-456",
      }),
    ).toBe("123456");
    expect(
      verifyWhatsAppChallenge({
        mode: "subscribe",
        challenge: "123456",
        token: "wrong-token",
        verifyToken: "verify-token-456",
      }),
    ).toBe(null);
    expect(
      verifyWhatsAppChallenge({
        mode: "unsubscribe",
        challenge: "123456",
        token: "verify-token-456",
        verifyToken: "verify-token-456",
      }),
    ).toBe(null);
    expect(
      verifyWhatsAppChallenge({
        mode: null,
        challenge: "123456",
        token: "verify-token-456",
        verifyToken: "verify-token-456",
      }),
    ).toBe(null);
    expect(
      verifyWhatsAppChallenge({
        mode: "subscribe",
        challenge: null,
        token: "verify-token-456",
        verifyToken: "verify-token-456",
      }),
    ).toBe(null);
  });
});

describe("WhatsApp inbound parsing", () => {
  test("parses text messages from a webhook, newest first", () => {
    const body = {
      object: "whatsapp_business_account",
      entry: [
        {
          id: "101",
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: {
                  phone_number_id: "111222333",
                  display_phone_number: "+15550000000",
                },
                contacts: [{ profile_name: "Sam", wa_id: "15550000001" }],
                messages: [
                  {
                    from: "15550000001",
                    id: "wamid1",
                    timestamp: "1700000000",
                    type: "text",
                    text: { body: "Hello OpenBot" },
                  },
                  {
                    from: "15550000002",
                    id: "wamid2",
                    timestamp: "1700000001",
                    type: "text",
                    text: { body: "Second" },
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const messages = parseWhatsAppInbound(body);
    expect(messages).toEqual([
      {
        externalId: "wamid2",
        senderId: "15550000002",
        text: "Second",
        timestamp: "1700000001",
      },
      {
        externalId: "wamid1",
        senderId: "15550000001",
        text: "Hello OpenBot",
        timestamp: "1700000000",
      },
    ]);
  });

  test("ignores non-WhatsApp products and non-text message types", () => {
    const body = {
      object: "whatsapp_business_account",
      entry: [
        {
          id: "102",
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "whatsapp",
                metadata: {
                  phone_number_id: "111222333",
                  display_phone_number: "+15550000000",
                },
                messages: [
                  { from: "1", id: "a", timestamp: "1", type: "image" },
                  {
                    from: "2",
                    id: "b",
                    timestamp: "2",
                    type: "text",
                    text: { body: "hi" },
                  },
                ],
              },
            },
          ],
        },
        {
          id: "103",
          changes: [
            {
              field: "messages",
              value: {
                messaging_product: "sms",
                metadata: {
                  phone_number_id: "999",
                  display_phone_number: "+1",
                },
                messages: [
                  {
                    from: "3",
                    id: "c",
                    timestamp: "3",
                    type: "text",
                    text: { body: "nope" },
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const messages = parseWhatsAppInbound(body);
    expect(messages).toEqual([
      { externalId: "b", senderId: "2", text: "hi", timestamp: "2" },
    ]);
  });

  test("returns null when the webhook has no messages or is malformed", () => {
    expect(
      parseWhatsAppInbound({ object: "whatsapp_business_account", entry: [] }),
    ).toBeNull();
    expect(parseWhatsAppInbound(null)).toBeNull();
    expect(parseWhatsAppInbound("not-json")).toBeNull();
    expect(
      parseWhatsAppInbound({
        object: "whatsapp_business_account",
        entry: [{ id: "1", changes: [{ field: "messages", value: {} }] }],
      }),
    ).toBeNull();
  });
});

describe("WhatsApp outgoing sends", () => {
  test("sends a text message through the Graph API and reports the provider id", async () => {
    const wire = http([
      {
        messaging_product: "whatsapp",
        contacts: [],
        messages: [{ id: "msg_1" }],
      },
    ]);
    const transport = createWhatsAppTransport({ ...config, fetch: wire.fetch });
    const result = await transport.send({
      id: "out1",
      address: "+15550000000",
      text: "Hi there",
    });
    expect(result).toEqual({ id: "msg_1", status: "queued" });
    expect(wire.requests[0]?.url).toBe(
      "https://graph.facebook.com/v22.0/111222333/messages",
    );
    expect(
      (wire.requests[0]?.init?.headers as Record<string, string>)
        ?.authorization,
    ).toBe(`Bearer ${config.accessToken}`);
    const payload = JSON.parse(String(wire.requests[0]?.init?.body));
    expect(payload).toEqual({
      messaging_product: "whatsapp",
      to: "+15550000000",
      type: "text",
      text: { body: "Hi there" },
    });
  });

  test("rejects an address without an international prefix", async () => {
    const transport = createWhatsAppTransport({
      ...config,
      fetch: http([]).fetch,
    });
    await expect(
      transport.send({ id: "out1", address: "5550000000", text: "Hi" }),
    ).rejects.toMatchObject({ provider: "WhatsApp", code: "invalid_address" });
  });

  test("reports a provider refusal with its code and uncertainty", async () => {
    const transport = createWhatsAppTransport({
      ...config,
      fetch: async () =>
        Response.json(
          { error: { code: 100, message: "Invalid phone number" } },
          { status: 400 },
        ),
    });
    await expect(
      transport.send({ id: "out1", address: "+15550000000", text: "Hi" }),
    ).rejects.toMatchObject({
      provider: "WhatsApp",
      code: "100",
      uncertain: false,
    });
  });

  test("treats a server error as uncertain and retryable", async () => {
    const transport = createWhatsAppTransport({
      ...config,
      fetch: async () => Response.json({ error: { code: 1 } }, { status: 500 }),
    });
    await expect(
      transport.send({ id: "out1", address: "+15550000000", text: "Hi" }),
    ).rejects.toMatchObject({
      provider: "WhatsApp",
      code: "1",
      uncertain: true,
    });
  });

  test("treats a network failure as uncertain", async () => {
    const transport = createWhatsAppTransport({
      ...config,
      fetch: async () => {
        throw new TypeError("failed to fetch");
      },
    });
    await expect(
      transport.send({ id: "out1", address: "+15550000000", text: "Hi" }),
    ).rejects.toMatchObject({
      provider: "WhatsApp",
      code: "network_error",
      uncertain: true,
    });
  });

  test("fails closed when the provider omits a message id", async () => {
    const wire = http([{ messaging_product: "whatsapp", contacts: [] }]);
    const transport = createWhatsAppTransport({ ...config, fetch: wire.fetch });
    await expect(
      transport.send({ id: "out1", address: "+15550000000", text: "Hi" }),
    ).rejects.toMatchObject({
      provider: "WhatsApp",
      code: "missing_message_id",
      uncertain: true,
    });
  });
});

describe("WhatsApp transport is DeliveryProviderError-typed", () => {
  test("a provider error is an instance of DeliveryProviderError", async () => {
    const transport = createWhatsAppTransport({
      ...config,
      fetch: async () => {
        throw new TypeError("down");
      },
    });
    try {
      await transport.send({ id: "out1", address: "+15550000000", text: "Hi" });
    } catch (error) {
      expect(error).toBeInstanceOf(DeliveryProviderError);
      if (error instanceof DeliveryProviderError)
        expect(error.provider).toBe("WhatsApp");
      return;
    }
    throw new Error("expected send to reject");
  });
});
