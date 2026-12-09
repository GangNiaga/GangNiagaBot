// Extracted from server/src/index.ts — Fix 6 module split
// Auth subsystem setup

import { createAuditStore } from "./audit";
import { createEntra, withEntraBearer } from "./auth/entra";
import type { AuthService, RoleRepository } from "./auth/guards";
import { createIdentityProviderStore } from "./auth/identity-provider-store";
import { createAuth } from "./auth/index";
import { createOrganizationAuth } from "./auth/organization";
import { organizationUserStore } from "./auth/organization-store";
import type { DeploymentConfig } from "./config";
import type { Database } from "./db/client";
import type { createPeopleStore } from "./people/store";
import type { createRecorderExtension } from "./recorder/wiring";
import { createRequestActor } from "./request-actor";

export interface AuthParams {
  config: DeploymentConfig;
  database: Database;
  peopleStore: ReturnType<typeof createPeopleStore>;
  roleRepository: RoleRepository;
  getRecorderExtension: () => ReturnType<typeof createRecorderExtension>;
}

export interface AuthResult {
  identityProviderStore: ReturnType<typeof createIdentityProviderStore>;
  signInAuditStore: ReturnType<typeof createAuditStore>;
  organizationAuth: ReturnType<typeof createOrganizationAuth> | undefined;
  betterAuth: ReturnType<typeof createAuth> | undefined;
  entra: ReturnType<typeof createEntra> | undefined;
  auth: AuthService | undefined;
  resolveRequestActor: ReturnType<
    typeof createRequestActor
  >["resolveRequestActor"];
  identifyUser: ReturnType<typeof createRequestActor>["identifyUser"];
  identifyActor: ReturnType<typeof createRequestActor>["identifyActor"];
  signOutRecorders: (userId: string, ending: string) => Promise<void>;
}

export function setupAuth(params: AuthParams): AuthResult {
  const {
    config,
    database,
    peopleStore,
    roleRepository,
    getRecorderExtension,
  } = params;

  const identityProviderStore = createIdentityProviderStore(database);

  const signInAuditStore = createAuditStore(database);

  const signOutRecorders = async (userId: string, ending: string) =>
    await getRecorderExtension().signOut(userId, ending);

  const organizationAuth = config.organizationAuthUrl
    ? createOrganizationAuth({
        authorityUrl: config.organizationAuthUrl,
        materializeUser: organizationUserStore(database),
        signOutRecorders,
      })
    : undefined;

  // entra is set up after betterAuth via forward reference pattern
  let entra: ReturnType<typeof createEntra> | undefined;

  const betterAuth =
    !organizationAuth && config.auth
      ? createAuth(
          config,
          database,
          (email) => peopleStore.isRevoked(email),
          signInAuditStore,
          {
            signOutRecorders,
            vouchesForMicrosoftToken: (token: string): boolean =>
              entra?.vouches(token) ?? false,
          },
        )
      : undefined;

  entra =
    betterAuth && config.auth?.microsoft
      ? createEntra({
          microsoft: config.auth.microsoft,
          authConfig: config.auth,
          auth: betterAuth,
          database,
          isRevoked: (email) => peopleStore.isRevoked(email),
        })
      : undefined;

  const auth: AuthService | undefined =
    organizationAuth ??
    (betterAuth && entra ? withEntraBearer(betterAuth, entra) : betterAuth);

  const { resolveRequestActor, identifyUser, identifyActor } =
    createRequestActor({
      singleUser: config.singleUser,
      resolveRecorder: (request: Request) =>
        getRecorderExtension().resolve(request),
      getSession: async (headers: Headers) =>
        (await auth?.api.getSession({ headers })) ?? null,
      rolesForUser: (id: string) => roleRepository.rolesForUser(id),
    });

  return {
    identityProviderStore,
    signInAuditStore,
    organizationAuth,
    betterAuth,
    entra,
    auth,
    resolveRequestActor,
    identifyUser,
    identifyActor,
    signOutRecorders,
  };
}
