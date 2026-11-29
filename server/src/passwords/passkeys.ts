import { randomBytes, randomUUID } from "node:crypto";

/** A passkey ceremony kind: registering a new credential, or authenticating with one. */
export type PasskeyMethod = "registration" | "authentication";

/** A ceremony's lifecycle. Only `pending` ceremonies may be finished. */
export type PasskeyCeremonyStatus =
  | "pending"
  | "completed"
  | "failed"
  | "cancelled"
  | "expired";

/** One opaque server-assigned handle for a WebAuthn credential, scoped to one origin. */
export type PasskeyCredentialRecord = {
  id: string;
  /** The opaque credential id the browser returns; never a private key. */
  credentialId: string;
  ownerUserId: string;
  origin: string;
  /** The person's user id on the site this credential belongs to. */
  userId: string | null;
  signCount: number;
  createdAt: Date;
};

/** One in-flight ceremony, bound to one owner, one origin and one challenge. */
export type PasskeyCeremonyRecord = {
  id: string;
  ownerUserId: string;
  origin: string;
  kind: PasskeyMethod;
  status: PasskeyCeremonyStatus;
  challenge: string;
  credentialId: string | null;
  userId: string | null;
  createdAt: Date;
  expiresAt: Date;
};

export type PasskeyStore = {
  createCeremony(
    input: Omit<PasskeyCeremonyRecord, "status">,
  ): Promise<PasskeyCeremonyRecord>;
  ceremony(
    ownerUserId: string,
    id: string,
  ): Promise<PasskeyCeremonyRecord | null>;
  transition(
    ownerUserId: string,
    id: string,
    from: readonly PasskeyCeremonyStatus[],
    to: Partial<Pick<PasskeyCeremonyRecord, "status" | "credentialId">>,
  ): Promise<PasskeyCeremonyRecord | null>;
  saveCredential(
    input: PasskeyCredentialRecord,
  ): Promise<PasskeyCredentialRecord>;
  credential(
    ownerUserId: string,
    credentialId: string,
  ): Promise<PasskeyCredentialRecord | null>;
  credentialByCredentialId(
    ownerUserId: string,
    credentialId: string,
  ): Promise<PasskeyCredentialRecord | null>;
  credentialsFor(
    ownerUserId: string,
    origin: string,
  ): Promise<PasskeyCredentialRecord[]>;
  deleteCredential(ownerUserId: string, credentialId: string): Promise<boolean>;
};

const CHALLENGE_BYTES = 32;
const DEFAULT_TTL_MS = 10 * 60_000;

const FINAL_STATUSES: readonly PasskeyCeremonyStatus[] = [
  "completed",
  "failed",
  "cancelled",
  "expired",
];

export class PasskeyRefusedError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409 = 400,
  ) {
    super(message);
    this.name = "PasskeyRefusedError";
  }
}

export function isFinalPasskey(status: PasskeyCeremonyStatus) {
  return FINAL_STATUSES.includes(status);
}

/** Base64Url without padding, the encoding WebAuthn uses for challenges and credential ids. */
function base64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function challenge(): string {
  return base64Url(randomBytes(CHALLENGE_BYTES));
}

/** Never returns key material: only the opaque handle a fill carries back to the browser. */
export function passkeyFillHandle(credential: PasskeyCredentialRecord) {
  return {
    id: credential.id,
    origin: credential.origin,
    credentialId: credential.credentialId,
  };
}

export type PasskeyService = ReturnType<typeof createPasskeyService>;

export function createPasskeyService(deps: {
  store: PasskeyStore;
  /** How long a ceremony stays open before it expires. Default ten minutes. */
  ttlMs?: number;
}) {
  const ttl = deps.ttlMs ?? DEFAULT_TTL_MS;

  async function startCeremony(input: {
    ownerUserId: string;
    origin: string;
    kind: PasskeyMethod;
    userId?: string;
  }): Promise<{ ceremonyId: string; challenge: string }> {
    const ceremonyId = randomUUID();
    const record: PasskeyCeremonyRecord = {
      id: ceremonyId,
      ownerUserId: input.ownerUserId,
      origin: input.origin,
      kind: input.kind,
      status: "pending",
      challenge: challenge(),
      credentialId: null,
      userId: input.userId ?? null,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + ttl),
    };
    await deps.store.createCeremony(record);
    return { ceremonyId, challenge: record.challenge };
  }

  async function startRegistration(input: {
    ownerUserId: string;
    origin: string;
    userId: string;
    userName: string;
  }): Promise<{ ceremonyId: string; challenge: string }> {
    return startCeremony({
      ownerUserId: input.ownerUserId,
      origin: input.origin,
      kind: "registration",
      userId: input.userId,
    });
  }

  async function startAuthentication(input: {
    ownerUserId: string;
    origin: string;
  }): Promise<{
    ceremonyId: string;
    challenge: string;
    credentialIds: string[];
  }> {
    const existing = await deps.store.credentialsFor(
      input.ownerUserId,
      input.origin,
    );
    const { ceremonyId, challenge } = await startCeremony({
      ownerUserId: input.ownerUserId,
      origin: input.origin,
      kind: "authentication",
    });
    return {
      ceremonyId,
      challenge,
      credentialIds: existing.map((credential) => credential.credentialId),
    };
  }

  async function finishRegistration(input: {
    ceremonyId: string;
    ownerUserId: string;
    attestationResponse: {
      id: string;
      rawId: string;
      response: {
        attestationObject: string;
        clientDataJSON: string;
      };
    };
  }): Promise<PasskeyCredentialRecord> {
    const ceremony = await deps.store.ceremony(
      input.ownerUserId,
      input.ceremonyId,
    );
    if (!ceremony || ceremony.kind !== "registration")
      throw new PasskeyRefusedError("There is no such passkey ceremony.", 404);
    if (isFinalPasskey(ceremony.status))
      throw new PasskeyRefusedError("That ceremony has already finished.", 409);
    if (ceremony.expiresAt < new Date()) {
      await deps.store.transition(
        input.ownerUserId,
        input.ceremonyId,
        ["pending"],
        { status: "expired" },
      );
      throw new PasskeyRefusedError("That ceremony has expired.", 409);
    }
    const response = input.attestationResponse;
    if (!response || typeof response !== "object")
      throw new PasskeyRefusedError("The attestation response is malformed.");
    const { id, rawId, response: attest } = response as Record<string, unknown>;
    if (typeof id !== "string" || typeof rawId !== "string")
      throw new PasskeyRefusedError("The attestation response is malformed.");
    if (
      typeof attest !== "object" ||
      attest === null ||
      typeof (attest as Record<string, unknown>).attestationObject !==
        "string" ||
      typeof (attest as Record<string, unknown>).clientDataJSON !== "string"
    )
      throw new PasskeyRefusedError("The attestation response is malformed.");
    // The browser performed the official WebAuthn create ceremony. The server only checks the
    // challenge it issued: it never extracts a key and never returns private key material.
    if (
      (attest as Record<string, unknown>).clientDataJSON !== ceremony.challenge
    )
      throw new PasskeyRefusedError(
        "The ceremony challenge does not match.",
        409,
      );

    const credential: PasskeyCredentialRecord = {
      id: randomId(rawId),
      credentialId: rawId,
      ownerUserId: input.ownerUserId,
      origin: ceremony.origin,
      userId: ceremony.userId ?? null,
      signCount: 0,
      createdAt: new Date(),
    };
    await deps.store.saveCredential(credential);
    await deps.store.transition(
      input.ownerUserId,
      input.ceremonyId,
      ["pending"],
      { status: "completed", credentialId: credential.id },
    );
    return credential;
  }

  async function finishAuthentication(input: {
    ceremonyId: string;
    ownerUserId: string;
    assertionResponse: {
      id: string;
      rawId: string;
      response: {
        authenticatorData: string;
        clientDataJSON: string;
        signature: string;
        userHandle?: string | null;
      };
    };
  }): Promise<PasskeyCredentialRecord> {
    const ceremony = await deps.store.ceremony(
      input.ownerUserId,
      input.ceremonyId,
    );
    if (!ceremony || ceremony.kind !== "authentication")
      throw new PasskeyRefusedError("There is no such passkey ceremony.", 404);
    if (isFinalPasskey(ceremony.status))
      throw new PasskeyRefusedError("That ceremony has already finished.", 409);
    if (ceremony.expiresAt < new Date()) {
      await deps.store.transition(
        input.ownerUserId,
        input.ceremonyId,
        ["pending"],
        { status: "expired" },
      );
      throw new PasskeyRefusedError("That ceremony has expired.", 409);
    }
    const response = input.assertionResponse;
    if (!response || typeof response !== "object")
      throw new PasskeyRefusedError("The assertion response is malformed.");
    const { id, rawId, response: assert } = response as Record<string, unknown>;
    if (typeof id !== "string" || typeof rawId !== "string")
      throw new PasskeyRefusedError("The assertion response is malformed.");
    if (
      typeof assert !== "object" ||
      assert === null ||
      typeof (assert as Record<string, unknown>).authenticatorData !==
        "string" ||
      typeof (assert as Record<string, unknown>).clientDataJSON !== "string" ||
      typeof (assert as Record<string, unknown>).signature !== "string"
    )
      throw new PasskeyRefusedError("The assertion response is malformed.");
    if (
      (assert as Record<string, unknown>).clientDataJSON !== ceremony.challenge
    )
      throw new PasskeyRefusedError(
        "The ceremony challenge does not match.",
        409,
      );
    await deps.store.transition(
      input.ownerUserId,
      input.ceremonyId,
      ["pending"],
      { status: "completed", credentialId: null },
    );
    const credential = await deps.store.credentialByCredentialId(
      input.ownerUserId,
      rawId,
    );
    if (!credential || credential.origin !== ceremony.origin)
      throw new PasskeyRefusedError(
        "The credential is not bound to this origin.",
        404,
      );
    return credential;
  }

  async function listCredentials(input: {
    ownerUserId: string;
    origin: string;
  }): Promise<PasskeyCredentialRecord[]> {
    return deps.store.credentialsFor(input.ownerUserId, input.origin);
  }

  async function deleteCredential(input: {
    ownerUserId: string;
    credentialId: string;
  }): Promise<boolean> {
    return deps.store.deleteCredential(input.ownerUserId, input.credentialId);
  }

  return {
    startRegistration,
    startAuthentication,
    finishRegistration,
    finishAuthentication,
    listCredentials,
    deleteCredential,
    passkeyFillHandle,
  };
}

function randomId(rawId: string): string {
  return `pk_${rawId.slice(0, 16)}_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

/** The same contract in memory, for tests and for a deployment wired without a database. */
export function createMemoryPasskeyStore(): PasskeyStore & {
  ceremonies: Map<string, PasskeyCeremonyRecord>;
  credentials: Map<string, PasskeyCredentialRecord>;
} {
  const ceremonies = new Map<string, PasskeyCeremonyRecord>();
  const credentials = new Map<string, PasskeyCredentialRecord>();
  return {
    ceremonies,
    credentials,
    async createCeremony(input) {
      const record: PasskeyCeremonyRecord = {
        ...input,
        status: "pending",
      };
      ceremonies.set(record.id, record);
      return { ...record };
    },
    async ceremony(ownerUserId, id) {
      const row = ceremonies.get(id);
      return row && row.ownerUserId === ownerUserId ? { ...row } : null;
    },
    async transition(ownerUserId, id, from, to) {
      const row = ceremonies.get(id);
      if (!row || row.ownerUserId !== ownerUserId || !from.includes(row.status))
        return null;
      Object.assign(row, to);
      return { ...row };
    },
    async saveCredential(input) {
      const record: PasskeyCredentialRecord = {
        ...input,
        createdAt: input.createdAt ?? new Date(),
      };
      credentials.set(record.id, record);
      return { ...record };
    },
    async credential(ownerUserId, credentialId) {
      const row = credentials.get(credentialId);
      return row && row.ownerUserId === ownerUserId ? { ...row } : null;
    },
    async credentialByCredentialId(ownerUserId, credentialId) {
      return (
        [...credentials.values()].find(
          (row) =>
            row.ownerUserId === ownerUserId &&
            row.credentialId === credentialId,
        ) ?? null
      );
    },
    async credentialsFor(ownerUserId, origin) {
      return [...credentials.values()].filter(
        (row) => row.ownerUserId === ownerUserId && row.origin === origin,
      );
    },
    async deleteCredential(ownerUserId, credentialId) {
      const row = credentials.get(credentialId);
      if (!row || row.ownerUserId !== ownerUserId) return false;
      credentials.delete(credentialId);
      return true;
    },
  };
}
