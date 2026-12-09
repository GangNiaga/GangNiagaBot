import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";

export const CORE_ROUTES: readonly string[] = [
  "/welcome",
  "/",
  "/automation",
  "/skills",
  "/settings/components-gallery",
  "/boardroom",
  "/library",
  "/bots",
  "/models",
  "/settings",
];

export type VerifyMode = "core" | "all" | "explicit";

export type VerifyRoutesArgs = {
  baseUrl: string;
  mode: VerifyMode;
  explicitRoutes: string[];
  themes: Array<"light" | "dark">;
  viewports: Array<"desktop" | "mobile">;
  screenshotsDir?: string;
  classifyNoScreen: boolean;
  dryRun: boolean;
  json: boolean;
};

export type RouteCheckResult = {
  route: string;
  theme: string;
  viewport: string;
  httpStatus: number | null;
  navigationMismatch: string | null;
  consoleErrors: string[];
  failedRequests: Array<{ url: string; status: number }>;
  screenshotPath?: string;
};

export type RegistryFeatureRecord = {
  id: string;
  title?: string;
  name?: string;
  status?: string;
  evidence?: string;
  anchors?: string[];
  implementation?: string[];
  category?: string;
};

export type NoScreenClassification = Record<
  | "desktop"
  | "mobile"
  | "extension"
  | "computer_runtime"
  | "server_infra"
  | "potential_web_gap",
  Array<{ id: string; title: string }>
>;

export function parseVerifyRoutesArgs(argv: string[]): VerifyRoutesArgs {
  let baseUrl = "http://127.0.0.1:3010";
  let mode: VerifyMode = "core";
  let explicitRoutes: string[] = [];
  let themes: Array<"light" | "dark"> = ["light", "dark"];
  let viewports: Array<"desktop" | "mobile"> = ["desktop", "mobile"];
  let screenshotsDir: string | undefined;
  let classifyNoScreen = false;
  let dryRun = false;
  let json = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--base-url" && i + 1 < argv.length) {
      baseUrl = argv[i + 1] ?? baseUrl;
      i += 1;
    } else if (arg === "--core") {
      mode = "core";
    } else if (arg === "--all") {
      mode = "all";
    } else if (arg === "--routes" && i + 1 < argv.length) {
      mode = "explicit";
      explicitRoutes = (argv[i + 1] ?? "")
        .split(",")
        .map((r) => r.trim())
        .filter(Boolean);
      i += 1;
    } else if (arg === "--themes" && i + 1 < argv.length) {
      const parsed = (argv[i + 1] ?? "")
        .split(",")
        .map((t) => t.trim())
        .filter((t): t is "light" | "dark" => t === "light" || t === "dark");
      if (parsed.length > 0) themes = parsed;
      i += 1;
    } else if (arg === "--viewports" && i + 1 < argv.length) {
      const parsed = (argv[i + 1] ?? "")
        .split(",")
        .map((v) => v.trim())
        .filter(
          (v): v is "desktop" | "mobile" => v === "desktop" || v === "mobile",
        );
      if (parsed.length > 0) viewports = parsed;
      i += 1;
    } else if (arg === "--screenshots-dir" && i + 1 < argv.length) {
      screenshotsDir = argv[i + 1];
      i += 1;
    } else if (arg === "--classify-no-screen") {
      classifyNoScreen = true;
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--json") {
      json = true;
    }
  }

  return {
    baseUrl: baseUrl.replace(/\/$/, ""),
    mode,
    explicitRoutes,
    themes,
    viewports,
    screenshotsDir,
    classifyNoScreen,
    dryRun,
    json,
  };
}

export function selectRoutesToVerify(
  allRoutes: string[],
  opts: { mode: VerifyMode; explicitRoutes?: string[] },
): string[] {
  const source =
    opts.mode === "explicit"
      ? (opts.explicitRoutes ?? [])
      : opts.mode === "all"
        ? allRoutes
        : [...CORE_ROUTES];

  const seen = new Set<string>();
  const selected: string[] = [];
  for (const route of source) {
    if (!route || route.includes("$") || route.includes("*")) {
      continue;
    }
    const normalized = route.startsWith("/") ? route : `/${route}`;
    if (!seen.has(normalized)) {
      seen.add(normalized);
      selected.push(normalized);
    }
  }
  return selected;
}

export function classifyNoScreenFeatures(
  noScreenIds: string[],
  features: RegistryFeatureRecord[],
): NoScreenClassification {
  const byId = new Map<string, RegistryFeatureRecord>();
  for (const f of features) {
    byId.set(f.id, f);
  }

  const buckets: NoScreenClassification = {
    desktop: [],
    mobile: [],
    extension: [],
    computer_runtime: [],
    server_infra: [],
    potential_web_gap: [],
  };

  for (const id of noScreenIds) {
    const rec = byId.get(id);
    const title = rec?.title ?? rec?.name ?? id;
    const haystack = [
      id,
      title,
      rec?.category ?? "",
      rec?.evidence ?? "",
      ...(rec?.anchors ?? []),
      ...(rec?.implementation ?? []),
    ]
      .join(" ")
      .toLowerCase();

    if (
      /\b(desktop\/|tauri|updater|desktop pet|tray)\b/.test(haystack) ||
      id.startsWith("F60")
    ) {
      buckets.desktop.push({ id, title });
    } else if (/\b(mobile\/|expo|ios|android)\b/.test(haystack)) {
      buckets.mobile.push({ id, title });
    } else if (/\b(extension\/|chrome extension)\b/.test(haystack)) {
      buckets.extension.push({ id, title });
    } else if (
      /\b(agent-computer\/|supervisor\/|computer|sandbox|shell|browser)\b/.test(
        haystack,
      )
    ) {
      buckets.computer_runtime.push({ id, title });
    } else if (
      /\b(server\/|worker\/|federation|webhook|migration|policy|audit|auth|mcp|acp|voice|messaging)\b/.test(
        haystack,
      )
    ) {
      buckets.server_infra.push({ id, title });
    } else {
      buckets.potential_web_gap.push({ id, title });
    }
  }

  return buckets;
}

// Keep query strings and hashes out of receipts: a sign-in redirect can contain credentials.
export function routeNavigationMismatch(
  requestedUrl: string,
  finalUrl: string,
): string | null {
  const requested = new URL(requestedUrl);
  const final = new URL(finalUrl);
  const normalizePath = (path: string) => path.replace(/\/+$/, "") || "/";
  if (
    requested.origin === final.origin &&
    normalizePath(requested.pathname) === normalizePath(final.pathname)
  ) {
    return null;
  }
  return requested.origin === final.origin
    ? final.pathname
    : `${final.origin}${final.pathname}`;
}

function routeCheckFailed(result: RouteCheckResult): boolean {
  return (
    result.httpStatus === null ||
    result.httpStatus < 200 ||
    result.httpStatus >= 300 ||
    result.navigationMismatch !== null ||
    result.consoleErrors.length > 0 ||
    result.failedRequests.some((req) => req.status >= 500)
  );
}

export function summarizeRouteResults(results: RouteCheckResult[]): {
  ok: boolean;
  totalChecks: number;
  failedChecks: number;
  results: RouteCheckResult[];
} {
  const failedChecks = results.filter(routeCheckFailed).length;
  return {
    ok: failedChecks === 0,
    totalChecks: results.length,
    failedChecks,
    results,
  };
}

function loadInventorySnapshot(repoRoot: string): {
  routes: string[];
  verifiedButUnreachableFeatureIds: string[];
} {
  const proc = spawnSync("bun", ["scripts/product-inventory.ts"], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  if (proc.status !== 0 || !proc.stdout.trim()) {
    throw new Error(
      `product-inventory.ts failed (exit ${proc.status}): ${proc.stderr}`,
    );
  }
  const parsed = JSON.parse(proc.stdout) as {
    routes?: Array<{ fullPath?: string }>;
    verifiedButUnreachableFeatureIds?: string[];
  };
  const routes = (parsed.routes ?? [])
    .map((r) => r.fullPath ?? "")
    .filter(Boolean);
  return {
    routes,
    verifiedButUnreachableFeatureIds:
      parsed.verifiedButUnreachableFeatureIds ?? [],
  };
}

export async function runLiveRouteVerification(
  routes: string[],
  args: VerifyRoutesArgs,
): Promise<RouteCheckResult[]> {
  const results: RouteCheckResult[] = [];
  if (args.screenshotsDir) {
    mkdirSync(args.screenshotsDir, { recursive: true });
  }

  const browser = await chromium.launch({ headless: true });
  try {
    for (const viewportName of args.viewports) {
      const viewport =
        viewportName === "mobile"
          ? { width: 390, height: 844 }
          : { width: 1440, height: 900 };

      for (const theme of args.themes) {
        const context = await browser.newContext({ viewport });
        const page = await context.newPage();

        await page.addInitScript((selectedTheme) => {
          try {
            window.localStorage.setItem("theme", selectedTheme);
          } catch {}
        }, theme);

        for (const route of routes) {
          const consoleErrors: string[] = [];
          const failedRequests: Array<{ url: string; status: number }> = [];

          const onConsole = (msg: {
            type: () => string;
            text: () => string;
          }) => {
            if (msg.type() === "error") {
              consoleErrors.push(msg.text());
            }
          };
          const onResponse = (res: {
            url: () => string;
            status: () => number;
          }) => {
            if (res.status() >= 500) {
              failedRequests.push({ url: res.url(), status: res.status() });
            }
          };

          page.on("console", onConsole);
          page.on("response", onResponse);

          let httpStatus: number | null = null;
          let navigationMismatch: string | null = null;
          let screenshotPath: string | undefined;

          try {
            const requestedUrl = `${args.baseUrl}${route}`;
            const response = await page.goto(requestedUrl, {
              waitUntil: "domcontentloaded",
              timeout: 15_000,
            });
            httpStatus = response ? response.status() : null;
            await page.evaluate((selectedTheme) => {
              document.documentElement.classList.toggle(
                "dark",
                selectedTheme === "dark",
              );
            }, theme);
            await page.waitForTimeout(400);
            navigationMismatch = routeNavigationMismatch(
              requestedUrl,
              page.url(),
            );

            if (args.screenshotsDir) {
              const safeRoute =
                route === "/"
                  ? "root"
                  : route.replace(/^\//, "").replace(/[^a-zA-Z0-9_-]+/g, "_");
              screenshotPath = join(
                args.screenshotsDir,
                `${safeRoute}__${theme}__${viewportName}.png`,
              );
              await page.screenshot({ path: screenshotPath, fullPage: true });
            }
          } catch (err) {
            consoleErrors.push(
              err instanceof Error ? err.message : String(err),
            );
          } finally {
            page.off("console", onConsole);
            page.off("response", onResponse);
          }

          results.push({
            route,
            theme,
            viewport: viewportName,
            httpStatus,
            navigationMismatch,
            consoleErrors,
            failedRequests,
            screenshotPath,
          });
        }

        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  return results;
}

if (import.meta.main) {
  const args = parseVerifyRoutesArgs(process.argv.slice(2));
  const repoRoot = resolve(import.meta.dir, "..");

  if (args.classifyNoScreen) {
    const inventory = loadInventorySnapshot(repoRoot);
    const rawReg = readFileSync(
      join(repoRoot, "docs", "project", "feature-registry.json"),
      "utf8",
    );
    const parsedReg = JSON.parse(rawReg) as {
      features?: RegistryFeatureRecord[];
    };
    const grouped = classifyNoScreenFeatures(
      inventory.verifiedButUnreachableFeatureIds,
      parsedReg.features ?? [],
    );
    const counts = Object.fromEntries(
      Object.entries(grouped).map(([k, v]) => [k, v.length]),
    );
    console.log(
      JSON.stringify(
        {
          totalNoScreenVerified:
            inventory.verifiedButUnreachableFeatureIds.length,
          counts,
          grouped,
        },
        null,
        2,
      ),
    );
    process.exit(0);
  }

  const allRoutes =
    args.mode === "all" ? loadInventorySnapshot(repoRoot).routes : [];
  const routes = selectRoutesToVerify(allRoutes, {
    mode: args.mode,
    explicitRoutes: args.explicitRoutes,
  });

  if (args.dryRun) {
    const matrix = [];
    for (const viewport of args.viewports) {
      for (const theme of args.themes) {
        for (const route of routes) {
          matrix.push({ route, theme, viewport });
        }
      }
    }
    const payload = {
      ok: true,
      dryRun: true,
      baseUrl: args.baseUrl,
      routeCount: routes.length,
      totalChecks: matrix.length,
      routes,
    };
    console.log(
      args.json
        ? JSON.stringify(payload, null, 2)
        : `Dry run: ${routes.length} routes (${matrix.length} checks) against ${args.baseUrl}`,
    );
    process.exit(0);
  }

  const rawResults = await runLiveRouteVerification(routes, args);
  const summary = summarizeRouteResults(rawResults);
  if (args.json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(
      `Route verification: ${summary.totalChecks - summary.failedChecks}/${summary.totalChecks} passed`,
    );
    for (const r of summary.results) {
      if (routeCheckFailed(r)) {
        console.log(
          `[FAIL] ${r.route} (${r.theme}/${r.viewport}) status=${r.httpStatus} console=${r.consoleErrors.length} 5xx=${r.failedRequests.length}${r.navigationMismatch ? ` landed=${r.navigationMismatch}` : ""}`,
        );
      }
    }
  }
  process.exit(summary.ok ? 0 : 1);
}
