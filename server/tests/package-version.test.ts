import { afterEach, describe, expect, test } from "bun:test";
import {
  compareVersions,
  formatPackageVersion,
  isVersionCompatible,
  PackageManifestError,
  type PackageVersion,
  PackageVersionError,
  parsePackageVersion,
  parseVersionRequirement,
  satisfies,
  type VersionRequirement,
  verifyPackageManifest,
  versionGte,
  versionLt,
} from "../src/plugins/package-version";

afterEach(() => {
  // No global state to reset.
});

function version(
  major: number,
  minor: number,
  patch: number,
  prerelease?: string | null,
  build?: string | null,
): PackageVersion {
  return {
    major,
    minor,
    patch,
    prerelease: prerelease ?? null,
    build: build ?? null,
  };
}

describe("parsePackageVersion", () => {
  test("parses a plain release version", () => {
    expect(parsePackageVersion("1.2.3")).toEqual(version(1, 2, 3));
    expect(parsePackageVersion("0.0.1")).toEqual(version(0, 0, 1));
    expect(parsePackageVersion("10.20.30")).toEqual(version(10, 20, 30));
  });

  test("parses a version with prerelease", () => {
    expect(parsePackageVersion("1.0.0-rc.1")).toEqual(version(1, 0, 0, "rc.1"));
    expect(parsePackageVersion("2.1.0-beta.2")).toEqual(
      version(2, 1, 0, "beta.2"),
    );
    expect(parsePackageVersion("1.0.0-alpha")).toEqual(
      version(1, 0, 0, "alpha"),
    );
  });

  test("parses a version with build metadata", () => {
    expect(parsePackageVersion("1.0.0+20261127")).toEqual(
      version(1, 0, 0, null, "20261127"),
    );
    expect(parsePackageVersion("1.0.0-rc.1+build.2")).toEqual(
      version(1, 0, 0, "rc.1", "build.2"),
    );
  });

  test("rejects empty input", () => {
    expect(() => parsePackageVersion("")).toThrow(PackageVersionError);
    expect(() => parsePackageVersion("  ")).toThrow(PackageVersionError);
  });

  test("rejects malformed versions", () => {
    for (const bad of [
      "1.2",
      "1.2.3.4",
      "v1.2.3",
      "1.2.3-",
      "1.0.0-rc.",
      "1.0.0-.1",
      "1.0.0+",
      "abc",
      "1.2.x",
      "01.2.3",
      "1.02.3",
      "1.2.03",
    ]) {
      expect(() => parsePackageVersion(bad)).toThrow(PackageVersionError);
    }
  });

  test("rejects leading zeros in prerelease numbers", () => {
    expect(() => parsePackageVersion("1.0.0-01")).toThrow(PackageVersionError);
  });

  test("accepts numeric prerelease segments without leading zeros", () => {
    expect(parsePackageVersion("1.0.0-0")).toEqual(version(1, 0, 0, "0"));
    expect(parsePackageVersion("1.0.0-1")).toEqual(version(1, 0, 0, "1"));
  });
});

describe("formatPackageVersion", () => {
  test("renders a parsed version back to string form", () => {
    expect(formatPackageVersion(version(1, 2, 3))).toBe("1.2.3");
    expect(formatPackageVersion(version(1, 0, 0, "rc.1"))).toBe("1.0.0-rc.1");
    expect(formatPackageVersion(version(1, 0, 0, null, "build.2"))).toBe(
      "1.0.0+build.2",
    );
    expect(formatPackageVersion(version(1, 0, 0, "rc.1", "build.2"))).toBe(
      "1.0.0-rc.1+build.2",
    );
  });

  test("round-trips through parse and format", () => {
    const originals = [
      "1.0.0",
      "2.3.4",
      "10.20.30-rc.1",
      "1.0.0-alpha.1+20261127",
    ];
    for (const original of originals) {
      expect(formatPackageVersion(parsePackageVersion(original))).toBe(
        original,
      );
    }
  });
});

describe("compareVersions", () => {
  test("orders releases by major, minor, patch", () => {
    expect(compareVersions(version(1, 0, 0), version(1, 0, 0))).toBe(0);
    expect(compareVersions(version(1, 0, 0), version(1, 0, 1))).toBe(-1);
    expect(compareVersions(version(1, 0, 1), version(1, 0, 0))).toBe(1);
    expect(compareVersions(version(1, 0, 0), version(1, 1, 0))).toBe(-1);
    expect(compareVersions(version(1, 1, 0), version(2, 0, 0))).toBe(-1);
  });

  test("prerelease sorts before the same release", () => {
    expect(compareVersions(version(1, 0, 0, "rc.1"), version(1, 0, 0))).toBe(
      -1,
    );
    expect(compareVersions(version(1, 0, 0), version(1, 0, 0, "rc.1"))).toBe(1);
  });

  test("orders prereleases", () => {
    expect(
      compareVersions(version(1, 0, 0, "alpha"), version(1, 0, 0, "beta")),
    ).toBe(-1);
    expect(
      compareVersions(version(1, 0, 0, "beta.1"), version(1, 0, 0, "beta.2")),
    ).toBe(-1);
    expect(compareVersions(version(1, 0, 0, "1"), version(1, 0, 0, "2"))).toBe(
      -1,
    );
  });

  test("numeric prerelease sorts before alphanumeric", () => {
    expect(
      compareVersions(version(1, 0, 0, "1"), version(1, 0, 0, "alpha")),
    ).toBe(-1);
  });

  test("ignores build metadata", () => {
    expect(
      compareVersions(
        version(1, 0, 0, null, "build.a"),
        version(1, 0, 0, null, "build.b"),
      ),
    ).toBe(0);
  });
});

describe("versionGte and versionLt", () => {
  test("versionGte reports greater than or equal", () => {
    expect(versionGte(version(2, 0, 0), version(1, 9, 9))).toBe(true);
    expect(versionGte(version(1, 0, 0), version(1, 0, 0))).toBe(true);
    expect(versionGte(version(1, 0, 0), version(1, 0, 1))).toBe(false);
  });

  test("versionLt reports strictly less than", () => {
    expect(versionLt(version(1, 0, 0), version(2, 0, 0))).toBe(true);
    expect(versionLt(version(1, 0, 0), version(1, 0, 0))).toBe(false);
    expect(versionLt(version(1, 0, 1), version(1, 0, 0))).toBe(false);
  });
});

describe("parseVersionRequirement", () => {
  test("parses an exact requirement", () => {
    expect(parseVersionRequirement("1.2.3")).toEqual({
      kind: "exact",
      version: version(1, 2, 3),
    });
  });

  test("parses a caret requirement", () => {
    expect(parseVersionRequirement("^1.2.3")).toEqual({
      kind: "caret",
      version: version(1, 2, 3),
    });
  });

  test("parses a tilde requirement", () => {
    expect(parseVersionRequirement("~1.2.3")).toEqual({
      kind: "tilde",
      version: version(1, 2, 3),
    });
  });

  test("rejects empty input", () => {
    expect(() => parseVersionRequirement("")).toThrow(PackageVersionError);
  });
});

describe("isVersionCompatible", () => {
  test("exact matches only the same version", () => {
    expect(
      isVersionCompatible(parseVersionRequirement("1.2.3"), version(1, 2, 3)),
    ).toBe(true);
    expect(
      isVersionCompatible(parseVersionRequirement("1.2.3"), version(1, 2, 4)),
    ).toBe(false);
    expect(
      isVersionCompatible(parseVersionRequirement("1.2.3"), version(1, 3, 3)),
    ).toBe(false);
    expect(
      isVersionCompatible(parseVersionRequirement("1.2.3"), version(2, 2, 3)),
    ).toBe(false);
  });

  test("caret allows minor and patch bumps within the same major", () => {
    const req = parseVersionRequirement("^1.2.3");
    expect(isVersionCompatible(req, version(1, 2, 3))).toBe(true);
    expect(isVersionCompatible(req, version(1, 2, 4))).toBe(true);
    expect(isVersionCompatible(req, version(1, 3, 0))).toBe(true);
    expect(isVersionCompatible(req, version(1, 9, 9))).toBe(true);
    expect(isVersionCompatible(req, version(2, 0, 0))).toBe(false);
    expect(isVersionCompatible(req, version(0, 9, 9))).toBe(false);
    expect(isVersionCompatible(req, version(1, 2, 2))).toBe(false);
  });

  test("caret at major zero allows minor bumps only", () => {
    const req = parseVersionRequirement("^0.2.3");
    expect(isVersionCompatible(req, version(0, 2, 3))).toBe(true);
    expect(isVersionCompatible(req, version(0, 2, 4))).toBe(true);
    expect(isVersionCompatible(req, version(0, 3, 0))).toBe(true);
    expect(isVersionCompatible(req, version(1, 0, 0))).toBe(false);
  });

  test("tilde allows patch bumps within the same minor", () => {
    const req = parseVersionRequirement("~1.2.3");
    expect(isVersionCompatible(req, version(1, 2, 3))).toBe(true);
    expect(isVersionCompatible(req, version(1, 2, 4))).toBe(true);
    expect(isVersionCompatible(req, version(1, 2, 9))).toBe(true);
    expect(isVersionCompatible(req, version(1, 3, 0))).toBe(false);
    expect(isVersionCompatible(req, version(1, 2, 2))).toBe(false);
    expect(isVersionCompatible(req, version(2, 0, 0))).toBe(false);
  });
});

describe("satisfies", () => {
  test("combines parse and compatibility", () => {
    expect(satisfies("^2.0.0", version(2, 1, 0))).toBe(true);
    expect(satisfies("^2.0.0", version(3, 0, 0))).toBe(false);
    expect(satisfies("~1.5.0", version(1, 5, 3))).toBe(true);
    expect(satisfies("~1.5.0", version(1, 6, 0))).toBe(false);
    expect(satisfies("1.0.0", version(1, 0, 0))).toBe(true);
    expect(satisfies("1.0.0", version(1, 0, 1))).toBe(false);
  });
});

describe("verifyPackageManifest", () => {
  const validManifest = {
    version: "2.1.0",
    tenant_id: "acme",
    product_name: "AcmeBot",
    skills: [
      { slug: "research-public-web", tools: ["@research/search"] },
      { slug: "finance-tools", tools: [] },
    ],
  };

  test("accepts a complete, well-formed manifest", () => {
    const verified = verifyPackageManifest(validManifest);
    expect(verified.version).toEqual(version(2, 1, 0));
    expect(verified.tenantId).toBe("acme");
    expect(verified.productName).toBe("AcmeBot");
    expect(verified.skills).toHaveLength(2);
    expect(verified.skills[0]).toEqual({
      slug: "research-public-web",
      tools: Object.freeze(["@research/search"]),
    });
    expect(verified.skills[1]).toEqual({
      slug: "finance-tools",
      tools: Object.freeze([]),
    });
  });

  test("accepts alternative camelCase field names", () => {
    const verified = verifyPackageManifest({
      version: "1.0.0",
      tenantId: "acme",
      productName: "AcmeBot",
    });
    expect(verified.tenantId).toBe("acme");
    expect(verified.productName).toBe("AcmeBot");
  });

  test("accepts a manifest with no skills", () => {
    const verified = verifyPackageManifest({
      version: "1.0.0",
      tenant_id: "acme",
      product_name: "AcmeBot",
    });
    expect(verified.skills).toEqual([]);
  });

  test("accepts a manifest with an empty skills list", () => {
    const verified = verifyPackageManifest({
      version: "1.0.0",
      tenant_id: "acme",
      product_name: "AcmeBot",
      skills: [],
    });
    expect(verified.skills).toEqual([]);
  });

  test("rejects a non-object manifest", () => {
    for (const bad of [null, undefined, "string", 42, true, []]) {
      expect(() => verifyPackageManifest(bad)).toThrow(PackageManifestError);
    }
  });

  test("rejects a missing or empty version", () => {
    expect(() =>
      verifyPackageManifest({ ...validManifest, version: "" }),
    ).toThrow(PackageManifestError);
    expect(() =>
      verifyPackageManifest({
        ...validManifest,
        version: undefined as unknown as string,
      }),
    ).toThrow(PackageManifestError);
  });

  test("rejects an invalid version string", () => {
    expect(() =>
      verifyPackageManifest({ ...validManifest, version: "not-a-version" }),
    ).toThrow(PackageVersionError);
  });

  test("rejects a missing tenant id", () => {
    expect(() =>
      verifyPackageManifest({ ...validManifest, tenant_id: "" }),
    ).toThrow(PackageManifestError);
  });

  test("rejects a missing product name", () => {
    expect(() =>
      verifyPackageManifest({ ...validManifest, product_name: "" }),
    ).toThrow(PackageManifestError);
  });

  test("rejects skills that are not a list", () => {
    expect(() =>
      verifyPackageManifest({ ...validManifest, skills: "not-a-list" }),
    ).toThrow(PackageManifestError);
  });

  test("rejects a skill without a slug", () => {
    expect(() =>
      verifyPackageManifest({
        ...validManifest,
        skills: [{ slug: "", tools: [] }],
      }),
    ).toThrow(PackageManifestError);
  });

  test("rejects a skill with tools that are not strings", () => {
    expect(() =>
      verifyPackageManifest({
        ...validManifest,
        skills: [{ slug: "s", tools: ["ok", 123 as unknown as string] }],
      }),
    ).toThrow(PackageManifestError);
  });

  test("returns a frozen object", () => {
    const verified = verifyPackageManifest(validManifest);
    expect(Object.isFrozen(verified)).toBe(true);
    expect(Object.isFrozen(verified.skills)).toBe(true);
    if (verified.skills[0]) {
      expect(Object.isFrozen(verified.skills[0].tools)).toBe(true);
    }
  });
});

describe("VersionRequirement type exhaustiveness", () => {
  test("each requirement kind is handled", () => {
    const kinds: VersionRequirement["kind"][] = ["exact", "caret", "tilde"];
    for (const kind of kinds) {
      const req: VersionRequirement =
        kind === "exact"
          ? { kind, version: version(1, 0, 0) }
          : kind === "caret"
            ? { kind, version: version(1, 0, 0) }
            : { kind, version: version(1, 0, 0) };
      expect(isVersionCompatible(req, version(1, 0, 0))).toBe(true);
    }
  });
});
