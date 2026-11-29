/**
 * Versioned capability package SDK.
 *
 * A capability package declares a stable version in its manifest. The deployment records which
 * version it loaded, and an upgrade only proceeds when the new version is compatible with what the
 * deployment's Bots and grants already depend on. This module is the version half of that contract:
 * parsing, comparison, compatibility ranges, and manifest verification. It is deliberate about what
 * it does NOT do: it never touches the database, never decides whether an upgrade may run, and never
 * validates against a live deployment. Those decisions live with the caller, which is why every
 * function here is a pure judgment over values.
 */

/** A parsed capability package version: `major.minor.patch`, with optional prerelease and build. */
export type PackageVersion = {
  major: number;
  minor: number;
  patch: number;
  /**
   * Prerelease tag, e.g. `rc.1` or `beta.2`. A version with a prerelease sorts before the same
   * version without one: `1.0.0-rc.1 < 1.0.0`. Absent means a stable release.
   */
  prerelease: string | null;
  /** Build metadata, e.g. `20261127`. Never part of comparison or compatibility. */
  build: string | null;
};

/** A version requirement: an exact version, a caret range, or a tilde range. */
export type VersionRequirement =
  | { kind: "exact"; version: PackageVersion }
  | { kind: "caret"; version: PackageVersion } // ^1.2.3 means >=1.2.3 <2.0.0
  | { kind: "tilde"; version: PackageVersion }; // ~1.2.3 means >=1.2.3 <1.3.0

/** A verified package manifest: the shape a capability package must present. */
export type VerifiedPackageManifest = {
  version: PackageVersion;
  tenantId: string;
  productName: string;
  skills: ReadonlyArray<{
    slug: string;
    tools: ReadonlyArray<string>;
  }>;
};

const VERSION_REGEX =
  /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/;

/**
 * A version this deployment cannot make sense of. Refused rather than guessed: a malformed version
 * in a manifest means the package itself is untrusted, and accepting it would let an operator roll
 * out capabilities the deployment never reviewed.
 */
export class PackageVersionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PackageVersionError";
  }
}

/**
 * A package manifest this deployment will not accept. Missing fields, wrong types, or a version
 * the deployment cannot compare against all mean the package cannot be installed or upgraded.
 */
export class PackageManifestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PackageManifestError";
  }
}

/**
 * Parse a version string into its parts.
 *
 * Accepts `major.minor.patch` with an optional `-prerelease` and `+build`. Rejects anything else:
 * leading zeros, missing segments, empty prerelease, or characters outside the alphanumeric, dot
 * and hyphen alphabet that semver allows. Build metadata is recorded but never compared.
 */
export function parsePackageVersion(input: string): PackageVersion {
  if (typeof input !== "string" || input.length === 0) {
    throw new PackageVersionError("A version must be a non-empty string.");
  }
  const match = VERSION_REGEX.exec(input);
  if (!match) {
    throw new PackageVersionError(
      `Version "${input}" is not in major.minor.patch form.`,
    );
  }
  const major = Number.parseInt(match[1], 10);
  const minor = Number.parseInt(match[2], 10);
  const patch = Number.parseInt(match[3], 10);
  if (match[1].length > 1 && match[1].startsWith("0")) {
    throw new PackageVersionError(
      `Version "${input}" has a leading zero in its major segment.`,
    );
  }
  if (match[2].startsWith("0") && match[2].length > 1) {
    throw new PackageVersionError(
      `Version "${input}" has a leading zero in its minor segment.`,
    );
  }
  if (match[3].startsWith("0") && match[3].length > 1) {
    throw new PackageVersionError(
      `Version "${input}" has a leading zero in its patch segment.`,
    );
  }
  const prerelease = match[4] ?? null;
  if (prerelease !== null) {
    for (const part of prerelease.split(".")) {
      if (part.length === 0) {
        throw new PackageVersionError(
          `Version "${input}" has an empty prerelease segment.`,
        );
      }
      if (!/^[0-9A-Za-z-]+$/.test(part)) {
        throw new PackageVersionError(
          `Version "${input}" has an invalid prerelease segment "${part}".`,
        );
      }
      // Numeric prerelease segments may not have leading zeros.
      if (/^\d+$/.test(part) && part.length > 1 && part.startsWith("0")) {
        throw new PackageVersionError(
          `Version "${input}" has a leading zero in numeric prerelease segment "${part}".`,
        );
      }
    }
  }
  const build = match[5] ?? null;
  return { major, minor, patch, prerelease, build };
}

/** Render a parsed version back to its string form. */
export function formatPackageVersion(version: PackageVersion): string {
  let text = `${version.major}.${version.minor}.${version.patch}`;
  if (version.prerelease !== null) text += `-${version.prerelease}`;
  if (version.build !== null) text += `+${version.build}`;
  return text;
}

/** Compare two versions. Returns -1, 0 or 1. Build metadata is never compared. */
export function compareVersions(
  left: PackageVersion,
  right: PackageVersion,
): -1 | 0 | 1 {
  const bySegment = (a: number, b: number): -1 | 0 | 1 =>
    a < b ? -1 : a > b ? 1 : 0;
  const c = bySegment(left.major, right.major);
  if (c !== 0) return c;
  const d = bySegment(left.minor, right.minor);
  if (d !== 0) return d;
  const e = bySegment(left.patch, right.patch);
  if (e !== 0) return e;
  // A version with a prerelease sorts before the same version without one.
  if (left.prerelease === null && right.prerelease === null) return 0;
  if (left.prerelease === null) return 1;
  if (right.prerelease === null) return -1;
  return comparePrerelease(left.prerelease, right.prerelease);
}

function comparePrerelease(left: string, right: string): -1 | 0 | 1 {
  const leftParts = left.split(".");
  const rightParts = right.split(".");
  const length = Math.min(leftParts.length, rightParts.length);
  for (let i = 0; i < length; i += 1) {
    const leftNumeric = /^\d+$/.test(leftParts[i]);
    const rightNumeric = /^\d+$/.test(rightParts[i]);
    if (leftNumeric && rightNumeric) {
      const leftNum = Number.parseInt(leftParts[i], 10);
      const rightNum = Number.parseInt(rightParts[i], 10);
      if (leftNum < rightNum) return -1;
      if (leftNum > rightNum) return 1;
    } else if (leftNumeric) {
      // Numeric identifiers always have lower precedence than alphanumeric.
      return -1;
    } else if (rightNumeric) {
      return 1;
    } else {
      if (leftParts[i] < rightParts[i]) return -1;
      if (leftParts[i] > rightParts[i]) return 1;
    }
  }
  if (leftParts.length < rightParts.length) return -1;
  if (leftParts.length > rightParts.length) return 1;
  return 0;
}

/** Whether one version is greater than or equal to another. */
export function versionGte(
  left: PackageVersion,
  right: PackageVersion,
): boolean {
  return compareVersions(left, right) >= 0;
}

/** Whether one version is strictly less than another. */
export function versionLt(
  left: PackageVersion,
  right: PackageVersion,
): boolean {
  return compareVersions(left, right) < 0;
}

/**
 * Parse a version requirement string.
 *
 * Accepts an exact version (`1.2.3`), a caret range (`^1.2.3` means >=1.2.3 <2.0.0) or a tilde
 * range (`~1.2.3` means >=1.2.3 <1.3.0). A bare version with no prefix is exact.
 */
export function parseVersionRequirement(input: string): VersionRequirement {
  if (typeof input !== "string" || input.length === 0) {
    throw new PackageVersionError(
      "A version requirement must be a non-empty string.",
    );
  }
  let rest = input;
  let kind: VersionRequirement["kind"] = "exact";
  if (rest.startsWith("^")) {
    kind = "caret";
    rest = rest.slice(1);
  } else if (rest.startsWith("~")) {
    kind = "tilde";
    rest = rest.slice(1);
  }
  const version = parsePackageVersion(rest);
  return { kind, version };
}

/**
 * Whether an available version satisfies a requirement.
 *
 * Exact: the versions must be identical (ignoring build metadata).
 * Caret: the available version must be >= the required major.minor.patch and < the next major.
 * Tilde: the available version must be >= the required major.minor.patch and < the next minor.
 */
export function isVersionCompatible(
  requirement: VersionRequirement,
  available: PackageVersion,
): boolean {
  switch (requirement.kind) {
    case "exact":
      return (
        requirement.version.major === available.major &&
        requirement.version.minor === available.minor &&
        requirement.version.patch === available.patch
      );
    case "caret": {
      const floor = requirement.version;
      const ceiling: PackageVersion = {
        major: floor.major + 1,
        minor: 0,
        patch: 0,
        prerelease: null,
        build: null,
      };
      return versionGte(available, floor) && versionLt(available, ceiling);
    }
    case "tilde": {
      const floor = requirement.version;
      const ceiling: PackageVersion = {
        major: floor.major,
        minor: floor.minor + 1,
        patch: 0,
        prerelease: null,
        build: null,
      };
      return versionGte(available, floor) && versionLt(available, ceiling);
    }
  }
}

/**
 * Convenience: parse a requirement string and test an available version against it.
 */
export function satisfies(
  requirement: string,
  available: PackageVersion,
): boolean {
  return isVersionCompatible(parseVersionRequirement(requirement), available);
}

/**
 * Verify a raw package manifest and return a typed, read-only view of it.
 *
 * Checks that the shape a capability package must present is present and well-formed: a version,
 * a tenant id, a product name, and a list of skills each naming its tool refs. Returns the verified
 * manifest, or throws `PackageManifestError` naming the first problem found. Nothing here touches a
 * database or a live deployment: it is a pure judgment over the manifest's values, suitable for
 * deciding whether to install, upgrade or refuse a package before any write happens.
 */
export function verifyPackageManifest(
  manifest: unknown,
): VerifiedPackageManifest {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) {
    throw new PackageManifestError("A package manifest must be an object.");
  }
  const record = manifest as Record<string, unknown>;

  const versionRaw = record.version;
  if (typeof versionRaw !== "string" || versionRaw.trim().length === 0) {
    throw new PackageManifestError(
      "A package manifest must name a non-empty `version`.",
    );
  }
  const version = parsePackageVersion(versionRaw.trim());

  const tenantIdRaw = record.tenant_id ?? record.tenantId;
  if (typeof tenantIdRaw !== "string" || tenantIdRaw.trim().length === 0) {
    throw new PackageManifestError(
      "A package manifest must name a non-empty `tenant_id`.",
    );
  }
  const tenantId = tenantIdRaw.trim();

  const productNameRaw = record.product_name ?? record.productName;
  if (
    typeof productNameRaw !== "string" ||
    productNameRaw.trim().length === 0
  ) {
    throw new PackageManifestError(
      "A package manifest must name a non-empty `product_name`.",
    );
  }
  const productName = productNameRaw.trim();

  const skillsRaw = record.skills;
  const skills: Array<{ slug: string; tools: ReadonlyArray<string> }> = [];
  if (skillsRaw !== undefined && skillsRaw !== null) {
    if (!Array.isArray(skillsRaw)) {
      throw new PackageManifestError(
        "A package manifest's `skills` must be a list when present.",
      );
    }
    for (const entry of skillsRaw) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new PackageManifestError(
          "Each skill in a package manifest must be an object.",
        );
      }
      const skill = entry as Record<string, unknown>;
      const slugRaw = skill.slug;
      if (typeof slugRaw !== "string" || slugRaw.trim().length === 0) {
        throw new PackageManifestError(
          "Each skill must name a non-empty `slug`.",
        );
      }
      const slug = slugRaw.trim();
      const toolsRaw = skill.tools;
      const tools: string[] = [];
      if (toolsRaw !== undefined && toolsRaw !== null) {
        if (!Array.isArray(toolsRaw)) {
          throw new PackageManifestError(
            `Skill "${slug}" must name "tools" as a list when present.`,
          );
        }
        for (const tool of toolsRaw) {
          if (typeof tool !== "string" || tool.trim().length === 0) {
            throw new PackageManifestError(
              `Skill "${slug}" lists a tool ref that is not a non-empty string.`,
            );
          }
          tools.push(tool.trim());
        }
      }
      skills.push({ slug, tools: Object.freeze(tools) });
    }
  }

  return Object.freeze({
    version,
    tenantId,
    productName,
    skills: Object.freeze(skills) as ReadonlyArray<{
      slug: string;
      tools: ReadonlyArray<string>;
    }>,
  });
}
