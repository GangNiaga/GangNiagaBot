import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

for (const file of [
  "app/src/skins/opendots/sidebar.tsx",
  "app/src/skins/openmuse/ui.tsx",
]) {
  test(`${file} uses shared typography scale rather than arbitrary pixel classes`, () => {
    const source = readFileSync(join(root, file), "utf8");
    expect(source.match(/\btext-\[\d+px\]/g) ?? []).toEqual([]);
  });
}
