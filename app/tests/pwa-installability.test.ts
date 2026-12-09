import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const app = new URL("../", import.meta.url);
const html = readFileSync(new URL("index.html", app), "utf8");
const manifest = JSON.parse(
  readFileSync(new URL("public/manifest.webmanifest", app), "utf8"),
) as {
  id: string;
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: string;
  icons: { src: string; sizes: string; type: string; purpose: string }[];
};

describe("GangNiagaBot's installable web app", () => {
  test("links the manifest and starts at the existing same-origin app entry", () => {
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest"');
    expect(manifest.name).toBe("GangNiagaBot");
    expect(manifest.short_name).toBe("GangNiagaBot");
    expect(manifest.id).toBe("/");
    expect(manifest.start_url).toBe("/");
    expect(manifest.scope).toBe("/");
    expect(manifest.display).toBe("standalone");
  });

  test("ships regular and maskable launcher icons with matching PNG dimensions", () => {
    expect(
      manifest.icons.map(({ purpose, sizes }) => [purpose, sizes]),
    ).toEqual([
      ["any", "192x192"],
      ["any", "512x512"],
      ["maskable", "512x512"],
    ]);

    for (const icon of manifest.icons) {
      expect(icon.src).toMatch(/^\/pwa\/[\w-]+\.png$/);
      expect(icon.type).toBe("image/png");

      const png = readFileSync(new URL(`public${icon.src}`, app));
      const [width, height] = icon.sizes.split("x").map(Number);
      expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(png.toString("ascii", 12, 16)).toBe("IHDR");
      expect(png.readUInt32BE(16)).toBe(width);
      expect(png.readUInt32BE(20)).toBe(height);
    }
  });
});
