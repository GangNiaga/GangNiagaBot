// app/src/components/skills/skill-catalogue.test.tsx
import { afterAll, afterEach, beforeAll, expect, test, vi } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { SkillCatalogue } from "./skill-catalogue";

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());
afterEach(cleanup);

test("installed skill shows Saved/Disimpan badge, is not a link, and does not call onSelect", () => {
  const onSelect = vi.fn();
  const { getByTestId } = render(
    <SkillCatalogue installed={["gn-ceo-proposal"]} onSelect={onSelect} />,
  );

  const card = getByTestId("skill-catalogue-gn-ceo-proposal");

  expect(card.tagName).toBe("DIV");
  expect(card.querySelector("a[href]")).toBeNull();
  expect(within(card).getByText(/Saved|Disimpan/)).toBeDefined();

  fireEvent.click(card);
  expect(onSelect).not.toHaveBeenCalled();
});

test("unsaved GANGNIAGA template renders Customize/Sesuaikan button and calls onSelect with slug", () => {
  const onSelect = vi.fn();
  const { getByTestId } = render(
    <SkillCatalogue installed={[]} onSelect={onSelect} />,
  );

  const card = getByTestId("skill-catalogue-gn-ceo-delegation");

  expect(card.tagName).toBe("BUTTON");
  expect(within(card).getByText(/Customize|Sesuaikan/)).toBeDefined();

  fireEvent.click(card);
  expect(onSelect).toHaveBeenCalledWith("gn-ceo-delegation");
});
