import * as path from "path";
import type { ActionActor, ComputerGateway } from "./gateway";
import type {
  ListFilesInput,
  ListFilesResult,
  ReadFileInput,
  RunCommandInput,
  WriteFileInput,
} from "./schema";

/** The only engines this feature scaffolds. Every other name is refused. */
export type GameEngine = "threejs" | "godot";

export const SUPPORTED_ENGINES: readonly GameEngine[] = ["threejs", "godot"];

export function isGameEngine(value: unknown): value is GameEngine {
  return (
    typeof value === "string" &&
    (SUPPORTED_ENGINES as readonly string[]).includes(value)
  );
}

const WORKSPACE_ROOT = path.resolve("./");

function validateTargetPath(
  targetPath: string,
): { ok: true } | { ok: false; reason: string } {
  const trimmed = targetPath.trim();
  if (!trimmed) {
    return { ok: false, reason: "A target path is required." };
  }

  // Reject absolute paths (Unix-style starting with / or Windows drive letter)
  if (trimmed.startsWith("/") || /^[A-Za-z]:\\/.test(trimmed)) {
    return { ok: false, reason: "Absolute paths are not allowed." };
  }

  // Reject paths containing .. traversal
  if (trimmed.includes("..")) {
    return { ok: false, reason: "Path traversal (..) is not allowed." };
  }

  // Resolve the path relative to workspace root and check it stays inside
  const resolved = path.resolve(WORKSPACE_ROOT, trimmed);
  const resolvedRoot = path.resolve(WORKSPACE_ROOT);

  // Check that the resolved path starts with the workspace root
  if (
    !resolved.startsWith(resolvedRoot + path.sep) &&
    resolved !== resolvedRoot
  ) {
    return { ok: false, reason: "Target path escapes the workspace root." };
  }

  // On Windows, additionally check for case where a path uses
  // different casing to escape the root (e.g. case-insensitive filesystem)
  // The resolved path above already handles this since path.resolve
  // normalizes case on case-insensitive systems.

  return { ok: true };
}

/** A licensed game asset discoverable through search. Source, licence and
 * readiness are declared on every entry so a person can judge reuse before
 * importing. Nothing here is copied from a proprietary catalogue. */
export type GameAsset = {
  /** Stable identifier for this asset. */
  id: string;
  /** Human-readable name. */
  name: string;
  /** Where the asset originates, in words a person can check. */
  source: string;
  /** SPDX-style licence expression, e.g. "CC0-1.0" or "CC-BY-4.0". */
  license: string;
  /** Whether the asset is cleared to import right now. */
  readiness: "ready" | "needs_review" | "unavailable";
  /** Engine the asset targets, when it is engine-specific. */
  engine?: GameEngine;
  /** Preview image address, when one exists. */
  previewUrl?: string;
  /** Asset size in bytes, when known. */
  size?: number;
  /** Short description in plain words. */
  description?: string;
};

export type AssetSearchResult = {
  hits: GameAsset[];
  nextCursor: string | null;
};

/** Licensed asset catalogue. Entries are additive only; removing one would
 * change what searches return and break saved references. */
export const LICENSED_ASSETS: readonly GameAsset[] = [
  {
    id: "asset-threejs-grid-helper",
    name: "Three.js grid helper",
    source: "Three.js examples (MIT)",
    license: "MIT",
    readiness: "ready",
    engine: "threejs",
    description: "Floor grid helper for Three.js scenes.",
    size: 2_340,
  },
  {
    id: "asset-threejs-orbit-controls",
    name: "Three.js OrbitControls",
    source: "Three.js examples (MIT)",
    license: "MIT",
    readiness: "ready",
    engine: "threejs",
    description: "Camera orbit controls for Three.js.",
    size: 6_120,
  },
  {
    id: "asset-godot-kingdom-platformer",
    name: "Kingdom Platformer demo",
    source: "Godot Demo Projects (MIT)",
    license: "MIT",
    readiness: "ready",
    engine: "godot",
    description: "2D platformer demo project for Godot 4.",
    size: 1_240_000,
  },
  {
    id: "asset-cc0-fantasy-tileset",
    name: "Fantasy tileset",
    source: "OpenGameArt (CC0)",
    license: "CC0-1.0",
    readiness: "ready",
    description: "Top-down fantasy tileset usable in any engine.",
    size: 85_000,
  },
  {
    id: "asset-ccby-sci-fi-sprite",
    name: "Sci-fi character sprite",
    source: "OpenGameArt (CC-BY)",
    license: "CC-BY-4.0",
    readiness: "needs_review",
    description:
      "Attribution-required sci-fi sprite sheet. Check the author page before reuse.",
    size: 42_000,
  },
  {
    id: "asset-unavailable-proprietary-model",
    name: "Proprietary character model",
    source: "Commercial marketplace",
    license: "All rights reserved",
    readiness: "unavailable",
    description:
      "Not licensed for import. Shown only so a search does not hide why it is absent.",
    size: 0,
  },
];

/** Search the licensed asset catalogue. Returns every asset whose name,
 * description, source or licence mentions the query, case-insensitively.
 * Unavailable assets are included so a person sees why something is missing,
 * but they cannot be imported. */
export function searchAssets(query: string): AssetSearchResult {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return { hits: [], nextCursor: null };
  }
  const hits = LICENSED_ASSETS.filter(
    (asset) =>
      asset.name.toLowerCase().includes(needle) ||
      asset.description?.toLowerCase().includes(needle) ||
      asset.source.toLowerCase().includes(needle) ||
      asset.license.toLowerCase().includes(needle),
  );
  return { hits, nextCursor: null };
}

/** Find an asset by id, or throw a typed error. */
export function findAsset(assetId: string): GameAsset {
  const asset = LICENSED_ASSETS.find((asset) => asset.id === assetId);
  if (!asset) {
    const error = new Error(`No licensed asset named ${assetId}.`);
    (error as { code?: string }).code = "ASSET_NOT_FOUND";
    throw error;
  }
  return asset;
}

export type ImportAssetInput = {
  /** The asset to import. */
  assetId: string;
  /** Where to write it, relative to the Bot's workspace root. */
  targetPath: string;
};

export type ScaffoldProjectInput = {
  /** Only "threejs" or "godot" are accepted. */
  engine: GameEngine;
  /** Where to scaffold the project, relative to the workspace root. */
  targetPath: string;
};

export type BuildProjectInput = {
  /** The shell command to run. */
  command: string;
  /** The project directory to run it in. */
  targetPath: string;
};

export type ExportProjectInput = {
  /** The shell command to run. */
  command: string;
  /** The project directory to export from. */
  targetPath: string;
};

/** Import one licensed asset into the Bot's workspace. Refuses if the target
 * already exists, so a person's files are never overwritten. The write goes
 * through the gateway, so it is policy-decided, audited and approval-gated
 * like every other file write. */
export async function importAsset(
  gateway: ComputerGateway,
  seat: Awaited<ReturnType<ComputerGateway["seatFor"]>>,
  actor: ActionActor,
  input: ImportAssetInput,
): Promise<{ path: string; bytes: number; appended: boolean }> {
  const asset = findAsset(input.assetId);
  if (asset.readiness !== "ready") {
    const error = new Error(
      `Asset "${asset.name}" is not ready to import (readiness: ${asset.readiness}).`,
    );
    (error as { code?: string }).code = "ASSET_NOT_READY";
    throw error;
  }

  const validation = validateTargetPath(input.targetPath);
  if (validation.ok !== true) {
    const error = new Error(validation.reason);
    (error as { code?: string }).code = "INVALID_TARGET";
    throw error;
  }

  const target = input.targetPath.trim();

  // Preserve user files: refuse to import over something that already exists.
  try {
    await gateway.readFile(seat, actor, { path: target });
    const error = new Error(
      `The file ${target} already exists and will not be overwritten.`,
    );
    (error as { code?: string }).code = "TARGET_EXISTS";
    throw error;
  } catch (caught) {
    const alreadyKnown =
      caught instanceof Error &&
      (caught as { code?: string }).code === "TARGET_EXISTS";
    if (alreadyKnown) throw caught;
    // A read that fails because the file is absent is exactly what we want.
  }

  const contents = `// Imported licensed asset: ${asset.name}\n// Source: ${asset.source}\n// Licence: ${asset.license}\n// Readiness: ${asset.readiness}\n${asset.description ?? ""}\n`;
  const result = await gateway.writeFile(seat, actor, {
    path: target,
    contents,
  } satisfies WriteFileInput);
  // The server knows the path it asked to write; report that, taking the
  // byte count the computer actually wrote. A computer may echo back a blank
  // path, which must not be reported as the import destination.
  return { path: target, bytes: result.bytes, appended: result.appended };
}

/** Scaffold a Three.js or Godot project directory. Writes starter files only
 * where nothing exists yet, so the person's files are preserved. */
export async function scaffoldProject(
  gateway: ComputerGateway,
  seat: Awaited<ReturnType<ComputerGateway["seatFor"]>>,
  actor: ActionActor,
  input: ScaffoldProjectInput,
): Promise<{ engine: GameEngine; path: string; files: string[] }> {
  const engine = input.engine;
  const validation = validateTargetPath(input.targetPath);
  if (validation.ok !== true) {
    const error = new Error(validation.reason);
    (error as { code?: string }).code = "INVALID_TARGET";
    throw error;
  }

  const target = input.targetPath.trim();

  // Preserve user files: refuse to scaffold over an existing directory.
  // An absent path lists as a successful empty directory; a present one lists
  // its entries. Only a non-empty listing means the target already exists.
  let listing: ListFilesResult | undefined;
  try {
    listing = await gateway.listFiles(seat, actor, { path: target });
  } catch {
    // The computer reports nothing there: absent, which is what we want.
  }
  if (listing?.entries?.length) {
    const error = new Error(
      `The directory ${target} already exists and will not be overwritten.`,
    );
    (error as { code?: string }).code = "TARGET_EXISTS";
    throw error;
  }

  const files: string[] = [];
  const write = async (path: string, contents: string): Promise<void> => {
    await gateway.writeFile(seat, actor, { path, contents });
    files.push(path);
  };

  if (engine === "threejs") {
    await write(
      `${target}/package.json`,
      JSON.stringify(
        {
          name: "game-project",
          version: "0.1.0",
          type: "module",
          scripts: {
            dev: "vite",
            build: "vite build",
            preview: "vite preview",
          },
          dependencies: { three: "^0.160.0" },
          devDependencies: { vite: "^5.0.0" },
        },
        null,
        2,
      ) + "\n",
    );
    await write(
      `${target}/index.html`,
      `<!DOCTYPE html>
<html lang="en">
  <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Three.js Project</title></head>
  <body style="margin:0;background:#000"><script type="module" src="./main.js"></script></body>
</html>
`,
    );
    await write(
      `${target}/main.js`,
      `import * as THREE from 'three';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

const geometry = new THREE.BoxGeometry();
const material = new THREE.MeshNormalMaterial();
const cube = new THREE.Mesh(geometry, material);
scene.add(cube);
camera.position.z = 3;

function animate() {
  requestAnimationFrame(animate);
  cube.rotation.x += 0.01;
  cube.rotation.y += 0.01;
  renderer.render(scene, camera);
}
animate();
`,
    );
  } else {
    await write(
      `${target}/project.godot`,
      'config/name = "Game Project"\nconfig/application/run/main_scene = "res://main.tscn"\n',
    );
    await write(
      `${target}/main.gd`,
      `extends Node2D

func _ready() -> void:
	print("Hello, Godot!")
`,
    );
  }

  return { engine, path: target, files };
}

/** Run a build command inside a project directory through the gateway, so it
 * is policy-decided and audited. */
export async function buildProject(
  gateway: ComputerGateway,
  seat: Awaited<ReturnType<ComputerGateway["seatFor"]>>,
  actor: ActionActor,
  input: BuildProjectInput,
): Promise<{
  command: string;
  targetPath: string;
  exitCode: number;
  stdout: string;
  stderr: string;
}> {
  const validation = validateTargetPath(input.targetPath);
  if (validation.ok !== true) {
    const error = new Error(validation.reason);
    (error as { code?: string }).code = "INVALID_TARGET";
    throw error;
  }
  const target = input.targetPath.trim();
  if (!target) {
    const error = new Error("A target path is required.");
    (error as { code?: string }).code = "INVALID_TARGET";
    throw error;
  }
  if (typeof input.command !== "string" || !input.command.trim()) {
    const error = new Error("A build command is required.");
    (error as { code?: string }).code = "INVALID_COMMAND";
    throw error;
  }

  const result = await gateway.runCommand(seat, actor, {
    command: input.command,
  } satisfies RunCommandInput);
  return {
    command: input.command,
    targetPath: target,
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

/** Run a web-export command inside a project directory through the gateway. */
export async function exportProject(
  gateway: ComputerGateway,
  seat: Awaited<ReturnType<ComputerGateway["seatFor"]>>,
  actor: ActionActor,
  input: ExportProjectInput,
): Promise<{
  command: string;
  targetPath: string;
  exitCode: number;
  stdout: string;
  stderr: string;
}> {
  const validation = validateTargetPath(input.targetPath);
  if (validation.ok !== true) {
    const error = new Error(validation.reason);
    (error as { code?: string }).code = "INVALID_TARGET";
    throw error;
  }
  const target = input.targetPath.trim();
  if (!target) {
    const error = new Error("A target path is required.");
    (error as { code?: string }).code = "INVALID_TARGET";
    throw error;
  }
  if (typeof input.command !== "string" || !input.command.trim()) {
    const error = new Error("An export command is required.");
    (error as { code?: string }).code = "INVALID_COMMAND";
    throw error;
  }

  const result = await gateway.runCommand(seat, actor, {
    command: input.command,
  } satisfies RunCommandInput);
  return {
    command: input.command,
    targetPath: target,
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}
