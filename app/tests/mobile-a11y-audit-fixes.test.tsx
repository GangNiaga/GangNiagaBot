import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render } from "@testing-library/react";
import { CustomersPage } from "@/components/customers/customers-page";
import { SkillCatalogue } from "@/components/skills/skill-catalogue";
import { Switch } from "@/components/ui/switch";
import { UiLanguageSelect } from "@/components/ui-language-select";
import { appConfig } from "@/lib/generated/application-config";
import { HOTKEYS } from "@/lib/hotkeys/hotkeys";

beforeAll(() => GlobalRegistrator.register({ url: "http://localhost/" }));
afterEach(() => cleanup());
afterAll(() => GlobalRegistrator.unregister());

test("Switch preserves a 44x44 touch target on role=switch", () => {
  const view = render(<Switch aria-label="Dark theme" checked={false} />);
  const control = view.getByRole("switch", { name: "Dark theme" });
  expect(control.className).toContain("min-h-11");
  expect(control.className).toContain("min-w-11");
});

test("UiLanguageSelect assigns id and name to the native select element", () => {
  const view = render(<UiLanguageSelect />);
  const select = view.container.querySelector("select");
  expect(select).not.toBeNull();
  expect(select?.id).toBeTruthy();
  expect(select?.getAttribute("name")).toBe("ui-language");
});

test("SkillCatalogue assigns id and name to the Skill source select", () => {
  const view = render(<SkillCatalogue installed={[]} onSelect={() => {}} />);
  const select = view.container.querySelector("select");
  expect(select).not.toBeNull();
  expect(select?.id).toBe("skill-catalogue-source");
  expect(select?.getAttribute("name")).toBe("skill-source");
});

test("CustomersPage uses level-2 section headings without skipping from h1 to h3", () => {
  const originalFetch = global.fetch;
  global.fetch = Object.assign(
    async () => new Response(null, { status: 403 }),
    { preconnect: originalFetch.preconnect },
  );
  try {
    const view = render(<CustomersPage />);
    const h2s = view.container.querySelectorAll("h2");
    const h3s = view.container.querySelectorAll("h3");
    expect(h2s.length).toBeGreaterThanOrEqual(4);
    expect(h3s.length).toBe(0);
  } finally {
    global.fetch = originalFetch;
  }
});

test("HOTKEYS descriptions use the configured product name", () => {
  const newChat = HOTKEYS.find((entry) => entry.id === "new-chat");
  expect(newChat).toBeDefined();
  expect(newChat?.description).toContain(appConfig.brand.productName);
});
