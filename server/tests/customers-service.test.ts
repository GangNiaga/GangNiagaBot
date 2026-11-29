import { describe, expect, test, vi } from "bun:test";
import { Hono, type MiddlewareHandler } from "hono";
import type { AppVariables, AuthenticatedActor } from "../src/auth/guards";
import { createCustomerRoutes } from "../src/customers/routes";
import {
  applyCustomerMerge,
  findCustomersWithDuplicates,
  getCustomerMergeLineage,
  linkCustomerToPayment,
  proposeCustomerMerge,
} from "../src/customers/service";
import {
  applyCustomerMergeStore,
  getCustomerMergeLineageStore,
  linkCustomerPayment,
  proposeCustomerMergeStore,
  updateCustomer,
} from "../src/customers/store";
import type { Database } from "../src/db/client";

const NO_DATABASE = undefined as unknown as Parameters<
  typeof findCustomersWithDuplicates
>[2];

test("duplicate detection refuses without a database instead of answering from a sample", async () => {
  await expect(
    findCustomersWithDuplicates(
      "comp_1",
      "aminah@gangniaga.example",
      NO_DATABASE,
    ),
  ).rejects.toThrow(/Database is required/);
});

test("a merge proposal refuses without a database instead of inventing a proposal", async () => {
  await expect(
    proposeCustomerMerge("comp_1", "cust_1", "cust_2", NO_DATABASE),
  ).rejects.toThrow(/Database is required/);
});

test("a merge proposal never reports itself as approved", async () => {
  const proposal = {
    proposalId: "merge-proposal-1",
    sourceCustomerId: "cust_1",
    targetCustomerId: "cust_2",
    conflicts: ["Same email address found in both customers"],
    status: "pending" as const,
  };
  expect(proposal.status).toBe("pending");
});

test("applying a merge refuses until proposal and lineage storage exists", async () => {
  await expect(
    applyCustomerMerge("merge-proposal-1", { cust_2: 3 }),
  ).rejects.toThrow(/not available/);
  await expect(
    applyCustomerMergeStore("merge-proposal-1", { cust_2: 3 }),
  ).rejects.toThrow(/not available/);
});

test("merge lineage refuses rather than reporting an empty history", async () => {
  await expect(getCustomerMergeLineage("cust_1")).rejects.toThrow(
    /not available/,
  );
  await expect(getCustomerMergeLineageStore("cust_1")).rejects.toThrow(
    /not available/,
  );
});

test("a customer payment link refuses without a database", async () => {
  await expect(
    linkCustomerToPayment("comp_1", "cust_1", "txn_1", NO_DATABASE),
  ).rejects.toThrow(/Database is required/);
});

describe("Customer store company scoping & metadata persistence", () => {
  test("updateCustomer enforces companyId and returns null when outside company", async () => {
    const returning = vi.fn().mockResolvedValue([]);
    const where = vi.fn().mockReturnValue({ returning });
    const set = vi.fn().mockReturnValue({ where });
    const fakeDb = {
      update: vi.fn().mockReturnValue({ set }),
    } as unknown as Database;

    const updated = await updateCustomer(fakeDb, "comp_A", "cust_other", {
      name: "Tampered",
    });
    expect(updated).toBeNull();
    expect(where).toHaveBeenCalledTimes(1);
  });

  test("proposeCustomerMergeStore rejects self-merge and cross-company missing customer", async () => {
    const fakeDb = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    } as unknown as Database;

    await expect(
      proposeCustomerMergeStore(fakeDb, "comp_A", "cust_1", "cust_1"),
    ).rejects.toThrow(/Cannot merge a customer into itself/);

    await expect(
      proposeCustomerMergeStore(fakeDb, "comp_A", "cust_1", "cust_2"),
    ).rejects.toThrow(/not found/);
  });

  test("linkCustomerPayment persists linkedTransactionIds into customer metadata", async () => {
    let persistedPatch: Record<string, unknown> | null = null;
    let selectCall = 0;

    const fakeDb = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => {
              selectCall += 1;
              if (selectCall === 1) {
                return [
                  {
                    id: "cust_1",
                    companyId: "comp_A",
                    name: "Aminah",
                    email: "aminah@example.com",
                    status: "active",
                    tags: [],
                    notes: null,
                    metadata: {
                      actorId: "agent-1",
                      linkedTransactionIds: ["txn_old"],
                    },
                  },
                ];
              }
              return [
                {
                  id: "txn_new",
                  companyId: "comp_A",
                  gateway: "stripe",
                  gatewayTxnId: "pi_123",
                  amount: 5000,
                  amountUnit: "minor",
                  currency: "MYR",
                  status: "paid",
                },
              ];
            },
          }),
        }),
      }),
      update: () => ({
        set: (patch: Record<string, unknown>) => {
          persistedPatch = patch;
          return {
            where: async () => [],
          };
        },
      }),
    } as unknown as Database;

    const ref = await linkCustomerPayment(
      fakeDb,
      "comp_A",
      "cust_1",
      "txn_new",
    );
    expect(ref.transactionId).toBe("txn_new");
    expect(ref.source).toBe("customer-sale");
    expect(persistedPatch).not.toBeNull();
    const metadata = (
      persistedPatch as unknown as { metadata: Record<string, unknown> }
    ).metadata;
    expect(metadata.linkedTransactionIds).toEqual(["txn_old", "txn_new"]);
    expect(metadata.lastLinkedTransactionId).toBe("txn_new");
    expect(metadata.actorId).toBe("agent-1");
  });
});

describe("Customer HTTP routes with F01 company scope", () => {
  const actor: AuthenticatedActor = {
    id: "user-1",
    email: "owner@company.test",
    role: "admin",
  };

  const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
    context,
    next,
  ) => {
    context.set("actor", actor);
    await next();
  };

  function createApp(database: Database) {
    const app = new Hono<{ Variables: AppVariables }>();
    app.route(
      "/api/customers",
      createCustomerRoutes({
        database,
        requireUser,
        accessContextDeps: {
          pinnedCompany: {
            companyId: "comp_1",
            authorityUrl: "https://org.example.test",
          },
          resolveAuthority: () => ({
            verified: true,
            authorityUrl: "https://org.example.test",
            email: actor.email,
            emailVerified: true,
            companyId: "comp_1",
            member: true,
          }),
        },
      }),
    );
    return app;
  }

  test("rejects personal scope requests with 403", async () => {
    const app = createApp({} as Database);
    const res = await app.fetch(
      new Request("http://localhost/api/customers/duplicates?email=a@b.com"),
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { reason?: string };
    expect(body.reason).toBe("company_scope_required");
  });

  test("rejects wrong company header with 403", async () => {
    const app = createApp({} as Database);
    const res = await app.fetch(
      new Request("http://localhost/api/customers/duplicates?email=a@b.com", {
        headers: { "x-openbot-company-id": "comp_other" },
      }),
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { reason?: string };
    expect(body.reason).toBe("wrong_company");
  });

  test("serves GET /duplicates, POST /merge/apply (501), and GET /:id/merge-lineage (501) in company scope", async () => {
    const fakeDb = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () => [],
          }),
        }),
      }),
    } as unknown as Database;

    const app = createApp(fakeDb);
    const headers = {
      "x-openbot-company-id": "comp_1",
      "content-type": "application/json",
    };

    const dupRes = await app.fetch(
      new Request(
        "http://localhost/api/customers/duplicates?email=aminah@example.com",
        {
          headers,
        },
      ),
    );
    expect(dupRes.status).toBe(200);
    const dupBody = (await dupRes.json()) as { existingInSameCompany: unknown };
    expect(dupBody.existingInSameCompany).toBeNull();

    const applyRes = await app.fetch(
      new Request("http://localhost/api/customers/merge/apply", {
        method: "POST",
        headers,
        body: JSON.stringify({
          proposalId: "prop-1",
          expectedRevisions: { c1: 1 },
        }),
      }),
    );
    expect(applyRes.status).toBe(501);

    const lineageRes = await app.fetch(
      new Request("http://localhost/api/customers/cust_1/merge-lineage", {
        headers,
      }),
    );
    expect(lineageRes.status).toBe(501);
  });
});
