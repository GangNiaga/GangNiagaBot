import { expect, test } from "bun:test";
import type { AgentProfileStore } from "../src/agents/profile-store";
import { createApp } from "../src/app";
import type { AuthService, RoleRepository } from "../src/auth/guards";
import { loadConfig } from "../src/config";
import type { PluginStore } from "../src/plugins/store";
import { testEnvironment } from "./support/environment";

test("diagnostics require identity and tool catalogs enforce Bot visibility", async () => {
  const auth: AuthService = {
    handler: () => new Response(),
    api: {
      getSession: async ({ headers }) =>
        headers.has("authorization")
          ? { user: { id: "person", email: "person@example.test" } }
          : null,
    },
  };
  const roles: RoleRepository = { rolesForUser: async () => ["user"] };
  const args: Parameters<typeof createApp> = [
    loadConfig(testEnvironment()),
    auth,
    roles,
  ];
  args[9] = {
    get: async (_actor: unknown, id: string) =>
      id === "owned" ? { id } : null,
  } as unknown as AgentProfileStore;
  args[14] = {
    brokerProvider: "composio",
    listForAgent: async () => ({
      tools: [
        {
          toolName: "read_record",
          ref: "records/read",
          description: "Read records",
          inputSchema: { type: "object" },
        },
      ],
    }),
  } as unknown as PluginStore;
  const app = createApp(...args);
  expect((await app.request("/api/health")).status).toBe(401);
  expect((await app.request("/api/tools?botId=owned")).status).toBe(401);
  const headers = { authorization: "Bearer test" };
  expect(
    (await app.request("/api/tools?botId=other", { headers })).status,
  ).toBe(404);
  const response = await app.request("/api/tools?botId=owned", { headers });
  expect(response.status).toBe(200);
  expect((await response.json()).tools[0].name).toBe("read_record");
  expect((await app.request("/api/health", { headers })).status).toBe(200);
  args[34] = {
    toolCatalog: async (actorId, botId, threadId) => {
      expect([actorId, botId, threadId]).toEqual(["person", "owned", "thread"]);
      return [
        {
          name: "remember",
          description: "Memory",
          parameters: { type: "object" },
          requiredPermissions: ["memory"],
          category: "core",
        },
      ];
    },
  };
  const runtimeApp = createApp(...args);
  const runtime = await runtimeApp.request(
    "/api/tools?botId=owned&threadId=thread",
    { headers },
  );
  expect((await runtime.json()).tools[0].name).toBe("remember");
  expect(
    (await runtimeApp.request("/api/tools?botId=owned&threadId=", { headers }))
      .status,
  ).toBe(400);
});

test("authenticated diagnostics report a degraded database without exposing errors", async () => {
  const auth: AuthService = {
    handler: () => new Response(),
    api: {
      getSession: async () => ({
        user: { id: "person", email: "person@example.test" },
      }),
    },
  };
  const roles: RoleRepository = {
    rolesForUser: async () => {
      throw new Error("database password and internal host");
    },
  };
  const app = createApp(loadConfig(testEnvironment()), auth, roles);
  const response = await app.request("/api/health", {
    headers: { authorization: "Bearer test" },
  });
  expect(response.status).toBe(503);
  const body = await response.json();
  expect(body.status).toBe("degraded");
  expect(body.checks.database).toBe(false);
  expect(JSON.stringify(body)).not.toContain("internal host");
});

test("single-user diagnostics use the existing local access boundary and real database probe", async () => {
  const config = {
    ...loadConfig(testEnvironment()),
    singleUser: true,
    singleUserAccess: { thisMachineOnly: true, hosts: [] },
  };
  const seen: string[] = [];
  const roles: RoleRepository = {
    rolesForUser: async (id) => {
      seen.push(id);
      return ["admin"];
    },
  };
  const app = createApp(config, undefined, roles);
  const local = await app.request(
    "http://localhost:3001/api/health",
    {},
    { caller: { address: "127.0.0.1" } },
  );
  expect(local.status).toBe(200);
  expect((await local.json()).checks.database).toBe(true);
  expect(seen).toEqual(["dev-local-user"]);
  for (const [url, address] of [
    ["http://localhost:3001/api/health", "192.0.2.1"],
    ["http://untrusted.example/api/health", "127.0.0.1"],
  ]) {
    expect((await app.request(url, {}, { caller: { address } })).status).toBe(
      403,
    );
  }
  expect(seen).toEqual(["dev-local-user"]);
  const failed = createApp(config, undefined, {
    rolesForUser: async () => {
      throw new Error("private db error");
    },
  });
  const response = await failed.request("/api/health");
  expect(response.status).toBe(503);
  expect((await response.json()).checks.database).toBe(false);
});
