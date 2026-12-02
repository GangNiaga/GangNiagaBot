import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import type { JsonSchemaType } from "@modelcontextprotocol/sdk/validation";
import type { Context } from "hono";
import type { AppVariables, AuthenticatedActor } from "../auth/guards";
import type { PluginStore } from "./store";

type Options = {
  ownsBot: (actor: AuthenticatedActor, botId: string) => Promise<boolean>;
  mayUseBots: (actor: AuthenticatedActor) => Promise<boolean>;
  allowedOrigins: readonly string[];
};
type Store = Pick<PluginStore, "listForAgent" | "callTool">;
const refused = (text: string) => ({
  content: [{ type: "text" as const, text }],
  isError: true as const,
});

/**
 * Stateless, authenticated preview bridge. A browser session is not a Bot credential.
 * A caller must explicitly select a Bot they own; only granted, classified reads
 * are available here. Writes stay on the existing signed run/approval path.
 * The low-level MCP SDK accepts actual JSON Schema, not Zod-shaped assertions.
 */
export function createMcpServerHandler(store: Store, options: Options) {
  return async (c: Context<{ Variables: AppVariables }>) => {
    const actor = c.var.actor;
    if (!actor?.id) return c.json({ error: "Authentication required." }, 401);
    const origin = c.req.header("origin");
    if (origin && !options.allowedOrigins.includes(origin))
      return c.json({ error: "Origin not allowed." }, 403);
    if (!(await options.mayUseBots(actor)))
      return c.json({ error: "Bot access refused." }, 403);
    const botId = c.req.query("botId");
    if (botId !== undefined && (!botId.trim() || botId.length > 200))
      return c.json({ error: "Invalid Bot id." }, 400);
    if (botId && !(await options.ownsBot(actor, botId)))
      return c.json({ error: "Bot not found." }, 404);

    const server = new Server(
      { name: "gangniaga-bot", version: "1.0.0" },
      {
        capabilities: { tools: {} },
        instructions:
          "Authenticated read-only preview. Select an owned Bot with botId to list its granted read tools.",
      },
    );
    const available = async () => {
      if (
        !botId ||
        !(await options.ownsBot(actor, botId)) ||
        !(await options.mayUseBots(actor))
      )
        return [];
      const { tools } = await store.listForAgent(botId);
      return tools.flatMap((tool) => {
        if (
          tool.read !== true ||
          tool.destructive ||
          tool.inputSchema?.type !== "object"
        )
          return [];
        // Compile each schema independently. Malformed/unsupported schemas are never callable.
        try {
          const schema = tool.inputSchema as JsonSchemaType;
          const validate = new AjvJsonSchemaValidator().getValidator<
            Record<string, unknown>
          >(schema);
          return [{ tool, validate }];
        } catch {
          return [];
        }
      });
    };

    server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: (await available()).map(({ tool }) => ({
        name: tool.toolName,
        description: tool.description,
        inputSchema: { ...tool.inputSchema, type: "object" as const },
        annotations: { readOnlyHint: true, destructiveHint: false },
      })),
    }));
    server.setRequestHandler(CallToolRequestSchema, async (request) => {
      if (!botId) return refused("Select an owned Bot first.");
      const entries = (await available()).filter(
        ({ tool }) => tool.toolName === request.params.name,
      );
      if (entries.length !== 1 || !entries[0])
        return refused("Tool not available.");
      const { tool, validate } = entries[0];
      const args = validate(request.params.arguments ?? {});
      if (!args.valid)
        return refused("Tool arguments do not match its schema.");
      try {
        const result = await store.callTool({
          ref: tool.ref,
          args: args.data,
          botId,
          actorId: actor.id,
        });
        return {
          content: [{ type: "text" as const, text: result.text }],
          ...(result.isError ? { isError: true } : {}),
        };
      } catch {
        // The plugin store audits refusals; do not relay SQL, secrets or internal exceptions.
        return refused("Tool execution refused or failed.");
      }
    });
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    await server.connect(transport);
    try {
      return await transport.handleRequest(c.req.raw);
    } finally {
      await server.close();
    }
  };
}
