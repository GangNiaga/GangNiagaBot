import { Hono, type MiddlewareHandler } from "hono";
import type { AppVariables } from "../auth/guards";
import { PasskeyRefusedError, type PasskeyService } from "./passkeys";

function readBody(request: Request): Promise<Record<string, unknown> | null> {
  return (async () => {
    const body = (await request.json().catch(() => null)) as unknown;
    return body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  })();
}

/** A body field that must be a short string, read without echoing it into an error. */
function field(
  body: Record<string, unknown> | null,
  name: string,
  { required = false, max = 4096 } = {},
): string | undefined {
  const value = body?.[name];
  if (value === undefined || value === null || value === "") {
    if (required) throw new PasskeyRefusedError(`${name} is required.`);
    return undefined;
  }
  if (typeof value !== "string" || value.length > max)
    throw new PasskeyRefusedError(
      `${name} must be text of at most ${max} characters.`,
    );
  return value;
}

/**
 * The passkey ceremony API, mounted at `/api/passkeys`.
 *
 * The browser performs the official WebAuthn ceremony (`navigator.credentials.create` for
 * registration, `navigator.credentials.get` for authentication). This server only issues
 * origin-scoped challenges, stores the opaque credential handle a fill carries back, and verifies
 * the challenge each ceremony returns. It never extracts or returns a private key.
 *
 * THE ERROR HANDLER NEVER RELAYS AN UNEXPECTED MESSAGE. Refusals are this module's own sentences;
 * everything else is one fixed line.
 */
export function createPasskeyRoutes(
  service: PasskeyService,
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>,
) {
  const routes = new Hono<{ Variables: AppVariables }>();
  routes.use("*", requireUser);
  routes.onError((error, context) => {
    if (error instanceof PasskeyRefusedError)
      return context.json({ error: error.message }, error.status);
    console.error(
      JSON.stringify({ type: "passkey-route-error", name: error.name }),
    );
    return context.json(
      { error: "The passkey ceremony could not be completed." },
      500,
    );
  });

  /** Begin a registration ceremony: the server issues an origin-scoped challenge. */
  routes.post("/register/start", async (context) => {
    const body = await readBody(context.req.raw);
    const origin = field(body, "origin", {
      required: true,
      max: 2048,
    }) as string;
    const userId = field(body, "userId", {
      required: true,
      max: 200,
    }) as string;
    const userName = field(body, "userName", { max: 200 });
    return context.json(
      await service.startRegistration({
        ownerUserId: context.var.actor.id,
        origin,
        userId,
        userName: userName ?? "",
      }),
      201,
    );
  });

  /** Finish a registration ceremony: the browser's attestation response is verified and the opaque handle is stored. */
  routes.post("/register/finish", async (context) => {
    const body = await readBody(context.req.raw);
    const ceremonyId = field(body, "ceremonyId", {
      required: true,
      max: 200,
    }) as string;
    const attestationResponse = body?.attestationResponse;
    if (!attestationResponse || typeof attestationResponse !== "object")
      throw new PasskeyRefusedError("The attestation response is required.");
    return context.json(
      await service.finishRegistration({
        ceremonyId,
        ownerUserId: context.var.actor.id,
        attestationResponse: attestationResponse as {
          id: string;
          rawId: string;
          response: { attestationObject: string; clientDataJSON: string };
        },
      }),
    );
  });

  /** Begin an authentication ceremony: the server issues a challenge and lists known credential ids for the origin. */
  routes.post("/authenticate/start", async (context) => {
    const body = await readBody(context.req.raw);
    const origin = field(body, "origin", {
      required: true,
      max: 2048,
    }) as string;
    return context.json(
      await service.startAuthentication({
        ownerUserId: context.var.actor.id,
        origin,
      }),
    );
  });

  /** Finish an authentication ceremony: the browser's assertion response is verified and the opaque handle is returned. */
  routes.post("/authenticate/finish", async (context) => {
    const body = await readBody(context.req.raw);
    const ceremonyId = field(body, "ceremonyId", {
      required: true,
      max: 200,
    }) as string;
    const assertionResponse = body?.assertionResponse;
    if (!assertionResponse || typeof assertionResponse !== "object")
      throw new PasskeyRefusedError("The assertion response is required.");
    return context.json(
      await service.finishAuthentication({
        ceremonyId,
        ownerUserId: context.var.actor.id,
        assertionResponse: assertionResponse as {
          id: string;
          rawId: string;
          response: {
            authenticatorData: string;
            clientDataJSON: string;
            signature: string;
            userHandle?: string | null;
          };
        },
      }),
    );
  });

  /** List the opaque handles (no credential id values) for this origin, offered only while the password manager is on. */
  routes.get("/list", async (context) => {
    const origin = context.req.query("origin");
    if (!origin || origin.length > 2048)
      throw new PasskeyRefusedError("origin is required.");
    return context.json(
      await service
        .listCredentials({ ownerUserId: context.var.actor.id, origin })
        .then((credentials) =>
          credentials.map((credential) => ({
            id: credential.id,
            origin: credential.origin,
            userId: credential.userId,
            createdAt: credential.createdAt,
          })),
        ),
    );
  });

  /** Delete an opaque handle owned by this person. */
  routes.delete("/:credentialId", async (context) => {
    const credentialId = context.req.param("credentialId");
    return context.json({
      deleted: await service.deleteCredential({
        ownerUserId: context.var.actor.id,
        credentialId,
      }),
    });
  });

  return routes;
}
