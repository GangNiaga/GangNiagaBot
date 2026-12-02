import {
  PETDEX_FRAME,
  PETDEX_ROWS,
  petdexRowFor,
  type LivingPhase,
} from "@/lib/living-agent-state";

/** Petdex-compatible rows. The last two unused cells of a six-frame row are never shown. */
export const PETDEX_FRAME_COUNTS = [6, 8, 8, 4, 5, 8, 6, 6, 6] as const;

export type SpriteLayout = {
  width: number;
  height: number;
  frames: number;
  columns: number;
  rows: number;
  row: number;
  rowPercent: number;
  endPercent: number;
  durationMs: number;
};

export function spriteLayout(
  phase: LivingPhase,
  width: number,
  height: number,
  pilot = false,
): SpriteLayout | undefined {
  // A missing or paused observation never starts an activity animation.
  if (phase === "unknown" || phase === "paused") return undefined;
  const columns = pilot ? 6 : PETDEX_FRAME.columns;
  const rows = pilot ? 1 : PETDEX_FRAME.rows;
  if (
    width !== columns * PETDEX_FRAME.width ||
    height !== rows * PETDEX_FRAME.height
  )
    return undefined;
  if (pilot && phase !== "working") return undefined;
  const row = pilot ? 0 : PETDEX_ROWS.indexOf(petdexRowFor(phase));
  if (row < 0) return undefined;
  const frames = pilot ? 6 : PETDEX_FRAME_COUNTS[row];
  if (!frames) return undefined;
  return {
    width,
    height,
    frames,
    columns,
    rows,
    row,
    rowPercent: rows === 1 ? 0 : (row * 100) / (rows - 1),
    endPercent: (frames * 100) / (columns - 1),
    durationMs: Math.round((PETDEX_FRAME.loopMs * frames) / 6),
  };
}
