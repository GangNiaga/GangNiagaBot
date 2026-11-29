import { randomUUID } from "node:crypto";
import type { Context, MiddlewareHandler } from "hono";
import { DEV_ACTOR } from "../auth/dev-actor";
import type { AppVariables, AuthenticatedActor } from "../auth/guards";
import {
  type OrganizationAuthorityVerification,
  organizationAuthority,
} from "../auth/organization";
import type { OrganizationCompanyBinding } from "../config";
import { isStrictLocalPreviewDatabaseUrl } from "../db/local-preview-guard";

export type AccessScope =
  | { kind: "personal"; ownerUserId: string }
  | { kind: "company"; companyId: string };

export type AccessContext = {
  actor: AuthenticatedActor;
  scope: AccessScope;
  requestId: string;
};

export type AuthorityVerification = OrganizationAuthorityVerification;

export type AccessDenialReason =
  | "forbidden_personal_owner"
  | "company_scope_unconfigured"
  | "multi_company_unavailable"
  | "unverified_authority"
  | "authority_mismatch"
  | "email_unverified"
  | "email_mismatch"
  | "wrong_company"
  | "not_company_member"
  | "actor_revoked";

export class AccessDeniedError extends Error {
  constructor(
    message: string,
    readonly reason: AccessDenialReason,
    readonly status: 403 | 503 = reason === "multi_company_unavailable"
      ? 503
      : 403,
  ) {
    super(message);
    this.name = "AccessDeniedError";
  }
}

export function accessErrorStatus(error: unknown): 403 | 503 | null {
  return error instanceof AccessDeniedError ? error.status : null;
}

export type LocalPreviewCompanyBinding = {
  companyId: string;
  databaseUrl: string;
};

export type ResolveAccessContextOptions = {
  requestId?: string;
  pinnedCompany?: OrganizationCompanyBinding;
  localPreview?: LocalPreviewCompanyBinding;
  authority?: AuthorityVerification | null;
  multiCompanyRequested?: boolean;
  requestedCompanyIds?: readonly string[];
  isRevoked?: (email: string) => Promise<boolean> | boolean;
  isActiveMember?: (
    actorId: string,
    companyId: string,
  ) => Promise<boolean> | boolean;
  recheckAuthority?: () =>
    | Promise<AuthorityVerification | null>
    | AuthorityVerification
    | null;
};

function normalizeAuthorityOrigin(value: string): string | null {
  try {
    return organizationAuthority(value);
  } catch {
    return null;
  }
}

function isDevActor(actor: AuthenticatedActor): boolean {
  return (
    actor.id === DEV_ACTOR.id ||
    actor.email.trim().toLowerCase() === DEV_ACTOR.email.toLowerCase()
  );
}

export async function resolveAccessContext(
  actor: AuthenticatedActor,
  requestedScope: AccessScope,
  options?: ResolveAccessContextOptions,
): Promise<AccessContext> {
  const requestId = options?.requestId?.trim() || randomUUID();

  if (!actor || !actor.id?.trim() || !actor.email?.trim()) {
    throw new AccessDeniedError(
      "Authenticated actor identity is required.",
      "unverified_authority",
      403,
    );
  }

  if (options?.isRevoked && (await options.isRevoked(actor.email))) {
    throw new AccessDeniedError(
      "Access has been revoked for this actor.",
      "actor_revoked",
      403,
    );
  }

  if (requestedScope.kind === "personal") {
    const ownerUserId = requestedScope.ownerUserId?.trim();
    if (!ownerUserId || ownerUserId !== actor.id) {
      throw new AccessDeniedError(
        "Personal scope is restricted to the authenticated owner.",
        "forbidden_personal_owner",
        403,
      );
    }
    return {
      actor,
      scope: { kind: "personal", ownerUserId: actor.id },
      requestId,
    };
  }

  if (isDevActor(actor)) {
    const previewCompanyId = options?.localPreview?.companyId?.trim();
    const previewDatabaseUrl = options?.localPreview?.databaseUrl;
    if (
      previewCompanyId &&
      isStrictLocalPreviewDatabaseUrl(previewDatabaseUrl) &&
      !options?.multiCompanyRequested &&
      !requestedScope.companyId.includes(",") &&
      requestedScope.companyId.trim() === previewCompanyId
    ) {
      return {
        actor,
        scope: { kind: "company", companyId: previewCompanyId },
        requestId,
      };
    }
    throw new AccessDeniedError(
      "Local standalone actor cannot access company scope.",
      "unverified_authority",
      403,
    );
  }

  const requestedCompanyIds = new Set(
    (options?.requestedCompanyIds ?? [])
      .map((id) => id.trim())
      .filter((id) => id.length > 0),
  );
  if (
    options?.multiCompanyRequested ||
    requestedCompanyIds.size > 1 ||
    requestedScope.companyId.includes(",")
  ) {
    throw new AccessDeniedError(
      "Multi-company binding under one authority is unavailable.",
      "multi_company_unavailable",
      503,
    );
  }

  const pinnedCompany = options?.pinnedCompany;
  const pinnedCompanyId = pinnedCompany?.companyId?.trim();
  const pinnedAuthorityUrl = pinnedCompany?.authorityUrl
    ? normalizeAuthorityOrigin(pinnedCompany.authorityUrl)
    : null;
  if (!pinnedCompany || !pinnedCompanyId || !pinnedAuthorityUrl) {
    throw new AccessDeniedError(
      "Company scope is not configured for this deployment.",
      "company_scope_unconfigured",
      403,
    );
  }

  const authority = options?.authority;
  if (!authority || authority.verified !== true) {
    throw new AccessDeniedError(
      "Company scope requires a verified organization authority.",
      "unverified_authority",
      403,
    );
  }

  const actualAuthorityUrl = normalizeAuthorityOrigin(authority.authorityUrl);
  if (!actualAuthorityUrl || actualAuthorityUrl !== pinnedAuthorityUrl) {
    throw new AccessDeniedError(
      "Organization authority origin does not match the pinned company authority.",
      "authority_mismatch",
      403,
    );
  }

  if (authority.emailVerified !== true) {
    throw new AccessDeniedError(
      "Verified email from the organization authority is required.",
      "email_unverified",
      403,
    );
  }

  if (
    authority.email.trim().toLowerCase() !== actor.email.trim().toLowerCase()
  ) {
    throw new AccessDeniedError(
      "Authority email does not match the authenticated actor.",
      "email_mismatch",
      403,
    );
  }

  const requestedCompanyId = requestedScope.companyId.trim();
  if (!requestedCompanyId || requestedCompanyId !== pinnedCompanyId) {
    throw new AccessDeniedError(
      "Requested company does not match the pinned company.",
      "wrong_company",
      403,
    );
  }

  if (authority.member === false) {
    throw new AccessDeniedError(
      "Actor is not a member of the pinned company.",
      "not_company_member",
      403,
    );
  }

  if (
    authority.companyId !== undefined &&
    authority.companyId !== null &&
    authority.companyId.trim() !== pinnedCompanyId
  ) {
    throw new AccessDeniedError(
      "Authority company claim does not match the pinned company.",
      "not_company_member",
      403,
    );
  }

  if (options?.isActiveMember) {
    const active = await options.isActiveMember(actor.id, pinnedCompanyId);
    if (!active) {
      throw new AccessDeniedError(
        "Actor is not an active member of the pinned company.",
        "not_company_member",
        403,
      );
    }
  } else {
    const authorityConfirmsMembership =
      authority.member === true ||
      authority.companyId?.trim() === pinnedCompanyId;
    if (!authorityConfirmsMembership) {
      throw new AccessDeniedError(
        "Company membership could not be verified.",
        "not_company_member",
        403,
      );
    }
  }

  return {
    actor,
    scope: { kind: "company", companyId: pinnedCompanyId },
    requestId,
  };
}

export async function recheckAccessContext(
  ctx: AccessContext,
  options?: Omit<ResolveAccessContextOptions, "requestId">,
): Promise<AccessContext> {
  if (ctx.scope.kind === "company") {
    const authority = options?.recheckAuthority
      ? await options.recheckAuthority()
      : options?.authority;
    return resolveAccessContext(ctx.actor, ctx.scope, {
      ...options,
      requestId: ctx.requestId,
      authority,
    });
  }
  return resolveAccessContext(ctx.actor, ctx.scope, {
    ...options,
    requestId: ctx.requestId,
  });
}

export type AccessContextVariables = AppVariables & {
  accessContext: AccessContext;
};

export type AccessContextResolverDeps = {
  pinnedCompany?: OrganizationCompanyBinding;
  localPreview?: LocalPreviewCompanyBinding;
  resolveAuthority?: (
    context: Context,
  ) => Promise<AuthorityVerification | null> | AuthorityVerification | null;
  isRevoked?: (email: string) => Promise<boolean> | boolean;
  isActiveMember?: (
    actorId: string,
    companyId: string,
  ) => Promise<boolean> | boolean;
  resolveRequestedScope?: (
    context: Context,
  ) => Promise<AccessScope> | AccessScope;
};

function defaultRequestedScope(
  context: Context,
  actor: AuthenticatedActor,
  pinnedCompany?: OrganizationCompanyBinding,
  localPreview?: LocalPreviewCompanyBinding,
): { scope: AccessScope; multiCompanyRequested?: boolean } {
  const multiCompanyParam =
    context.req.query("companyIds") ??
    context.req.header("x-openbot-company-ids");
  if (multiCompanyParam && multiCompanyParam.includes(",")) {
    return {
      scope: { kind: "company", companyId: multiCompanyParam },
      multiCompanyRequested: true,
    };
  }

  const companyId =
    context.req.query("companyId") ??
    context.req.header("x-openbot-company-id");
  if (companyId !== undefined) {
    return { scope: { kind: "company", companyId } };
  }

  const scopeParam = context.req.query("scope")?.trim().toLowerCase();
  if (scopeParam === "company") {
    const validPreviewCompany =
      isDevActor(actor) &&
      localPreview?.companyId?.trim() &&
      isStrictLocalPreviewDatabaseUrl(localPreview.databaseUrl)
        ? localPreview.companyId.trim()
        : "";
    const resolvedCompanyId =
      pinnedCompany?.companyId?.trim() || validPreviewCompany;
    return {
      scope: {
        kind: "company",
        companyId: resolvedCompanyId,
      },
    };
  }

  const ownerUserId =
    context.req.query("ownerUserId") ??
    context.req.header("x-openbot-owner-id") ??
    actor.id;
  return { scope: { kind: "personal", ownerUserId } };
}

export function createAccessContextResolver(
  deps: AccessContextResolverDeps = {},
) {
  return async (
    context: Context,
    requestedScope?: AccessScope,
    options?: Partial<ResolveAccessContextOptions>,
  ): Promise<AccessContext> => {
    const actor = context.get("actor") as AuthenticatedActor | undefined;
    if (!actor) {
      throw new AccessDeniedError(
        "Authentication required.",
        "unverified_authority",
        403,
      );
    }

    const effectivePinnedCompany = options?.pinnedCompany ?? deps.pinnedCompany;
    const effectiveLocalPreview = options?.localPreview ?? deps.localPreview;

    const derived = requestedScope
      ? { scope: requestedScope, multiCompanyRequested: false }
      : deps.resolveRequestedScope
        ? {
            scope: await deps.resolveRequestedScope(context),
            multiCompanyRequested: false,
          }
        : defaultRequestedScope(
            context,
            actor,
            effectivePinnedCompany,
            effectiveLocalPreview,
          );

    const authority =
      options?.authority !== undefined
        ? options.authority
        : deps.resolveAuthority
          ? await deps.resolveAuthority(context)
          : undefined;

    return resolveAccessContext(actor, derived.scope, {
      requestId: options?.requestId ?? context.req.header("x-request-id"),
      pinnedCompany: effectivePinnedCompany,
      localPreview: effectiveLocalPreview,
      authority,
      multiCompanyRequested:
        options?.multiCompanyRequested ?? derived.multiCompanyRequested,
      isRevoked: options?.isRevoked ?? deps.isRevoked,
      isActiveMember: options?.isActiveMember ?? deps.isActiveMember,
      ...options,
    });
  };
}

export function accessContextMiddleware(
  deps: AccessContextResolverDeps = {},
): MiddlewareHandler<{ Variables: AccessContextVariables }> {
  const resolve = createAccessContextResolver(deps);
  return async (context, next) => {
    try {
      const accessContext = await resolve(context);
      context.set("accessContext", accessContext);
    } catch (error) {
      if (error instanceof AccessDeniedError) {
        return context.json(
          { error: error.message, reason: error.reason },
          error.status,
        );
      }
      throw error;
    }
    await next();
  };
}
