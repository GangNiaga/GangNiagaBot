import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PETDEX_FRAME_COUNTS, spriteLayout } from "@/lib/living-agent-atlas";
import { PETDEX_FRAME, PETDEX_ROWS } from "@/lib/living-agent-state";

const CHARACTER_IDS = [
  "boss",
  "operator",
  "broker",
  "engineer",
  "archivist",
  "runner",
] as const;

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

test("full Petdex dimensions and row-specific frame bounds", () => {
  expect(PETDEX_FRAME_COUNTS).toEqual([6, 8, 8, 4, 5, 8, 6, 6, 6]);
  expect(PETDEX_FRAME_COUNTS.reduce((sum, n) => sum + n, 0)).toBe(57);
  expect(PETDEX_ROWS).toHaveLength(9);
  const working = spriteLayout("working", 1536, 1872);
  expect(working).toMatchObject({
    row: 7,
    columns: 8,
    rows: 9,
    frames: 6,
    rowPercent: 87.5,
  });
  expect(working?.endPercent).toBeCloseTo(85.7142857);
  expect(spriteLayout("failed", 1536, 1872)).toMatchObject({
    row: 5,
    frames: 8,
  });
  expect(spriteLayout("approval", 1536, 1872)).toMatchObject({
    row: 6,
    frames: 6,
  });
  expect(spriteLayout("quiet", 1536, 1872)).toMatchObject({
    row: 0,
    frames: 6,
  });
  expect(spriteLayout("review", 1536, 1872)).toMatchObject({
    row: 8,
    frames: 6,
  });
});

test("missing, paused or malformed artwork fails closed", () => {
  for (const phase of ["unknown", "paused"] as const)
    expect(spriteLayout(phase, 1536, 1872)).toBeUndefined();
  expect(spriteLayout("working", 1152, 208)).toBeUndefined();
  expect(spriteLayout("working", 1536, 1871)).toBeUndefined();
  expect(spriteLayout("working", 0, 0)).toBeUndefined();
  expect(spriteLayout("working", 1152, 208, true)).toMatchObject({
    row: 0,
    frames: 6,
    endPercent: 120,
  });
  expect(spriteLayout("failed", 1152, 208, true)).toBeUndefined();
});

test("all six PIX-02 atlases exist on disk as distinct 1536x1872 RGBA PNGs", () => {
  const livingDir = resolve(
    import.meta.dir,
    "../src/assets/brand/pixel/living",
  );
  const hashes = new Set<string>();

  for (const id of CHARACTER_IDS) {
    const filePath = resolve(livingDir, `${id}-atlas.png`);
    const buf = readFileSync(filePath);
    expect(buf.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    const bitDepth = buf[24];
    const colorType = buf[25];
    expect(width).toBe(PETDEX_FRAME.columns * PETDEX_FRAME.width);
    expect(height).toBe(PETDEX_FRAME.rows * PETDEX_FRAME.height);
    expect(bitDepth).toBe(8);
    expect(colorType).toBe(6); // Truecolor with alpha (RGBA)
    hashes.add(createHash("sha256").update(buf).digest("hex"));
  }

  // Every character must have its own distinct artwork (no duplicate placeholder copy)
  expect(hashes.size).toBe(CHARACTER_IDS.length);
});

test("living-gang.css disables sprite animation under prefers-reduced-motion", () => {
  const cssPath = resolve(
    import.meta.dir,
    "../src/components/agents/living-gang.css",
  );
  const css = readFileSync(cssPath, "utf8");
  expect(css).toContain("prefers-reduced-motion: reduce");
  expect(css).toContain("animation: none");
});
