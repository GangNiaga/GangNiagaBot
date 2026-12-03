import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const viteBin = resolve(
  import.meta.dirname,
  "..",
  "node_modules",
  "vite",
  "bin",
  "vite.js",
);
const extraArgs = process.argv.slice(2);

const isWindows = process.platform === "win32";
const command = isWindows ? "node" : "bun";
const args = isWindows
  ? [viteBin, "build", ...extraArgs]
  : ["--bun", viteBin, "build", ...extraArgs];

const result = spawnSync(command, args, { stdio: "inherit" });

if (result.error !== null && result.error !== undefined) {
  console.error(result.error.message);
  process.exit(1);
}

process.exit(result.status ?? 1);
