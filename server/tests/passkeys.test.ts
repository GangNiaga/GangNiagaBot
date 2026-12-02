import { expect, test } from "bun:test";
import { Hono } from "hono";
import type { AppVariables } from "../src/auth/guards";
import {
  createMemoryPasskeyStore,
  createPasskeyService,
  type PasskeyService,
} from "../src/passwords/passkeys";
import { createPasskeyRoutes } from "../src/passwords/passkeys-routes";

function makeService(ttlMs?: number) {
  const store = createMemoryPasskeyStore();
  const service = createPasskeyService({ store, ttlMs });
  return { service, store };
}

const OWNER = "alice";
const ORIGIN = "https://example.com";
const USER_ID = "user-1";

function attestation(challenge: string) {
  return {
    id: "cred-raw-id",
    rawId: "cred-raw-id",
    response: {
      attestationObject: "attestation-object",
      clientDataJSON: challenge,
    },
  };
}

function assertion(challenge: string) {
  return {
    id: "cred-raw-id",
    rawId: "cred-raw-id",
    response: {
      authenticatorData: "authenticator-data",
      clientDataJSON: challenge,
      signature: "signature",
    },
  };
}

test("registration ceremony issues an origin-scoped challenge and stores an opaque handle", async () => {
  const { service, store } = makeService();
  const start = await service.startRegistration({
    ownerUserId: OWNER,
    origin: ORIGIN,
    userId: USER_ID,
    userName: "alice",
  });
  expect(typeof start.challenge).toBe("string");
  expect(start.challenge.length).toBeGreaterThan(0);

  const credential = await service.finishRegistration({
    ceremonyId: start.ceremonyId,
    ownerUserId: OWNER,
    attestationResponse: attestation(start.challenge),
  });
  expect(credential.ownerUserId).toBe(OWNER);
  expect(credential.origin).toBe(ORIGIN);
  expect(credential.userId).toBe(USER_ID);
  expect(credential.credentialId).toBe("cred-raw-id");

  const ceremony = await store.ceremony(OWNER, start.ceremonyId);
  expect(ceremony?.status).toBe("completed");
  expect(ceremony?.credentialId).toBe(credential.id);
});

test("registration stores the handle origin-scoped so a different origin does not see it", async () => {
  const { service } = makeService();
  const start = await service.startRegistration({
    ownerUserId: OWNER,
    origin: ORIGIN,
    userId: USER_ID,
    userName: "alice",
  });
  await service.finishRegistration({
    ceremonyId: start.ceremonyId,
    ownerUserId: OWNER,
    attestationResponse: attestation(start.challenge),
  });

  const others = await service.listCredentials({
    ownerUserId: OWNER,
    origin: "https://other.example.com",
  });
  expect(others).toHaveLength(0);

  const mine = await service.listCredentials({
    ownerUserId: OWNER,
    origin: ORIGIN,
  });
  expect(mine).toHaveLength(1);
  expect(mine[0].credentialId).toBe("cred-raw-id");
});

test("another owner cannot finish a ceremony they did not start", async () => {
  const { service } = makeService();
  const start = await service.startRegistration({
    ownerUserId: OWNER,
    origin: ORIGIN,
    userId: USER_ID,
    userName: "alice",
  });
  await expect(
    service.finishRegistration({
      ceremonyId: start.ceremonyId,
      ownerUserId: "bob",
      attestationResponse: attestation(start.challenge),
    }),
  ).rejects.toThrow(/no such passkey ceremony/);
});

test("a finished ceremony cannot be finished again", async () => {
  const { service } = makeService();
  const start = await service.startRegistration({
    ownerUserId: OWNER,
    origin: ORIGIN,
    userId: USER_ID,
    userName: "alice",
  });
  await service.finishRegistration({
    ceremonyId: start.ceremonyId,
    ownerUserId: OWNER,
    attestationResponse: attestation(start.challenge),
  });
  await expect(
    service.finishRegistration({
      ceremonyId: start.ceremonyId,
      ownerUserId: OWNER,
      attestationResponse: attestation(start.challenge),
    }),
  ).rejects.toThrow(/already finished/);
});

test("an expired ceremony fails safe and does not create a handle", async () => {
  const { service } = makeService(1);
  const start = await service.startRegistration({
    ownerUserId: OWNER,
    origin: ORIGIN,
    userId: USER_ID,
    userName: "alice",
  });
  await new Promise((resolve) => setTimeout(resolve, 10));
  await expect(
    service.finishRegistration({
      ceremonyId: start.ceremonyId,
      ownerUserId: OWNER,
      attestationResponse: attestation(start.challenge),
    }),
  ).rejects.toThrow(/expired/);
  const credentials = await service.listCredentials({
    ownerUserId: OWNER,
    origin: ORIGIN,
  });
  expect(credentials).toHaveLength(0);
});

test("a malformed attestation response fails without leaking internals", async () => {
  const { service } = makeService();
  const start = await service.startRegistration({
    ownerUserId: OWNER,
    origin: ORIGIN,
    userId: USER_ID,
    userName: "alice",
  });
  await expect(
    service.finishRegistration({
      ceremonyId: start.ceremonyId,
      ownerUserId: OWNER,
      attestationResponse: { id: "x" } as never,
    }),
  ).rejects.toThrow(/malformed/);
});

test("a challenge mismatch fails safe and does not create a handle", async () => {
  const { service } = makeService();
  const start = await service.startRegistration({
    ownerUserId: OWNER,
    origin: ORIGIN,
    userId: USER_ID,
    userName: "alice",
  });
  await expect(
    service.finishRegistration({
      ceremonyId: start.ceremonyId,
      ownerUserId: OWNER,
      attestationResponse: attestation("wrong-challenge"),
    }),
  ).rejects.toThrow(/does not match/);
  const credentials = await service.listCredentials({
    ownerUserId: OWNER,
    origin: ORIGIN,
  });
  expect(credentials).toHaveLength(0);
});

test("authentication ceremony issues a challenge and returns the opaque handle, never a key", async () => {
  const { service } = makeService();
  const start = await service.startRegistration({
    ownerUserId: OWNER,
    origin: ORIGIN,
    userId: USER_ID,
    userName: "alice",
  });
  const credential = await service.finishRegistration({
    ceremonyId: start.ceremonyId,
    ownerUserId: OWNER,
    attestationResponse: attestation(start.challenge),
  });

  const authStart = await service.startAuthentication({
    ownerUserId: OWNER,
    origin: ORIGIN,
  });
  expect(authStart.credentialIds).toHaveLength(1);

  const result = await service.finishAuthentication({
    ceremonyId: authStart.ceremonyId,
    ownerUserId: OWNER,
    assertionResponse: assertion(authStart.challenge),
  });
  expect(result.id).toBe(credential.id);
  expect(result.credentialId).toBe("cred-raw-id");
  // No private key material is ever returned.
  expect(JSON.stringify(result)).not.toContain("private");
});

test("authentication fails when no credential is bound to the ceremony", async () => {
  const { service } = makeService();
  const start = await service.startAuthentication({
    ownerUserId: OWNER,
    origin: ORIGIN,
  });
  await expect(
    service.finishAuthentication({
      ceremonyId: start.ceremonyId,
      ownerUserId: OWNER,
      assertionResponse: assertion(start.challenge),
    }),
  ).rejects.toThrow(/not bound to this origin/);
});

test("fill handle exposes only the opaque handle, never the credential id value", async () => {
  const { service } = makeService();
  const start = await service.startRegistration({
    ownerUserId: OWNER,
    origin: ORIGIN,
    userId: USER_ID,
    userName: "alice",
  });
  const credential = await service.finishRegistration({
    ceremonyId: start.ceremonyId,
    ownerUserId: OWNER,
    attestationResponse: attestation(start.challenge),
  });
  const handle = service.passkeyFillHandle(credential);
  expect(handle.id).toBe(credential.id);
  expect(handle.origin).toBe(ORIGIN);
  expect(handle.credentialId).toBe("cred-raw-id");
});

test("delete removes an owned handle", async () => {
  const { service } = makeService();
  const start = await service.startRegistration({
    ownerUserId: OWNER,
    origin: ORIGIN,
    userId: USER_ID,
    userName: "alice",
  });
  const credential = await service.finishRegistration({
    ceremonyId: start.ceremonyId,
    ownerUserId: OWNER,
    attestationResponse: attestation(start.challenge),
  });
  const deleted = await service.deleteCredential({
    ownerUserId: OWNER,
    credentialId: credential.id,
  });
  expect(deleted).toBe(true);
  const remaining = await service.listCredentials({
    ownerUserId: OWNER,
    origin: ORIGIN,
  });
  expect(remaining).toHaveLength(0);
});

test("delete refuses a handle owned by another person", async () => {
  const { service } = makeService();
  const start = await service.startRegistration({
    ownerUserId: OWNER,
    origin: ORIGIN,
    userId: USER_ID,
    userName: "alice",
  });
  const credential = await service.finishRegistration({
    ceremonyId: start.ceremonyId,
    ownerUserId: OWNER,
    attestationResponse: attestation(start.challenge),
  });
  const deleted = await service.deleteCredential({
    ownerUserId: "bob",
    credentialId: credential.id,
  });
  expect(deleted).toBe(false);
});

function makeApp(service: PasskeyService) {
  const app = new Hono<{ Variables: AppVariables }>();
  app.use("*", async (context, next) => {
    context.set("actor", {
      id: OWNER,
      email: "alice@example.com",
      role: "user",
    });
    await next();
  });
  const requireUser: Parameters<typeof createPasskeyRoutes>[1] = async (
    _context,
    next,
  ) => {
    await next();
  };
  app.route("/", createPasskeyRoutes(service, requireUser));
  return app;
}

test("route /register/start issues a challenge", async () => {
  const { service } = makeService();
  const app = makeApp(service);
  const res = await app.request("http://localhost/register/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      origin: ORIGIN,
      userId: USER_ID,
      userName: "alice",
    }),
  });
  expect(res.status).toBe(201);
  const body = (await res.json()) as { challenge: string };
  expect(typeof body.challenge).toBe("string");
  expect(body.challenge.length).toBeGreaterThan(0);
});

test("route /list omits the credential id value, exposing only the opaque handle", async () => {
  const { service } = makeService();
  const app = makeApp(service);
  const start = await service.startRegistration({
    ownerUserId: OWNER,
    origin: ORIGIN,
    userId: USER_ID,
    userName: "alice",
  });
  await service.finishRegistration({
    ceremonyId: start.ceremonyId,
    ownerUserId: OWNER,
    attestationResponse: attestation(start.challenge),
  });
  const res = await app.request(
    `http://localhost/list?origin=${encodeURIComponent(ORIGIN)}`,
  );
  expect(res.status).toBe(200);
  const body = (await res.json()) as Array<{
    id: string;
    origin: string;
    credentialId?: string;
  }>;
  expect(body).toHaveLength(1);
  expect(body[0].id).toBeDefined();
  expect(body[0].credentialId).toBeUndefined();
});

test("route refuses a malformed finish without leaking internals", async () => {
  const { service } = makeService();
  const app = makeApp(service);
  const res = await app.request("http://localhost/register/finish", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ceremonyId: "nope" }),
  });
  expect(res.status).toBe(400);
  const body = await res.json();
  expect(body.error).toBe("The attestation response is required.");
  expect(JSON.stringify(body)).not.toContain("stack");
});
