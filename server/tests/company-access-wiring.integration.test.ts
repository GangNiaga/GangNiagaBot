import { afterAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { createApp } from "../src/app";
import type { AuthService, RoleRepository } from "../src/auth/guards";
import type { OrganizationAuthorityVerification } from "../src/auth/organization";
import { loadConfig } from "../src/config";
import { createDatabase } from "../src/db/client";
import { customers } from "../src/db/schema/customers";
import { libraryFolders } from "../src/db/schema/library";
import type { PeopleStore } from "../src/people/store";
import { TEST_POOL, testDatabaseUrl } from "./support/database";
import { testEnvironment } from "./support/environment";

const enabled = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!enabled)(
  "FIX-01 company access wiring (authenticated createApp + disposable PostgreSQL)",
  () => {
    const database = enabled
      ? createDatabase(testDatabaseUrl(), TEST_POOL)
      : undefined;
    const runId = randomUUID().slice(0, 8);
    const authorityUrl = "https://org.gangniaga.example";
    const companyA = `comp_fix01_a_${runId}`;
    const companyB = `comp_fix01_b_${runId}`;

    const memberActor = {
      id: `user-member-${runId}`,
      email: `member-${runId}@gangniaga.example`,
      name: "Aminah Member",
    };
    const nonMemberActor = {
      id: `user-outsider-${runId}`,
      email: `outsider-${runId}@gangniaga.example`,
      name: "Outsider User",
    };

    const revokedEmails = new Set<string>();
    const createdCustomerIds: string[] = [];
    const createdFolderIds: string[] = [];

    const auth: AuthService & {
      verifyAuthority: (
        headers: Headers,
      ) => Promise<OrganizationAuthorityVerification | null>;
    } = {
      handler: () => new Response(),
      api: {
        getSession: async ({ headers }) => {
          const token = headers.get("authorization");
          if (token === "Bearer member-token") return { user: memberActor };
          if (token === "Bearer outsider-token")
            return { user: nonMemberActor };
          return null;
        },
      },
      verifyAuthority: async (headers) => {
        const token = headers.get("authorization");
        if (token === "Bearer member-token") {
          return {
            verified: true,
            authorityUrl,
            email: memberActor.email,
            emailVerified: true,
            companyId: companyA,
            member: true,
          };
        }
        if (token === "Bearer outsider-token") {
          return {
            verified: true,
            authorityUrl,
            email: nonMemberActor.email,
            emailVerified: true,
            companyId: companyA,
            member: false,
          };
        }
        return null;
      },
    };

    const roles: RoleRepository = { rolesForUser: async () => ["user"] };
    const peopleStore = {
      isRevoked: async (email: string) =>
        revokedEmails.has(email.trim().toLowerCase()),
    } as unknown as PeopleStore;

    function buildApp() {
      if (!database) throw new Error("Dedicated TEST_DATABASE_URL required");
      const config = loadConfig(
        testEnvironment({
          OPENBOT_ORGANIZATION_AUTH_URL: authorityUrl,
          OPENBOT_ORGANIZATION_COMPANY_ID: companyA,
        }),
      );
      const args: Parameters<typeof createApp> = [config, auth, roles];
      args[17] = peopleStore;
      args[25] = database;
      return createApp(...args);
    }

    afterAll(async () => {
      if (!database) return;
      if (createdCustomerIds.length > 0) {
        await database
          .delete(customers)
          .where(inArray(customers.id, createdCustomerIds));
      }
      await database
        .delete(customers)
        .where(inArray(customers.companyId, [companyA, companyB]));
      if (createdFolderIds.length > 0) {
        await database
          .delete(libraryFolders)
          .where(inArray(libraryFolders.id, createdFolderIds));
      }
      await database.$client.close();
    });

    test("unauthenticated requests are rejected with 401 across access-context, customers, and library", async () => {
      const app = buildApp();
      expect(
        (await app.request("/api/access-context?scope=company")).status,
      ).toBe(401);
      expect((await app.request("/api/customers")).status).toBe(401);
      expect((await app.request("/api/library/folders")).status).toBe(401);
    });

    test("personal scope resolves without leaking pinned company, allows personal library, and denies customers", async () => {
      const app = buildApp();
      const headers = {
        authorization: "Bearer member-token",
        "content-type": "application/json",
      };

      const ctxRes = await app.request("/api/access-context?scope=personal", {
        headers,
      });
      expect(ctxRes.status).toBe(200);
      const ctxBody = (await ctxRes.json()) as {
        ok: boolean;
        companyId: string | null;
        accessContext: { scope: { kind: string; ownerUserId?: string } };
      };
      expect(ctxBody.ok).toBe(true);
      expect(ctxBody.companyId).toBeNull();
      expect(ctxBody.accessContext.scope).toEqual({
        kind: "personal",
        ownerUserId: memberActor.id,
      });

      const createFolderRes = await app.request("/api/library/folders", {
        method: "POST",
        headers,
        body: JSON.stringify({ name: `Personal Folder ${runId}` }),
      });
      expect(createFolderRes.status).toBe(200);
      const createdFolder = (
        (await createFolderRes.json()) as {
          folder: { id: string; ownerScope: string; resourceRefId: string };
        }
      ).folder;
      createdFolderIds.push(createdFolder.id);
      expect(createdFolder.ownerScope).toBe("personal");
      expect(createdFolder.resourceRefId).toBe(`lib-root-${memberActor.id}`);

      const listPersonalRes = await app.request("/api/library/folders", {
        headers,
      });
      expect(listPersonalRes.status).toBe(200);
      const listPersonalBody = (await listPersonalRes.json()) as {
        folders: Array<{ id: string }>;
      };
      expect(
        listPersonalBody.folders.some((f) => f.id === createdFolder.id),
      ).toBe(true);

      const custRes = await app.request("/api/customers", { headers });
      expect(custRes.status).toBe(403);
      const custBody = (await custRes.json()) as { reason?: string };
      expect(custBody.reason).toBe("company_scope_required");
    });

    test("company A active member accesses customers and company library isolated from personal scope", async () => {
      const app = buildApp();
      const headers = {
        authorization: "Bearer member-token",
        "x-openbot-company-id": companyA,
        "content-type": "application/json",
      };

      const ctxRes = await app.request("/api/access-context?scope=company", {
        headers: { authorization: "Bearer member-token" },
      });
      expect(ctxRes.status).toBe(200);
      const ctxBody = (await ctxRes.json()) as {
        ok: boolean;
        companyId: string | null;
        accessContext: { scope: { kind: string; companyId?: string } };
      };
      expect(ctxBody.ok).toBe(true);
      expect(ctxBody.companyId).toBe(companyA);
      expect(ctxBody.accessContext.scope).toEqual({
        kind: "company",
        companyId: companyA,
      });

      const createCustRes = await app.request("/api/customers", {
        method: "POST",
        headers,
        body: JSON.stringify({
          name: "Syarikat Alpha",
          email: `alpha-${runId}@example.test`,
        }),
      });
      expect(createCustRes.status).toBe(201);
      const createdCust = (await createCustRes.json()) as {
        customerId: string;
        customer: { id: string; companyId: string; name: string };
      };
      createdCustomerIds.push(createdCust.customerId);
      expect(createdCust.customer.companyId).toBe(companyA);

      const listCustRes = await app.request("/api/customers", { headers });
      expect(listCustRes.status).toBe(200);
      const listCustBody = (await listCustRes.json()) as {
        customers: Array<{ id: string; companyId: string }>;
      };
      expect(
        listCustBody.customers.some(
          (c) => c.id === createdCust.customerId && c.companyId === companyA,
        ),
      ).toBe(true);

      const createFolderRes = await app.request("/api/library/folders", {
        method: "POST",
        headers,
        body: JSON.stringify({ name: `Company A Folder ${runId}` }),
      });
      expect(createFolderRes.status).toBe(200);
      const companyFolder = (
        (await createFolderRes.json()) as {
          folder: { id: string; ownerScope: string; resourceRefId: string };
        }
      ).folder;
      createdFolderIds.push(companyFolder.id);
      expect(companyFolder.ownerScope).toBe("company");
      expect(companyFolder.resourceRefId).toBe(`lib-root-company-${companyA}`);

      const listCompanyFoldersRes = await app.request("/api/library/folders", {
        headers,
      });
      expect(listCompanyFoldersRes.status).toBe(200);
      const companyFolders = (
        (await listCompanyFoldersRes.json()) as {
          folders: Array<{ id: string; ownerScope: string }>;
        }
      ).folders;
      expect(companyFolders.some((f) => f.id === companyFolder.id)).toBe(true);
      expect(companyFolders.every((f) => f.ownerScope === "company")).toBe(
        true,
      );
    });

    test("company B and synthesized default-company requests are denied with 403 wrong_company and write nothing", async () => {
      const app = buildApp();
      for (const badCompany of [companyB, "default-company"]) {
        const headers = {
          authorization: "Bearer member-token",
          "x-openbot-company-id": badCompany,
          "content-type": "application/json",
        };

        const ctxRes = await app.request(
          `/api/access-context?companyId=${encodeURIComponent(badCompany)}`,
          { headers: { authorization: "Bearer member-token" } },
        );
        expect(ctxRes.status).toBe(403);
        expect(((await ctxRes.json()) as { reason?: string }).reason).toBe(
          "wrong_company",
        );

        const custGetRes = await app.request("/api/customers", { headers });
        expect(custGetRes.status).toBe(403);
        expect(((await custGetRes.json()) as { reason?: string }).reason).toBe(
          "wrong_company",
        );

        const custPostRes = await app.request("/api/customers", {
          method: "POST",
          headers,
          body: JSON.stringify({
            name: "Should Not Persist",
            email: `denied-${badCompany}-${runId}@example.test`,
          }),
        });
        expect(custPostRes.status).toBe(403);
        expect(((await custPostRes.json()) as { reason?: string }).reason).toBe(
          "wrong_company",
        );

        const libGetRes = await app.request("/api/library/folders", {
          headers,
        });
        expect(libGetRes.status).toBe(403);
        expect(((await libGetRes.json()) as { reason?: string }).reason).toBe(
          "wrong_company",
        );
      }

      if (database) {
        const leaked = await database
          .select()
          .from(customers)
          .where(eq(customers.companyId, companyB));
        expect(leaked.length).toBe(0);
      }
    });

    test("non-member and revoked actors are denied with 403 across company endpoints", async () => {
      const app = buildApp();

      const outsiderHeaders = {
        authorization: "Bearer outsider-token",
        "x-openbot-company-id": companyA,
      };
      const outsiderCtx = await app.request(
        "/api/access-context?scope=company",
        {
          headers: { authorization: "Bearer outsider-token" },
        },
      );
      expect(outsiderCtx.status).toBe(403);
      expect(((await outsiderCtx.json()) as { reason?: string }).reason).toBe(
        "not_company_member",
      );

      const outsiderCust = await app.request("/api/customers", {
        headers: outsiderHeaders,
      });
      expect(outsiderCust.status).toBe(403);
      expect(((await outsiderCust.json()) as { reason?: string }).reason).toBe(
        "not_company_member",
      );

      const outsiderLib = await app.request("/api/library/folders", {
        headers: outsiderHeaders,
      });
      expect(outsiderLib.status).toBe(403);
      expect(((await outsiderLib.json()) as { reason?: string }).reason).toBe(
        "not_company_member",
      );

      revokedEmails.add(memberActor.email.toLowerCase());
      try {
        const revokedHeaders = {
          authorization: "Bearer member-token",
          "x-openbot-company-id": companyA,
        };
        const revokedCtx = await app.request(
          "/api/access-context?scope=company",
          {
            headers: { authorization: "Bearer member-token" },
          },
        );
        expect(revokedCtx.status).toBe(403);
        expect(((await revokedCtx.json()) as { reason?: string }).reason).toBe(
          "actor_revoked",
        );

        const revokedCust = await app.request("/api/customers", {
          headers: revokedHeaders,
        });
        expect(revokedCust.status).toBe(403);
        expect(((await revokedCust.json()) as { reason?: string }).reason).toBe(
          "actor_revoked",
        );

        const revokedLib = await app.request("/api/library/folders", {
          headers: revokedHeaders,
        });
        expect(revokedLib.status).toBe(403);
        expect(((await revokedLib.json()) as { reason?: string }).reason).toBe(
          "actor_revoked",
        );
      } finally {
        revokedEmails.delete(memberActor.email.toLowerCase());
      }
    });
  },
);
