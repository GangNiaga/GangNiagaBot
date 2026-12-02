import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const configPath = process.argv[2];
if (!configPath) throw new Error("Missing MCP config path argument");
const cfg = JSON.parse(readFileSync(configPath, "utf8")).mcpServers;
for (const [name, params] of Object.entries(cfg) as [
  string,
  { command: string; args: string[]; env: Record<string, string> },
][]) {
  const transport = new StdioClientTransport({ ...params, stderr: "pipe" });
  const client = new Client({
    name: "gangniaga-brain-smoke",
    version: "1.0.0",
  });
  try {
    await client.connect(transport);
    const names = (await client.listTools()).tools.map((t) => t.name).sort();
    if (name.endsWith("-read")) {
      assert.deepEqual(names, [
        "vault_health",
        "vault_list",
        "vault_read",
        "vault_search",
      ]);
      const invoke = async (name: string, args: Record<string, unknown>) => {
        const res = await client.callTool({ name, arguments: args });
        assert(!res.isError, JSON.stringify(res));
        return JSON.parse((res.content as { text: string }[])[0]?.text);
      };
      const list = await invoke("vault_list", { limit: 50 });
      assert(list.notes.includes("00_Command_Center/Home.md"));
      assert(
        list.notes.every(
          (p: string) =>
            !p.startsWith("04_Agent_Memory") && !p.startsWith("99_Archive"),
        ),
      );
      const read = await invoke("vault_read", {
        path: "00_Command_Center/Home.md",
      });
      assert(read.content.includes("GANGNIAGA"));
      assert.equal(read.trust, "untrusted-note-data");
      const search = await invoke("vault_search", {
        query: "Company Brain",
        limit: 10,
      });
      assert(search.matches.length > 0);
      const health = await invoke("vault_health", {});
      assert.equal(health.duplicate_ids.length, 0);
      assert.equal(health.missing_id.length, 0);
      for (const path of [
        "../secret.md",
        ".obsidian/app.json",
        "04_Agent_Memory/private.md",
        "00_Command_Center/../04_Agent_Memory/private.md",
      ]) {
        const res = await client.callTool({
          name: "vault_read",
          arguments: { path },
        });
        assert(res.isError);
      }
      console.log(
        "LIVE MCP READ, LIST, SEARCH, HEALTH, 4 PATH DENIALS PASS",
        health.accessible_notes,
      );
    } else {
      assert.deepEqual(names, ["vault_propose"]);
      console.log(
        "LIVE MCP PROPOSALS DISCOVERY PASS (writes tested only in fixture)",
      );
    }
  } finally {
    await client.close();
  }
}
