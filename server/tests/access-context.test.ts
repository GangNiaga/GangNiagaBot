import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import {
  type AccessContextVariables,
  AccessDeniedError,
  type AuthorityVerification,
  accessContextMiddleware,
  recheckAccessContext,
  resolveAccessContext,
} from "../src/access/context";
import { DEV_ACTOR } from "../src/auth/dev-actor";
import type { AuthenticatedActor } from "../src/auth/guards";
import { createOrganizationAuth } from "../src/auth/organization";
import { organizationIdentity } from "../src/organizations/identity";

const pinnedCompany = {
  authorityUrl: "https://org.gangniaga.example",
  companyId: "comp_gangniaga_01",
};

const memberActor: AuthenticatedActor = {
  id: "user-123",
  email: "aminah@gangniaga.example",
  role: "user",
  name: "Aminah",
  image: null,
};

const verifiedAuthority: AuthorityVerification = {
  verified: true,
  authorityUrl: "https://org.gangniaga.example",
  email: "aminah@gangniaga.example",
  emailVerified: true,
  companyId: "comp_gangniaga_01",
  member: true,
};

describe("AccessContext authority binding", () => {
  test("personal scope succeeds only when actor.id matches ownerUserId", async () => {
    const ctx = await resolveAccessContext(
      memberActor,
      { kind: "personal", ownerUserId: memberActor.id },
      { requestId: "req-personal-1" },
    );

    expect(ctx).toEqual({
      actor: memberActor,
      scope: { kind: "personal", ownerUserId: "user-123" },
      requestId: "req-personal-1",
    });

    await expect(
      resolveAccessContext(memberActor, {
        kind: "personal",
        ownerUserId: "other-user",
      }),
    ).rejects.toMatchObject({
      name: "AccessDeniedError",
      reason: "forbidden_personal_owner",
      status: 403,
    });
  });

  test("company scope succeeds only with pinned authority, verified email, matching email, matching company, and active membership", async () => {
    const ctx = await resolveAccessContext(
      memberActor,
      { kind: "company", companyId: "comp_gangniaga_01" },
      {
        requestId: "req-company-1",
        pinnedCompany,
        authority: verifiedAuthority,
        isRevoked: async () => false,
        isActiveMember: async (actorId, companyId) =>
          actorId === memberActor.id && companyId === "comp_gangniaga_01",
      },
    );

    expect(ctx).toEqual({
      actor: memberActor,
      scope: { kind: "company", companyId: "comp_gangniaga_01" },
      requestId: "req-company-1",
    });
  });

  test("rejects DEV_ACTOR and unpinned deployments for company scope with 403", async () => {
    await expect(
      resolveAccessContext(
        DEV_ACTOR,
        { kind: "company", companyId: "comp_gangniaga_01" },
        {
          pinnedCompany,
          authority: {
            ...verifiedAuthority,
            email: DEV_ACTOR.email,
          },
        },
      ),
    ).rejects.toMatchObject({
      reason: "unverified_authority",
      status: 403,
    });

    await expect(
      resolveAccessContext(
        memberActor,
        { kind: "company", companyId: "comp_gangniaga_01" },
        {
          pinnedCompany: undefined,
          authority: verifiedAuthority,
        },
      ),
    ).rejects.toMatchObject({
      reason: "company_scope_unconfigured",
      status: 403,
    });
  });

  test("template identity IDs and email matching alone never grant company ledger membership", async () => {
    const templateIds = organizationIdentity(
      "deploy-1",
      memberActor.id,
      "acme",
    );

    // Passing deterministic template organization ID fails against pinned companyId
    await expect(
      resolveAccessContext(
        memberActor,
        { kind: "company", companyId: templateIds.id },
        {
          pinnedCompany,
          authority: verifiedAuthority,
        },
      ),
    ).rejects.toMatchObject({
      reason: "wrong_company",
      status: 403,
    });

    // Email matching without authority verification or membership proof is rejected
    await expect(
      resolveAccessContext(
        memberActor,
        { kind: "company", companyId: "comp_gangniaga_01" },
        {
          pinnedCompany,
          authority: {
            verified: true,
            authorityUrl: "https://org.gangniaga.example",
            email: memberActor.email,
            emailVerified: true,
          },
        },
      ),
    ).rejects.toMatchObject({
      reason: "not_company_member",
      status: 403,
    });
  });

  test("rejects unverified authority, unverified email, different authority origin, email mismatch, wrong company, and non-members with 403", async () => {
    const cases: Array<{
      name: string;
      requestedCompanyId?: string;
      authority: AuthorityVerification | null;
      isActiveMember?: () => Promise<boolean>;
      expectedReason: string;
    }> = [
      {
        name: "null authority",
        authority: null,
        expectedReason: "unverified_authority",
      },
      {
        name: "verified false",
        authority: { ...verifiedAuthority, verified: false },
        expectedReason: "unverified_authority",
      },
      {
        name: "different authority origin",
        authority: {
          ...verifiedAuthority,
          authorityUrl: "https://other.gangniaga.example",
        },
        expectedReason: "authority_mismatch",
      },
      {
        name: "emailVerified false",
        authority: { ...verifiedAuthority, emailVerified: false },
        expectedReason: "email_unverified",
      },
      {
        name: "email mismatch",
        authority: {
          ...verifiedAuthority,
          email: "someone-else@gangniaga.example",
        },
        expectedReason: "email_mismatch",
      },
      {
        name: "wrong companyId",
        requestedCompanyId: "comp_other_99",
        authority: verifiedAuthority,
        expectedReason: "wrong_company",
      },
      {
        name: "authority member false",
        authority: { ...verifiedAuthority, member: false },
        expectedReason: "not_company_member",
      },
      {
        name: "authority wrong company claim",
        authority: { ...verifiedAuthority, companyId: "comp_other_99" },
        expectedReason: "not_company_member",
      },
      {
        name: "active membership false",
        authority: verifiedAuthority,
        isActiveMember: async () => false,
        expectedReason: "not_company_member",
      },
    ];

    for (const c of cases) {
      await expect(
        resolveAccessContext(
          memberActor,
          {
            kind: "company",
            companyId: c.requestedCompanyId ?? "comp_gangniaga_01",
          },
          {
            pinnedCompany,
            authority: c.authority,
            isActiveMember: c.isActiveMember,
          },
        ),
      ).rejects.toMatchObject({
        name: "AccessDeniedError",
        reason: c.expectedReason,
        status: 403,
      });
    }
  });

  test("marks multi-company requests under one authority as unavailable (503)", async () => {
    await expect(
      resolveAccessContext(
        memberActor,
        { kind: "company", companyId: "comp_gangniaga_01" },
        {
          pinnedCompany,
          authority: verifiedAuthority,
          multiCompanyRequested: true,
        },
      ),
    ).rejects.toMatchObject({
      reason: "multi_company_unavailable",
      status: 503,
    });

    await expect(
      resolveAccessContext(
        memberActor,
        { kind: "company", companyId: "comp_1,comp_2" },
        {
          pinnedCompany,
          authority: verifiedAuthority,
        },
      ),
    ).rejects.toMatchObject({
      reason: "multi_company_unavailable",
      status: 503,
    });
  });

  test("rechecks revocation and authority membership at action dispatch", async () => {
    let revoked = false;
    let stillMember = true;

    const initialCtx = await resolveAccessContext(
      memberActor,
      { kind: "company", companyId: "comp_gangniaga_01" },
      {
        requestId: "req-dispatch-1",
        pinnedCompany,
        authority: verifiedAuthority,
        isRevoked: async () => revoked,
        isActiveMember: async () => stillMember,
      },
    );

    const recheckedOk = await recheckAccessContext(initialCtx, {
      pinnedCompany,
      recheckAuthority: async () => verifiedAuthority,
      isRevoked: async () => revoked,
      isActiveMember: async () => stillMember,
    });
    expect(recheckedOk.requestId).toBe("req-dispatch-1");

    stillMember = false;
    await expect(
      recheckAccessContext(initialCtx, {
        pinnedCompany,
        recheckAuthority: async () => ({ ...verifiedAuthority, member: false }),
        isRevoked: async () => revoked,
        isActiveMember: async () => stillMember,
      }),
    ).rejects.toMatchObject({
      reason: "not_company_member",
      status: 403,
    });

    stillMember = true;
    revoked = true;
    await expect(
      recheckAccessContext(initialCtx, {
        pinnedCompany,
        recheckAuthority: async () => verifiedAuthority,
        isRevoked: async () => revoked,
        isActiveMember: async () => stillMember,
      }),
    ).rejects.toBeInstanceOf(AccessDeniedError);
  });

  test("Hono accessContextMiddleware enforces 403 on non-members and 200 on verified members", async () => {
    const activeMemberIds = new Set<string>(["user-123"]);

    const app = new Hono<{ Variables: AccessContextVariables }>();
    app.use("*", async (context, next) => {
      const actorId = context.req.header("x-test-actor-id") ?? "user-123";
      context.set("actor", {
        ...memberActor,
        id: actorId,
      });
      await next();
    });
    app.use(
      "/api/company/*",
      accessContextMiddleware({
        pinnedCompany,
        resolveAuthority: () => verifiedAuthority,
        isActiveMember: async (actorId, companyId) =>
          companyId === pinnedCompany.companyId && activeMemberIds.has(actorId),
      }),
    );
    app.get("/api/company/ledger", (context) =>
      context.json({
        scope: context.var.accessContext.scope,
        requestId: context.var.accessContext.requestId,
      }),
    );

    const memberResponse = await app.request(
      "/api/company/ledger?companyId=comp_gangniaga_01",
      { headers: { "x-test-actor-id": "user-123" } },
    );
    expect(memberResponse.status).toBe(200);
    expect(await memberResponse.json()).toMatchObject({
      scope: { kind: "company", companyId: "comp_gangniaga_01" },
    });

    const nonmemberRequest = await app.request(
      "/api/company/ledger?companyId=comp_gangniaga_01",
      { headers: { "x-test-actor-id": "nonmember-999" } },
    );
    expect(nonmemberRequest.status).toBe(403);
    expect(await nonmemberRequest.json()).toMatchObject({
      reason: "not_company_member",
    });

    const personalCrossOwnerRequest = await app.request(
      "/api/company/ledger?ownerUserId=other-user",
      { headers: { "x-test-actor-id": "user-123" } },
    );
    expect(personalCrossOwnerRequest.status).toBe(403);
    expect(await personalCrossOwnerRequest.json()).toMatchObject({
      reason: "forbidden_personal_owner",
    });
  });

  test("binds createOrganizationAuth().verifyAuthority claims into resolveAccessContext", async () => {
    let emailVerified = true;
    let member = true;
    const authority = Bun.serve({
      hostname: "127.0.0.1",
      port: 0,
      fetch: () =>
        Response.json({
          user: {
            id: memberActor.id,
            email: memberActor.email,
            role: memberActor.role,
            emailVerified,
            companyId: "comp_gangniaga_01",
            member,
          },
        }),
    });

    try {
      const orgAuth = createOrganizationAuth({
        authorityUrl: authority.url.origin,
        materializeUser: async (user) => user,
      });
      const encodedCookie = Buffer.from(
        JSON.stringify({
          authority: authority.url.origin,
          cookie: "better-auth.session_token=valid-org-session",
        }),
      ).toString("base64url");
      const headers = new Headers({
        cookie: `openbot.organization-session=${encodedCookie}`,
      });

      const binding = {
        authorityUrl: authority.url.origin,
        companyId: "comp_gangniaga_01",
      };

      const verified = await orgAuth.verifyAuthority(headers);
      const ctx = await resolveAccessContext(
        memberActor,
        { kind: "company", companyId: "comp_gangniaga_01" },
        { pinnedCompany: binding, authority: verified },
      );
      expect(ctx.scope).toEqual({
        kind: "company",
        companyId: "comp_gangniaga_01",
      });

      emailVerified = false;
      const unverifiedEmail = await orgAuth.verifyAuthority(headers);
      await expect(
        resolveAccessContext(
          memberActor,
          { kind: "company", companyId: "comp_gangniaga_01" },
          { pinnedCompany: binding, authority: unverifiedEmail },
        ),
      ).rejects.toMatchObject({
        reason: "email_unverified",
        status: 403,
      });

      emailVerified = true;
      member = false;
      const nonMember = await orgAuth.verifyAuthority(headers);
      await expect(
        resolveAccessContext(
          memberActor,
          { kind: "company", companyId: "comp_gangniaga_01" },
          { pinnedCompany: binding, authority: nonMember },
        ),
      ).rejects.toMatchObject({
        reason: "not_company_member",
        status: 403,
      });
    } finally {
      authority.stop(true);
    }
  });
});
