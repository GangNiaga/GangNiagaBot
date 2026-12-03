import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, waitFor } from "@testing-library/react";
import {
  BrandLockup,
  DashboardBrand,
} from "@/components/edition/gangniaga-brand";
import { OpenBotLogo } from "@/components/edition/openbot-logo";

const originalFetch = globalThis.fetch;

beforeAll(() => GlobalRegistrator.register({ url: "http://localhost/" }));
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});
afterAll(async () => GlobalRegistrator.unregister());

test("the brand gives its home link one accessible name", () => {
  const view = render(
    <a href="/">
      <BrandLockup />
    </a>,
  );
  expect(view.getByRole("link", { name: "GANGNIAGA" })).toBeTruthy();
  expect(view.getAllByRole("img", { name: "GANGNIAGA" })).toHaveLength(1);
});

test("the compact brand keeps its accessible name without a wordmark", () => {
  const view = render(<BrandLockup compact />);
  expect(view.getByRole("img", { name: "GANGNIAGA" })).toBeTruthy();
  expect(
    view.container.querySelector('[data-slot="brand-wordmark"]'),
  ).toBeNull();
});

test("repeated brand marks render cleanly without SVG mask collisions", () => {
  const brandView = render(
    <>
      <BrandLockup />
      <BrandLockup />
    </>,
  );
  const marks = [...brandView.container.querySelectorAll("svg.gangniaga-mark")];
  expect(marks).toHaveLength(2);
  expect(brandView.container.querySelectorAll("mask")).toHaveLength(0);
  cleanup();

  const legacyView = render(
    <>
      <OpenBotLogo />
      <OpenBotLogo />
    </>,
  );
  const masks = [...legacyView.container.querySelectorAll("mask")];
  expect(masks).toHaveLength(2);
  expect(new Set(masks.map((mask) => mask.id)).size).toBe(2);
});

test("DashboardBrand never renders static hardcoded MCP/skill/loaded claims", async () => {
  const bareView = render(<DashboardBrand />);
  expect(bareView.getByRole("img", { name: "GANGNIAGA" })).toBeTruthy();
  expect(bareView.container.textContent).toContain(
    "AI BUSINESS OPERATING SYSTEM",
  );
  expect(bareView.container.textContent).not.toContain(
    "8 MCP SERVERS • 15 SKILLS • FULLY LOADED",
  );
  expect(bareView.container.textContent).toContain("OS v2");
  expect(bareView.container.textContent).toContain(
    "Bring the GANG. We’ll handle the NIAGA.",
  );
  expect(bareView.queryByRole("heading")).toBeNull();
  cleanup();

  globalThis.fetch = Object.assign(
    async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/plugins")) {
        return Response.json({
          servers: [{ id: "s1" }, { id: "s2" }],
          skills: [{ id: "k1" }, { id: "k2" }, { id: "k3" }],
        });
      }
      if (url.includes("/api/setup")) {
        return Response.json({
          checklist: {
            audience: "admin",
            rows: [
              { id: "model", status: "ready", ready: true, detail: "OK" },
              {
                id: "apps",
                status: "needs_setup",
                ready: false,
                detail: "Needs setup",
              },
            ],
          },
        });
      }
      return new Response("Not found", { status: 404 });
    },
    { preconnect: originalFetch.preconnect },
  );

  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const liveView = render(
    <QueryClientProvider client={client}>
      <DashboardBrand />
    </QueryClientProvider>,
  );
  await waitFor(() => {
    expect(liveView.container.textContent).toContain(
      "2 MCP • 3 Skills • 1/2 Checks Ready",
    );
  });
});

test("DashboardBrand shows unavailable when live runtime probes fail", async () => {
  globalThis.fetch = Object.assign(
    async () => new Response("Unavailable", { status: 503 }),
    { preconnect: originalFetch.preconnect },
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <DashboardBrand />
    </QueryClientProvider>,
  );
  await waitFor(() => {
    expect(view.container.textContent).toContain("Runtime status unavailable");
  });
  expect(view.container.textContent).not.toContain("FULLY LOADED");
});

function luminance(hex: string) {
  expect(hex).toMatch(/^#[\da-f]{6}$/i);
  const values = [1, 3, 5].map((offset) => {
    const channel = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}

function contrastRatio(fgHex: string, bgHex: string) {
  const l1 = luminance(fgHex);
  const l2 = luminance(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test("every layout skin uses GangNiaga accents and meets WCAG contrast in both themes", () => {
  const style = document.createElement("style");
  style.textContent = ["openduet", "opendots", "openmuse"]
    .map((skin) =>
      readFileSync(
        new URL(`../src/skins/${skin}/skin.css`, import.meta.url),
        "utf8",
      ),
    )
    .concat(readFileSync(new URL("../src/brand.css", import.meta.url), "utf8"))
    .join("\n");
  const root = document.documentElement;
  root.dataset.brand = "gangniaga";
  document.head.append(style);
  try {
    for (const dark of [false, true]) {
      root.classList.toggle("dark", dark);
      for (const skin of ["openduet", "opendots", "openmuse"]) {
        root.dataset.skin = skin;
        const computed = getComputedStyle(root);
        const token = (name: string) => computed.getPropertyValue(name).trim();
        expect(token("--primary")).toBe("#ff7a00");
        expect(token("--openduet-accent")).toBe(token("--brand-link"));
        expect(token("--opendots-user-bubble")).toBe(token("--primary"));
        expect(token("--openmuse-accent")).toBe(token("--brand-link"));

        expect(
          contrastRatio(
            token("--openduet-on-accent"),
            token("--openduet-accent"),
          ),
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(token("--primary-foreground"), token("--primary")),
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(token("--brand-link"), token("--background")),
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(token("--brand-link"), token("--card")),
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrastRatio(token("--input"), token("--background")),
        ).toBeGreaterThanOrEqual(3.0);
        expect(
          contrastRatio(token("--input"), token("--card")),
        ).toBeGreaterThanOrEqual(3.0);
      }
    }
  } finally {
    style.remove();
    root.classList.remove("dark");
    delete root.dataset.brand;
    delete root.dataset.skin;
  }
});

test("small accent links and desktop titlebar palette meet AA contrast in both themes", () => {
  const style = document.createElement("style");
  style.textContent = `${readFileSync(new URL("../src/brand.css", import.meta.url), "utf8")}\n.text-primary { color: var(--primary); }`;
  const root = document.documentElement;
  root.dataset.brand = "gangniaga";
  document.head.append(style);
  const view = render(
    <a className="text-primary" href="/settings/setup">
      Setup guide
    </a>,
  );
  try {
    for (const dark of [false, true]) {
      root.classList.toggle("dark", dark);
      const foreground = getComputedStyle(view.getByRole("link")).color;
      for (const surface of ["--background", "--card"]) {
        const background = getComputedStyle(root)
          .getPropertyValue(surface)
          .trim();
        expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    }
  } finally {
    style.remove();
    root.classList.remove("dark");
    delete root.dataset.brand;
  }

  const desktopRust = readFileSync(
    new URL("../../desktop/src-tauri/src/main.rs", import.meta.url),
    "utf8",
  );
  expect(desktopRust).toContain("Color(0xee, 0xec, 0xe9, 0xff)");
  expect(desktopRust).toContain("Color(0x10, 0x10, 0x10, 0xff)");
  expect(contrastRatio("#101010", "#eeece9")).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio("#f7f7f9", "#101010")).toBeGreaterThanOrEqual(4.5);
});
