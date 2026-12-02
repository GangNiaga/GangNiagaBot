import { expect, test } from "bun:test";
import { spriteLayout, PETDEX_FRAME_COUNTS } from "@/lib/living-agent-atlas";

test("full Petdex dimensions and row-specific frame bounds", () => {
  expect(PETDEX_FRAME_COUNTS).toEqual([6, 8, 8, 4, 5, 8, 6, 6, 6]);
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
