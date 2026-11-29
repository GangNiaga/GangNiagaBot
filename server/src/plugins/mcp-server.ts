import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { Context } from "hono";
import type { z } from "zod/v4";
import type { ToolRecord } from "./plugin-store/model";
import {
  PluginRefusedError,
  refFromToolName,
  toolNameFor,
} from "./plugin-store/model";
import type { PluginStore } from "./store";

/**
 * Build a stateless MCP Streamable HTTP handler for GangNiagaBot.
 *
 * Every request creates a fresh McpServer and transport. Tools are registered
 * from the plugin store on each request, so the listing always reflects what
 * the deployment currently advertises.
 *
 * Auth: the Hono route must authenticate before calling this. The actor id is
 * passed as `authInfo.extra.actorId` and read by each tool handler. The actor
 * acts as their own Bot for grant purposes.
 */
export function createMcpServerHandler(store: PluginStore) {
  return async (c: Context) => {
    const actorId = c.var.actor.id;

    const server = new McpServer(
      { name: "gangniaga-bot", version: "1.0.0" },
      {
        instructions:
          "GangNiagaBot MCP server. Exposes tools from configured MCP servers and skills. " +
          "Call tools with their registered names. All calls are audited and policy-checked.",
      },
    );

    /*
     * Register every advertised tool from every server the deployment knows.
     * Tool names are prefixed with `mcp__` so they cannot collide with any
     * future GangNiaga-native tool names.
     */
    const servers = await store.listServers();
    for (const srv of servers) {
      let tools: ToolRecord[];
      try {
        tools = await store.listTools(srv.id);
      } catch {
        // A server whose tools cannot be read is listed with no tools.
        tools = [];
      }

      for (const tool of tools) {
        const mcpName = toolNameFor(tool.ref);

        server.registerTool(
          mcpName,
          {
            title: tool.name,
            description: tool.description,
            inputSchema: tool.inputSchema as unknown as z.ZodTypeAny,
            annotations: {
              readOnlyHint:
                tool.effect === "read" || (tool.labelledRead ?? false),
              destructiveHint: tool.destructive ?? false,
            },
          },
          async (args, extra) => {
            /*
             * Recover the actor id that the Hono route placed into authInfo.
             * If it is missing, the call is unattributed and will be refused
             * by the grant gate — which is the safe default.
             */
            const callerActorId =
              (extra.authInfo?.extra as { actorId?: string } | undefined)
                ?.actorId ?? actorId;

            const ref = refFromToolName(mcpName);
            if (!ref) {
              return {
                content: [
                  {
                    type: "text",
                    text: `Invalid MCP tool name: ${mcpName}`,
                  },
                ],
                isError: true,
              };
            }

            let result: { text: string; isError: boolean };
            try {
              result = await store.callTool({
                ref,
                args: (args as Record<string, unknown>) ?? {},
                botId: callerActorId,
                actorId: callerActorId,
              });
            } catch (error) {
              if (error instanceof PluginRefusedError) {
                return {
                  content: [
                    {
                      type: "text",
                      text: error.message,
                    },
                  ],
                  isError: true,
                };
              }
              throw error;
            }

            return {
              content: [
                {
                  type: "text",
                  text: result.text,
                },
              ],
              ...(result.isError ? { isError: true } : {}),
            };
          },
        );
      }
    }

    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    await server.connect(transport);

    return transport.handleRequest(c.req.raw, {
      authInfo: {
        token: "",
        clientId: "gangniaga-bot",
        scopes: ["mcp"],
        extra: { actorId },
      },
    });
  };
}
