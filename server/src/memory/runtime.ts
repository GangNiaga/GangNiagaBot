import { type Edition, editionHasMemory } from "../edition";
import {
  type HookPerformanceTracker,
  sharedHookPerformanceTracker,
} from "../telemetry/product";
import type { MemoryDefaults } from "./defaults";
import type { MemoryIngestion } from "./ingestion";
import type { MemoryStore } from "./store";
import type { LoadPersonalMemory } from "./tools";

export type UiaElementEntry = {
  windowTitle: string;
  selectorKey: string;
  controlName?: string;
  automationId?: string;
  controlType?: string;
  value?: string;
  bounds?: { x: number; y: number; width: number; height: number };
  childrenCount?: number;
  observedAt: number;
  expiresAt: number;
};

/**
 * Bounded TTL cache for observed Windows UIA controls, integrated directly with the memory
 * subsystem and hook telemetry tracker (zero separate UIA cache store).
 */
export function createUiaElementCache(options?: {
  maxEntries?: number;
  ttlMs?: number;
  now?: () => number;
  hookTracker?: HookPerformanceTracker;
}) {
  const maxEntries = Math.max(16, Math.min(options?.maxEntries ?? 256, 2048));
  const ttlMs = Math.max(500, options?.ttlMs ?? 30_000);
  const now = options?.now ?? (() => Date.now());
  const hookTracker = options?.hookTracker ?? sharedHookPerformanceTracker;
  const entries = new Map<string, UiaElementEntry>();
  let hits = 0;
  let misses = 0;
  let invalidations = 0;

  const normalizeWindow = (windowTitle: string) =>
    windowTitle.trim().toLowerCase();
  const makeKey = (windowTitle: string, selectorKey: string) =>
    `${normalizeWindow(windowTitle)}\0${selectorKey.trim()}`;

  function pruneExpired(currentNow: number) {
    for (const [key, entry] of entries) {
      if (entry.expiresAt <= currentNow) entries.delete(key);
    }
  }

  function get(
    windowTitle: string,
    selectorKey: string,
  ): UiaElementEntry | undefined {
    const start = performance.now();
    const currentNow = now();
    const key = makeKey(windowTitle, selectorKey);
    const hit = entries.get(key);
    if (!hit || hit.expiresAt <= currentNow) {
      if (hit) entries.delete(key);
      misses += 1;
      hookTracker.record({
        hookName: "uia.element_cache.get",
        phase: "uia",
        durationMs: performance.now() - start,
        ok: true,
        cacheHit: false,
      });
      return undefined;
    }
    // Refresh recency position on read.
    entries.delete(key);
    entries.set(key, hit);
    hits += 1;
    hookTracker.record({
      hookName: "uia.element_cache.get",
      phase: "uia",
      durationMs: performance.now() - start,
      ok: true,
      cacheHit: true,
    });
    return { ...hit };
  }

  function set(
    windowTitle: string,
    selectorKey: string,
    value: Omit<
      UiaElementEntry,
      "windowTitle" | "selectorKey" | "observedAt" | "expiresAt"
    >,
    overrideTtlMs?: number,
  ): UiaElementEntry {
    const currentNow = now();
    pruneExpired(currentNow);
    const key = makeKey(windowTitle, selectorKey);
    if (entries.has(key)) entries.delete(key);
    while (entries.size >= maxEntries) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) break;
      entries.delete(oldest);
    }
    const effectiveTtl = Math.max(100, overrideTtlMs ?? ttlMs);
    const stored: UiaElementEntry = {
      windowTitle: windowTitle.trim(),
      selectorKey: selectorKey.trim(),
      ...value,
      observedAt: currentNow,
      expiresAt: currentNow + effectiveTtl,
    };
    entries.set(key, stored);
    return { ...stored };
  }

  function setWindowSnapshot(
    windowTitle: string,
    elements: Array<
      Omit<UiaElementEntry, "windowTitle" | "observedAt" | "expiresAt">
    >,
    overrideTtlMs?: number,
  ): UiaElementEntry[] {
    return elements.map((element) => {
      const { selectorKey, ...rest } = element;
      return set(windowTitle, selectorKey, rest, overrideTtlMs);
    });
  }

  function listWindow(windowTitle: string): UiaElementEntry[] {
    const currentNow = now();
    pruneExpired(currentNow);
    const target = normalizeWindow(windowTitle);
    const matched: UiaElementEntry[] = [];
    for (const entry of entries.values()) {
      const candidate = normalizeWindow(entry.windowTitle);
      if (
        candidate === target ||
        (target.length > 0 && candidate.includes(target))
      ) {
        matched.push({ ...entry });
      }
    }
    return matched;
  }

  function invalidateWindow(windowTitle: string): number {
    const target = normalizeWindow(windowTitle);
    if (!target) return 0;
    let removed = 0;
    for (const [key, entry] of entries) {
      const candidate = normalizeWindow(entry.windowTitle);
      if (
        candidate === target ||
        candidate.includes(target) ||
        target.includes(candidate)
      ) {
        entries.delete(key);
        removed += 1;
      }
    }
    if (removed > 0) invalidations += removed;
    return removed;
  }

  function stats() {
    pruneExpired(now());
    return {
      entries: entries.size,
      hits,
      misses,
      invalidations,
      ttlMs,
      maxEntries,
    };
  }

  function clear(): void {
    entries.clear();
    hits = 0;
    misses = 0;
    invalidations = 0;
  }

  return {
    get,
    set,
    setWindowSnapshot,
    listWindow,
    invalidateWindow,
    stats,
    clear,
  };
}

export type UiaElementCache = ReturnType<typeof createUiaElementCache>;

/** Shared UIA element cache managed under the memory runtime. */
export const sharedUiaElementCache = createUiaElementCache();

/**
 * What of memory runs while OpenBot runs: what a Bot's turn is told it remembers, and the sweep that
 * reads memory sources and mirrors memories to Intelligence.
 *
 * NOTHING IN AN EDITION WITHOUT MEMORY (`editionHasMemory`). No loader, so no turn picks up memory
 * sources or carries memory in its context, and a sweep that reads nothing, so a source left from
 * before is never synced.
 */
export function createMemoryRuntime(options: {
  edition: Edition;
  defaults: Pick<MemoryDefaults, "botTurn">;
  ingestion: Pick<MemoryIngestion, "contextFor" | "syncDue">;
  store: Pick<MemoryStore, "mirrorPending">;
  log?: (line: string) => void;
  hookTracker?: HookPerformanceTracker;
  uiaCache?: UiaElementCache;
}): {
  /** For the agent resolver. Absent without memory, and then no turn gets the memory middleware. */
  loadForActor?: (ownerUserId: string) => LoadPersonalMemory;
  /** One pass of the background sweep. */
  sweep(): Promise<void>;
  /** Bounded UIA element cache attached to the memory runtime. */
  uiaCache: UiaElementCache;
} {
  const hookTracker = options.hookTracker ?? sharedHookPerformanceTracker;
  const uiaCache = options.uiaCache ?? sharedUiaElementCache;
  if (!editionHasMemory(options.edition)) {
    return { sweep: async () => {}, uiaCache };
  }
  const log = options.log ?? ((line: string) => console.error(line));
  const attempt = async (operation: string, run: () => Promise<unknown>) => {
    try {
      await hookTracker.measure(`memory.sweep.${operation}`, "memory", run);
    } catch (error) {
      log(
        JSON.stringify({
          type: "memory-sweep-error",
          error: error instanceof Error ? error.name : "UnknownError",
          context: { operation },
          timestamp: new Date().toISOString(),
        }),
      );
    }
  };
  return {
    loadForActor: (ownerUserId) => (botId) =>
      hookTracker.measure("memory.load_for_actor", "memory", () => {
        // Apps connected since this Bot's last turn become its memory sources. Never waits.
        options.defaults.botTurn(ownerUserId, botId);
        return options.ingestion.contextFor(ownerUserId, botId);
      }),
    async sweep() {
      await attempt("syncDue", () => options.ingestion.syncDue());
      // Mirror to Intelligence what is out of step: the backfill on the first passes after a
      // deployment becomes entitled, and afterwards whatever an outage left behind. A no-op without
      // Intelligence.
      await attempt("mirrorPending", () => options.store.mirrorPending());
    },
    uiaCache,
  };
}
