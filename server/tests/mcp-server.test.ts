import { expect, test } from "bun:test";
import { Hono } from "hono";
import type { AppVariables } from "../src/auth/guards";
import { createMcpServerHandler } from "../src/plugins/mcp-server";
import type { GrantedPlugins } from "../src/plugins/store";

const read = {
  ref: "example/read",
  toolName: "mcp__example__read",
  description: "Read a fixture",
  inputSchema: {
    type: "object",
    properties: { id: { type: "string" } },
    required: ["id"],
    additionalProperties: false,
  },
  destructive: false,
  read: true,
};
function fixture() {
  let granted = true;
  let calls = 0;
  const app = new Hono<{ Variables: AppVariables }>();
  app.use("*", async (c, next) => {
    if (c.req.header("x-fixture-user") !== "owner")
      return c.json({ error: "Authentication required." }, 401);
    c.set("actor", { id: "owner", email: "owner@example.test", role: "user" });
    await next();
  });
  app.all(
    "/mcp",
    createMcpServerHandler(
      {
        listForAgent: async (): Promise<GrantedPlugins> => ({
          tools: granted
            ? [
                read,
                {
                  ...read,
                  ref: "example/write",
                  toolName: "write",
                  read: false,
                },
                {
                  ...read,
                  ref: "example/destructive",
                  toolName: "destructive",
                  destructive: true,
                },
                {
                  ...read,
                  ref: "example/bad",
                  toolName: "bad",
                  inputSchema: {
                    type: "object",
                    properties: { id: { type: "invalid" } },
                  },
                },
              ]
            : [],
          skills: [],
        }),
        callTool: async (input) => {
          calls++;
          expect(input.actorId).toBe("owner");
          expect(input.botId).toBe("owned");
          expect(input.ref).toBe(read.ref);
          return { text: "fixture result", isError: false };
        },
      },
      {
        ownsBot: async (_, id) => id === "owned",
        mayUseBots: async () => true,
        allowedOrigins: ["https://app.example.test"],
      },
    ),
  );
  const send = async (
    method: string,
    params: unknown = {},
    suffix = "?botId=owned",
    headers: Record<string, string> = {},
  ) => {
    const response = await app.request(`/mcp${suffix}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "x-fixture-user": "owner",
        ...headers,
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    return { status: response.status, body: await response.json() };
  };
  return {
    send,
    calls: () => calls,
    revoke: () => {
      granted = false;
    },
  };
}

test("initialize succeeds without a registered Bot or a tool lookup", async () => {
  const f = fixture();
  const response = await f.send(
    "initialize",
    {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "fixture", version: "1" },
    },
    "",
  );
  expect(response.status).toBe(200);
  expect(response.body.result.serverInfo.name).toBe("gangniaga-bot");
  expect((await f.send("tools/list", {}, "")).body.result.tools).toEqual([]);
});
test("listing preserves JSON Schema and exposes only granted safe reads", async () => {
  const f = fixture();
  const response = await f.send("tools/list");
  expect(response.status).toBe(200);
  expect(
    response.body.result.tools.map((t: { name: string }) => t.name),
  ).toEqual([read.toolName]);
  expect(response.body.result.tools[0].inputSchema).toEqual(read.inputSchema);
});
test("valid tool call executes, malformed or revoked call does not", async () => {
  const f = fixture();
  expect(
    (
      await f.send("tools/call", {
        name: read.toolName,
        arguments: { id: "1" },
      })
    ).body.result.content[0].text,
  ).toBe("fixture result");
  expect(
    (await f.send("tools/call", { name: read.toolName, arguments: { id: 1 } }))
      .body.result.isError,
  ).toBe(true);
  expect(
    (await f.send("tools/call", { name: "write", arguments: { id: "1" } })).body
      .result.isError,
  ).toBe(true);
  f.revoke();
  expect(
    (
      await f.send("tools/call", {
        name: read.toolName,
        arguments: { id: "1" },
      })
    ).body.result.isError,
  ).toBe(true);
  expect(f.calls()).toBe(1);
});
test("unauthenticated, foreign Bot and foreign origin fail closed", async () => {
  const f = fixture();
  expect(
    (
      await f.send("tools/list", {}, "?botId=owned", {
        "x-fixture-user": "other",
      })
    ).status,
  ).toBe(401);
  expect((await f.send("tools/list", {}, "?botId=other")).status).toBe(404);
  expect(
    (
      await f.send("tools/list", {}, "?botId=owned", {
        origin: "https://evil.example.test",
      })
    ).status,
  ).toBe(403);
  expect(f.calls()).toBe(0);
});
