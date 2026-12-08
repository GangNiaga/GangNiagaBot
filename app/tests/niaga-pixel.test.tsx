import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render } from "@testing-library/react";
import { AbstractAvatar } from "@/components/agents/abstract-avatar";
import { BotLookProvider } from "@/components/agents/bot-look";
import {
  BrandLockup,
  DashboardBrand,
  GangniagaMark,
} from "@/components/edition/gangniaga-brand";
import { GangniagaLanding } from "@/components/edition/gangniaga-landing";
import { NiagaIcon } from "@/components/edition/niaga-icons";
import { ThemeProvider } from "@/components/theme-provider";
import { gangCharacterFor, THE_GANG } from "@/lib/gang-characters";
import { niagaIconPaths } from "@/lib/niaga-icon-paths";
import { settleReactWork } from "./settle-react-work";

beforeAll(() => GlobalRegistrator.register({ url: "http://localhost/" }));
afterEach(cleanup);
afterAll(async () => {
  await settleReactWork();
  await GlobalRegistrator.unregister();
});

test("approved icon registry has 52 non-empty 24-grid pixel paths and an accessible standalone icon", () => {
  expect(Object.keys(niagaIconPaths)).toHaveLength(52);
  for (const path of Object.values(niagaIconPaths)) {
    expect(path).toMatch(/^(M\d+ \d+h\d+v2h-\d+z)+$/);
  }
  const view = render(
    <>
      <NiagaIcon name="computer-use" label="Computer use" size={24} />
      <NiagaIcon name="add" />
    </>,
  );
  expect(
    view.getByRole("img", { name: "Computer use" }).getAttribute("viewBox"),
  ).toBe("0 0 24 24");
  const addIcon = view.container.querySelector('[data-niaga-icon="add"]');
  expect(addIcon).not.toBeNull();
  expect(addIcon?.getAttribute("aria-hidden")).toBe("true");
});

test("same converted wordmark renders across lockups; dashboard contains concept art without fake statuses", () => {
  const view = render(
    <>
      <BrandLockup />
      <DashboardBrand />
    </>,
  );
  const marks = [
    ...view.container.querySelectorAll('[data-slot="brand-wordmark"] image'),
  ];
  expect(marks).toHaveLength(2);
  expect(marks[0]?.getAttribute("href")).toBe(marks[1]?.getAttribute("href"));
  expect(
    view.container.querySelectorAll(".niaga-dashboard-gang img"),
  ).toHaveLength(6);
  expect(
    view.getByRole("link", { name: "About GANGNIAGA" }).getAttribute("href"),
  ).toBe("/welcome");
  expect(view.container.textContent).not.toContain("FULLY LOADED");
});

test("only known profile seeds map to approved characters; unknown and orb look remain supported", () => {
  expect(new Set(THE_GANG.map((c) => c.seed)).size).toBe(6);
  expect(gangCharacterFor("general-assistant")?.id).toBe("boss");
  expect(gangCharacterFor("knowledge")?.id).toBe("archivist");
  expect(gangCharacterFor("unknown")).toBeUndefined();
  const face = render(
    <BotLookProvider value="face">
      <AbstractAvatar name="Knowledge" seed="knowledge" />
    </BotLookProvider>,
  );
  expect(
    face
      .getByRole("img", { name: "Knowledge" })
      .getAttribute("data-niaga-character"),
  ).toBe("archivist");
  cleanup();
  const orb = render(
    <BotLookProvider value="orb">
      <AbstractAvatar name="Knowledge" seed="knowledge" />
    </BotLookProvider>,
  );
  expect(orb.container.querySelector("[data-niaga-character]")).toBeNull();
  expect(orb.container.querySelector("[data-variant]")).not.toBeNull();
});

test("brand lockup renders the GANGNIAGA mark, not the legacy OpenBot logo", () => {
  const view = render(<BrandLockup />);
  const marks = view.container.querySelectorAll(".gangniaga-mark");
  expect(marks).toHaveLength(1);
  const image = marks[0]?.querySelector("image");
  expect(image?.getAttribute("href")).toContain("mark.svg");
  expect(view.container.textContent).not.toContain("OpenBot");
});

test("GangniagaMark renders the converted mark with crisp edges", () => {
  const view = render(<GangniagaMark size={32} className="test-mark" />);
  const svg = view.container.querySelector("svg.gangniaga-mark");
  expect(svg).not.toBeNull();
  expect(svg?.getAttribute("shape-rendering")).toBe("crispEdges");
  expect(svg?.querySelector("image")?.getAttribute("href")).toContain(
    "mark.svg",
  );
});

test("landing renders six labeled character cards with portrait fallback", async () => {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <ThemeProvider>
          <GangniagaLanding />
        </ThemeProvider>
      ),
    }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  const view = render(<RouterProvider router={router} />);
  await view.findByText("Meet THE GANG.");
  const cards = view.container.querySelectorAll(".niaga-character-card");
  expect(cards).toHaveLength(6);
  for (const [index, character] of THE_GANG.entries()) {
    const card = cards[index];
    expect(card).toBeDefined();
    const img = card?.querySelector("img");
    expect(img?.getAttribute("alt")).toBe(character.name);
    expect(img?.getAttribute("src")).toContain(character.id);
    expect(card?.querySelector(".niaga-character-number")?.textContent).toBe(
      `0${index + 1}`,
    );
    expect(card?.querySelector("h3")?.textContent).toBe(character.name);
  }
});

test("dashboard brand renders the six gang portraits with real sources", () => {
  const view = render(<DashboardBrand />);
  const portraits = view.container.querySelectorAll(
    ".niaga-dashboard-gang img",
  );
  expect(portraits).toHaveLength(6);
  for (const [index, character] of THE_GANG.entries()) {
    expect(portraits[index]?.getAttribute("src")).toContain(character.id);
    expect(portraits[index]?.getAttribute("alt")).toBe(character.name);
  }
  expect(
    view.getByRole("link", { name: "About GANGNIAGA" }).getAttribute("href"),
  ).toBe("/welcome");
});

test("typography tokens preserve ADR 0007 hierarchy without wildcard pixel-font override", () => {
  const brandCss = readFileSync(resolve(import.meta.dir, "../src/brand.css"), "utf8");
  const themeCss = readFileSync(resolve(import.meta.dir, "../src/theme.css"), "utf8");
  expect(brandCss).not.toContain('"Departure Mono", ui-monospace, monospace !important');
  expect(brandCss).toContain('--font-heading: "Schibsted Grotesk"');
  expect(brandCss).toContain('--font-sans: "Inter Variable"');
  expect(themeCss).toContain('font-family: "Inter Variable"');
  expect(themeCss).not.toMatch(/body\s*\{[^}]*Departure Mono/s);
});
