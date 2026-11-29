import { describe, expect, test } from "bun:test";
import {
  type AddOnDisposition,
  type AddOnId,
  addOnDisposition,
  addOnsByCategory,
  assertNoAutomaticInstall,
  isUnsupportedWindowsAddOn,
  UnsupportedAddOnError,
  unsupportedAddOnIds,
} from "../src/plugins/unsupported-addons";

const HEALTH_FITNESS_IDS: readonly AddOnId[] = [
  "manus-google-health",
  "manus-oura",
  "manus-peloton",
  "manus-polar",
  "manus-trainingpeaks",
  "manus-withings",
  "manus-myfitnesspal",
  "manus-cronometer",
  "manus-clue",
];

const FINANCE_MARKETPLACE_IDS: readonly AddOnId[] = [
  "manus-plaid",
  "manus-agents-payment",
  "manus-carousell",
];

const ALL_IDS: readonly AddOnId[] = [
  ...HEALTH_FITNESS_IDS,
  ...FINANCE_MARKETPLACE_IDS,
];

function dispositionFields(disposition: AddOnDisposition): string[] {
  return [
    disposition.consent,
    disposition.geography,
    disposition.providerLicense,
    disposition.privacy,
    disposition.risk,
    disposition.ownerDisposition,
  ];
}

describe("F109 — unsupported Windows add-on assessment", () => {
  test("recognises all twelve reported add-ons as unsupported", () => {
    expect([...unsupportedAddOnIds()].sort()).toEqual([...ALL_IDS].sort());
    for (const id of ALL_IDS) {
      expect(isUnsupportedWindowsAddOn(id)).toBe(true);
    }
  });

  test("splits nine health/fitness and three finance/marketplace", () => {
    expect(
      addOnsByCategory("health-fitness")
        .map((disposition) => disposition.id)
        .sort(),
    ).toEqual([...HEALTH_FITNESS_IDS].sort());
    expect(
      addOnsByCategory("finance-marketplace")
        .map((disposition) => disposition.id)
        .sort(),
    ).toEqual([...FINANCE_MARKETPLACE_IDS].sort());
    expect(addOnsByCategory("health-fitness")).toHaveLength(9);
    expect(addOnsByCategory("finance-marketplace")).toHaveLength(3);
  });

  test("each disposition is outside installed capability: no install, no data collection, no readiness claim", () => {
    for (const id of ALL_IDS) {
      const disposition = addOnDisposition(id);
      expect(disposition).not.toBeNull();
      expect(disposition!.installed).toBe(false);
      expect(disposition!.automaticInstall).toBe(false);
      expect(disposition!.sensitiveDataCollection).toBe(false);
      expect(disposition!.readinessClaim).toBeNull();
      for (const field of dispositionFields(disposition!)) {
        expect(typeof field).toBe("string");
        expect(field.trim().length).toBeGreaterThan(0);
      }
    }
  });

  test("each disposition names its category correctly", () => {
    for (const id of HEALTH_FITNESS_IDS) {
      expect(addOnDisposition(id)!.category).toBe("health-fitness");
    }
    for (const id of FINANCE_MARKETPLACE_IDS) {
      expect(addOnDisposition(id)!.category).toBe("finance-marketplace");
    }
  });

  test("an unknown add-on id is not unsupported and has no disposition", () => {
    const unknownId = "manus-does-not-exist";
    expect(isUnsupportedWindowsAddOn(unknownId)).toBe(false);
    expect(addOnDisposition(unknownId)).toBeNull();
    expect(
      addOnsByCategory("health-fitness").some(
        (disposition) => String(disposition.id) === unknownId,
      ),
    ).toBe(false);
    expect(
      addOnsByCategory("finance-marketplace").some(
        (disposition) => String(disposition.id) === unknownId,
      ),
    ).toBe(false);
  });

  test("assertNoAutomaticInstall refuses every assessed add-on", () => {
    for (const id of ALL_IDS) {
      expect(() => assertNoAutomaticInstall(id)).toThrow(UnsupportedAddOnError);
      try {
        assertNoAutomaticInstall(id);
      } catch (error) {
        expect((error as UnsupportedAddOnError).disposition.id).toBe(id);
      }
    }
  });

  test("assertNoAutomaticInstall does not refuse an unknown id", () => {
    expect(() =>
      assertNoAutomaticInstall("manus-does-not-exist"),
    ).not.toThrow();
  });

  test("no readiness claim is made for any assessed add-on", () => {
    for (const id of ALL_IDS) {
      expect(addOnDisposition(id)!.readinessClaim).toBeNull();
    }
  });
});
