import { describe, expect, test } from "bun:test";
import {
  AddonCapabilityRevokedError,
  AddonCrashedError,
  AddonLimitExceededError,
  AddonNotLoadedError,
  AddonPackageInvalidError,
  type AddonRuntimeDeps,
  AddonVersionIncompatibleError,
  createAddonRuntime,
  digestsEqual,
  hashPackage,
  validatePackage,
} from "../src/plugins/addon-runtime";

const now = () => new Date("2026-11-27T00:00:00Z");

function manifestBytes(manifest: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(manifest));
}

const validManifest = {
  version: "2.1.0",
  tenant_id: "acme",
  product_name: "AcmeBot",
  skills: [{ slug: "research-public-web", tools: ["@research/search"] }],
};

function validBytes(): Uint8Array {
  return manifestBytes(validManifest);
}

function depsWith(
  overrides: Partial<AddonRuntimeDeps> = {},
): AddonRuntimeDeps & {
  setLimitFail: (failed: boolean) => void;
  setRunFail: (error: Error | null) => void;
} {
  const granted = new Map<string, Set<string>>();
  granted.set("acme-calendar", new Set(["calendar/read", "calendar/write"]));
  granted.set("acme-mail", new Set(["mail/read"]));
  let limitFail = false;
  let runFail: Error | null = null;
  const enforceLimit = async (
    _addonId: string,
    _kind: string,
    _amount: number,
  ) => {
    if (limitFail) throw new AddonLimitExceededError("acme-calendar", "jobs");
  };
  const runIsolated = async (_addonId: string, _input: unknown) => {
    if (runFail) throw runFail;
    return { ok: true };
  };
  const deps: AddonRuntimeDeps = {
    now,
    hashPackage,
    verifySignature: async (_bytes: Uint8Array, signature: string) =>
      Promise.resolve(signature === "valid-sig"),
    isGranted: async (_addonId: string, toolRef: string) => {
      const set = granted.get("acme-calendar");
      return set?.has(toolRef) ?? false;
    },
    enforceLimit,
    runIsolated,
    ...overrides,
  };
  return {
    ...deps,
    setLimitFail: (failed: boolean) => {
      limitFail = failed;
    },
    setRunFail: (error: Error | null) => {
      runFail = error;
    },
  };
}

describe("hashPackage", () => {
  test("computes a deterministic SHA-256 hex digest", () => {
    const a = hashPackage(new TextEncoder().encode("hello"));
    const b = hashPackage(new TextEncoder().encode("hello"));
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{64}$/);
  });

  test("differs for different bytes", () => {
    expect(hashPackage(new TextEncoder().encode("hello"))).not.toBe(
      hashPackage(new TextEncoder().encode("world")),
    );
  });
});

describe("digestsEqual", () => {
  test("returns true for identical digests", () => {
    const digest = hashPackage(new TextEncoder().encode("x"));
    expect(digestsEqual(digest, digest)).toBe(true);
  });

  test("returns false for different digests", () => {
    expect(
      digestsEqual(
        hashPackage(new TextEncoder().encode("x")),
        hashPackage(new TextEncoder().encode("y")),
      ),
    ).toBe(false);
  });

  test("returns false for different lengths", () => {
    expect(digestsEqual("abc", "abcd")).toBe(false);
  });
});

describe("validatePackage — signature/hash validation", () => {
  test("returns the content hash when everything matches", async () => {
    const bytes = validBytes();
    const hash = await validatePackage(bytes, {
      expectedHash: hashPackage(bytes),
    });
    expect(hash).toBe(hashPackage(bytes));
  });

  test("rejects a mismatching expected hash", async () => {
    await expect(
      validatePackage(validBytes(), {
        expectedHash:
          "0000000000000000000000000000000000000000000000000000000000000000",
      }),
    ).rejects.toBeInstanceOf(AddonPackageInvalidError);
  });

  test("accepts a valid signature", async () => {
    const bytes = validBytes();
    const hash = await validatePackage(bytes, {
      expectedHash: hashPackage(bytes),
      signature: "valid-sig",
      verifySignature: async (_b, sig) => Promise.resolve(sig === "valid-sig"),
    });
    expect(hash).toBe(hashPackage(bytes));
  });

  test("rejects an invalid signature", async () => {
    await expect(
      validatePackage(validBytes(), {
        expectedHash: hashPackage(validBytes()),
        signature: "bad-sig",
        verifySignature: async () => Promise.resolve(false),
      }),
    ).rejects.toBeInstanceOf(AddonPackageInvalidError);
  });

  test("refuses a signature when no verifier is configured", async () => {
    await expect(
      validatePackage(validBytes(), {
        expectedHash: hashPackage(validBytes()),
        signature: "valid-sig",
      }),
    ).rejects.toBeInstanceOf(AddonPackageInvalidError);
  });
});

describe("createAddonRuntime — constrained service", () => {
  test("loads a valid package and reports loaded status", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    const pack = await runtime.load("acme-calendar", validBytes());
    expect(runtime.status("acme-calendar")).toBe("loaded");
    expect(pack.version).toEqual({
      major: 2,
      minor: 1,
      patch: 0,
      prerelease: null,
      build: null,
    });
    expect(pack.contentHash).toBe(hashPackage(validBytes()));
  });

  test("refuses to load with a mismatching expected hash", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await expect(
      runtime.load("acme-calendar", validBytes(), {
        expectedHash:
          "0000000000000000000000000000000000000000000000000000000000000000",
      }),
    ).rejects.toBeInstanceOf(AddonPackageInvalidError);
    expect(runtime.status("acme-calendar")).toBeUndefined();
  });

  test("refuses to load with an invalid signature", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await expect(
      runtime.load("acme-calendar", validBytes(), {
        expectedHash: hashPackage(validBytes()),
        signature: "bad-sig",
      }),
    ).rejects.toBeInstanceOf(AddonPackageInvalidError);
  });

  test("refuses to load a signature when no verifier is configured", async () => {
    const { verifySignature: _verifySignature, ...d } = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await expect(
      runtime.load("acme-calendar", validBytes(), {
        expectedHash: hashPackage(validBytes()),
        signature: "valid-sig",
      }),
    ).rejects.toBeInstanceOf(AddonPackageInvalidError);
  });

  test("an unknown add-on has no status", () => {
    const runtime = createAddonRuntime("runtime-1", depsWith());
    expect(runtime.status("does-not-exist")).toBeUndefined();
  });
});

describe("createAddonRuntime — host tool visibility", () => {
  test("returns only granted host tools", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    const visible = await runtime.visibleHostTools("acme-calendar", [
      "calendar/read",
      "calendar/write",
      "mail/read",
      "secret/export",
    ]);
    expect(visible).toEqual(["calendar/read", "calendar/write"]);
  });

  test("throws AddonNotLoadedError for an unknown add-on", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await expect(
      runtime.visibleHostTools("unknown", ["calendar/read"]),
    ).rejects.toBeInstanceOf(AddonNotLoadedError);
  });

  test("throws AddonCrashedError for a crashed add-on", async () => {
    const d = depsWith();
    d.setRunFail(new Error("isolate died"));
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    await expect(runtime.run("acme-calendar", {})).rejects.toBeInstanceOf(
      AddonCrashedError,
    );
    await expect(
      runtime.visibleHostTools("acme-calendar", ["calendar/read"]),
    ).rejects.toBeInstanceOf(AddonCrashedError);
  });
});

describe("createAddonRuntime — version-pinned jobs", () => {
  test("pins every job to the loaded version", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    const job = await runtime.createJob("acme-calendar", { ask: "read" });
    expect(job.addonId).toBe("acme-calendar");
    expect(job.version).toEqual({
      major: 2,
      minor: 1,
      patch: 0,
      prerelease: null,
      build: null,
    });
    expect(job.status).toBe("queued");
    expect(job.finishedAt).toBeNull();
  });

  test("jobs keep their pinned version across jobs", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    const first = await runtime.createJob("acme-calendar", { ask: "one" });
    const second = await runtime.createJob("acme-calendar", { ask: "two" });
    expect(first.version).toEqual(second.version);
    expect(first.id).not.toBe(second.id);
  });

  test("refuses a job for an unknown add-on", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await expect(
      runtime.createJob("unknown", { ask: "read" }),
    ).rejects.toBeInstanceOf(AddonNotLoadedError);
  });

  test("refuses a job for a crashed add-on", async () => {
    const d = depsWith();
    d.setRunFail(new Error("isolate died"));
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    await expect(runtime.run("acme-calendar", {})).rejects.toBeInstanceOf(
      AddonCrashedError,
    );
    await expect(
      runtime.createJob("acme-calendar", { ask: "read" }),
    ).rejects.toBeInstanceOf(AddonCrashedError);
  });

  test("refuses a job when the limit is exceeded", async () => {
    const d = depsWith();
    d.setLimitFail(true);
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    await expect(
      runtime.createJob("acme-calendar", { ask: "read" }),
    ).rejects.toBeInstanceOf(AddonLimitExceededError);
  });

  test("jobsFor returns the pinned jobs", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    await runtime.createJob("acme-calendar", { ask: "one" });
    const jobs = runtime.jobsFor("acme-calendar");
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.version).toEqual({
      major: 2,
      minor: 1,
      patch: 0,
      prerelease: null,
      build: null,
    });
    expect(runtime.jobsFor("unknown")).toEqual([]);
  });
});

describe("createAddonRuntime — hot reload only when safe", () => {
  test("reloads a compatible minor version", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    const next = manifestBytes({
      ...validManifest,
      version: "2.2.0",
    });
    const pack = await runtime.reload("acme-calendar", next, {
      expectedHash: hashPackage(next),
    });
    expect(pack.version).toEqual({
      major: 2,
      minor: 2,
      patch: 0,
      prerelease: null,
      build: null,
    });
    expect(runtime.status("acme-calendar")).toBe("loaded");
  });

  test("refuses an incompatible major version", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    const next = manifestBytes({
      ...validManifest,
      version: "3.0.0",
    });
    await expect(
      runtime.reload("acme-calendar", next, {
        expectedHash: hashPackage(next),
      }),
    ).rejects.toBeInstanceOf(AddonVersionIncompatibleError);
  });

  test("refuses a reload with an invalid signature", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    const next = manifestBytes({
      ...validManifest,
      version: "2.2.0",
    });
    await expect(
      runtime.reload("acme-calendar", next, {
        expectedHash: hashPackage(next),
        signature: "bad-sig",
      }),
    ).rejects.toBeInstanceOf(AddonPackageInvalidError);
  });

  test("refuses a reload with a mismatching hash", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    const next = manifestBytes({
      ...validManifest,
      version: "2.2.0",
    });
    await expect(
      runtime.reload("acme-calendar", next, {
        expectedHash:
          "0000000000000000000000000000000000000000000000000000000000000000",
      }),
    ).rejects.toBeInstanceOf(AddonPackageInvalidError);
  });

  test("refuses a reload for an unknown add-on", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await expect(
      runtime.reload("unknown", validBytes(), {
        expectedHash: hashPackage(validBytes()),
      }),
    ).rejects.toBeInstanceOf(AddonNotLoadedError);
  });
});

describe("createAddonRuntime — run, restart and crash cleanup", () => {
  test("runs an isolated turn and returns the result", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    const result = await runtime.run("acme-calendar", { ask: "read" });
    expect(result).toEqual({ ok: true });
    expect(runtime.status("acme-calendar")).toBe("loaded");
  });

  test("records a crash when the isolated runner throws", async () => {
    const d = depsWith();
    d.setRunFail(new Error("isolate died"));
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    await expect(runtime.run("acme-calendar", {})).rejects.toBeInstanceOf(
      AddonCrashedError,
    );
    expect(runtime.status("acme-calendar")).toBe("failed");
  });

  test("refuses to run a crashed add-on until cleaned up", async () => {
    const d = depsWith();
    d.setRunFail(new Error("isolate died"));
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    await expect(runtime.run("acme-calendar", {})).rejects.toBeInstanceOf(
      AddonCrashedError,
    );
    await expect(runtime.run("acme-calendar", {})).rejects.toBeInstanceOf(
      AddonCrashedError,
    );
  });

  test("refuses to run an unknown add-on", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await expect(runtime.run("unknown", {})).rejects.toBeInstanceOf(
      AddonNotLoadedError,
    );
  });

  test("restart returns a crashed add-on to loaded", async () => {
    const d = depsWith();
    d.setRunFail(new Error("isolate died"));
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    await expect(runtime.run("acme-calendar", {})).rejects.toBeInstanceOf(
      AddonCrashedError,
    );
    expect(runtime.status("acme-calendar")).toBe("failed");
    await runtime.restart("acme-calendar");
    expect(runtime.status("acme-calendar")).toBe("loaded");
    d.setRunFail(null);
    const result = await runtime.run("acme-calendar", {});
    expect(result).toEqual({ ok: true });
  });

  test("restart refuses an unknown add-on", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await expect(runtime.restart("unknown")).rejects.toBeInstanceOf(
      AddonNotLoadedError,
    );
  });

  test("crash cleanup cancels running and queued jobs and clears crash", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    await runtime.createJob("acme-calendar", { ask: "one" });
    await runtime.createJob("acme-calendar", { ask: "two" });
    // Mark one job running by mutating is not possible through the public API; simulate via run crash instead.
    d.setRunFail(new Error("isolate died"));
    await expect(runtime.run("acme-calendar", {})).rejects.toBeInstanceOf(
      AddonCrashedError,
    );
    await runtime.crashCleanup("acme-calendar");
    expect(runtime.status("acme-calendar")).toBe("loaded");
    const jobs = runtime.jobsFor("acme-calendar");
    expect(jobs.every((job) => job.status === "cancelled")).toBe(true);
    expect(jobs.every((job) => job.finishedAt !== null)).toBe(true);
  });

  test("crash cleanup refuses an unknown add-on", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await expect(runtime.crashCleanup("unknown")).rejects.toBeInstanceOf(
      AddonNotLoadedError,
    );
  });
});

describe("createAddonRuntime — limits and revoked capability denial", () => {
  test("denyRevokedCapability throws for an ungranted capability", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    await expect(
      runtime.denyRevokedCapability("acme-calendar", "secret/export"),
    ).rejects.toBeInstanceOf(AddonCapabilityRevokedError);
  });

  test("denyRevokedCapability succeeds for a granted capability", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    await expect(
      runtime.denyRevokedCapability("acme-calendar", "calendar/read"),
    ).resolves.toBeUndefined();
  });

  test("denyRevokedCapability refuses an unknown add-on", async () => {
    const d = depsWith();
    const runtime = createAddonRuntime("runtime-1", d);
    await expect(
      runtime.denyRevokedCapability("unknown", "calendar/read"),
    ).rejects.toBeInstanceOf(AddonNotLoadedError);
  });

  test("enforceLimit throws when exceeded", async () => {
    const d = depsWith();
    d.setLimitFail(true);
    const runtime = createAddonRuntime("runtime-1", d);
    await runtime.load("acme-calendar", validBytes());
    await expect(
      runtime.createJob("acme-calendar", { ask: "read" }),
    ).rejects.toBeInstanceOf(AddonLimitExceededError);
  });
});
