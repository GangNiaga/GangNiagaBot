# Versioned capability package SDK (F83)

## Purpose

The versioned capability package SDK provides the version half of the capability package contract:
parsing, comparison, compatibility ranges, and manifest verification. It is a pure, dependency-free
module that never touches the database and never decides whether an upgrade may run. Those decisions
live with the caller, which is why every function here is a pure judgment over values.

## Location

- Source: `server/src/plugins/package-version.ts`
- Tests: `server/tests/package-version.test.ts`

## What it provides

### `PackageVersion`

A parsed capability package version: `major.minor.patch`, with optional prerelease and build metadata.
Build metadata is recorded but never compared. A version with a prerelease sorts before the same
version without one (`1.0.0-rc.1 < 1.0.0`), matching semver precedence.

### `parsePackageVersion(input)`

Parses a version string into its parts. Accepts `major.minor.patch` with optional `-prerelease` and
`+build`. Rejects leading zeros, missing segments, empty prerelease segments, and characters outside
the semver alphabet. Throws `PackageVersionError` on any malformed input.

### `formatPackageVersion(version)`

Renders a parsed version back to its canonical string form. Round-trips through `parsePackageVersion`.

### `compareVersions(left, right)`

Returns `-1`, `0` or `1`. Orders by major, minor, patch, then prerelease. Build metadata is never
compared.

### `versionGte(left, right)` / `versionLt(left, right)`

Convenience comparisons: greater-than-or-equal and strictly-less-than.

### `parseVersionRequirement(input)`

Parses a version requirement string into a `VersionRequirement`:
- Exact: `1.2.3` — the versions must be identical (ignoring build metadata).
- Caret: `^1.2.3` — `>=1.2.3` and `<2.0.0` (major-zero caret allows minor bumps only).
- Tilde: `~1.2.3` — `>=1.2.3` and `<1.3.0` (patch bumps only).

### `isVersionCompatible(requirement, available)`

Tests whether an available `PackageVersion` satisfies a parsed `VersionRequirement`.

### `satisfies(requirement, available)`

Convenience: parses a requirement string and tests an available version against it in one call.

### `verifyPackageManifest(manifest)`

Verifies a raw package manifest and returns a frozen, typed `VerifiedPackageManifest`. Checks that
the manifest names a valid `version`, a non-empty `tenant_id` / `tenantId`, a non-empty
`product_name` / `productName`, and a `skills` list where each skill has a non-empty `slug` and
optional `tools` list of non-empty strings. Throws `PackageManifestError` for shape problems and
`PackageVersionError` for an invalid version. Nothing here touches a database or a live deployment.

## Errors

- `PackageVersionError` — a version string is malformed or cannot be parsed.
- `PackageManifestError` — a package manifest is missing fields, has wrong types, or is not an object.

## How it fits

The SDK is the version layer a package installer calls before any write:

1. Parse the package manifest's `version` with `parsePackageVersion`.
2. Verify the manifest shape with `verifyPackageManifest`.
3. Compare the available version against the deployment's requirement with `isVersionCompatible`.
4. Only when compatibility passes does the caller proceed to install or upgrade.

The module is deliberate about what it does not do: no database access, no upgrade decision, no
rollback logic. Those live with the caller, which is why every function is a pure judgment over
values. Package-level version storage (a `version` column on `deployment_packages`) and version-gated
synchronisation live in the tenant package service, which this SDK supplies the version judgments
for.

## Tests

39 unit tests in `server/tests/package-version.test.ts` cover:

- Parsing: plain, prerelease, build metadata, round-trip, malformed input, leading zeros.
- Formatting: canonical rendering, round-trip stability.
- Comparison: segment ordering, prerelease-before-release, numeric-before-alphanumeric, build
  metadata ignored.
- Compatibility: exact, caret (including major-zero), tilde, `satisfies` convenience.
- Manifest verification: valid manifests, camelCase and snake_case field names, missing/empty
  fields, invalid versions, non-object input, frozen output.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

Retain existing package validation and lifecycle. Candidate Obsidian integrations require pinned versions, verified permissions, license and rollback; package compatibility alone does not grant access.

Related: [OBSIDIAN-CAPABILITY-REGISTRY.md](OBSIDIAN-CAPABILITY-REGISTRY.md).
