import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let fixtureRoot: string | undefined;

afterEach(() => {
  if (fixtureRoot) rmSync(fixtureRoot, { recursive: true });
  fixtureRoot = undefined;
});

test("inventory reports a generated route whose source file is missing", () => {
  const root = mkdtempSync(join(tmpdir(), "gangniaga-inventory-"));
  fixtureRoot = root;
  mkdirSync(join(root, "app/src/routes"), { recursive: true });
  mkdirSync(join(root, "docs/project"), { recursive: true });
  mkdirSync(join(root, "server/src"), { recursive: true });
  writeFileSync(join(root, "server/src/app.ts"), "");
  writeFileSync(
    join(root, "docs/project/feature-registry.json"),
    '{"features":[]}',
  );
  writeFileSync(
    join(root, "app/src/routeTree.gen.ts"),
    `import { Route as MissingRoute } from './routes/missing'
declare module '@tanstack/react-router' {
  interface FileRoutesByPath {
    '/missing': {
      id: '/missing'
      path: '/missing'
      fullPath: '/missing'
      preLoaderRoute: typeof MissingRoute
    }
  }
}
`,
  );

  const run = () =>
    Bun.spawnSync(
      [
        process.execPath,
        join(import.meta.dir, "product-inventory.ts"),
        "--check",
      ],
      { cwd: root },
    );

  const missing = run();
  expect(missing.exitCode).toBe(1);
  expect(missing.stderr.toString()).toContain("no source file: /missing");

  writeFileSync(
    join(root, "app/src/routes/missing.tsx"),
    "export const Route = {};",
  );
  expect(run().exitCode).toBe(0);
});

test("inventory --check fails when the generated route tree is empty", () => {
  const root = mkdtempSync(join(tmpdir(), "gangniaga-inventory-empty-"));
  fixtureRoot = root;
  mkdirSync(join(root, "app/src/routes"), { recursive: true });
  mkdirSync(join(root, "docs/project"), { recursive: true });
  mkdirSync(join(root, "server/src"), { recursive: true });
  writeFileSync(join(root, "server/src/app.ts"), "");
  writeFileSync(
    join(root, "docs/project/feature-registry.json"),
    '{"features":[]}',
  );
  writeFileSync(
    join(root, "app/src/routeTree.gen.ts"),
    `import { Route as X } from './routes/x'
`,
  );

  const run = () =>
    Bun.spawnSync(
      [
        process.execPath,
        join(import.meta.dir, "product-inventory.ts"),
        "--check",
      ],
      { cwd: root },
    );

  const empty = run();
  expect(empty.exitCode).toBe(1);
  expect(empty.stderr.toString()).toContain("empty");
});
