import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

test("sidebar resize rail defaults to a non-submit button", () => {
  const source = readFileSync(
    join(import.meta.dir, "../app/src/components/ui/sidebar.tsx"),
    "utf8",
  );
  const rail = source.match(
    /<button\s+[^<]*?data-sidebar="rail"[^<]*?onPointerDown=/,
  );
  expect(rail?.[0]).toMatch(/\btype="button"/);
});
