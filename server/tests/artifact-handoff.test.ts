import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import {
  ArtifactAlreadyReceivedError,
  ArtifactExpiredError,
  type ArtifactHandoffService,
  ArtifactInvalidGrantError,
  ArtifactNotFoundError,
  ArtifactQuotaError,
  ArtifactRevokedError,
  ArtifactUnauthorizedError,
  createArtifactHandoffService,
} from "../src/plugins/artifact-handoff";

function serviceAt(
  nowValue: Date,
  options?: Parameters<typeof createArtifactHandoffService>[0],
) {
  return createArtifactHandoffService({
    now: () => new Date(nowValue.getTime()),
    ...options,
  }) as ArtifactHandoffService;
}

function advance(nowValue: Date, ms: number) {
  nowValue.setTime(nowValue.getTime() + ms);
}

const SENDER = "device-sender-1";
const SENDER_TENANT = "tenant-a";
const RECIPIENT = "device-recipient-1";
const RECIPIENT_TENANT = "tenant-b";

const PLAINTEXT = "cross-device artifact contents";

async function createArtifact(svc: ArtifactHandoffService, nowValue: Date) {
  const created = new Date(nowValue.getTime());
  const { descriptor, key } = await svc.create(
    {
      senderDeviceId: SENDER,
      senderTenantId: SENDER_TENANT,
      recipientDeviceId: RECIPIENT,
      recipientTenantId: RECIPIENT_TENANT,
      name: "report.txt",
      mimeType: "text/plain",
      plaintext: PLAINTEXT,
      expiresInMs: 5 * 60_000,
    },
    SENDER,
  );
  return { descriptor, key, created };
}

describe("create", () => {
  test("stores one ciphertext and returns key, checksum and descriptor with no plaintext", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue);
    const { descriptor, key, created } = await createArtifact(svc, nowValue);

    expect(typeof key).toBe("string");
    expect(key.length).toBeGreaterThan(0);
    expect(descriptor.checksum).toBe(
      createHash("sha256").update(PLAINTEXT).digest("hex"),
    );
    expect(descriptor.senderDeviceId).toBe(SENDER);
    expect(descriptor.recipientDeviceId).toBe(RECIPIENT);
    expect(descriptor.senderTenantId).toBe(SENDER_TENANT);
    expect(descriptor.recipientTenantId).toBe(RECIPIENT_TENANT);
    expect(descriptor.receivedAt).toBeNull();
    expect(descriptor.revokedAt).toBeNull();
    // The descriptor carries no plaintext and no key: nothing to copy or leak.
    expect((descriptor as { plaintext?: unknown }).plaintext).toBeUndefined();
    expect((descriptor as { key?: unknown }).key).toBeUndefined();
    expect(descriptor.expiresAt.getTime()).toBe(created.getTime() + 5 * 60_000);
  });

  test("refuses an unauthenticated sender", async () => {
    const svc = serviceAt(new Date("2026-01-01T00:00:00Z"));
    await expect(
      svc.create(
        {
          senderDeviceId: SENDER,
          senderTenantId: SENDER_TENANT,
          recipientDeviceId: RECIPIENT,
          recipientTenantId: RECIPIENT_TENANT,
          name: "x.txt",
          mimeType: "text/plain",
          plaintext: "hi",
          expiresInMs: 60_000,
        },
        "",
      ),
    ).rejects.toBeInstanceOf(ArtifactUnauthorizedError);
  });

  test("refuses missing sender and recipient fields", async () => {
    const svc = serviceAt(new Date("2026-01-01T00:00:00Z"));
    const base = {
      senderDeviceId: SENDER,
      senderTenantId: SENDER_TENANT,
      recipientDeviceId: RECIPIENT,
      recipientTenantId: RECIPIENT_TENANT,
      name: "x.txt",
      mimeType: "text/plain",
      plaintext: "hi",
      expiresInMs: 60_000,
    };
    await expect(
      svc.create({ ...base, senderDeviceId: "" }, SENDER),
    ).rejects.toBeInstanceOf(ArtifactInvalidGrantError);
    await expect(
      svc.create({ ...base, senderTenantId: "" }, SENDER),
    ).rejects.toBeInstanceOf(ArtifactInvalidGrantError);
    await expect(
      svc.create({ ...base, recipientDeviceId: "" }, SENDER),
    ).rejects.toBeInstanceOf(ArtifactInvalidGrantError);
    await expect(
      svc.create({ ...base, recipientTenantId: "" }, SENDER),
    ).rejects.toBeInstanceOf(ArtifactInvalidGrantError);
    await expect(
      svc.create({ ...base, name: "" }, SENDER),
    ).rejects.toBeInstanceOf(ArtifactInvalidGrantError);
    await expect(
      svc.create({ ...base, plaintext: "" }, SENDER),
    ).rejects.toBeInstanceOf(ArtifactInvalidGrantError);
    await expect(
      svc.create({ ...base, expiresInMs: 0 }, SENDER),
    ).rejects.toBeInstanceOf(ArtifactInvalidGrantError);
  });

  test("requires the actor to be the sender device", async () => {
    const svc = serviceAt(new Date("2026-01-01T00:00:00Z"));
    await expect(
      svc.create(
        {
          senderDeviceId: SENDER,
          senderTenantId: SENDER_TENANT,
          recipientDeviceId: RECIPIENT,
          recipientTenantId: RECIPIENT_TENANT,
          name: "x.txt",
          mimeType: "text/plain",
          plaintext: "hi",
          expiresInMs: 60_000,
        },
        "someone-else",
      ),
    ).rejects.toBeInstanceOf(ArtifactUnauthorizedError);
  });

  test("refuses sender and recipient being the same device and tenant", async () => {
    const svc = serviceAt(new Date("2026-01-01T00:00:00Z"));
    await expect(
      svc.create(
        {
          senderDeviceId: SENDER,
          senderTenantId: SENDER_TENANT,
          recipientDeviceId: SENDER,
          recipientTenantId: SENDER_TENANT,
          name: "x.txt",
          mimeType: "text/plain",
          plaintext: "hi",
          expiresInMs: 60_000,
        },
        SENDER,
      ),
    ).rejects.toBeInstanceOf(ArtifactInvalidGrantError);
  });

  test("enforces a per-sender quota", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue, { quota: { maxPerSender: 1 } });
    await createArtifact(svc, nowValue);
    await expect(createArtifact(svc, nowValue)).rejects.toBeInstanceOf(
      ArtifactQuotaError,
    );
  });
});

describe("inspect", () => {
  test("returns metadata only for the sender and the recipient", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue);
    const { descriptor } = await createArtifact(svc, nowValue);

    const bySender = await svc.inspect(descriptor.id, SENDER);
    expect(bySender.id).toBe(descriptor.id);
    expect(bySender.checksum).toBe(descriptor.checksum);
    expect(bySender.senderDeviceId).toBe(SENDER);

    const byRecipient = await svc.inspect(descriptor.id, RECIPIENT);
    expect(byRecipient.recipientDeviceId).toBe(RECIPIENT);

    // Neither party learns the plaintext or the key from inspect.
    expect((bySender as { plaintext?: unknown }).plaintext).toBeUndefined();
    expect((byRecipient as { key?: unknown }).key).toBeUndefined();
  });

  test("refuses any other actor", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue);
    const { descriptor } = await createArtifact(svc, nowValue);
    await expect(
      svc.inspect(descriptor.id, "device-stranger"),
    ).rejects.toBeInstanceOf(ArtifactUnauthorizedError);
  });

  test("refuses a missing artifact", async () => {
    const svc = serviceAt(new Date("2026-01-01T00:00:00Z"));
    await expect(
      svc.inspect("artifact_does_not_exist", SENDER),
    ).rejects.toBeInstanceOf(ArtifactNotFoundError);
  });
});

describe("receive", () => {
  test("decrypts and returns the plaintext, verifying the checksum, then receives and revokes", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue);
    const { descriptor, key } = await createArtifact(svc, nowValue);

    const received = await svc.receive(descriptor.id, RECIPIENT, key);
    expect(received).toBe(PLAINTEXT);

    const inspected = await svc.inspect(descriptor.id, SENDER);
    expect(inspected.receivedAt).not.toBeNull();
    expect(inspected.revokedAt).not.toBeNull();
  });

  test("refuses a wrong decryption key", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue);
    const { descriptor } = await createArtifact(svc, nowValue);
    await expect(
      svc.receive(descriptor.id, RECIPIENT, "not-the-key"),
    ).rejects.toBeInstanceOf(ArtifactInvalidGrantError);
  });

  test("refuses anyone but the recipient", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue);
    const { descriptor, key } = await createArtifact(svc, nowValue);
    await expect(
      svc.receive(descriptor.id, SENDER, key),
    ).rejects.toBeInstanceOf(ArtifactUnauthorizedError);
    await expect(
      svc.receive(descriptor.id, "device-stranger", key),
    ).rejects.toBeInstanceOf(ArtifactUnauthorizedError);
  });

  test("refuses an expired grant", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue);
    const { descriptor, key } = await createArtifact(svc, nowValue);
    advance(nowValue, 10 * 60_000); // past the five-minute expiry
    await expect(
      svc.receive(descriptor.id, RECIPIENT, key),
    ).rejects.toBeInstanceOf(ArtifactExpiredError);
  });

  test("refuses a revoked grant", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue);
    const { descriptor, key } = await createArtifact(svc, nowValue);
    await svc.revoke(descriptor.id, SENDER);
    await expect(
      svc.receive(descriptor.id, RECIPIENT, key),
    ).rejects.toBeInstanceOf(ArtifactRevokedError);
  });

  test("is single-use: a second receive is refused", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue);
    const { descriptor, key } = await createArtifact(svc, nowValue);
    await svc.receive(descriptor.id, RECIPIENT, key);
    await expect(
      svc.receive(descriptor.id, RECIPIENT, key),
    ).rejects.toBeInstanceOf(ArtifactAlreadyReceivedError);
  });

  test("refuses a missing artifact", async () => {
    const svc = serviceAt(new Date("2026-01-01T00:00:00Z"));
    await expect(
      svc.receive("artifact_does_not_exist", RECIPIENT, "key"),
    ).rejects.toBeInstanceOf(ArtifactNotFoundError);
  });
});

describe("revoke", () => {
  test("lets the sender revoke a live grant", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue);
    const { descriptor, key } = await createArtifact(svc, nowValue);
    await svc.revoke(descriptor.id, SENDER);
    await expect(
      svc.receive(descriptor.id, RECIPIENT, key),
    ).rejects.toBeInstanceOf(ArtifactRevokedError);
  });

  test("refuses anyone but the sender", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue);
    const { descriptor } = await createArtifact(svc, nowValue);
    await expect(svc.revoke(descriptor.id, RECIPIENT)).rejects.toBeInstanceOf(
      ArtifactUnauthorizedError,
    );
  });

  test("refuses revoking an already received artifact", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue);
    const { descriptor, key } = await createArtifact(svc, nowValue);
    await svc.receive(descriptor.id, RECIPIENT, key);
    await expect(svc.revoke(descriptor.id, SENDER)).rejects.toBeInstanceOf(
      ArtifactAlreadyReceivedError,
    );
  });

  test("refuses revoking an already revoked artifact", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue);
    const { descriptor } = await createArtifact(svc, nowValue);
    await svc.revoke(descriptor.id, SENDER);
    await expect(svc.revoke(descriptor.id, SENDER)).rejects.toBeInstanceOf(
      ArtifactRevokedError,
    );
  });

  test("refuses a missing artifact", async () => {
    const svc = serviceAt(new Date("2026-01-01T00:00:00Z"));
    await expect(
      svc.revoke("artifact_does_not_exist", SENDER),
    ).rejects.toBeInstanceOf(ArtifactNotFoundError);
  });
});

describe("quota and expiry", () => {
  test("quotaRemaining counts only active grants", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue, { quota: { maxPerSender: 2 } });
    expect(await svc.quotaRemaining(SENDER, SENDER_TENANT)).toBe(2);
    await createArtifact(svc, nowValue);
    expect(await svc.quotaRemaining(SENDER, SENDER_TENANT)).toBe(1);
    await createArtifact(svc, nowValue);
    expect(await svc.quotaRemaining(SENDER, SENDER_TENANT)).toBe(0);
    // A revoked grant no longer counts toward the sender's quota.
    const first = await svc.listActive(SENDER, SENDER_TENANT);
    await svc.revoke(first[0].id, SENDER);
    expect(await svc.quotaRemaining(SENDER, SENDER_TENANT)).toBe(1);
  });

  test("an expired grant is not active and not listed", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue);
    const { descriptor } = await createArtifact(svc, nowValue);
    advance(nowValue, 10 * 60_000);
    const active = await svc.listActive(SENDER, SENDER_TENANT);
    expect(active.map((row) => row.id)).not.toContain(descriptor.id);
    const inspected = await svc.inspect(descriptor.id, SENDER);
    expect(inspected.expiresAt.getTime()).toBeLessThan(nowValue.getTime());
  });

  test("another sender's quota is independent", async () => {
    const nowValue = new Date("2026-01-01T00:00:00Z");
    const svc = serviceAt(nowValue, { quota: { maxPerSender: 1 } });
    await createArtifact(svc, nowValue);
    await expect(
      svc.create(
        {
          senderDeviceId: "device-other",
          senderTenantId: SENDER_TENANT,
          recipientDeviceId: RECIPIENT,
          recipientTenantId: RECIPIENT_TENANT,
          name: "x.txt",
          mimeType: "text/plain",
          plaintext: "other",
          expiresInMs: 60_000,
        },
        "device-other",
      ),
    ).resolves.toBeDefined();
  });
});
