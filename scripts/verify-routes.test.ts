import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import {
  CORE_ROUTES,
  classifyNoScreenFeatures,
  parseVerifyRoutesArgs,
  routeNavigationMismatch,
  selectRoutesToVerify,
  summarizeRouteResults,
  VERIFIED_WEB_ROUTE_MAPPINGS,
} from "./verify-routes";

describe("parseVerifyRoutesArgs", () => {
  test("parses flags with defaults", () => {
    const defaults = parseVerifyRoutesArgs([]);
    expect(defaults.mode).toBe("core");
    expect(defaults.themes).toEqual(["light", "dark"]);
    expect(defaults.viewports).toEqual(["desktop", "mobile"]);

    const custom = parseVerifyRoutesArgs([
      "--all",
      "--themes",
      "dark",
      "--viewports",
      "mobile",
      "--dry-run",
      "--json",
    ]);
    expect(custom.mode).toBe("all");
    expect(custom.themes).toEqual(["dark"]);
    expect(custom.viewports).toEqual(["mobile"]);
    expect(custom.dryRun).toBe(true);
    expect(custom.json).toBe(true);
  });
});

describe("selectRoutesToVerify", () => {
  test("filters parameterized routes and deduplicates", () => {
    const selected = selectRoutesToVerify(
      ["/", "/automation", "/bots/$botId", "/files/*", "/automation"],
      { mode: "all" },
    );
    expect(selected).toEqual(["/", "/automation"]);
  });

  test("returns CORE_ROUTES in core mode", () => {
    const selected = selectRoutesToVerify(["/other"], { mode: "core" });
    expect(selected).toEqual([...CORE_ROUTES]);
  });
});

describe("classifyNoScreenFeatures", () => {
  test("groups non-web capabilities separately from potential web gaps", () => {
    const grouped = classifyNoScreenFeatures(
      ["F60", "F48", "F10", "F99X"],
      [
        { id: "F60", title: "Desktop updater", anchors: ["desktop/src"] },
        { id: "F48", title: "Mobile companion", anchors: ["mobile/app"] },
        { id: "F10", title: "Server policy", anchors: ["server/src/policy"] },
        { id: "F99X", title: "Unmapped widget" },
      ],
    );
    expect(grouped.desktop.map((x) => x.id)).toEqual(["F60"]);
    expect(grouped.mobile.map((x) => x.id)).toEqual(["F48"]);
    expect(grouped.server_infra.map((x) => x.id)).toEqual(["F10"]);
    expect(grouped.potential_web_gap.map((x) => x.id)).toEqual(["F99X"]);
  });

  test("maps verified web routes on disk, marks clean-room exclusions, and keeps unwired UIs as gaps", () => {
    const repoRoot = resolve(import.meta.dir, "..");
    const grouped = classifyNoScreenFeatures(
      [
        "F17",
        "F18",
        "F19",
        "F19.01",
        "F20",
        "F21",
        "F27",
        "F28",
        "F29",
        "F36",
        "F39",
        "F41",
        "F42",
        "F06",
      ],
      [
        {
          id: "F17",
          title: "Native computer use",
          anchors: "resources/cua-driver; server/src/computer/desktop-uia.ts",
        },
        {
          id: "F18",
          title: "Remote desktop",
          anchors: "resources/remote-desktop-runtime",
        },
        { id: "F19", title: "Sunshine/Moonlight" },
        { id: "F19.01", title: "Sunshine/Moonlight contract" },
        {
          id: "F20",
          title: "Local scripts API",
          anchors: "resources/cli/openbot-cli.mjs",
        },
        {
          id: "F21",
          title: "Automation CLI",
          anchors: "resources/cli/openbot-cli.mjs",
        },
        { id: "F27", title: "Routine analytics" },
        {
          id: "F28",
          title: "Shared agent database",
          anchors: "resources/managed-skills/openbot-data/SKILL.md",
        },
        {
          id: "F29",
          title: "Global search",
          anchors: "server/src/search; app/src/lib/search",
        },
        {
          id: "F36",
          title: "TOTP and CSV",
          anchors: "server/src/passwords/import.ts; totp.ts",
        },
        { id: "F39", title: "254 plugin entries" },
        { id: "F41", title: "Skill creator" },
        { id: "F42", title: "Skill revision/installation" },
        {
          id: "F06",
          title: "Hermes import",
          anchors: "resources/agent-import/hermes-agent/SKILL.md",
        },
      ],
      { repoRoot },
    );

    expect(grouped.mapped_web.map((x) => x.id)).toEqual([
      "F27",
      "F39",
      "F41",
      "F42",
    ]);
    expect(grouped.excluded.map((x) => x.id)).toEqual(["F19", "F19.01"]);
    expect(grouped.computer_runtime.map((x) => x.id)).toEqual(["F17", "F18"]);
    expect(grouped.server_infra.map((x) => x.id)).toEqual([
      "F20",
      "F21",
      "F28",
    ]);
    expect(grouped.potential_web_gap.map((x) => x.id)).toEqual([
      "F29",
      "F36",
      "F06",
    ]);
  });

  test("refuses to map routes that do not exist on disk", () => {
    const grouped = classifyNoScreenFeatures(
      Object.keys(VERIFIED_WEB_ROUTE_MAPPINGS),
      Object.keys(VERIFIED_WEB_ROUTE_MAPPINGS).map((id) => ({ id, title: id })),
      { repoRoot: resolve(import.meta.dir, "__nonexistent_repo_root__") },
    );
    expect(grouped.mapped_web).toEqual([]);
    expect(grouped.potential_web_gap.map((x) => x.id)).toEqual(
      Object.keys(VERIFIED_WEB_ROUTE_MAPPINGS),
    );
  });
});

describe("routeNavigationMismatch", () => {
  test("rejects login redirects even when the login screen returns 200", () => {
    const expected = "https://example.test/boardroom";
    expect(
      routeNavigationMismatch(
        expected,
        "https://example.test/sign?token=example",
      ),
    ).toBe("/sign");
    expect(
      routeNavigationMismatch(expected, "https://other.test/boardroom"),
    ).toBe("https://other.test/boardroom");
    expect(routeNavigationMismatch(expected, `${expected}/#queue`)).toBeNull();
  });
});

describe("summarizeRouteResults", () => {
  test("fails on console errors or 5xx responses and passes when clean", () => {
    const clean = summarizeRouteResults([
      {
        route: "/welcome",
        theme: "dark",
        viewport: "desktop",
        httpStatus: 200,
        navigationMismatch: null,
        consoleErrors: [],
        failedRequests: [],
      },
    ]);
    expect(clean.ok).toBe(true);
    expect(clean.failedChecks).toBe(0);

    const broken = summarizeRouteResults([
      {
        route: "/automation",
        theme: "dark",
        viewport: "desktop",
        httpStatus: 200,
        navigationMismatch: null,
        consoleErrors: ["Failed to load workflows"],
        failedRequests: [{ url: "/api/automation/workflows", status: 500 }],
      },
    ]);
    expect(broken.ok).toBe(false);
    expect(broken.failedChecks).toBe(1);
    const response = {
      route: "/boardroom",
      theme: "light",
      viewport: "desktop",
      consoleErrors: [],
      failedRequests: [],
    };
    const neverReached = summarizeRouteResults([
      { ...response, httpStatus: 200, navigationMismatch: "/sign" },
      { ...response, httpStatus: 404, navigationMismatch: null },
      { ...response, httpStatus: null, navigationMismatch: null },
    ]);
    expect(neverReached.ok).toBe(false);
    expect(neverReached.failedChecks).toBe(3);
  });
});

describe("CLI --dry-run", () => {
  test("prints core route matrix in JSON without launching browser", () => {
    const repoRoot = resolve(import.meta.dir, "..");
    const proc = spawnSync(
      "bun",
      ["scripts/verify-routes.ts", "--core", "--dry-run", "--json"],
      { cwd: repoRoot, encoding: "utf8" },
    );
    expect(proc.status).toBe(0);
    const parsed = JSON.parse(proc.stdout) as {
      ok: boolean;
      dryRun: boolean;
      routeCount: number;
      totalChecks: number;
    };
    expect(parsed.ok).toBe(true);
    expect(parsed.dryRun).toBe(true);
    expect(parsed.routeCount).toBe(CORE_ROUTES.length);
    expect(parsed.totalChecks).toBe(CORE_ROUTES.length * 4);
  }, 15_000);
});
