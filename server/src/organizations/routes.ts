import { organizationInstallSchema } from "@openbot/shared/organization-templates";
import { Hono, type MiddlewareHandler } from "hono";
import {
  type AccessContextVariables,
  AccessDeniedError,
  accessErrorStatus,
  recheckAccessContext,
  resolveAccessContext,
} from "../access/context";
import { type AuditStore, recordAuditEvent } from "../audit";
import type { AppVariables } from "../auth/guards";
import type { OrganizationCompanyBinding } from "../config";
import { OrganizationRefusedError, type OrganizationService } from "./service";

export function createOrganizationRoutes(options: {
  service: OrganizationService;
  requireAdmin: MiddlewareHandler<{ Variables: AppVariables }>;
  auditStore?: AuditStore;
  access?: {
    pinnedCompany: OrganizationCompanyBinding;
    resolveAuthority: (headers: Headers) => Promise<{
      verified: boolean;
      authorityUrl: string;
      email: string;
      emailVerified: boolean;
      companyId: string;
      member: boolean;
    } | null>;
    isRevoked: (email: string) => Promise<boolean>;
  };
}) {
  const routes = new Hono<{ Variables: AccessContextVariables }>();
  routes.use("*", options.requireAdmin);
  routes.get("/", (context) => context.json(options.service.catalog()));
  for (const action of ["preview", "install"] as const)
    routes.post(`/${action}`, async (context) => {
      const parsed = organizationInstallSchema.safeParse(
        await context.req.json().catch(() => null),
      );
      if (!parsed.success)
        return context.json(
          {
            error:
              parsed.error.issues[0]?.message ??
              "Invalid organization template request.",
          },
          400,
        );
      try {
        if (options.access !== undefined) {
          const access = options.access;
          const authority = await access.resolveAuthority(
            context.req.raw.headers,
          );
          if (!authority) {
            return context.json(
              {
                error: "Organization authority verification failed.",
                reason: "unverified_authority",
              },
              403,
            );
          }
          const clientCompanyId = context.req.header("x-openbot-company-id");
          if (
            clientCompanyId &&
            clientCompanyId.trim() !== "" &&
            clientCompanyId.trim() !== access.pinnedCompany.companyId
          ) {
            return context.json(
              { error: "Company scope mismatch.", reason: "wrong_company" },
              403,
            );
          }
          const isRevoked = await access.isRevoked(authority.email);
          if (isRevoked) {
            return context.json(
              {
                error: "Access has been revoked for this actor.",
                reason: "actor_revoked",
              },
              403,
            );
          }
          const accessContext = await resolveAccessContext(
            context.var.actor,
            { kind: "company", companyId: access.pinnedCompany.companyId },
            {
              requestId: context.req.header("x-request-id") || undefined,
              pinnedCompany: access.pinnedCompany,
              authority,
              isRevoked: access.isRevoked,
            },
          );
          context.set("accessContext", accessContext);
          if (action === "install") {
            const rechecked = await recheckAccessContext(accessContext, {
              pinnedCompany: access.pinnedCompany,
              recheckAuthority: async () =>
                access.resolveAuthority(context.req.raw.headers),
              isRevoked: access.isRevoked,
            });
            context.set("accessContext", rechecked);
          }
        } else {
          // Personal deployment: no access check, proceed to service call
        }
        const result = await options.service[action](
          context.var.actor,
          parsed.data,
        );
        let auditRecorded = true;
        if (action === "install" && options.auditStore) {
          try {
            await recordAuditEvent(options.auditStore, {
              eventType: "configuration.changed",
              actorUserId: context.var.actor.id,
              targetType: "organization_template",
              targetId: result.organizationId,
              payload: {
                change: "organization_template_installed",
                templateId: result.templateId,
                roles: result.roles.map(({ roleKey, botId, state }) => ({
                  roleKey,
                  botId,
                  state,
                })),
                delegationGrants: result.delegationGrants,
              },
            });
          } catch {
            auditRecorded = false;
            console.error(
              JSON.stringify({
                type: "organization-install-audit-failed",
                organizationId: result.organizationId,
              }),
            );
          }
        }
        return context.json({ ...result, auditRecorded });
      } catch (error) {
        if (error instanceof AccessDeniedError) {
          const status = accessErrorStatus(error) ?? 403;
          return context.json(
            { error: error.message, reason: error.reason },
            status,
          );
        }
        if (error instanceof OrganizationRefusedError)
          return context.json({ error: error.message }, error.status);
        console.error(
          JSON.stringify({
            type: "organization-template-operation-failed",
            phase: action,
          }),
        );
        return context.json(
          {
            error:
              "Organization template operation could not be completed. Refresh the preview and try again.",
          },
          500,
        );
      }
    });
  return routes;
}
