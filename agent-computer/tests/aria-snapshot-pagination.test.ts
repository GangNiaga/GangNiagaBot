import { describe, expect, test } from "bun:test";
import {
  computeDelta,
  paginateElements,
  type SnapshotElement,
} from "../src/aria-snapshot";

const element = (
  ref: string,
  overrides?: Partial<SnapshotElement>,
): SnapshotElement => ({
  ref,
  role: "button",
  name: `Button ${ref}`,
  ...overrides,
});

const ELEMENTS = [
  element("e1", { name: "One" }),
  element("e2", { name: "Two" }),
  element("e3", { name: "Three" }),
  element("e4", { name: "Four" }),
  element("e5", { name: "Five" }),
];

describe("paginateElements", () => {
  test("no size or token returns the whole list", () => {
    const page = paginateElements(ELEMENTS);
    expect(page.elements).toEqual(ELEMENTS);
    expect(page.nextPageToken).toBeUndefined();
    expect(page.truncated).toBe(false);
  });

  test("a page size returns that many elements and a token for the rest", () => {
    const page = paginateElements(ELEMENTS, 2);
    expect(page.elements).toEqual([ELEMENTS[0], ELEMENTS[1]]);
    expect(page.nextPageToken).toBe("2");
    expect(page.truncated).toBe(false);
  });

  test("the token continues from where the last page left off", () => {
    const first = paginateElements(ELEMENTS, 2);
    expect(first.nextPageToken).toBe("2");
    const second = paginateElements(ELEMENTS, 2, first.nextPageToken);
    expect(second.elements).toEqual([ELEMENTS[2], ELEMENTS[3]]);
    expect(second.nextPageToken).toBe("4");
  });

  test("the last page has no token", () => {
    const first = paginateElements(ELEMENTS, 2);
    const second = paginateElements(ELEMENTS, 2, first.nextPageToken);
    const last = paginateElements(ELEMENTS, 2, second.nextPageToken);
    expect(last.elements).toEqual([ELEMENTS[4]]);
    expect(last.nextPageToken).toBeUndefined();
  });

  test("an unreadable token starts at the first page", () => {
    const page = paginateElements(ELEMENTS, 2, "not-a-number");
    expect(page.elements).toEqual([ELEMENTS[0], ELEMENTS[1]]);
  });

  test("a token past the end returns an empty page", () => {
    const page = paginateElements(ELEMENTS, 2, "999");
    expect(page.elements).toEqual([]);
    expect(page.nextPageToken).toBeUndefined();
  });

  test("a page size of zero or negative returns everything", () => {
    const page = paginateElements(ELEMENTS, 0);
    expect(page.elements).toEqual(ELEMENTS);
  });

  test("truncation is reported when the list was cut", () => {
    const many = Array.from({ length: 250 }, (_, index) =>
      element(`e${index}`),
    );
    const page = paginateElements(many, undefined, undefined, true);
    expect(page.elements).toHaveLength(200);
    expect(page.truncated).toBe(true);
  });
});

describe("computeDelta", () => {
  test("the first snapshot reports everything as added", () => {
    const delta = computeDelta(undefined, ELEMENTS);
    expect(delta.added).toEqual(ELEMENTS);
    expect(delta.removed).toEqual([]);
    expect(delta.changed).toEqual([]);
  });

  test("an unchanged page reports nothing", () => {
    const delta = computeDelta(ELEMENTS, ELEMENTS);
    expect(delta.added).toEqual([]);
    expect(delta.removed).toEqual([]);
    expect(delta.changed).toEqual([]);
  });

  test("added and removed elements are reported by ref", () => {
    const before = [ELEMENTS[0], ELEMENTS[1]];
    const after = [ELEMENTS[0], ELEMENTS[2]];
    const delta = computeDelta(before, after);
    expect(delta.added).toEqual([ELEMENTS[2]]);
    expect(delta.removed).toEqual([{ ref: "e2", role: "button", name: "Two" }]);
    expect(delta.changed).toEqual([]);
  });

  test("a changed role or name is reported as changed", () => {
    const before = [element("e1", { role: "button", name: "One" })];
    const after = [element("e1", { role: "link", name: "Uno" })];
    const delta = computeDelta(before, after);
    expect(delta.added).toEqual([]);
    expect(delta.removed).toEqual([]);
    expect(delta.changed).toEqual([after[0]]);
  });

  test("a changed value or checked state is reported as changed", () => {
    const before = [
      element("e1", { role: "textbox", name: "Field", value: "a" }),
    ];
    const after = [
      element("e1", { role: "textbox", name: "Field", value: "b" }),
    ];
    const delta = computeDelta(before, after);
    expect(delta.changed).toEqual([after[0]]);
  });

  test("removed elements carry only ref, role and name", () => {
    const before = [element("e1", { name: "One", value: "secret" })];
    const after: SnapshotElement[] = [];
    const delta = computeDelta(before, after);
    expect(delta.removed).toEqual([{ ref: "e1", role: "button", name: "One" }]);
    expect(delta.removed[0]).not.toHaveProperty("value");
  });
});
