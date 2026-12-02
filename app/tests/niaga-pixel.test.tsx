import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render } from "@testing-library/react";
import {
  BrandLockup,
  DashboardBrand,
} from "@/components/edition/gangniaga-brand";
import { NiagaIcon } from "@/components/edition/niaga-icons";
import { AbstractAvatar } from "@/components/agents/abstract-avatar";
import { BotLookProvider } from "@/components/agents/bot-look";
import { THE_GANG, gangCharacterFor } from "@/lib/gang-characters";
import { niagaIconPaths } from "@/lib/niaga-icon-paths";

beforeAll(() => GlobalRegistrator.register({ url: "http://localhost/" }));
afterEach(cleanup);
afterAll(async () => GlobalRegistrator.unregister());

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
  expect(
    view.container
      .querySelector('[data-niaga-icon="add"]')
      ?.getAttribute("aria-hidden"),
  ).toBe("true");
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
