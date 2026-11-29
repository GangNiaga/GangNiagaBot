/**
 * Supported game development engines (F91).
 *
 * Only Three.js and Godot are scaffolded. Every other engine name is
 * refused, so this surface never claims support it does not have. The
 * templates are starter files only: nothing is ever written into the
 * person's project folder without an explicit target that is confirmed
 * absent first.
 */

export type GameEngine = "threejs" | "godot";

export const SUPPORTED_ENGINES: readonly GameEngine[] = ["threejs", "godot"];

export function isGameEngine(value: unknown): value is GameEngine {
  return (
    typeof value === "string" &&
    (SUPPORTED_ENGINES as readonly string[]).includes(value)
  );
}

/** One starter file to write when scaffolding a project. */
export type ScaffoldFile = {
  /** Path relative to the project target directory. */
  path: string;
  /** File contents. */
  contents: string;
};

/** Starter files for each supported engine. Additive only: removing a
 * template changes what scaffolded projects contain. */
export function scaffoldFiles(engine: GameEngine): readonly ScaffoldFile[] {
  if (engine === "threejs") {
    return [
      {
        path: "package.json",
        contents:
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
      },
      {
        path: "index.html",
        contents: `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Three.js Project</title>
  </head>
  <body style="margin: 0; background: #000">
    <script type="module" src="./main.js"></script>
  </body>
</html>
`,
      },
      {
        path: "main.js",
        contents: `import * as THREE from 'three';

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000,
);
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
      },
    ];
  }
  return [
    {
      path: "project.godot",
      contents:
        'config/name = "Game Project"\nconfig/application/run/main_scene = "res://main.tscn"\n',
    },
    {
      path: "main.gd",
      contents: `extends Node2D

func _ready() -> void:
	print("Hello, Godot!")
`,
    },
  ];
}
