#!/usr/bin/env bun
/**
 * Deterministic GANGNIAGA Product Quality & Design System Audit.
 *
 * Inventories all frontend TSX files, routes, raw <button> usage, arbitrary
 * pixel font-size overrides, theme-token regressions, and checks high-impact
 * product quality invariants without invoking paid APIs or mutating state.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = join(import.meta.dir, "..");
const APP_SRC = join(ROOT, "app", "src");

function walk(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else acc.push(full);
  }
  return acc;
}

const allFiles = walk(APP_SRC);
const tsxFiles = allFiles.filter((f) => f.endsWith(".tsx"));
const cssFiles = allFiles.filter((f) => f.endsWith(".css"));
const routeFiles = walk(join(APP_SRC, "routes")).filter(
  (f) => f.endsWith(".tsx") || f.endsWith(".ts"),
);

let rawButtons = 0;
let rawButtonFiles = 0;
let sharedButtons = 0;
let arbitraryFonts = 0;
let arbitraryFontFiles = 0;
let nestedInteractiveIssues = 0;
let hardcodedGrayTokens = 0;

const hotspotRawButtons: Array<{ file: string; count: number }> = [];
const hotspotFonts: Array<{ file: string; count: number }> = [];
const guardedFiles = [
  "app/src/components/dashboard/bento-command-deck.tsx",
  "app/src/components/ceo/boardroom-workspace.tsx",
  "app/src/components/library/library-page.tsx",
  "app/src/components/automation/automation-page.tsx",
  "app/src/components/manage/skills-page.tsx",
  "app/src/routes/_authed/settings/components-gallery/index.tsx",
  "app/src/components/studio/studio-stage.tsx",
  "app/src/components/studio/studio-canvas.tsx",
  "app/src/components/desktop/desktop-pet-overlay.tsx",
];

const guardFailures: string[] = [];

for (const file of tsxFiles) {
  const rel = relative(ROOT, file).replaceAll("\\", "/");
  const txt = readFileSync(file, "utf8");
  const rb = (txt.match(/<button\b/g) ?? []).length;
  const sb = (txt.match(/<Button\b/g) ?? []).length;
  const af = (txt.match(/text-\[\d+px\]/g) ?? []).length;
  const gray = (txt.match(/\b(?:bg|text|border)-gray-\d+\b/g) ?? []).length;

  if (rb > 0) {
    rawButtons += rb;
    rawButtonFiles += 1;
    hotspotRawButtons.push({ file: rel, count: rb });
  }
  sharedButtons += sb;
  if (af > 0) {
    arbitraryFonts += af;
    arbitraryFontFiles += 1;
    hotspotFonts.push({ file: rel, count: af });
  }
  hardcodedGrayTokens += gray;

  if (/<button\b[\s\S]{0,600}<details\b/.test(txt)) {
    nestedInteractiveIssues += 1;
    guardFailures.push(`Nested <details> inside <button> in ${rel}`);
  }

  if (guardedFiles.includes(rel)) {
    if (af > 0) {
      guardFailures.push(
        `Guarded NIAGA/PIXEL file has ${af} arbitrary text-[Npx]: ${rel}`,
      );
    }
    if (gray > 0) {
      guardFailures.push(
        `Guarded NIAGA/PIXEL file has ${gray} hardcoded gray-* classes: ${rel}`,
      );
    }
  }
}

hotspotRawButtons.sort((a, b) => b.count - a.count);
hotspotFonts.sort((a, b) => b.count - a.count);

const report = {
  tsxFiles: tsxFiles.length,
  routeFiles: routeFiles.length,
  cssFiles: cssFiles.length,
  rawButtons,
  rawButtonFiles,
  sharedButtons,
  arbitraryFonts,
  arbitraryFontFiles,
  hardcodedGrayTokens,
  nestedInteractiveIssues,
  topRawButtonHotspots: hotspotRawButtons.slice(0, 8),
  topArbitraryFontHotspots: hotspotFonts.slice(0, 8),
  guardFailures,
};

console.log(JSON.stringify(report, null, 2));
if (guardFailures.length > 0) {
  process.exit(1);
}
