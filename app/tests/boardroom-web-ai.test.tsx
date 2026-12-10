import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { BoardroomWebAiHelper } from "@/components/ceo/boardroom-web-ai-helper";
import { setUiLanguage } from "@/lib/ui-language";
import { settleReactWork } from "./settle-react-work";

type GlobalWebAiSlots = typeof globalThis & {
  Translator?: unknown;
  Summarizer?: unknown;
};

const g = globalThis as GlobalWebAiSlots;

beforeAll(() => GlobalRegistrator.register({ url: "https://gangniaga.my/" }));
afterAll(async () => {
  await settleReactWork();
  await GlobalRegistrator.unregister();
});

afterEach(() => {
  cleanup();
  delete g.Translator;
  delete g.Summarizer;
  setUiLanguage("en");
});

test("BoardroomWebAiHelper renders nothing when browser Web AI APIs are absent", async () => {
  const view = render(
    <BoardroomWebAiHelper text="Laporan jualan mingguan RM500" />,
  );
  await settleReactWork();
  expect(view.container.textContent).toBe("");
});

test("BoardroomWebAiHelper renders RM0 button when Translator is available and displays read-only preview", async () => {
  g.Translator = {
    async availability() {
      return "available";
    },
    async create() {
      return {
        async translate(text: string) {
          return `Translated: ${text}`;
        },
        destroy() {},
      };
    },
  };

  const view = render(
    <BoardroomWebAiHelper text="Laporan jualan mingguan RM500" />,
  );

  const button = await waitFor(() =>
    view.getByRole("button", { name: "Translate RM0" }),
  );
  expect(button.className).toContain("min-h-11");

  fireEvent.click(button);

  const preview = await waitFor(() =>
    view.getByTestId("boardroom-web-ai-preview"),
  );
  expect(preview.textContent).toContain("On-device (RM0)");
  expect(preview.textContent).toContain(
    "Translated: Laporan jualan mingguan RM500",
  );
});
