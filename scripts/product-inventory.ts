/**
 * Every product surface, counted from the source that ships it.
 *
 * The feature registry says a feature is `verified` when the implementation exists and its
 * acceptance was met. That is a statement about a component, not about the screen a person meets.
 * A feature can be implemented perfectly and still be unreachable, because the route that carries
 * it was renamed, or because the button that opens it was never wired. Nothing in the registry can
 * see that, because the registry does not know what a route is.
 *
 * So the inventory answers the question the registry cannot: for each screen, which features claim
 * it, how many controls it asks a person to operate, and which of those controls depart from the
 * shared contract.
 *
 * It works from the generated route tree, so a route in the tree is a route a person can reach, and
 * it follows the imports out of each route, so a control is attributed to the screen that actually
 * renders it rather than to the thin file that mounts it. A route file imports a component; the
 * component holds the buttons. Counting the route file alone would report a screen with no controls
 * on it, which is the same false assurance in a different shape.
 *
 *     bun scripts/product-inventory.ts                 # the inventory, as JSON
 *     bun scripts/product-inventory.ts --summary        # counts only
 *     bun scripts/product-inventory.ts --check          # fail when the contract is broken
 *
 * The counts are the point. A number that moves without somebody deciding to move it is the same
 * kind of false assurance as a status of `verified` on a screen nobody opened.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

/** The generated tree, which is the authority on which routes exist. */
const ROUTE_TREE = "app/src/routeTree.gen.ts";

/** The registry whose verified statuses this inventory has to be able to contradict. */
const REGISTRY = "docs/project/feature-registry.json";

/** The app's own source, where the modules a route reaches live. */
const APP_SOURCE = "app/src";

/**
 * The shared package, which the app reaches through the `@openbot/shared` alias.
 *
 * It is app code that lives outside the app directory, and a graph that stopped at `app/src` would
 * report a shared control as absent from every screen that uses it.
 */
const SHARED_SOURCE = "shared";

/** The shared control every screen is supposed to use instead of a raw element. */
const SHARED_BUTTON = "components/ui/button";

/**
 * The shared button's own file.
 *
 * The shared button has to render a `<button>` element; that is what a button is. Counting it as a
 * raw button would report the shared control as a departure from the shared control.
 */
const SHARED_BUTTON_FILE = `app/src/${SHARED_BUTTON}.tsx`;

export interface RouteSurface {
  /** The route id as the router knows it. */
  id: string;
  /** The URL a person reaches it at. */
  fullPath: string;
  /** The source file that mounts it, relative to the repository root. */
  file: string;
  /** Whether the route sits behind the authenticated shell. */
  authenticated: boolean;
  /** Every app module the route reaches, directly or through another module. */
  modules: string[];
  /** Raw `<button>` elements, which do not carry the shared loading, disabled and focus contract. */
  rawButtons: number;
  /** Uses of the shared button, which do. */
  sharedButtons: number;
  /** Every other interactive element: links, form controls and their cousins. */
  otherControls: number;
  /** Font sizes set in pixels rather than taken from the type scale. */
  arbitraryFontSizes: number;
  /** Corner radii set in pixels rather than taken from the radius scale. */
  arbitraryRadii: number;
  /** Colours written out in full rather than taken from a token. */
  literalColours: number;
  /** The registry features that name a module this screen reaches. */
  featureIds: string[];
  /** The API paths this screen calls. */
  apiPaths: string[];
}

export interface Inventory {
  routes: RouteSurface[];
  /** Features carried by at least one screen. */
  coveredFeatureIds: string[];
  /** Features carried by no screen. */
  unanchoredFeatureIds: string[];
  /** Features whose status is `verified` but which no screen carries. */
  verifiedButUnreachableFeatureIds: string[];
  /**
   * Features that name surface code in their anchors but that no screen reaches.
   *
   * This is the actionable set. A feature whose anchors are only prose and reports cannot be
   * reached by a screen because it never claimed one; that is a registry-quality problem, and it is
   * counted separately rather than being mixed in with a missing screen.
   */
  unreachableCodeAnchoredFeatureIds: string[];
  /**
   * Features whose anchors name no surface code at all.
   *
   * Their anchors are prose, a research report, a runtime resource pack or a doc path, so no screen
   * could ever have been derived from them. That is a defect in the anchor, not proof of a missing
   * feature.
   */
  proseOnlyFeatureIds: string[];
  totals: {
    routes: number;
    rawButtons: number;
    sharedButtons: number;
    otherControls: number;
    arbitraryFontSizes: number;
    arbitraryRadii: number;
    literalColours: number;
    coveredFeatures: number;
    unanchoredFeatures: number;
    verifiedButUnreachable: number;
    unreachableCodeAnchored: number;
    proseOnly: number;
  };
}

/** Every file under a directory, relative to the repository root. */
function filesUnder(
  repoRoot: string,
  directory: string,
  extension = ".tsx",
): string[] {
  const root = resolve(repoRoot, directory);
  if (!existsSync(root)) return [];
  const found: string[] = [];
  const walk = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && full.endsWith(extension)) {
        found.push(
          full.slice(resolve(repoRoot).length + 1).replaceAll("\\", "/"),
        );
      }
    }
  };
  walk(root);
  return found.sort();
}

/**
 * Comments, removed.
 *
 * A count that reads prose counts sentences. A hex colour named in a comment, or a `<button>` in a
 * doc block, is not a departure from the design contract; it is a note about one.
 */
function stripComments(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

/**
 * The route file behind each route id.
 *
 * The id is not the file path: TanStack writes `credentials_.new` for the file
 * `credentials_.new.tsx`, because a trailing underscore marks a pathless segment. So the file is
 * read out of the tree's own `preLoaderRoute`, which names the import that renders it, rather than
 * reconstructed from the id.
 */
function routeFiles(
  repoRoot: string,
  tree: string,
): Map<string, { fullPath: string; file: string }> {
  /* The import each route identifier came from. */
  const imports = new Map<string, string>();
  const importPattern =
    /import\s*\{\s*Route\s+as\s+(\w+)\s*\}\s*from\s*["']([^"']+)["']/g;
  for (const match of tree.matchAll(importPattern)) {
    const [, identifier, specifier] = match;
    if (!identifier || !specifier) continue;
    imports.set(identifier, specifier.replace(/^\.\//, ""));
  }

  const files = new Map<string, { fullPath: string; file: string }>();
  const pattern =
    /id:\s*'([^']+)'\s*\n\s*path:\s*'([^']*)'\s*\n\s*fullPath:\s*'([^']*)'\s*\n\s*preLoaderRoute:\s*typeof\s+(\w+)/g;
  for (const match of tree.matchAll(pattern)) {
    const [, id, , fullPath, identifier] = match;
    if (!id || fullPath === undefined || !identifier) continue;
    const specifier = imports.get(identifier);
    if (!specifier) continue;
    const base = join(APP_SOURCE, specifier).replaceAll("\\", "/");
    const candidates = [
      `${base}.tsx`,
      `${base}.ts`,
      `${base}/index.tsx`,
      `${base}/index.ts`,
    ];
    // Preserve a missing route in the inventory so --check can report it.
    const file =
      candidates.find((candidate) => existsSync(join(repoRoot, candidate))) ??
      `${base}.tsx`;
    files.set(id, { fullPath, file });
  }
  return files;
}

/**
 * The app modules a file imports.
 *
 * Only our own modules count. A route that imports a third-party library has not reached a screen
 * of ours, and counting the library's internals would attribute somebody else's markup to our
 * contract.
 */
function localImports(
  repoRoot: string,
  source: string,
  file: string,
): string[] {
  const found: string[] = [];
  const pattern = /(?:from|import)\s*["']([^"']+)["']/g;
  for (const match of source.matchAll(pattern)) {
    const specifier = match[1];
    if (!specifier) continue;
    let target: string | undefined;
    if (specifier.startsWith("@/")) {
      target = `${APP_SOURCE}/${specifier.slice(2)}`;
    } else if (specifier.startsWith("@openbot/shared/")) {
      target = `${SHARED_SOURCE}/${specifier.slice("@openbot/shared/".length)}`;
    } else if (specifier.startsWith(".")) {
      target = join(dirname(file), specifier).replaceAll("\\", "/");
    }
    if (!target) continue;
    for (const candidate of [
      target,
      `${target}.tsx`,
      `${target}.ts`,
      `${target}/index.tsx`,
      `${target}/index.ts`,
    ]) {
      const absolute = join(repoRoot, candidate);
      if (existsSync(absolute) && statSync(absolute).isFile()) {
        found.push(candidate);
        break;
      }
    }
  }
  return found;
}

/**
 * The API paths a file calls.
 *
 * A path built from a variable is kept as its literal prefix, because the part that varies is the
 * identifier of a thing, not the endpoint it belongs to.
 */
function apiPathsIn(source: string): string[] {
  const found: string[] = [];
  const pattern = /["'`](\/api\/[^"'`\s]*)/g;
  for (const match of source.matchAll(pattern)) {
    const path = match[1];
    if (!path) continue;
    /* A template hole ends the useful part of the path. */
    const cut = path.indexOf("${");
    found.push(cut >= 0 ? path.slice(0, cut) : path);
  }
  return found;
}

interface ServerRoute {
  /** The path pattern, with `:name` for a parameter. */
  pattern: string;
  /** The file whose code answers it. */
  owner: string;
}

/**
 * Every API path the server answers, and the file that answers it.
 *
 * The server mounts a router under a prefix with `app.route("/api/approvals", createApprovalRoutes())`,
 * and the factory's own file is where the handlers live. So the path a screen calls is traced back
 * to the source that answers it, which is what lets a feature anchored on a server directory be
 * tied to the screen that reaches it.
 */
function serverRoutes(repoRoot: string): ServerRoute[] {
  const appSource = readFileSync(join(repoRoot, "server/src/app.ts"), "utf8");
  const routes: ServerRoute[] = [];

  /* The factory each import names, and the file it came from. */
  const factories = new Map<string, string>();
  const importPattern =
    /import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g;
  for (const match of appSource.matchAll(importPattern)) {
    const names = match[1] ?? "";
    const specifier = match[2] ?? "";
    if (!specifier.startsWith(".")) continue;
    const base = join("server/src", specifier).replaceAll("\\", "/");
    const file = [`${base}.ts`, `${base}/index.ts`].find((candidate) =>
      existsSync(join(repoRoot, candidate)),
    );
    if (!file) continue;
    for (const raw of names.split(",")) {
      const cleaned = raw
        .replace(/^\s*type\s+/, "")
        .split(/\s+as\s+/)
        .pop()
        ?.trim();
      if (cleaned) factories.set(cleaned, file);
    }
  }

  /* The routes a factory file registers, relative to the prefix it is mounted under. */
  const routesIn = (file: string): string[] => {
    const source = readFileSync(join(repoRoot, file), "utf8");
    const found: string[] = [];
    const pattern = /\.(?:get|post|put|delete|patch)\(\s*["']([^"']*)["']/g;
    for (const match of source.matchAll(pattern)) {
      if (match[1] !== undefined) found.push(match[1]);
    }
    return found;
  };

  /* Each mount, the prefix it hangs, and the factory that serves it. */
  const mountPattern = /app\.route\(\s*["']([^"']*)["']\s*,\s*(\w+)\s*\(/g;
  for (const match of appSource.matchAll(mountPattern)) {
    const prefix = (match[1] ?? "").replace(/\/$/, "");
    const factory = match[2];
    const file = factory ? factories.get(factory) : undefined;
    if (!file) continue;
    for (const suffix of routesIn(file)) {
      routes.push({ pattern: `${prefix}${suffix}` || "/", owner: file });
    }
  }

  /* The routes the app file answers itself. */
  const directPattern =
    /app\.(?:get|post|put|delete|patch)\(\s*["']([^"']*)["']/g;
  for (const match of appSource.matchAll(directPattern)) {
    if (match[1] !== undefined)
      routes.push({ pattern: match[1], owner: "server/src/app.ts" });
  }

  return routes;
}

/**
 * Whether a client path reaches a server route.
 *
 * The server names a parameter `:threadId`; the client fills a value into that position. A
 * comparison that treated the two as different strings would find no owner for most paths, and the
 * inventory would report that every server-backed feature was unreachable.
 */
function pathMatches(pattern: string, path: string): boolean {
  const patternParts = pattern.split("/").filter(Boolean);
  const pathParts = path.split("/").filter(Boolean);
  if (patternParts.length !== pathParts.length) return false;
  return patternParts.every((part, index) => {
    if (part.startsWith(":")) return true;
    const candidate = pathParts[index];
    return candidate !== undefined && candidate === part;
  });
}

/**
 * Everything a module reaches, directly or through another module.
 *
 * A cycle is normal in a component tree, so the walk keeps what it has already seen.
 */
function reachableFrom(
  entry: string,
  graph: Map<string, string[]>,
): Set<string> {
  const seen = new Set<string>();
  const queue = [entry];
  while (queue.length) {
    const current = queue.pop();
    if (!current || seen.has(current)) continue;
    seen.add(current);
    for (const next of graph.get(current) ?? []) queue.push(next);
  }
  return seen;
}

/** How many times a pattern matches in a file. */
function countMatches(source: string, pattern: RegExp): number {
  const global = new RegExp(
    pattern.source,
    pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`,
  );
  let count = 0;
  for (const _ of source.matchAll(global)) count += 1;
  return count;
}

/**
 * The shared contract for one file.
 *
 * The counts are deliberately separate rather than a single "issues" number, because a raw button
 * and a hard-coded colour are different problems with different owners: one is a component, the
 * other is a design token that was bypassed.
 */
export function inspectSource(source: string, usesSharedButton: boolean) {
  const code = stripComments(source);
  const rawButtons = countMatches(code, /<button\b/g);
  const sharedButtons = usesSharedButton ? countMatches(code, /<Button\b/g) : 0;
  const otherControls = countMatches(
    code,
    /<(a|input|select|textarea|form|details|summary)\b/g,
  );
  const arbitraryFontSizes = countMatches(
    code,
    /(?:text-\[\d+px\]|fontSize:\s*\d+|font-size:\s*\d+px)/g,
  );
  const arbitraryRadii = countMatches(
    code,
    /(?:rounded-\[\d+px\]|borderRadius:\s*['"]?\d|border-radius:\s*\d+px)/g,
  );
  const literalColours = countMatches(code, /#[0-9a-fA-F]{3,8}\b/g);
  return {
    rawButtons,
    sharedButtons,
    otherControls,
    arbitraryFontSizes,
    arbitraryRadii,
    literalColours,
  };
}

/** The features the registry holds. */
interface RegistryFeature {
  id: string;
  title: string;
  status: string;
  anchors: string;
}

/** The paths an anchor may name. */
function isCodeAnchor(anchor: string): boolean {
  return /^(app|server|worker|shared|agent-computer|resources)\//.test(anchor);
}

/**
 * The whole inventory.
 *
 * Every route in the generated tree, with the features that claim it. A route whose file cannot be
 * found is reported with no counts rather than skipped, because a route the tree offers but the
 * source cannot render is exactly the fault this inventory exists to find.
 */
export function buildInventory(repoRoot = process.cwd()): Inventory {
  const tree = readFileSync(join(repoRoot, ROUTE_TREE), "utf8");
  const registry = JSON.parse(
    readFileSync(join(repoRoot, REGISTRY), "utf8"),
  ) as { features: RegistryFeature[] };

  const treeRoutes = routeFiles(repoRoot, tree);

  /*
   * The import graph, over our own source. Built once because every route walks it, and walking
   * it per route would repeat the same file reads for the shared components.
   */
  const appFiles = filesUnder(repoRoot, APP_SOURCE, ".tsx").concat(
    filesUnder(repoRoot, APP_SOURCE, ".ts"),
    filesUnder(repoRoot, SHARED_SOURCE, ".ts"),
  );
  const graph = new Map<string, string[]>();
  for (const file of appFiles) {
    const absolute = join(repoRoot, file);
    const source = existsSync(absolute) ? readFileSync(absolute, "utf8") : "";
    graph.set(file, localImports(repoRoot, source, file));
  }

  const surfaces: RouteSurface[] = [];
  for (const [id, { fullPath, file }] of treeRoutes) {
    const modules = reachableFrom(file, graph);

    const inspected = {
      rawButtons: 0,
      sharedButtons: 0,
      otherControls: 0,
      arbitraryFontSizes: 0,
      arbitraryRadii: 0,
      literalColours: 0,
    };
    const apiPaths = new Set<string>();
    for (const module of modules) {
      const moduleAbsolute = join(repoRoot, module);
      const moduleSource = existsSync(moduleAbsolute)
        ? readFileSync(moduleAbsolute, "utf8")
        : "";
      const counted = inspectSource(
        moduleSource,
        moduleSource.includes(SHARED_BUTTON),
      );
      /* The shared button renders a `<button>`; that is the control, not a departure from it. */
      if (module !== SHARED_BUTTON_FILE)
        inspected.rawButtons += counted.rawButtons;
      inspected.sharedButtons += counted.sharedButtons;
      inspected.otherControls += counted.otherControls;
      inspected.arbitraryFontSizes += counted.arbitraryFontSizes;
      inspected.arbitraryRadii += counted.arbitraryRadii;
      inspected.literalColours += counted.literalColours;
      for (const path of apiPathsIn(moduleSource)) apiPaths.add(path);
    }

    surfaces.push({
      id,
      fullPath,
      file,
      authenticated: id.includes("/_authed/") || id === "/_authed",
      modules: [...modules].sort(),
      ...inspected,
      featureIds: [],
      apiPaths: [...apiPaths].sort(),
    });
  }

  /*
   * A feature is carried by a screen when a module that screen reaches is named in the feature's
   * anchors, or when the screen calls an API path that the feature's own server code answers.
   *
   * The anchors are a semicolon-separated list, and they are not all paths: some name a renderer
   * by name, and some name a server directory, which no screen reaches directly.
   *
   * A path anchor matches a module the screen reaches. A named anchor matches a module whose file
   * name carries that name, which is how a renderer named in prose is tied to the code that draws
   * it. A server path anchor matches when the screen calls an API path that server file answers.
   */
  const anchorsFor = (feature: RegistryFeature) =>
    feature.anchors
      .split(";")
      .map((anchor) => anchor.trim().replace(/^\.\//, ""))
      .filter(Boolean);

  /* A renderer named in prose is compared without the separators a file name uses. */
  const normalise = (value: string) =>
    value.toLowerCase().replace(/[^a-z0-9]/g, "");

  const serverRouteList = serverRoutes(repoRoot);

  const covered = new Set<string>();
  const proseOnly: string[] = [];
  for (const feature of registry.features) {
    const anchors = anchorsFor(feature);
    const codeAnchors = anchors.filter(isCodeAnchor);

    if (!codeAnchors.length) proseOnly.push(feature.id);

    for (const surface of surfaces) {
      const reached = anchors.some((anchor) => {
        if (!isCodeAnchor(anchor)) {
          const renderer = anchor.replace(/\s+renderer$/i, "").trim();
          if (!renderer) return false;
          const wanted = normalise(renderer);
          return surface.modules.some((module) => {
            const name = normalise(
              module
                .replace(/\.(tsx|ts)$/, "")
                .split("/")
                .pop() ?? "",
            );
            return name.includes(wanted) || wanted.includes(name);
          });
        }
        const normalised = anchor.replace(/\/$/, "");
        if (normalised.startsWith("server/")) {
          return surface.apiPaths.some((apiPath) =>
            serverRouteList.some(
              (route) =>
                pathMatches(route.pattern, apiPath) &&
                (route.owner === normalised ||
                  route.owner.startsWith(`${normalised}/`) ||
                  route.owner.replace(/\.ts$/, "") === normalised),
            ),
          );
        }
        return surface.modules.some(
          (module) =>
            module === normalised ||
            module.startsWith(`${normalised}/`) ||
            module === `${normalised}.tsx` ||
            module === `${normalised}.ts`,
        );
      });
      if (reached) {
        surface.featureIds.push(feature.id);
        covered.add(feature.id);
      }
    }
  }

  const unanchored = registry.features
    .filter((feature) => !covered.has(feature.id))
    .map((feature) => feature.id);
  const verifiedButUnreachable = registry.features
    .filter(
      (feature) => feature.status === "verified" && !covered.has(feature.id),
    )
    .map((feature) => feature.id);
  const unreachableCodeAnchored = registry.features
    .filter(
      (feature) =>
        !covered.has(feature.id) &&
        anchorsFor(feature).some((anchor) => isCodeAnchor(anchor)),
    )
    .map((feature) => feature.id);

  /*
   * The app-wide totals.
   *
   * A module that twenty screens reach is twenty controls on twenty screens and one file in the
   * source. Adding the per-route counts together would count that file twenty times and report a
   * fleet of raw buttons where there is one. So the totals count each module once, and the
   * per-route counts stay as they are, where the repetition is the point: how many controls a
   * person meets on a screen.
   */
  const reachable = new Set<string>();
  for (const surface of surfaces) {
    for (const module of surface.modules) reachable.add(module);
  }
  const totals = {
    routes: surfaces.length,
    rawButtons: 0,
    sharedButtons: 0,
    otherControls: 0,
    arbitraryFontSizes: 0,
    arbitraryRadii: 0,
    literalColours: 0,
    coveredFeatures: covered.size,
    unanchoredFeatures: unanchored.length,
    verifiedButUnreachable: verifiedButUnreachable.length,
    unreachableCodeAnchored: unreachableCodeAnchored.length,
    proseOnly: proseOnly.length,
  };
  for (const module of reachable) {
    const moduleSource = existsSync(join(repoRoot, module))
      ? readFileSync(join(repoRoot, module), "utf8")
      : "";
    const counted = inspectSource(
      moduleSource,
      moduleSource.includes(SHARED_BUTTON),
    );
    if (module !== SHARED_BUTTON_FILE) totals.rawButtons += counted.rawButtons;
    totals.sharedButtons += counted.sharedButtons;
    totals.otherControls += counted.otherControls;
    totals.arbitraryFontSizes += counted.arbitraryFontSizes;
    totals.arbitraryRadii += counted.arbitraryRadii;
    totals.literalColours += counted.literalColours;
  }

  return {
    routes: surfaces,
    coveredFeatureIds: [...covered].sort(),
    unanchoredFeatureIds: unanchored.sort(),
    verifiedButUnreachableFeatureIds: verifiedButUnreachable.sort(),
    unreachableCodeAnchoredFeatureIds: unreachableCodeAnchored.sort(),
    proseOnlyFeatureIds: proseOnly.sort(),
    totals,
  };
}

/** The counts, one line each. */
function summary(inventory: Inventory): string {
  const t = inventory.totals;
  return [
    `routes                       ${t.routes}`,
    `raw buttons                  ${t.rawButtons}`,
    `shared buttons               ${t.sharedButtons}`,
    `other controls               ${t.otherControls}`,
    `arbitrary font sizes         ${t.arbitraryFontSizes}`,
    `arbitrary radii              ${t.arbitraryRadii}`,
    `literal colours              ${t.literalColours}`,
    `features on a screen         ${t.coveredFeatures}`,
    `features on no screen        ${t.unanchoredFeatures}`,
    `verified but on no screen    ${t.verifiedButUnreachable}`,
    `code-anchored but on none    ${t.unreachableCodeAnchored}`,
    `prose-only anchors           ${t.proseOnly}`,
  ].join("\n");
}

const args = process.argv.slice(2);

if (args.includes("--summary")) {
  console.log(summary(buildInventory()));
} else if (args.includes("--check")) {
  const inventory = buildInventory();
  const missing = inventory.routes.filter(
    (route) => !existsSync(join(process.cwd(), route.file)),
  );
  const emptyTree = inventory.routes.length === 0;
  if (missing.length || emptyTree) {
    console.error(
      emptyTree
        ? "The generated route tree is empty: no routes were found to check."
        : `${missing.length} route(s) are in the tree with no source file: ${missing.map((r) => r.id).join(", ")}`,
    );
  }
  console.log(summary(inventory));
  process.exit(missing.length || emptyTree ? 1 : 0);
} else {
  console.log(JSON.stringify(buildInventory(), null, 2));
}
