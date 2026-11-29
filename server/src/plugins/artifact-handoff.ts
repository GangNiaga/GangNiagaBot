/**
 * Cross-device artifact handoff.
 *
 * One person's device hands a temporary encrypted artifact to another person's device, across
 * tenants. The service holds exactly one ciphertext per artifact and never the plaintext or the
 * decryption key. The key is returned to the sender at create time and presented by the recipient
 * at receive time, so there is no hidden cloud copy and nothing is stored twice.
 *
 * Grants expire, are single-use (receive revokes the grant), can be revoked by the sender, and are
 * bounded by a per-sender quota.
 *
 * Encryption reuses the AES-GCM envelope from `credentials.ts` so one construction of encrypted
 * bytes is shared across the server instead of a second one appearing beside it.
 */
import { createHash, randomBytes } from "node:crypto";
import { decryptSecret, encryptSecret } from "../credentials";

export const ARTIFACT_KIND = "artifact";

export const DEFAULT_QUOTA_PER_SENDER = 25;

export type ArtifactStatus = "active" | "expired" | "received" | "revoked";

export interface ArtifactDescriptor {
  readonly id: string;
  readonly senderDeviceId: string;
  readonly senderTenantId: string;
  readonly recipientDeviceId: string;
  readonly recipientTenantId: string;
  readonly name: string;
  readonly mimeType: string;
  readonly size: number;
  readonly checksum: string;
  readonly expiresAt: Date;
  readonly createdAt: Date;
  readonly revokedAt: Date | null;
  readonly receivedAt: Date | null;
}

export interface CreateArtifactInput {
  readonly senderDeviceId: string;
  readonly senderTenantId: string;
  readonly recipientDeviceId: string;
  readonly recipientTenantId: string;
  readonly name: string;
  readonly mimeType: string;
  readonly plaintext: string;
  readonly expiresInMs: number;
}

export interface ArtifactHandoffOptions {
  readonly now?: () => Date;
  readonly quota?: { readonly maxPerSender: number };
}

export interface ArtifactHandoffService {
  create: (
    input: CreateArtifactInput,
    actorId: string,
  ) => Promise<{ descriptor: ArtifactDescriptor; key: string }>;
  inspect: (id: string, actorId: string) => Promise<ArtifactDescriptor>;
  receive: (id: string, actorId: string, key: string) => Promise<string>;
  revoke: (id: string, actorId: string) => Promise<void>;
  listActive: (
    senderDeviceId: string,
    senderTenantId: string,
  ) => Promise<ArtifactDescriptor[]>;
  quotaRemaining: (
    senderDeviceId: string,
    senderTenantId: string,
  ) => Promise<number>;
}

export class ArtifactNotFoundError extends Error {
  constructor() {
    super("Artifact not found.");
    this.name = "ArtifactNotFoundError";
  }
}

export class ArtifactExpiredError extends Error {
  constructor() {
    super("Artifact grant has expired.");
    this.name = "ArtifactExpiredError";
  }
}

export class ArtifactRevokedError extends Error {
  constructor() {
    super("Artifact grant was revoked.");
    this.name = "ArtifactRevokedError";
  }
}

export class ArtifactAlreadyReceivedError extends Error {
  constructor() {
    super("Artifact was already received.");
    this.name = "ArtifactAlreadyReceivedError";
  }
}

export class ArtifactUnauthorizedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ArtifactUnauthorizedError";
  }
}

export class ArtifactInvalidGrantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ArtifactInvalidGrantError";
  }
}

export class ArtifactQuotaError extends Error {
  constructor() {
    super("Sender artifact quota reached.");
    this.name = "ArtifactQuotaError";
  }
}

interface ArtifactRow {
  readonly id: string;
  readonly senderDeviceId: string;
  readonly senderTenantId: string;
  readonly recipientDeviceId: string;
  readonly recipientTenantId: string;
  readonly name: string;
  readonly mimeType: string;
  readonly size: number;
  readonly checksum: string;
  /** One AES-GCM envelope per artifact; the plaintext and the key are never stored. */
  readonly encryptedValue: string;
  readonly expiresAt: Date;
  readonly createdAt: Date;
  receivedAt: Date | null;
  revokedAt: Date | null;
}

function descriptorOf(row: ArtifactRow): ArtifactDescriptor {
  return {
    id: row.id,
    senderDeviceId: row.senderDeviceId,
    senderTenantId: row.senderTenantId,
    recipientDeviceId: row.recipientDeviceId,
    recipientTenantId: row.recipientTenantId,
    name: row.name,
    mimeType: row.mimeType,
    size: row.size,
    checksum: row.checksum,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
    revokedAt: row.revokedAt,
    receivedAt: row.receivedAt,
  };
}

function statusOf(row: ArtifactRow, at: Date): ArtifactStatus {
  if (row.receivedAt !== null) return "received";
  if (row.revokedAt !== null) return "revoked";
  if (row.expiresAt.getTime() <= at.getTime()) return "expired";
  return "active";
}

export function createArtifactHandoffService(
  options: ArtifactHandoffOptions = {},
): ArtifactHandoffService {
  const now = options.now ?? (() => new Date());
  const maxPerSender = options.quota?.maxPerSender ?? DEFAULT_QUOTA_PER_SENDER;
  const rows = new Map<string, ArtifactRow>();

  async function activeCount(
    senderDeviceId: string,
    senderTenantId: string,
  ): Promise<number> {
    const at = now();
    let count = 0;
    for (const row of rows.values()) {
      if (row.senderDeviceId !== senderDeviceId) continue;
      if (row.senderTenantId !== senderTenantId) continue;
      if (statusOf(row, at) === "active") count += 1;
    }
    return count;
  }

  return {
    async create(input, actorId) {
      const caller = actorId?.trim() ?? "";
      if (!caller) {
        throw new ArtifactUnauthorizedError(
          "An authenticated sender is required.",
        );
      }
      const senderDeviceId = input.senderDeviceId.trim();
      const senderTenantId = input.senderTenantId.trim();
      const recipientDeviceId = input.recipientDeviceId.trim();
      const recipientTenantId = input.recipientTenantId.trim();
      if (!senderDeviceId) {
        throw new ArtifactInvalidGrantError("senderDeviceId is required.");
      }
      if (!senderTenantId) {
        throw new ArtifactInvalidGrantError("senderTenantId is required.");
      }
      if (!recipientDeviceId) {
        throw new ArtifactInvalidGrantError("recipientDeviceId is required.");
      }
      if (!recipientTenantId) {
        throw new ArtifactInvalidGrantError("recipientTenantId is required.");
      }
      if (!input.name || !input.name.trim()) {
        throw new ArtifactInvalidGrantError("name is required.");
      }
      if (!input.mimeType || !input.mimeType.trim()) {
        throw new ArtifactInvalidGrantError("mimeType is required.");
      }
      if (!input.plaintext || input.plaintext.length === 0) {
        throw new ArtifactInvalidGrantError("plaintext is required.");
      }
      if (!input.expiresInMs || input.expiresInMs <= 0) {
        throw new ArtifactInvalidGrantError("expiresInMs must be positive.");
      }
      if (caller !== senderDeviceId) {
        throw new ArtifactUnauthorizedError(
          "Only the sender device may create an artifact.",
        );
      }
      if (
        senderDeviceId === recipientDeviceId &&
        senderTenantId === recipientTenantId
      ) {
        throw new ArtifactInvalidGrantError(
          "Sender and recipient must differ.",
        );
      }

      if ((await activeCount(senderDeviceId, senderTenantId)) >= maxPerSender) {
        throw new ArtifactQuotaError();
      }

      const at = now();
      const expiresAt = new Date(at.getTime() + input.expiresInMs);
      // One fresh key per artifact. It is returned to the sender and never written to the store.
      const key = Buffer.from(randomBytes(32)).toString("base64");
      const encryptedValue = await encryptSecret(key, input.plaintext);
      const checksum = createHash("sha256")
        .update(input.plaintext)
        .digest("hex");
      const id = `artifact_${randomBytes(8).toString("hex")}`;

      const row: ArtifactRow = {
        id,
        senderDeviceId,
        senderTenantId,
        recipientDeviceId,
        recipientTenantId,
        name: input.name.trim(),
        mimeType: input.mimeType.trim(),
        size: Buffer.byteLength(input.plaintext, "utf8"),
        checksum,
        encryptedValue,
        expiresAt,
        createdAt: at,
        receivedAt: null,
        revokedAt: null,
      };
      rows.set(id, row);

      return { descriptor: descriptorOf(row), key };
    },

    async inspect(id, actorId) {
      const row = rows.get(id);
      if (!row) throw new ArtifactNotFoundError();
      const caller = actorId?.trim() ?? "";
      if (caller !== row.senderDeviceId && caller !== row.recipientDeviceId) {
        throw new ArtifactUnauthorizedError(
          "Only the sender or recipient may inspect an artifact.",
        );
      }
      return descriptorOf(row);
    },

    async receive(id, actorId, key) {
      const row = rows.get(id);
      if (!row) throw new ArtifactNotFoundError();
      const caller = actorId?.trim() ?? "";
      if (caller !== row.recipientDeviceId) {
        throw new ArtifactUnauthorizedError(
          "Only the recipient device may receive an artifact.",
        );
      }
      const at = now();
      const status = statusOf(row, at);
      if (status === "received") throw new ArtifactAlreadyReceivedError();
      if (status === "revoked") throw new ArtifactRevokedError();
      if (status === "expired") throw new ArtifactExpiredError();

      let plaintext: string;
      try {
        plaintext = await decryptSecret(key, row.encryptedValue);
      } catch {
        throw new ArtifactInvalidGrantError(
          "The decryption key did not unlock this artifact.",
        );
      }
      const actual = createHash("sha256").update(plaintext).digest("hex");
      if (actual !== row.checksum) {
        throw new ArtifactInvalidGrantError(
          "The artifact content did not match its checksum.",
        );
      }

      row.receivedAt = at;
      row.revokedAt = at;
      return plaintext;
    },

    async revoke(id, actorId) {
      const row = rows.get(id);
      if (!row) throw new ArtifactNotFoundError();
      const caller = actorId?.trim() ?? "";
      if (caller !== row.senderDeviceId) {
        throw new ArtifactUnauthorizedError(
          "Only the sender device may revoke an artifact.",
        );
      }
      const at = now();
      const status = statusOf(row, at);
      if (status === "received") throw new ArtifactAlreadyReceivedError();
      if (status === "revoked") throw new ArtifactRevokedError();
      row.revokedAt = at;
    },

    async listActive(senderDeviceId, senderTenantId) {
      const at = now();
      const out: ArtifactDescriptor[] = [];
      for (const row of rows.values()) {
        if (row.senderDeviceId !== senderDeviceId) continue;
        if (row.senderTenantId !== senderTenantId) continue;
        if (statusOf(row, at) === "active") out.push(descriptorOf(row));
      }
      return out;
    },

    async quotaRemaining(senderDeviceId, senderTenantId) {
      const used = await activeCount(senderDeviceId, senderTenantId);
      return Math.max(0, maxPerSender - used);
    },
  };
}
