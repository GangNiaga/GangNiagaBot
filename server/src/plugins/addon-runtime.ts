/**
 * Add-on runtime isolation and lifecycle (F84).
 *
 * Runs capability packages behind a constrained boundary:
 *   - an add-on sees only the host tools it was granted (host tool visibility);
 *   - every job is pinned to the add-on version it was created against (version-pinned jobs);
 *   - a hot reload proceeds only when the replacement manifest is compatible with the loaded one
 *     (hot reload only when safe);
 *   - a crashed add-on is cleaned up before anything else runs against it (crash cleanup);
 *   - package content is validated by hash, and signature when present, before loading
 *     (signature/hash validation);
 *   - limits are enforced and revoked capabilities are denied (limits and revoked capability denial);
 *   - a restart path returns a crashed or stale add-on to a known state.
 *
 * Nothing here touches the network or the file system: the caller supplies the package bytes, the
 * grant check, the limit check and the isolation boundary, so this module is a pure judgment over
 * values plus a small amount of in-process state.
 */

import { createHash, timingSafeEqual } from "node:crypto";
import {
  isVersionCompatible,
  type PackageVersion,
  type VerifiedPackageManifest,
  verifyPackageManifest,
} from "./package-version";

/** An add-on that has failed and must be cleaned up before it runs again. */
export class AddonCrashedError extends Error {
  constructor(
    readonly addonId: string,
    readonly reason: string,
  ) {
    super(`Add-on ${addonId} crashed: ${reason}`);
    this.name = "AddonCrashedError";
  }
}

/** A package whose content hash or signature does not validate. */
export class AddonPackageInvalidError extends Error {
  constructor(
    readonly addonId: string,
    readonly reason: string,
  ) {
    super(`Add-on ${addonId} package invalid: ${reason}`);
    this.name = "AddonPackageInvalidError";
  }
}

/** A hot reload whose replacement is not compatible with the loaded version. */
export class AddonVersionIncompatibleError extends Error {
  constructor(
    readonly addonId: string,
    readonly loaded: PackageVersion,
    readonly replacement: PackageVersion,
  ) {
    super(
      `Add-on ${addonId} reload refused: ${formatVersion(
        replacement,
      )} is not compatible with loaded ${formatVersion(loaded)}`,
    );
    this.name = "AddonVersionIncompatibleError";
  }
}

/** An add-on that is not loaded. */
export class AddonNotLoadedError extends Error {
  constructor(readonly addonId: string) {
    super(`Add-on ${addonId} is not loaded.`);
    this.name = "AddonNotLoadedError";
  }
}

/** A capability the add-on does not hold, or that was revoked. */
export class AddonCapabilityRevokedError extends Error {
  constructor(
    readonly addonId: string,
    readonly toolRef: string,
  ) {
    super(
      `Add-on ${addonId} is not granted ${toolRef}, or the grant was revoked.`,
    );
    this.name = "AddonCapabilityRevokedError";
  }
}

/** A limit this add-on has exceeded. */
export class AddonLimitExceededError extends Error {
  constructor(
    readonly addonId: string,
    readonly kind: string,
  ) {
    super(`Add-on ${addonId} exceeded limit ${kind}.`);
    this.name = "AddonLimitExceededError";
  }
}

/** The stable identity of one loaded add-on. */
export type AddonId = string;

/** The hash of a package's bytes, as hex. */
export type ContentHash = string;

/** The status of a loaded add-on. */
export type AddonStatus = "loaded" | "active" | "failed" | "unloaded";

/** A verified package, pinned to its version and content hash. */
export type AddonPackage = {
  readonly id: AddonId;
  /** The verified manifest (version, tenant, product, skills). */
  readonly manifest: VerifiedPackageManifest;
  readonly version: PackageVersion;
  readonly contentHash: ContentHash;
  /** Present when the package carried a verifiable signature. */
  readonly signature: string | null;
  readonly loadedAt: Date;
};

/** One job, pinned to the add-on version it was created against. */
export type AddonJob = {
  readonly id: string;
  readonly addonId: AddonId;
  /** The version this job runs against, pinned at creation. */
  readonly version: PackageVersion;
  readonly status: "queued" | "running" | "succeeded" | "failed" | "cancelled";
  readonly createdAt: Date;
  readonly finishedAt: Date | null;
};

/** The SHA-256 of package bytes, as lowercase hex. */
export function hashPackage(bytes: Uint8Array): ContentHash {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Constant-time comparison of two hex digests, so a hash check never leaks timing. */
export function digestsEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/** Validate a package's content hash and optional signature before anything is loaded. */
export async function validatePackage(
  bytes: Uint8Array,
  options: {
    expectedHash?: ContentHash | null;
    signature?: string | null;
    verifySignature?: (
      bytes: Uint8Array,
      signature: string,
    ) => Promise<boolean>;
  } = {},
): Promise<ContentHash> {
  const hash = hashPackage(bytes);
  if (
    options.expectedHash !== undefined &&
    options.expectedHash !== null &&
    !digestsEqual(options.expectedHash, hash)
  ) {
    throw new AddonPackageInvalidError(
      "unknown",
      `Content hash does not match the recorded hash.`,
    );
  }
  if (options.signature !== undefined && options.signature !== null) {
    const verify = options.verifySignature;
    if (!verify) {
      throw new AddonPackageInvalidError(
        "unknown",
        "A signature was presented but no signature verifier is configured.",
      );
    }
    const valid = await verify(bytes, options.signature);
    if (!valid) {
      throw new AddonPackageInvalidError(
        "unknown",
        "The package signature could not be verified.",
      );
    }
  }
  return hash;
}

/** Render a parsed version back to its string form, for error messages. */
function formatVersion(version: PackageVersion): string {
  let text = `${version.major}.${version.minor}.${version.patch}`;
  if (version.prerelease !== null) text += `-${version.prerelease}`;
  if (version.build !== null) text += `+${version.build}`;
  return text;
}

/** The dependencies the runtime needs from its caller. */
export type AddonRuntimeDeps = {
  /** Injectable clock, so expiry and loaded-at are deterministic under test. */
  readonly now: () => Date;
  /** Compute and return the content hash of package bytes. */
  readonly hashPackage: (bytes: Uint8Array) => ContentHash;
  /** Verify a signature over package bytes. Returns true when valid. */
  readonly verifySignature?: (
    bytes: Uint8Array,
    signature: string,
  ) => Promise<boolean>;
  /** Whether a host tool ref is granted to this add-on right now. */
  readonly isGranted: (addonId: AddonId, toolRef: string) => Promise<boolean>;
  /** Enforce a limit; throws AddonLimitExceededError when exceeded. */
  readonly enforceLimit?: (
    addonId: AddonId,
    kind: string,
    amount: number,
  ) => Promise<void>;
  /** Run one isolated turn of the add-on. The boundary refuses a failed add-on. */
  readonly runIsolated?: (addonId: AddonId, input: unknown) => Promise<unknown>;
};

type LoadedAddOn = {
  id: AddonId;
  package_: AddonPackage;
  status: AddonStatus;
  crashReason: string | null;
  /** Jobs pinned to this add-on's loaded version. */
  jobs: Map<string, AddonJob>;
};

type RuntimeState = {
  readonly addons: Map<AddonId, LoadedAddOn>;
};

/** One add-on runtime: isolation boundary and lifecycle. */
export type AddonRuntime = {
  readonly id: string;
  /** The status of one loaded add-on. */
  readonly status: (addonId: AddonId) => AddonStatus | undefined;
  /**
   * Load a package, validating its hash and signature and pinning its version.
   *
   * Refuses when the hash or signature does not validate, or when the manifest cannot be verified.
   * A version is pinned at load time and every later job records it.
   */
  readonly load: (
    addonId: AddonId,
    bytes: Uint8Array,
    options?: {
      expectedHash?: ContentHash | null;
      signature?: string | null;
    },
  ) => Promise<AddonPackage>;
  /**
   * The host tools this add-on may see, filtered by grant.
   *
   * Refuses when the add-on is not loaded, has crashed and not been cleaned up, or is unloaded.
   * Revoked capabilities are never returned.
   */
  readonly visibleHostTools: (
    addonId: AddonId,
    toolRefs: readonly string[],
  ) => Promise<readonly string[]>;
  /**
   * Create a job pinned to the loaded version.
   *
   * Refuses when the add-on is not loaded, has crashed, or a limit is exceeded.
   */
  readonly createJob: (addonId: AddonId, input: unknown) => Promise<AddonJob>;
  /**
   * Run one isolated turn of the add-on.
   *
   * Refuses when the add-on is not loaded or has crashed. Records a crash so crash cleanup must run
   * before anything else runs against this add-on.
   */
  readonly run: (addonId: AddonId, input: unknown) => Promise<unknown>;
  /**
   * Hot reload: replace the loaded package only when the new manifest is compatible with the loaded
   * one. Jobs already created keep their pinned version; new jobs use the replacement.
   */
  readonly reload: (
    addonId: AddonId,
    bytes: Uint8Array,
    options?: {
      expectedHash?: ContentHash | null;
      signature?: string | null;
    },
  ) => Promise<AddonPackage>;
  /**
   * Restart path: return a crashed or stale add-on to the loaded state, clearing crash state.
   * Refuses when the add-on is not loaded.
   */
  readonly restart: (addonId: AddonId) => Promise<void>;
  /**
   * Crash cleanup: cancel running jobs, clear crash state and transient data so the add-on can be
   * restarted or reloaded safely.
   */
  readonly crashCleanup: (addonId: AddonId) => Promise<void>;
  /**
   * Deny a revoked capability: throws AddonCapabilityRevokedError when the ref is not granted or is
   * revoked. Call before every isolated turn.
   */
  readonly denyRevokedCapability: (
    addonId: AddonId,
    toolRef: string,
  ) => Promise<void>;
  /** Every job this add-on has, pinned to their creation versions. */
  readonly jobsFor: (addonId: AddonId) => readonly AddonJob[];
};

function freshState(): RuntimeState {
  return { addons: new Map() };
}

function freshAddOn(id: AddonId, pack: AddonPackage, _now: Date): LoadedAddOn {
  return {
    id,
    package_: pack,
    status: "loaded",
    crashReason: null,
    jobs: new Map(),
  };
}

/** Create one add-on runtime. All state is in-process and lost on restart; jobs record their pinned version so a restart never re-points them at a newer package. */
export function createAddonRuntime(
  id: string,
  deps: AddonRuntimeDeps,
): AddonRuntime {
  const state = freshState();
  const now = deps.now;
  const hashPackage = deps.hashPackage;

  return {
    id,
    status: (addonId) => {
      const entry = state.addons.get(addonId);
      return entry ? entry.status : undefined;
    },

    load: async (addonId, bytes, options = {}) => {
      // Hash first: never store bytes whose digest we cannot account for.
      const hash = hashPackage(bytes);
      // Signature before manifest: reject untrusted packages before parsing them.
      if (options.signature !== null && options.signature !== undefined) {
        const verify = deps.verifySignature;
        if (!verify) {
          throw new AddonPackageInvalidError(
            addonId,
            "A signature was presented but no signature verifier is configured.",
          );
        }
        if (!(await verify(bytes, options.signature))) {
          throw new AddonPackageInvalidError(
            addonId,
            "The package signature could not be verified.",
          );
        }
      }
      if (
        options.expectedHash !== undefined &&
        options.expectedHash !== null &&
        !digestsEqual(options.expectedHash, hash)
      ) {
        throw new AddonPackageInvalidError(
          addonId,
          "Content hash does not match the recorded hash.",
        );
      }
      const verified = verifyPackageManifest(
        JSON.parse(new TextDecoder().decode(bytes)),
      );
      const pack: AddonPackage = Object.freeze({
        id: addonId,
        manifest: verified,
        version: verified.version,
        contentHash: hash,
        signature: options.signature ?? null,
        loadedAt: now(),
      });
      const entry = freshAddOn(addonId, pack, now());
      state.addons.set(addonId, entry);
      return Object.freeze({ ...pack });
    },

    visibleHostTools: async (addonId, toolRefs) => {
      const entry = state.addons.get(addonId);
      if (!entry) throw new AddonNotLoadedError(addonId);
      if (entry.status === "failed") {
        throw new AddonCrashedError(addonId, entry.crashReason ?? "unknown");
      }
      if (entry.status === "unloaded") throw new AddonNotLoadedError(addonId);
      const visible: string[] = [];
      for (const ref of toolRefs) {
        if (await deps.isGranted(addonId, ref)) visible.push(ref);
      }
      return Object.freeze(visible);
    },

    createJob: async (addonId, _input) => {
      const entry = state.addons.get(addonId);
      if (!entry) throw new AddonNotLoadedError(addonId);
      if (entry.status === "failed") {
        throw new AddonCrashedError(addonId, entry.crashReason ?? "unknown");
      }
      if (deps.enforceLimit) await deps.enforceLimit(addonId, "jobs", 1);
      const jobId = `${addonId}-job-${createHash("sha256").update(`${addonId}:${entry.jobs.size}:${now().getTime()}`).digest("hex").slice(0, 16)}`;
      const job: AddonJob = Object.freeze({
        id: jobId,
        addonId,
        version: entry.package_.version,
        status: "queued",
        createdAt: now(),
        finishedAt: null,
      });
      entry.jobs.set(jobId, job);
      return Object.freeze({ ...job });
    },

    run: async (addonId, input) => {
      const entry = state.addons.get(addonId);
      if (!entry) throw new AddonNotLoadedError(addonId);
      if (entry.status === "failed") {
        throw new AddonCrashedError(addonId, entry.crashReason ?? "unknown");
      }
      if (deps.runIsolated === undefined) {
        throw new Error(`Add-on ${addonId} has no isolated runner configured.`);
      }
      entry.status = "active";
      try {
        const result = await deps.runIsolated(addonId, input);
        entry.status = "loaded";
        return result;
      } catch (error) {
        entry.status = "failed";
        entry.crashReason =
          error instanceof Error ? error.message : String(error);
        throw new AddonCrashedError(addonId, entry.crashReason);
      }
    },

    reload: async (addonId, bytes, options = {}) => {
      const entry = state.addons.get(addonId);
      if (!entry) throw new AddonNotLoadedError(addonId);
      if (entry.status === "failed") {
        throw new AddonCrashedError(addonId, entry.crashReason ?? "unknown");
      }
      const hash =
        options.expectedHash !== undefined && options.expectedHash !== null
          ? options.expectedHash
          : hashPackage(bytes);
      // Signature before manifest: reject untrusted packages before parsing them.
      if (options.signature !== null && options.signature !== undefined) {
        const verify = deps.verifySignature;
        if (!verify) {
          throw new AddonPackageInvalidError(
            addonId,
            "A signature was presented but no signature verifier is configured.",
          );
        }
        if (!(await verify(bytes, options.signature))) {
          throw new AddonPackageInvalidError(
            addonId,
            "The package signature could not be verified.",
          );
        }
      }
      const verified = verifyPackageManifest(
        JSON.parse(new TextDecoder().decode(bytes)),
      );
      const replacement = verified.version;
      // Hot reload only when safe: the replacement must be a compatible upgrade of the loaded
      // version (same major, not below it), so jobs pinned to the loaded version keep running.
      if (
        !isVersionCompatible(
          { kind: "caret", version: entry.package_.version },
          replacement,
        )
      ) {
        throw new AddonVersionIncompatibleError(
          addonId,
          entry.package_.version,
          replacement,
        );
      }
      if (!digestsEqual(hash, hashPackage(bytes))) {
        throw new AddonPackageInvalidError(
          addonId,
          "Content hash does not match the recorded hash.",
        );
      }
      const nextPack: AddonPackage = Object.freeze({
        id: addonId,
        manifest: verified,
        version: replacement,
        contentHash: hash,
        signature: options.signature ?? null,
        loadedAt: now(),
      });
      entry.package_ = nextPack;
      entry.status = "loaded";
      entry.crashReason = null;
      return Object.freeze({ ...nextPack });
    },

    restart: async (addonId) => {
      const entry = state.addons.get(addonId);
      if (!entry) throw new AddonNotLoadedError(addonId);
      entry.status = "loaded";
      entry.crashReason = null;
    },

    crashCleanup: async (addonId) => {
      const entry = state.addons.get(addonId);
      if (!entry) throw new AddonNotLoadedError(addonId);
      for (const job of entry.jobs.values()) {
        if (job.status === "running" || job.status === "queued") {
          const finished: AddonJob = Object.freeze({
            ...job,
            status: "cancelled",
            finishedAt: now(),
          });
          entry.jobs.set(job.id, finished);
        }
      }
      entry.status = "loaded";
      entry.crashReason = null;
    },

    denyRevokedCapability: async (addonId, toolRef) => {
      const entry = state.addons.get(addonId);
      if (!entry) throw new AddonNotLoadedError(addonId);
      if (!(await deps.isGranted(addonId, toolRef))) {
        throw new AddonCapabilityRevokedError(addonId, toolRef);
      }
    },

    jobsFor: (addonId) => {
      const entry = state.addons.get(addonId);
      if (!entry) return Object.freeze([]);
      return Object.freeze([...entry.jobs.values()]);
    },
  };
}
