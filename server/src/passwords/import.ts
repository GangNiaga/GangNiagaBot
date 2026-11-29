import { randomUUID } from "node:crypto";
import { encryptSecret } from "../credentials";
import type { PasswordStore } from "./types";

const MAX_ROWS = 10000;
const MAX_BYTES = 10 * 1024 * 1024; // 10 MiB
const MAX_COLUMNS = 50;
const MAX_STAGED_IMPORTS = 500;
const FORMULA_PREFIXES = ["=", "+", "-", "@", "\t", "\r"];

export interface CsvImportPreview {
  previewId: string;
  rows: CsvImportRow[];
  byteLength: number;
}

export interface CsvImportRow {
  row: number;
  origin: string;
  username: string;
  action: "create" | "conflict" | "invalid";
}

interface ParsedCsvImportRow extends CsvImportRow {
  password: string;
}

function isFormulaCell(value: string): boolean {
  return FORMULA_PREFIXES.some((prefix) => value.startsWith(prefix));
}

function parseCsvRow(raw: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const char = raw[i];
    if (char === '"') {
      if (inQuotes && i + 1 < raw.length && raw[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      fields.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  fields.push(current);

  return fields.map((f) => f.replace(/^ +| +$/g, ""));
}

function parseLoginCsv(
  csv: Uint8Array,
  existingKeys: ReadonlySet<string> = new Set(),
): {
  previewId: string;
  rows: ParsedCsvImportRow[];
  byteLength: number;
} {
  let csvString: string;
  try {
    csvString = new TextDecoder("utf-8", { fatal: true }).decode(csv);
  } catch {
    throw new Error("CSV file is not valid UTF-8.");
  }

  if (csv.byteLength > MAX_BYTES) {
    throw new Error(
      `CSV file exceeds maximum size of ${MAX_BYTES / 1024 / 1024} MiB.`,
    );
  }

  const lines = csvString
    .split(/\r?\n/)
    .filter((line, index) => index === 0 || line.trim().length > 0);

  if (lines.length < 2) {
    throw new Error("CSV must have at least a header row and one data row.");
  }

  if (lines.length - 1 > MAX_ROWS) {
    throw new Error(`CSV exceeds maximum row count of ${MAX_ROWS}.`);
  }

  const header = parseCsvRow(lines[0] ?? "");

  if (header.length > MAX_COLUMNS) {
    throw new Error(
      `CSV exceeds maximum column count of ${MAX_COLUMNS}. Found ${header.length} columns.`,
    );
  }

  const columnMap: Record<string, number> = {};
  header.forEach((col, i) => {
    columnMap[col.toLowerCase()] = i;
  });

  if (columnMap["username"] === undefined) {
    throw new Error("CSV must contain a 'username' column.");
  }
  if (columnMap["password"] === undefined) {
    throw new Error("CSV must contain a 'password' column.");
  }
  if (columnMap["origin"] === undefined) {
    throw new Error("CSV must contain an 'origin' column.");
  }

  const rows: ParsedCsvImportRow[] = [];
  const seenKeys = new Set<string>(existingKeys);

  for (let i = 1; i < lines.length; i++) {
    const fields = parseCsvRow(lines[i] ?? "");

    if (fields.length < 3) {
      rows.push({
        row: i + 1,
        origin: "",
        username: "",
        password: "",
        action: "invalid",
      });
      continue;
    }

    const username = fields[columnMap["username"]] ?? "";
    const password = fields[columnMap["password"]] ?? "";
    const origin = fields[columnMap["origin"]] ?? "";

    // Only HTTPS origins are accepted. A missing or plain-http origin is invalid
    // rather than quietly replaced with a placeholder.
    if (!origin.startsWith("https://")) {
      rows.push({
        row: i + 1,
        origin,
        username,
        password: "",
        action: "invalid",
      });
      continue;
    }

    // Validate origin format
    try {
      new URL(origin);
    } catch {
      rows.push({
        row: i + 1,
        origin,
        username,
        password: "",
        action: "invalid",
      });
      continue;
    }

    // Reject formula-injection-shaped cells where exports/display are involved
    if (
      isFormulaCell(username) ||
      isFormulaCell(password) ||
      isFormulaCell(origin)
    ) {
      rows.push({
        row: i + 1,
        origin,
        username,
        password: "",
        action: "invalid",
      });
      continue;
    }

    // Generate a key for idempotency checking (normalized: lowercased origin + username)
    const key = `${origin.toLowerCase()}|${username.toLowerCase()}`;

    if (seenKeys.has(key)) {
      rows.push({
        row: i + 1,
        origin,
        username,
        password,
        action: "conflict",
      });
      continue;
    }
    seenKeys.add(key);

    rows.push({
      row: i + 1,
      origin,
      username,
      password,
      action: "create",
    });
  }

  return {
    previewId: randomUUID(),
    rows,
    byteLength: csv.byteLength,
  };
}

/**
 * Staged imports live in this process only.
 *
 * The staged passwords are encrypted with the vault key before they are held, the
 * stage expires after fifteen minutes, and it is deleted on apply or cancel. A
 * multi-replica deployment must move this stage into the database before a
 * preview created on one replica can be applied on another.
 */
const stagedImports = new Map<string, StagedImport>();

export const PREVIEW_TTL_MS = 15 * 60 * 1000;

export type ImportContext = {
  store: PasswordStore;
  ownerUserId: string;
  encryptionKey: string;
  now?: () => number;
};

type StagedImport = {
  previewId: string;
  ownerUserId: string;
  createdAt: number;
  rows: Array<ParsedCsvImportRow & { encryptedPassword: string | null }>;
};

function clockOf(context: ImportContext): number {
  return context.now ? context.now() : Date.now();
}

function takeStagedImport(
  context: ImportContext,
  previewId: string,
): StagedImport {
  const staged = stagedImports.get(previewId);
  if (!staged) {
    throw new Error("That import preview is no longer available.");
  }
  if (staged.ownerUserId !== context.ownerUserId) {
    throw new Error("That import preview belongs to another user.");
  }
  if (clockOf(context) - staged.createdAt > PREVIEW_TTL_MS) {
    stagedImports.delete(previewId);
    throw new Error("That import preview has expired.");
  }
  return staged;
}

function evictStagedImports(now: number): void {
  for (const [id, entry] of stagedImports) {
    if (now - entry.createdAt > PREVIEW_TTL_MS) {
      stagedImports.delete(id);
    }
  }
  while (stagedImports.size >= MAX_STAGED_IMPORTS) {
    const oldestKey = stagedImports.keys().next().value;
    if (oldestKey === undefined) break;
    stagedImports.delete(oldestKey);
  }
}

/**
 * Stage a CSV import for review.
 *
 * The staged passwords are encrypted before they are held, and nothing is written
 * to the credential store until the caller applies the rows it selected.
 */
export async function previewLoginImport(
  context: ImportContext,
  csv: Uint8Array,
): Promise<CsvImportPreview> {
  const existingLogins = await context.store.logins(context.ownerUserId);
  const existingKeys = new Set(
    existingLogins.map(
      (entry) =>
        `${entry.origin.toLowerCase()}|${entry.username.toLowerCase()}`,
    ),
  );
  const parsed = parseLoginCsv(csv, existingKeys);

  const rows: StagedImport["rows"] = [];
  for (const row of parsed.rows) {
    let encryptedPassword: string | null = null;
    if (row.action !== "invalid" && row.password.length > 0) {
      encryptedPassword = await encryptSecret(
        context.encryptionKey,
        row.password,
      );
    }
    rows.push({ ...row, password: "", encryptedPassword });
  }

  const now = clockOf(context);
  evictStagedImports(now);
  stagedImports.set(parsed.previewId, {
    previewId: parsed.previewId,
    ownerUserId: context.ownerUserId,
    createdAt: now,
    rows,
  });

  return {
    previewId: parsed.previewId,
    byteLength: parsed.byteLength,
    rows: rows.map(({ row, origin, username, action }) => ({
      row,
      origin,
      username,
      action,
    })),
  };
}

/**
 * Apply the rows the reviewer selected.
 *
 * A conflict row is only overwritten when it was selected explicitly. The stage is
 * deleted afterwards, whether the write succeeded or failed, so a rejected apply
 * cannot be replayed against a stale stage.
 */
export async function applyLoginImport(
  context: ImportContext,
  { previewId, selectedRows }: { previewId: string; selectedRows: number[] },
): Promise<{ created: number; skipped: number }> {
  const staged = takeStagedImport(context, previewId);
  const selected = new Set(selectedRows);

  let created = 0;
  let skipped = 0;

  try {
    for (const row of staged.rows) {
      if (!selected.has(row.row) || row.action === "invalid") {
        skipped++;
        continue;
      }
      if (!row.encryptedPassword) {
        skipped++;
        continue;
      }

      await context.store.saveLogin({
        ownerUserId: context.ownerUserId,
        origin: row.origin,
        username: row.username,
        encryptedPassword: row.encryptedPassword,
      });
      created++;
    }
  } finally {
    stagedImports.delete(previewId);
  }

  return { created, skipped };
}

/**
 * Drop a staged import without writing anything.
 */
export function cancelLoginImport(
  context: ImportContext,
  previewId: string,
): { cancelled: true } {
  takeStagedImport(context, previewId);
  stagedImports.delete(previewId);
  return { cancelled: true };
}

/**
 * Import CSV logins through the existing vault path.
 *
 * - Bounded parsing: max 10000 rows, max 10 MiB, max 50 columns
 * - Rejects formula-injection-shaped cells (= or + prefix)
 * - Idempotent: re-import of same source does not duplicate rows
 * - Encrypts passwords via existing credentials.ts encryptSecret path
 * - No plaintext secrets in logs, error messages, or API responses
 */
export async function importLoginCsv(
  csv: Uint8Array,
  ownerUserId: string,
  encryptionKey: string,
  store: PasswordStore,
): Promise<{ created: number; skipped: number; errors: string[] }> {
  const existingLogins = await store.logins(ownerUserId);
  const existingKeys = new Set(
    existingLogins.map(
      (entry) =>
        `${entry.origin.toLowerCase()}|${entry.username.toLowerCase()}`,
    ),
  );
  const { rows } = parseLoginCsv(csv, existingKeys);

  let created = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (const row of rows) {
    if (row.action === "invalid") {
      skipped++;
      errors.push(
        `Row ${row.row}: invalid format - username or origin has formula-injection pattern or invalid URL`,
      );
      continue;
    }

    if (row.action === "conflict") {
      skipped++;
      continue; // Already exists - idempotent, skip without error
    }

    // Encrypt the password through the existing vault path
    let encryptedPassword: string;
    try {
      encryptedPassword = await encryptSecret(encryptionKey, row.password);
    } catch (error) {
      errors.push(
        `Row ${row.row}: Failed to encrypt password - ${error instanceof Error ? error.message : "unknown error"}`,
      );
      skipped++;
      continue;
    }

    // Save login through existing store (goes through vault path)
    try {
      await store.saveLogin({
        ownerUserId,
        origin: row.origin,
        username: row.username,
        encryptedPassword,
      });
      created++;
    } catch (error) {
      errors.push(
        `Row ${row.row}: Failed to save login - ${error instanceof Error ? error.message : "unknown error"}`,
      );
      skipped++;
    }
  }

  return { created, skipped, errors };
}
