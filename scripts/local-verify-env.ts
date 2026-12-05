import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

export type PreflightStatus = "pass" | "warn" | "fail";

export type PreflightCheck = {
  name: string;
  status: PreflightStatus;
  message: string;
  remediation?: string;
};

export type MigrationJournalSummary = {
  ok: boolean;
  count: number;
  latestTag?: string;
  error?: string;
};

export type LocalEnvPreflightResult = {
  ok: boolean;
  checks: PreflightCheck[];
};

export function sanitizeDatabaseUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) {
    return "[redacted-invalid-url]";
  }
  try {
    const parsed = new URL(trimmed);
    if (!parsed.hostname) {
      return "[redacted-invalid-url]";
    }
    const hostPort = parsed.port
      ? `${parsed.hostname}:${parsed.port}`
      : parsed.hostname;
    return `${parsed.protocol}//${hostPort}${parsed.pathname}`;
  } catch {
    return "[redacted-invalid-url]";
  }
}

export function parseEnvFile(content: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const normalized = line.startsWith("export ")
      ? line.slice("export ".length).trim()
      : line;
    const eqIdx = normalized.indexOf("=");
    if (eqIdx <= 0) {
      continue;
    }
    const key = normalized.slice(0, eqIdx).trim();
    if (!key) {
      continue;
    }
    let val = normalized.slice(eqIdx + 1).trim();
    const isDoubleQuoted =
      val.startsWith('"') && val.endsWith('"') && val.length >= 2;
    const isSingleQuoted =
      val.startsWith("'") && val.endsWith("'") && val.length >= 2;
    if (isDoubleQuoted || isSingleQuoted) {
      val = val.slice(1, -1);
    } else {
      const commentIdx = val.indexOf(" #");
      if (commentIdx >= 0) {
        val = val.slice(0, commentIdx).trim();
      }
    }
    vars[key] = val;
  }
  return vars;
}

export function readMigrationJournalCount(
  journalPath: string,
): MigrationJournalSummary {
  try {
    const raw = readFileSync(journalPath, "utf8");
    const parsed = JSON.parse(raw) as { entries?: Array<{ tag?: unknown }> };
    const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
    const lastEntry =
      entries.length > 0 ? entries[entries.length - 1] : undefined;
    const latestTag =
      typeof lastEntry?.tag === "string" ? lastEntry.tag : undefined;
    return {
      ok: true,
      count: entries.length,
      latestTag,
    };
  } catch (err) {
    return {
      ok: false,
      count: 0,
      error: err instanceof Error ? err.message : "Failed to read journal",
    };
  }
}

export function evaluateLocalEnvPreflight(input: {
  envFileVars: Record<string, string>;
  shellEnv: Record<string, string | undefined>;
  journal?: MigrationJournalSummary;
  requireTestDb?: boolean;
}): LocalEnvPreflightResult {
  const envDb = input.envFileVars.DATABASE_URL?.trim() ?? "";
  const shellDb = input.shellEnv.DATABASE_URL?.trim() ?? "";
  const effectiveDb = shellDb || envDb;
  const checks: PreflightCheck[] = [];

  if (shellDb && envDb && shellDb !== envDb) {
    checks.push({
      name: "shell-database-url-override",
      status: "fail",
      message: `Shell DATABASE_URL (${sanitizeDatabaseUrl(shellDb)}) overrides .env DATABASE_URL (${sanitizeDatabaseUrl(envDb)}).`,
      remediation:
        "Run 'Remove-Item Env:DATABASE_URL' (PowerShell) or 'unset DATABASE_URL' (POSIX) so .env takes effect.",
    });
  } else if (shellDb && !envDb) {
    checks.push({
      name: "shell-database-url-override",
      status: "warn",
      message: `Shell DATABASE_URL (${sanitizeDatabaseUrl(shellDb)}) is active without a .env DATABASE_URL.`,
    });
  } else {
    checks.push({
      name: "shell-database-url-override",
      status: "pass",
      message: "No conflicting shell DATABASE_URL override detected.",
    });
  }

  if (!effectiveDb) {
    checks.push({
      name: "database-url-present",
      status: "fail",
      message: "No DATABASE_URL configured in .env or shell environment.",
      remediation: "Configure DATABASE_URL in .env.",
    });
  } else {
    checks.push({
      name: "database-url-present",
      status: "pass",
      message: `Effective DATABASE_URL configured (${sanitizeDatabaseUrl(effectiveDb)}).`,
    });
  }

  const testDb =
    input.shellEnv.TEST_DATABASE_URL?.trim() ||
    input.envFileVars.TEST_DATABASE_URL?.trim() ||
    "";

  if (testDb && effectiveDb && testDb === effectiveDb) {
    checks.push({
      name: "test-database-url",
      status: "fail",
      message: `TEST_DATABASE_URL points to the same database as DATABASE_URL (${sanitizeDatabaseUrl(testDb)}).`,
      remediation:
        "Provision a dedicated disposable PostgreSQL test database for TEST_DATABASE_URL.",
    });
  } else if (!testDb) {
    checks.push({
      name: "test-database-url",
      status: input.requireTestDb ? "fail" : "warn",
      message:
        "TEST_DATABASE_URL is not configured (full server/app DB test suites will fail by design).",
      remediation:
        "Set TEST_DATABASE_URL to a dedicated disposable PostgreSQL test database.",
    });
  } else {
    checks.push({
      name: "test-database-url",
      status: "pass",
      message: `Dedicated TEST_DATABASE_URL configured (${sanitizeDatabaseUrl(testDb)}).`,
    });
  }

  if (input.journal?.ok && input.journal.count > 0) {
    checks.push({
      name: "migration-journal",
      status: "pass",
      message: `Drizzle migration journal readable (${input.journal.count} entries; latest: ${input.journal.latestTag ?? "unknown"}).`,
    });
  } else {
    checks.push({
      name: "migration-journal",
      status: "warn",
      message: `Drizzle migration journal unavailable or empty${input.journal?.error ? `: ${input.journal.error}` : "."}`,
    });
  }

  return {
    ok: checks.every((check) => check.status !== "fail"),
    checks,
  };
}

export function parseCliArgs(argv: string[]): {
  envFile: string;
  journalPath: string;
  requireTestDb: boolean;
  json: boolean;
} {
  let envFile = ".env";
  let journalPath = "server/drizzle/meta/_journal.json";
  let requireTestDb = false;
  let json = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--env-file" && i + 1 < argv.length) {
      envFile = argv[i + 1] ?? envFile;
      i += 1;
    } else if (arg === "--journal" && i + 1 < argv.length) {
      journalPath = argv[i + 1] ?? journalPath;
      i += 1;
    } else if (arg === "--require-test-db") {
      requireTestDb = true;
    } else if (arg === "--json") {
      json = true;
    }
  }

  return { envFile, journalPath, requireTestDb, json };
}

if (import.meta.main) {
  const args = parseCliArgs(process.argv.slice(2));
  const resolvedEnvPath = resolve(process.cwd(), args.envFile);
  const envFileVars = existsSync(resolvedEnvPath)
    ? parseEnvFile(readFileSync(resolvedEnvPath, "utf8"))
    : {};
  const journal = readMigrationJournalCount(
    resolve(process.cwd(), args.journalPath),
  );
  const result = evaluateLocalEnvPreflight({
    envFileVars,
    shellEnv: process.env,
    journal,
    requireTestDb: args.requireTestDb,
  });

  if (args.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    for (const check of result.checks) {
      console.log(
        `[${check.status.toUpperCase()}] ${check.name}: ${check.message}`,
      );
      if (check.remediation) {
        console.log(`  remediation: ${check.remediation}`);
      }
    }
  }

  process.exit(result.ok ? 0 : 1);
}
