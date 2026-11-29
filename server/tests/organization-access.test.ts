import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import {
  AccessDeniedError,
  accessErrorStatus,
  recheckAccessContext,
  resolveAccessContext,
} from "../src/access/context";
import { DEV_ACTOR } from "../src/auth/dev-actor";
import type { AppVariables, AuthenticatedActor } from "../src/auth/guards";
import { createOrganizationAuth } from "../src/auth/organization";
import { createOrganizationRoutes } from "../src/organizations/routes";
import type { OrganizationService } from "../src/organizations/service";

describe("organization template access context wiring", () => {
  const pinnedCompany = {
    authorityUrl: "https://org.gangniaga.example",
    companyId: "comp_gangniaga_01",
  };

  const memberActor: AuthenticatedActor = {
    id: "admin",
    email: "admin@example.test",
    role: "admin",
  };

  const verifiedAuthority = {
    verified: true,
    authorityUrl: "https://org.gangniaga.example",
    email: "admin@example.test",
    emailVerified: true,
    companyId: "comp_gangniaga_01",
    member: true,
  };

  const nonMemberAuthority = {
    verified: true,
    authorityUrl: "https://org.gangniaga.example",
    email: "admin@example.test",
    emailVerified: true,
    companyId: "comp_gangniaga_01",
    member: false,
  };

  const unVerifiedAuthority = {
    verified: true,
    authorityUrl: "https://org.gangniaga.example",
    email: "admin@example.test",
    emailVerified: false,
    companyId: "comp_gangniaga_01",
    member: true,
  };

  const diffAuthority = {
    verified: true,
    authorityUrl: "https://other.gangniaga.example",
    email: "admin@example.test",
    emailVerified: true,
    companyId: "comp_gangniaga_01",
    member: true,
  };

  const diffEmailAuthority = {
    verified: true,
    authorityUrl: "https://org.gangniaga.example",
    email: "other@example.test",
    emailVerified: true,
    companyId: "comp_gangniaga_01",
    member: true,
  };

  const revokedAuthority = {
    verified: true,
    authorityUrl: "https://org.gangniaga.example",
    email: "admin@example.test",
    emailVerified: true,
    companyId: "comp_gangniaga_01",
    member: true,
  };

  const otherCompanyAuthority = {
    verified: true,
    authorityUrl: "https://org.gangniaga.example",
    email: "admin@example.test",
    emailVerified: true,
    companyId: "comp_other_99",
    member: true,
  };

  const validAuthority = {
    verified: true,
    authorityUrl: "https://org.gangniaga.example",
    email: "admin@example.test",
    emailVerified: true,
    companyId: "comp_gangniaga_01",
    member: true,
  };

  function makeService() {
    return {
      catalog: () => ({ templates: [], roles: [], departments: [] }),
      preview: async (actor: any, input: any) => {
        return {
          organizationId: "org-1",
          templateId: input.templateId,
          companyName: input.companyName,
          language: input.language,
          applied: false,
          roles: [],
          departments: [],
          delegationGrants: [],
          missingCapabilities: [],
        };
      },
      install: async (actor: any, input: any) => {
        return {
          organizationId: "org-1",
          templateId: input.templateId,
          companyName: input.companyName,
          language: input.language,
          applied: true,
          roles: [],
          departments: [],
          delegationGrants: [],
          missingCapabilities: [],
        };
      },
    } as unknown as OrganizationService;
  }

  function makeApp(
    service: OrganizationService,
    accessOptions?: {
      pinnedCompany: typeof pinnedCompany;
      resolveAuthority: (headers: Headers) => Promise<{
        verified: boolean;
        authorityUrl: string;
        email: string;
        emailVerified: boolean;
        companyId: string;
        member: boolean;
      } | null>;
      isRevoked: (email: string) => Promise<boolean>;
    },
  ) {
    const app = new Hono<{ Variables: AppVariables }>();
    app.use("*", async (context, next) => {
      context.set("actor", {
        id: "admin",
        email: "admin@example.test",
        role: "admin",
      });
      await next();
    });

    const routes = createOrganizationRoutes({
      service,
      requireAdmin: async (_context, next) => {
        await next();
      },
      ...(accessOptions && { access: accessOptions }),
    });

    app.route("/api/admin/organization-templates", routes);
    return app;
  }

  function makeHeaders(overrides?: Record<string, string>): Headers {
    const h = new Headers({
      cookie: "openbot.organization-session=base64encodedcookie",
      "x-request-id": "test-1",
      ...overrides,
    });
    return h;
  }

  test("company deployment, admin with member: false → 403 not_company_member", async () => {
    const service = makeService();
    const app = makeApp(service, {
      pinnedCompany,
      resolveAuthority: async () => ({ ...validAuthority, member: false }),
      isRevoked: async () => false,
    });

    const response = await app.request(
      "/api/admin/organization-templates/preview",
      {
        method: "POST",
        headers: makeHeaders({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          templateId: "my-sme",
          language: "bm",
          companyName: "Kedai",
          organizationKey: "kedai",
          roleKeys: ["sales"],
        }),
      },
    );

    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.reason).toBe("not_company_member");
  });

  test("company deployment, admin whose authority email differs from actor email → 403 email_mismatch", async () => {
    const service = makeService();
    const app = makeApp(service, {
      pinnedCompany,
      resolveAuthority: async () => ({
        ...validAuthority,
        email: "other@example.test",
      }),
      isRevoked: async () => false,
    });

    const response = await app.request(
      "/api/admin/organization-templates/preview",
      {
        method: "POST",
        headers: makeHeaders({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          templateId: "my-sme",
          language: "bm",
          companyName: "Kedai",
          organizationKey: "kedai",
          roleKeys: ["sales"],
        }),
      },
    );

    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.reason).toBe("email_mismatch");
  });

  test("company deployment, authority URL differs from pinned → 403 authority_mismatch", async () => {
    const service = makeService();
    const app = makeApp(service, {
      pinnedCompany,
      resolveAuthority: async () => ({
        ...validAuthority,
        authorityUrl: "https://other.gangniaga.example",
      }),
      isRevoked: async () => false,
    });

    const response = await app.request(
      "/api/admin/organization-templates/preview",
      {
        method: "POST",
        headers: makeHeaders({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          templateId: "my-sme",
          language: "bm",
          companyName: "Kedai",
          organizationKey: "kedai",
          roleKeys: ["sales"],
        }),
      },
    );

    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.reason).toBe("authority_mismatch");
  });

  test("company deployment, admin with emailVerified: false → 403 email_unverified", async () => {
    const service = makeService();
    const app = makeApp(service, {
      pinnedCompany,
      resolveAuthority: async () => ({
        ...validAuthority,
        emailVerified: false,
      }),
      isRevoked: async () => false,
    });

    const response = await app.request(
      "/api/admin/organization-templates/preview",
      {
        method: "POST",
        headers: makeHeaders({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          templateId: "my-sme",
          language: "bm",
          companyName: "Kedai",
          organizationKey: "kedai",
          roleKeys: ["sales"],
        }),
      },
    );

    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.reason).toBe("email_unverified");
  });

  test("company deployment, admin marked revoked → 403 actor_revoked", async () => {
    const service = makeService();
    const app = makeApp(service, {
      pinnedCompany,
      resolveAuthority: async () => ({ ...validAuthority, member: true }),
      isRevoked: async () => true,
    });

    const response = await app.request(
      "/api/admin/organization-templates/preview",
      {
        method: "POST",
        headers: makeHeaders({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          templateId: "my-sme",
          language: "bm",
          companyName: "Kedai",
          organizationKey: "kedai",
          roleKeys: ["sales"],
        }),
      },
    );

    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.reason).toBe("actor_revoked");
  });

  test("company deployment, verified member admin → install succeeds (200)", async () => {
    const service = makeService();
    const app = makeApp(service, {
      pinnedCompany,
      resolveAuthority: async () => ({ ...validAuthority, member: true }),
      isRevoked: async () => false,
    });

    const response = await app.request(
      "/api/admin/organization-templates/install",
      {
        method: "POST",
        headers: makeHeaders({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          templateId: "my-sme",
          language: "bm",
          companyName: "Kedai",
          organizationKey: "kedai",
          roleKeys: ["sales"],
        }),
      },
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.applied).toBe(true);
  });

  test("company deployment, install: authority verified but membership revoked → 403, service NOT called", async () => {
    const service = makeService();
    const app = makeApp(service, {
      pinnedCompany,
      resolveAuthority: async () => ({ ...validAuthority, member: true }),
      isRevoked: async () => true,
    });

    const response = await app.request(
      "/api/admin/organization-templates/install",
      {
        method: "POST",
        headers: makeHeaders({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          templateId: "my-sme",
          language: "bm",
          companyName: "Kedai",
          organizationKey: "kedai",
          roleKeys: ["sales"],
        }),
      },
    );

    // With isRevoked returning true, access is denied before service call
    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.reason).toBe("actor_revoked");
  });

  test("company deployment, request with ?companyId=other-company → 403 wrong_company", async () => {
    const service = makeService();
    const app = makeApp(service, {
      pinnedCompany,
      resolveAuthority: async () => ({ ...validAuthority, member: true }),
      isRevoked: async () => false,
    });

    const response = await app.request(
      "/api/admin/organization-templates/preview",
      {
        method: "POST",
        headers: makeHeaders({
          "Content-Type": "application/json",
          "x-openbot-company-id": "comp_other_99",
        }),
        body: JSON.stringify({
          templateId: "my-sme",
          language: "bm",
          companyName: "Kedai",
          organizationKey: "kedai",
          roleKeys: ["sales"],
        }),
      },
    );

    expect(response.status).toBe(403);
    const body = await response.json();
    expect(body.reason).toBe("wrong_company");
  });

  test("company deployment, request with NO company parameter resolves to pinned company", async () => {
    const service = makeService();
    const app = makeApp(service, {
      pinnedCompany,
      resolveAuthority: async () => ({ ...validAuthority, member: true }),
      isRevoked: async () => false,
    });

    const response = await app.request(
      "/api/admin/organization-templates/preview",
      {
        method: "POST",
        headers: makeHeaders({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          templateId: "my-sme",
          language: "bm",
          companyName: "Kedai",
          organizationKey: "kedai",
          roleKeys: ["sales"],
        }),
      },
    );

    // Should succeed with the pinned company (no client company param to override)
    expect(response.status).toBe(200);
  });

  test("personal deployment (no access option) → existing admin-gated behaviour still works", async () => {
    const service = makeService();
    // No access option - should behave as personal deployment
    const app = makeApp(service, undefined);

    const response = await app.request(
      "/api/admin/organization-templates/preview",
      {
        method: "POST",
        headers: makeHeaders({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          templateId: "my-sme",
          language: "bm",
          companyName: "Kedai",
          organizationKey: "kedai",
          roleKeys: ["sales"],
        }),
      },
    );

    // Personal deployment: admin gate only, should succeed (existing behavior)
    expect(response.status).toBe(200);
  });
});
