import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

type ManifestShortcut = {
  name: string;
  short_name?: string;
  description?: string;
  url: string;
};

type WebAppManifest = {
  id?: string;
  name?: string;
  short_name?: string;
  start_url?: string;
  scope?: string;
  display?: string;
  icons?: Array<{ src: string; sizes: string; type: string; purpose?: string }>;
  edge_side_panel?: { preferred_width?: number };
  shortcuts?: ManifestShortcut[];
  share_target?: {
    action?: string;
    method?: string;
    enctype?: string;
    params?: { title?: string; text?: string; url?: string };
  };
};

function readManifest(): WebAppManifest {
  const path = join(import.meta.dir, "..", "public", "manifest.webmanifest");
  return JSON.parse(readFileSync(path, "utf8")) as WebAppManifest;
}

test("manifest preserves core PWA identity and configures Microsoft Edge sidebar, shortcuts, and share target", () => {
  const manifest = readManifest();

  expect(manifest.id).toBe("/");
  expect(manifest.start_url).toBe("/");
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons?.length ?? 0).toBeGreaterThanOrEqual(3);

  const preferredWidth = manifest.edge_side_panel?.preferred_width;
  expect(typeof preferredWidth).toBe("number");
  expect(preferredWidth).toBeGreaterThanOrEqual(320);
  expect(preferredWidth).toBeLessThanOrEqual(480);

  const shortcutUrls = (manifest.shortcuts ?? []).map((item) => item.url);
  expect(shortcutUrls).toContain("/boardroom");
  expect(shortcutUrls).toContain("/bots");
  expect(shortcutUrls).toContain("/capabilities/skills");
  for (const item of manifest.shortcuts ?? []) {
    expect(item.name.trim().length).toBeGreaterThan(0);
    expect(item.url.startsWith("/")).toBe(true);
  }

  expect(manifest.share_target).toEqual({
    action: "/",
    method: "GET",
    enctype: "application/x-www-form-urlencoded",
    params: {
      title: "title",
      text: "text",
      url: "url",
    },
  });
});
