import { expect, test } from "bun:test";
import {
  buildPlanningBrief,
  visibleReachableWorkers,
} from "../src/lib/ceo-planning";

test("planning brief preserves objective and exact zero-cash ceiling without authorizing execution", () => {
  const brief = buildPlanningBrief({
    objective: "RM5,000 from YouTube ads only",
    budgetMyr: "0",
  });
  expect(brief).toContain("RM5,000 from YouTube ads only");
  expect(brief).toContain("MYR 0.00");
  expect(brief).toContain("not permission to spend, publish");
  expect(brief).toContain("already-authorized");
  expect(
    buildPlanningBrief({ objective: "Plan", budgetMyr: "12.3" }),
  ).toContain("MYR 12.30");
});

test("rejects blank objectives and invalid money rather than silently coercing", () => {
  for (const budgetMyr of [
    "",
    "-1",
    "NaN",
    "Infinity",
    "1e3",
    "1.001",
    "1000000000",
  ]) {
    expect(() =>
      buildPlanningBrief({ objective: "Plan", budgetMyr }),
    ).toThrow();
  }
  expect(() =>
    buildPlanningBrief({ objective: " ", budgetMyr: "0" }),
  ).toThrow();
});

test("worker display intersects real grants with visible roster and enabled state", () => {
  const roster = [
    { id: "general-assistant", hidden: false },
    { id: "knowledge", hidden: false },
    { id: "private", hidden: true },
    { id: "finance", hidden: false },
  ];
  expect(
    visibleReachableWorkers(
      roster,
      ["knowledge", "private", "unknown", "general-assistant"],
      true,
    ),
  ).toEqual([roster[1]]);
  expect(visibleReachableWorkers(roster, ["knowledge"], false)).toEqual([]);
});
