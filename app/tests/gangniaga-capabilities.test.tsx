import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { GangniagaCapabilities } from "@/components/edition/gangniaga-capabilities";
import { GangniagaProductDemo } from "@/components/edition/gangniaga-product-demo";

beforeAll(() => GlobalRegistrator.register({ url: "http://localhost/" }));
afterEach(cleanup);
afterAll(async () => GlobalRegistrator.unregister());

test("public /welcome capability catalogue describes actual product areas without implying live access", () => {
  const view = render(<GangniagaCapabilities />);
  const catalogue = view.getByRole("region", {
    name: "Explore the GANGNIAGA workspace.",
  });
  expect(catalogue.id).toBe("capabilities");
  const section = within(catalogue);
  const entry = [
    "CEO, Project Rooms & Boardroom",
    "Bots, chat & teamwork",
    "Components Gallery & connections",
    "Workflow Canvas, Routines & Bot Goals",
    "Library, knowledge & skills",
    "Browser & computer use",
    "Developer Studio & site previews",
    "Customers & finance",
    "Messaging & voice",
    "Models, runtimes & hosting",
    "Governance, security & admin",
    "Living Agents, desktop & mobile",
  ];
  expect(section.getAllByRole("article")).toHaveLength(3);
  const disclosures = [...catalogue.querySelectorAll("details")];
  expect(disclosures).toHaveLength(9);
  for (const name of entry) {
    const heading = section.queryByRole("heading", { level: 3, name });
    const row = disclosures.find(
      (details) =>
        details.querySelector("summary")?.textContent?.trim() === name,
    );
    const group = heading?.closest("article") ?? row;
    if (!group) throw new Error(`Missing capability: ${name}`);
    expect(group.querySelectorAll("li")).toHaveLength(3);
  }
  expect(disclosures.every((details) => !details.open)).toBe(true);
  expect(
    section.getByText(/This landing preview does not run the workspace/),
  ).toBeTruthy();
  expect(catalogue.textContent).not.toMatch(
    /creative studio|fully available|all bots online/i,
  );
  expect(catalogue.querySelectorAll("button")).toHaveLength(0);
});

test("public walkthrough switches from mandate to project room and boardroom without launching anything", () => {
  const view = render(<GangniagaProductDemo />);
  const walkthrough = view.getByRole("region", { name: "Product walkthrough" });
  const scope = within(walkthrough);
  expect(
    scope.getByRole("heading", { name: "Give THE BOSS one goal." }),
  ).toBeTruthy();
  const room = scope.getByRole("button", { name: "Project Room" });
  fireEvent.click(room);
  expect(room.getAttribute("aria-pressed")).toBe("true");
  expect(
    scope.getByRole("heading", { name: "Follow the plan in a Project Room." }),
  ).toBeTruthy();
  fireEvent.click(scope.getByRole("button", { name: "Boardroom" }));
  expect(
    scope.getByRole("heading", { name: "Record an owner decision." }),
  ).toBeTruthy();
  expect(room.getAttribute("aria-pressed")).toBe("false");
  expect(
    scope.getByText(/No Bot runs and no workspace data is used/),
  ).toBeTruthy();
});
