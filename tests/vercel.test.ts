import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

function readVercelJson() {
  return JSON.parse(readFileSync(join(root, "vercel.json"), "utf8"));
}

describe("vercel.json rewrites", () => {
  test("has a /mcp route that proxies to the same backend as /api", () => {
    const config = readVercelJson();
    const mcpRoute = config.rewrites.find(
      (r: { source: string }) => r.source === "/mcp/:path*",
    );
    expect(mcpRoute).toBeDefined();
    expect(mcpRoute.destination).toBe("https://api.gangniaga.my/mcp/:path*");
  });

  test("catch-all excludes /mcp so MCP requests are not served index.html", () => {
    const config = readVercelJson();
    const catchAll = config.rewrites.find((r: { source: string }) =>
      r.source.startsWith("/(("),
    );
    expect(catchAll).toBeDefined();
    // Vercel anchors the source regex to the full pathname, so a full
    // match of "/mcp/sse" against the catch-all must fail.
    const source = catchAll.source;
    expect(new RegExp(`^${source}$`).test("/mcp/sse")).toBe(false);
    // And "/api/..." must also not match the catch-all.
    expect(new RegExp(`^${source}$`).test("/api/sse")).toBe(false);
    // But an ordinary page path should still match.
    expect(new RegExp(`^${source}$`).test("/settings")).toBe(true);
  });

  test("keeps the existing /api route alongside /mcp", () => {
    const config = readVercelJson();
    const apiRoute = config.rewrites.find(
      (r: { source: string }) => r.source === "/api/:path*",
    );
    expect(apiRoute).toBeDefined();
    expect(apiRoute.destination).toBe("https://api.gangniaga.my/api/:path*");
  });
});
