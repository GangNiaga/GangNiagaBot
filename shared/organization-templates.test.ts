import { describe, expect, test } from "bun:test";
import {
  ORGANIZATION_ROLES,
  ORGANIZATION_TEMPLATES,
  organizationInstallSchema,
  organizationRoleInstructions,
} from "./organization-templates";

describe("organization templates", () => {
  test("offers twelve unique roles and eight core SME roles", () => {
    expect(ORGANIZATION_ROLES).toHaveLength(12);
    expect(new Set(ORGANIZATION_ROLES.map((role) => role.key)).size).toBe(12);
    expect(
      ORGANIZATION_TEMPLATES.find((t) => t.id === "my-sme")?.roleKeys,
    ).toHaveLength(8);
    expect(
      ORGANIZATION_TEMPLATES.find((t) => t.id === "gangniaga-internal")
        ?.roleKeys,
    ).toHaveLength(12);
  });
  test("keeps executable role text within the existing Bot creation limit", () => {
    for (const role of ORGANIZATION_ROLES)
      for (const language of ["bm", "en"] as const) {
        const instructions = organizationRoleInstructions(
          role.key,
          language,
          "A".repeat(80),
        );
        expect(instructions.length).toBeLessThanOrEqual(1000);
        expect(instructions).toContain("A".repeat(80));
        expect(role.requiredCapabilities.length).toBeGreaterThan(0);
      }
  });
  test("rejects unknown roles, duplicate selection and unsafe organization keys", () => {
    const base = {
      companyName: "Kedai Saya",
      language: "bm",
      templateId: "my-sme",
      organizationKey: "kedai-saya",
    };
    expect(
      organizationInstallSchema.safeParse({ ...base, roleKeys: ["unknown"] })
        .success,
    ).toBe(false);
    expect(
      organizationInstallSchema.safeParse({
        ...base,
        roleKeys: ["sales", "sales"],
      }).success,
    ).toBe(false);
    expect(
      organizationInstallSchema.safeParse({
        ...base,
        roleKeys: ["sales"],
        organizationKey: "../foreign",
      }).success,
    ).toBe(false);
    expect(
      organizationInstallSchema.safeParse({
        ...base,
        roleKeys: ["sales"],
        existingRoleBindings: { finance: "other" },
      }).success,
    ).toBe(false);
  });
  test("does not accept client-controlled actor, endpoint or tool grants", () => {
    const base = {
      companyName: "Kedai Saya",
      language: "en",
      templateId: "my-sme",
      organizationKey: "kedai",
      roleKeys: ["coordinator"],
    };
    expect(
      organizationInstallSchema.safeParse({ ...base, actorId: "victim" })
        .success,
    ).toBe(false);
    expect(
      organizationInstallSchema.safeParse({
        ...base,
        endpoint: "http://internal",
      }).success,
    ).toBe(false);
    const parsed = organizationInstallSchema.parse(base);
    expect(parsed.createDepartmentConversations).toBe(true);
  });
});
