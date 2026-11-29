import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { AppVariables } from "../src/auth/guards";
import { organizationIdentity } from "../src/organizations/identity";
import { createOrganizationRoutes } from "../src/organizations/routes";
import type { OrganizationService } from "../src/organizations/service";

describe("organization installation boundary", () => {
  test("identities cannot alias users, deployments, roles or tuple delimiters", () => {
    const first = organizationIdentity("deployment", "owner", "store");
    expect(first.id).toEqual(
      organizationIdentity("deployment", "owner", "store").id,
    );
    expect(first.roleId("finance")).not.toBe(first.roleId("sales"));
    expect(first.roleId("sales")).not.toBe(
      organizationIdentity("deployment", "other", "store").roleId("sales"),
    );
    expect(first.roleId("sales")).not.toBe(
      organizationIdentity("other", "owner", "store").roleId("sales"),
    );
    expect(organizationIdentity("a:b", "c", "d").id).not.toBe(
      organizationIdentity("a", "b:c", "d").id,
    );
    expect(first.channelId("finance")).not.toBe(first.roleId("finance"));
  });
  test("invalid install bodies never reach the service and unexpected failures are safe", async () => {
    let calls = 0;
    const service = {
      catalog: () => ({ templates: [], roles: [], departments: [] }),
      preview: async () => {
        calls++;
        throw new Error("secret-internal-value");
      },
      install: async () => {
        calls++;
        throw new Error("secret-internal-value");
      },
    } as unknown as OrganizationService;
    const app = new Hono<{ Variables: AppVariables }>();
    app.use("*", async (context, next) => {
      context.set("actor", {
        id: "admin",
        email: "admin@example.test",
        role: "admin",
      });
      await next();
    });
    app.route(
      "/",
      createOrganizationRoutes({
        service,
        requireAdmin: async (_context, next) => {
          await next();
        },
      }),
    );
    expect(
      (
        await app.request("/install", {
          method: "POST",
          body: JSON.stringify({ actorId: "foreign" }),
          headers: { "Content-Type": "application/json" },
        })
      ).status,
    ).toBe(400);
    expect(calls).toBe(0);
    const valid = {
      templateId: "my-sme",
      language: "bm",
      companyName: "Kedai",
      organizationKey: "kedai",
      roleKeys: ["sales"],
    };
    const response = await app.request("/preview", {
      method: "POST",
      body: JSON.stringify(valid),
      headers: { "Content-Type": "application/json" },
    });
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret-internal-value");
    expect(calls).toBe(1);
  });
});
