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

  test("serves the first-party WebMCP Origin-Trial header on SPA routes", () => {
    const config = readVercelJson();
    const headerRule = config.headers?.find((h: { source: string }) =>
      h.source.startsWith("/(("),
    );
    expect(headerRule).toBeDefined();
    const originTrial = headerRule.headers.find(
      (h: { key: string }) => h.key === "Origin-Trial",
    );
    expect(originTrial?.value).toBeTruthy();
    const raw = Buffer.from(originTrial.value, "base64");
    const payloadLen = raw.readUInt32BE(65);
    const payload = JSON.parse(
      raw.subarray(69, 69 + payloadLen).toString("utf8"),
    ) as {
      origin?: string;
      feature?: string;
      isSubdomain?: boolean;
      isThirdParty?: boolean;
    };
    expect(payload.origin).toBe("https://gangniaga.my:443");
    expect(payload.feature).toBe("WebMCP");
    expect(payload.isSubdomain).toBe(true);
    expect(payload.isThirdParty).toBeUndefined();
  });
});
