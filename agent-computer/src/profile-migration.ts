/**
 * A person's browser profile, as data the person may move between their own profiles.
 *
 * A profile holds what the person signed into by hand: cookies, site logins, history, site storage,
 * extensions. Migration never decrypts or reads cookie or login values: it copies the files Chromium
 * holds them in, exactly as the profile keeps them on disk. Chromium encrypts cookie values with the
 * OS keychain on a native desktop, so those files move as opaque bytes the receiving Chromium can
 * only unlock with the same OS keychain — which is why a native Chrome profile's cookies and logins
 * are reported unsupported rather than silently transferred, and why nothing here tries to break the
 * OS protection.
 *
 * Free of Playwright on purpose, like profile-listing.ts and carry-over.ts, so the rule is testable
 * without a browser.
 */

import type { Dirent, Stats } from "node:fs";
import { copyFile, mkdir, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { isUsableSeatId, profileDirectoryFor } from "./bot-id";

/** A category of data a profile holds, and whether it is sensitive (the person may redact it). */
export type ProfileDataCategory =
  | "cookies"
  | "siteLogins"
  | "history"
  | "siteStorage"
  | "extensions";

/** What the profile holds for one category, before anything is moved. */
export type CategoryPreview = {
  /** Whether this category has anything in the profile. */
  present: boolean;
  /** Approximate bytes the category's files take, without reading file contents. */
  bytes: number;
  /** Whether the person may redact it before a transfer. */
  sensitive: boolean;
  /** Whether this computer can move it without decrypting or bypassing OS protection. */
  supported: boolean;
  /** Why it is unsupported, when it is not. Honest: never silently dropped. */
  unsupportedReason: string | null;
};

/** What a profile preview reports: one entry per category, and the profile as a whole. */
export type ProfilePreview = {
  seat: string;
  /** True when this is a native desktop Chrome/Edge whose secrets are OS-keychain protected. */
  native: boolean;
  categories: Record<ProfileDataCategory, CategoryPreview>;
  /** Bytes the person asked to move would cover, once unsupported ones are excluded. */
  migratableBytes: number;
};

/** The result of moving one category. */
export type CategoryMove = {
  category: ProfileDataCategory;
  /** "moved" when copied, "skipped-absent" when nothing was there, "skipped-unsupported" when refused. */
  status: "moved" | "skipped-absent" | "skipped-unsupported";
  /** Bytes copied, or zero when not moved. */
  bytes: number;
  /** Why it was skipped, when it was not moved. */
  reason: string | null;
};

/** The categories this computer knows how to inspect, their files, and which are sensitive. */
const CATEGORY_FILES: Record<
  ProfileDataCategory,
  { paths: string[]; sensitive: boolean }
> = {
  cookies: { paths: ["Default/Cookies"], sensitive: true },
  siteLogins: { paths: ["Default/Login Data"], sensitive: true },
  history: { paths: ["Default/History"], sensitive: false },
  siteStorage: {
    paths: [
      "Default/Local Storage",
      "Default/IndexedDB",
      "Default/Session Storage",
    ],
    sensitive: false,
  },
  extensions: {
    paths: [
      "Default/Extensions",
      "Default/Local Extension Settings",
      "Default/Extension State",
    ],
    sensitive: false,
  },
};

/** The files Chromium encrypts with the OS keychain on a native desktop. This computer never
 * decrypts or reads them, and refuses to move them from a native profile. */
const OS_PROTECTED = new Set(["cookies", "siteLogins"]);

/** Thrown rather than returned, so a caller cannot build a path from an id it forgot to check. */
export class UnusableSeatIdError extends Error {
  constructor(seatId: string) {
    super(
      `A seat id may contain only letters, digits, hyphen and underscore: ${JSON.stringify(seatId)}`,
    );
    this.name = "UnusableSeatIdError";
  }
}

/** Approximate size of a file or directory tree, without reading file contents. */
async function sizeOf(file: string): Promise<number> {
  let stat_: Stats;
  try {
    stat_ = await stat(file);
  } catch {
    return 0;
  }
  if (!stat_.isDirectory()) return stat_.size;
  let entries: Dirent[];
  try {
    entries = await readdir(file, { withFileTypes: true });
  } catch {
    return 0;
  }
  let total = 0n;
  for (const entry of entries) {
    total += BigInt(await sizeOf(join(file, entry.name)));
  }
  return Number(total);
}

/** Whether any of `paths` exists. */
async function anyExists(paths: string[]): Promise<boolean> {
  for (const path of paths) {
    try {
      await stat(path);
      return true;
    } catch {
      // Not present; try the next.
    }
  }
  return false;
}

/** The preview for one category: presence and size only, never contents. */
async function categoryPreview(
  paths: string[],
  category: ProfileDataCategory,
  native: boolean,
): Promise<CategoryPreview> {
  const present = await anyExists(paths);
  let bytes = 0;
  if (present) {
    for (const path of paths) bytes += await sizeOf(path);
  }
  const sensitive = CATEGORY_FILES[category].sensitive;
  const unsupported = native && OS_PROTECTED.has(category);
  return {
    present,
    bytes,
    sensitive,
    supported: !unsupported,
    unsupportedReason: unsupported
      ? "OS keychain protected: not decrypted or read here, and not moved from a native profile."
      : null,
  };
}

/** Where this seat's browser profile lives. Re-checked here so one module owns the path rule. */
const directoryFor = (root: string, seatId: string): string => {
  if (!isUsableSeatId(seatId)) throw new UnusableSeatIdError(seatId);
  return `${root}/${seatId}`;
};

/** What a profile holds, category by category, without decrypting or reading any file's contents. */
export async function inspectProfile(
  root: string,
  seatId: string,
  options: { native?: boolean } = {},
): Promise<ProfilePreview> {
  const native = options.native === true;
  const dir = directoryFor(root, seatId);
  const categories: Record<ProfileDataCategory, CategoryPreview> = {} as Record<
    ProfileDataCategory,
    CategoryPreview
  >;
  let migratableBytes = 0;
  for (const category of Object.keys(CATEGORY_FILES) as ProfileDataCategory[]) {
    const { paths, sensitive } = CATEGORY_FILES[category];
    const preview = await categoryPreview(
      paths.map((path) => join(dir, path)),
      category,
      native,
    );
    categories[category] = preview;
    if (preview.supported && preview.present) migratableBytes += preview.bytes;
  }
  return { seat: seatId, native, categories, migratableBytes };
}

/** The parent directory of a path. */
function parentOf(path: string): string {
  return join(path, "..");
}

/** Recursively copy a directory tree. */
async function copyTree(from: string, into: string): Promise<void> {
  await mkdir(into, { recursive: true });
  let entries: Dirent[];
  try {
    entries = await readdir(from, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const fromEntry = join(from, entry.name);
    const intoEntry = join(into, entry.name);
    if (entry.isDirectory()) await copyTree(fromEntry, intoEntry);
    else await copyFile(fromEntry, intoEntry);
  }
}

/** Copy one category's files into `bundleDir/<category>/`, applying redactions. */
async function exportCategory(
  root: string,
  seatId: string,
  category: ProfileDataCategory,
  bundleDir: string,
  redacted: Set<ProfileDataCategory>,
): Promise<CategoryMove> {
  const { paths, sensitive } = CATEGORY_FILES[category];
  const dir = directoryFor(root, seatId);
  const present = await anyExists(paths.map((path) => join(dir, path)));
  if (!present)
    return { category, status: "skipped-absent", bytes: 0, reason: null };
  if (redacted.has(category) && sensitive) {
    await mkdir(join(bundleDir, category, "redacted"), { recursive: true });
    return {
      category,
      status: "moved",
      bytes: 0,
      reason: "Redacted: not copied; replaced with an empty marker.",
    };
  }
  let bytes = 0;
  for (const path of paths) {
    const from = join(dir, path);
    let stat_: Stats;
    try {
      stat_ = await stat(from);
    } catch {
      continue;
    }
    const name = path.split("/").pop() ?? path;
    const into = join(bundleDir, category, name);
    await mkdir(parentOf(into), { recursive: true });
    if (stat_.isDirectory()) {
      await copyTree(from, into);
      bytes += await sizeOf(into);
    } else {
      await copyFile(from, into);
      bytes += stat_.size;
    }
  }
  return { category, status: "moved", bytes, reason: null };
}

/** The result of an export: what moved, what was skipped and why. */
export type ExportResult = {
  seat: string;
  bundle: string;
  categories: CategoryMove[];
  /** Bytes copied across categories the person asked for and that are supported and present. */
  movedBytes: number;
};

/** Export the selected categories of a profile into a bundle directory. Never reads secrets. */
export async function exportProfile(
  root: string,
  seatId: string,
  bundleDir: string,
  input: {
    /** Whether the source profile is a native desktop profile (OS keychain protected). */
    native?: boolean;
    categories: readonly ProfileDataCategory[];
    /** Sensitive categories the person asked to redact instead of copying. */
    redacted: readonly ProfileDataCategory[];
  },
): Promise<ExportResult> {
  const directory = directoryFor(root, seatId);
  await mkdir(bundleDir, { recursive: true });
  const redacted = new Set(input.redacted);
  const categories: CategoryMove[] = [];
  let movedBytes = 0;
  for (const category of input.categories) {
    const preview = await categoryPreview(
      CATEGORY_FILES[category].paths.map((path) => join(directory, path)),
      category,
      input.native === true,
    );
    if (!preview.supported) {
      categories.push({
        category,
        status: "skipped-unsupported",
        bytes: 0,
        reason: preview.unsupportedReason,
      });
      continue;
    }
    const moved = await exportCategory(
      root,
      seatId,
      category,
      bundleDir,
      redacted,
    );
    categories.push(moved);
    if (moved.status === "moved") movedBytes += moved.bytes;
  }
  await mkdir(directory, { recursive: true }).catch(() => undefined);
  return { seat: seatId, bundle: bundleDir, categories, movedBytes };
}

/** Write one category's files from `bundleDir/<category>/` into the profile, applying redactions. */
async function importCategory(
  root: string,
  seatId: string,
  category: ProfileDataCategory,
  bundleDir: string,
  redacted: Set<ProfileDataCategory>,
): Promise<CategoryMove> {
  const { paths } = CATEGORY_FILES[category];
  const dir = directoryFor(root, seatId);
  const source = join(bundleDir, category);
  let stat_: Stats;
  try {
    stat_ = await stat(source);
  } catch {
    return { category, status: "skipped-absent", bytes: 0, reason: null };
  }
  if (redacted.has(category) && CATEGORY_FILES[category].sensitive) {
    // A redacted category is not restored: the person chose not to move it.
    return {
      category,
      status: "skipped-unsupported",
      bytes: 0,
      reason: "Redacted: not restored.",
    };
  }
  let bytes = 0;
  for (const path of paths) {
    const name = path.split("/").pop() ?? path;
    const from = join(source, name);
    let sourceStat: Stats;
    try {
      sourceStat = await stat(from);
    } catch {
      continue;
    }
    const into = join(dir, path);
    await mkdir(parentOf(into), { recursive: true });
    if (sourceStat.isDirectory()) {
      await copyTree(from, into);
      bytes += await sizeOf(into);
    } else {
      await copyFile(from, into);
      bytes += sourceStat.size;
    }
  }
  return { category, status: "moved", bytes, reason: null };
}

/** The result of an import: what moved into the profile, what was skipped and why. */
export type ImportResult = {
  seat: string;
  bundle: string;
  categories: CategoryMove[];
  movedBytes: number;
};

/** The computer's routes for a person's profile migration, under the computer token with the
 * person's browser id in `x-openbot-bot-id`. */
export const profileMigrationComputerPaths = {
  /** POST `{ categories, redacted, native? }`: preview what the profile holds, category by category. */
  preview: "/browser/profile/preview",
  /** POST `{ categories, redacted, native? }`: copy the selected categories into a bundle directory. */
  export: "/browser/profile/export",
  /** POST `{ categories, redacted }`: copy the selected categories from a bundle into the profile. */
  import: "/browser/profile/import",
} as const;

/** Import the selected categories of a bundle into a profile. The browser on the profile must be
 * closed first; importing into a live profile would race Chromium's writes. */
export async function importProfile(
  root: string,
  seatId: string,
  bundleDir: string,
  input: {
    categories: readonly ProfileDataCategory[];
    redacted: readonly ProfileDataCategory[];
  },
): Promise<ImportResult> {
  const redacted = new Set(input.redacted);
  const categories: CategoryMove[] = [];
  let movedBytes = 0;
  for (const category of input.categories) {
    const moved = await importCategory(
      root,
      seatId,
      category,
      bundleDir,
      redacted,
    );
    categories.push(moved);
    if (moved.status === "moved") movedBytes += moved.bytes;
  }
  return { seat: seatId, bundle: bundleDir, categories, movedBytes };
}
