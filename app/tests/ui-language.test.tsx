import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { UiLanguageSelect } from "@/components/ui-language-select";
import {
  getUiLanguage,
  parseUiLanguage,
  syncUiLanguageToDocument,
  UI_LANGUAGE_STORAGE_KEY,
  useUiLanguage,
} from "@/lib/ui-language";

beforeAll(() => GlobalRegistrator.register({ url: "https://example.test/" }));
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  syncUiLanguageToDocument();
});
afterAll(() => GlobalRegistrator.unregister());

function AnotherSurface() {
  const language = useUiLanguage();
  return <p>{language === "bm" ? "Cari perbualan" : "Search conversations"}</p>;
}

test("defaults to English, including unsupported values", () => {
  expect(parseUiLanguage(null)).toBe("en");
  expect(parseUiLanguage("invalid")).toBe("en");
  expect(parseUiLanguage("en")).toBe("en");
  expect(parseUiLanguage("bm")).toBe("bm");
});

test("switching the native selector updates another surface and persists after remount", () => {
  const view = render(
    <>
      <UiLanguageSelect />
      <AnotherSurface />
    </>,
  );
  const selector = view.getByRole("combobox", { name: "Language" });
  expect(view.getByText("Search conversations")).toBeTruthy();

  fireEvent.change(selector, { target: { value: "bm" } });
  expect(view.getByRole("combobox", { name: "Bahasa" })).toBe(selector);
  expect(view.getByText("Cari perbualan")).toBeTruthy();
  expect(document.documentElement.lang).toBe("ms-MY");
  expect(window.localStorage.getItem(UI_LANGUAGE_STORAGE_KEY)).toBe("bm");

  view.unmount();
  const afterReload = render(<AnotherSurface />);
  expect(afterReload.getByText("Cari perbualan")).toBeTruthy();
});

test("synchronizes changes and clears from another tab", () => {
  const view = render(<AnotherSurface />);
  act(() => {
    window.localStorage.setItem(UI_LANGUAGE_STORAGE_KEY, "bm");
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: UI_LANGUAGE_STORAGE_KEY,
        newValue: "bm",
      }),
    );
  });
  expect(view.getByText("Cari perbualan")).toBeTruthy();
  expect(document.documentElement.lang).toBe("ms-MY");

  act(() => {
    window.localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
  });
  expect(getUiLanguage()).toBe("en");
  expect(view.getByText("Search conversations")).toBeTruthy();
  expect(document.documentElement.lang).toBe("en");
});
