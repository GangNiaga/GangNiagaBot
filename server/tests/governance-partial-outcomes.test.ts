import { describe, expect, test } from "bun:test";
import { createApp } from "../src/app";
import { createApprovalRoutes } from "../src/approvals/routes";
import type { ApprovalService } from "../src/approvals/service";
import { loadConfig } from "../src/config";
import {
  type CredentialStatus,
  type CredentialStore,
  createCredentialAdminService,
} from "../src/credentials";
import type { PeopleStore, Person } from "../src/people/store";
import { testEnvironment } from "./support/environment";

const failure = "Failed query: private-password=sentinel";
const admin = { id: "admin", email: "admin@example.test" };

test("unexpected approval failures use the safe API error boundary", async () => {
  const routes = createApprovalRoutes(
    {
      inbox: async () => {
        throw new Error(failure);
      },
    } as unknown as ApprovalService,
    async (context, next) => {
      context.set("actor", { ...admin, role: "admin" });
      await next();
    },
  );
  const response = await routes.request("/");
  expect(response.status).toBe(500);
  const body = await response.json();
  expect(body.error).toBe("Internal server error");
  expect(body.requestId).toBeString();
  expect(JSON.stringify(body)).not.toContain(failure);
});

function appWith(stores: {
  people?: PeopleStore;
  credentials?: ReturnType<typeof createCredentialAdminService>;
  auditFails?: boolean;
}) {
  const args: Parameters<typeof createApp> = [loadConfig(testEnvironment())];
  args[1] = {
    handler: () => new Response(null, { status: 204 }),
    api: { getSession: async () => ({ user: admin }) },
  };
  args[2] = { rolesForUser: async () => ["admin"] };
  args[4] = stores.credentials;
  args[12] = {
    insert: async () => {
      if (stores.auditFails) throw new Error(failure);
    },
  };
  args[17] = stores.people;
  return createApp(...args);
}

describe("removing access after a committed revoke", () => {
  for (const auditFails of [true, false]) {
    for (const retirementFails of [true, false]) {
      test(`audit failure=${auditFails}, retirement failure=${retirementFails} reports committed state`, async () => {
        let revoked = false;
        let retirementAttempts = 0;
        const person: Person = {
          id: "member",
          email: "member@example.test",
          name: null,
          image: null,
          role: "user",
          providers: [],
          lastSignedInAt: null,
          revoked: false,
          configuredAdmin: false,
        };
        const people: PeopleStore = {
          list: async () => ({
            people: [{ ...person, revoked }],
            nextCursor: null,
          }),
          find: async () => ({ ...person, revoked }),
          isRevoked: async () => revoked,
          setRole: async () => {},
          restore: async () => {
            revoked = false;
          },
          revoke: async () => {
            revoked = true;
          },
          retireOwned: async () => {
            retirementAttempts++;
            if (retirementFails) throw new Error(failure);
          },
        };
        const app = appWith({ people, auditFails });
        const response = await app.request("/api/admin/people/member/access", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ revoked: true }),
        });
        expect(revoked).toBe(true);
        expect(retirementAttempts).toBe(1);
        const body = await response.json();
        if (auditFails || retirementFails) {
          expect(response.status).toBe(503);
          expect(body).toMatchObject({
            code: "PERSON_ACCESS_PARTIAL",
            accessRevoked: true,
            auditRecorded: !auditFails,
            credentialsRetired: !retirementFails,
          });
          expect(JSON.stringify(body)).not.toContain(failure);
        } else {
          expect(response.status).toBe(200);
          expect(body.person.revoked).toBe(true);
        }
      });
    }
  }
});

describe("credential writes with unavailable audit", () => {
  for (const operation of ["create", "rotate", "revoke"] as const) {
    test(`${operation} reports its committed credential without repeating the write`, async () => {
      const rows = new Map<string, CredentialStatus>();
      let writes = 0;
      const original: CredentialStatus = {
        id: "old",
        kind: "model",
        provider: "openai",
        keyId: "default",
        metadata: {},
        revokedAt: null,
      };
      if (operation !== "create") rows.set(original.id, original);
      const store: CredentialStore & {
        list: () => Promise<CredentialStatus[]>;
      } = {
        list: async () => [...rows.values()],
        create: async (input) => {
          writes++;
          const row = { ...input, id: "new", revokedAt: null };
          rows.set(row.id, row);
          return row;
        },
        rotate: async (input) => {
          writes++;
          rows.set("old", { ...original, revokedAt: new Date() });
          const row = { ...input, id: "new", revokedAt: null };
          rows.set(row.id, row);
          return row;
        },
        revoke: async (id) => {
          writes++;
          const at = new Date();
          rows.set(id, { ...original, revokedAt: at });
          return at;
        },
        findLiveByKey: async () => null,
        isLive: async (id) => rows.get(id)?.revokedAt === null,
        updateSecret: async () => {},
      };
      const credentials = createCredentialAdminService(
        "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
        store,
        {
          insert: async () => {
            throw new Error(failure);
          },
        },
      );
      const app = appWith({ credentials });
      const path =
        operation === "create"
          ? "/api/admin/credentials"
          : `/api/admin/credentials/old/${operation}`;
      const response = await app.request(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "model",
          provider: "openai",
          keyId: "default",
          metadata: {},
          plaintext: "never-echo-this-secret",
        }),
      });
      expect(response.status).toBe(503);
      const body = await response.json();
      expect(body).toMatchObject({
        code: "CREDENTIAL_AUDIT_UNRECORDED",
        committed: true,
        credentialId: operation === "revoke" ? "old" : "new",
      });
      expect(JSON.stringify(body)).not.toContain(failure);
      expect(JSON.stringify(body)).not.toContain("never-echo-this-secret");
      expect(writes).toBe(1);
      const list = await (await app.request("/api/admin/credentials")).json();
      expect(list.credentials).toHaveLength(operation === "rotate" ? 2 : 1);
      expect(
        rows.get(operation === "revoke" ? "old" : "new")?.revokedAt === null,
      ).toBe(operation !== "revoke");
    });
  }
});
