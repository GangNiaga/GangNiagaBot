import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  evaluateLocalEnvPreflight,
  parseEnvFile,
  readMigrationJournalCount,
  sanitizeDatabaseUrl,
} from "./local-verify-env";

describe("sanitizeDatabaseUrl", () => {
  test("strips credentials and query tokens", () => {
    expect(
      sanitizeDatabaseUrl(
        "postgres://admin:supersecret@db.example.com:6543/postgres?sslmode=require&apikey=tok123#frag",
      ),
    ).toBe("postgres://db.example.com:6543/postgres");
  });

  test("returns redacted placeholder for empty or invalid urls", () => {
    expect(sanitizeDatabaseUrl("")).toBe("[redacted-invalid-url]");
    expect(sanitizeDatabaseUrl("not-a-url")).toBe("[redacted-invalid-url]");
  });
});

describe("parseEnvFile", () => {
  test("parses comments, export prefix, quotes, and inline comments", () => {
    const parsed = parseEnvFile(`
# comment line
export DATABASE_URL="postgres://user:pass@localhost:5432/app"
TEST_DATABASE_URL='postgres://test:pw@localhost:5432/test'
PLAIN=value # trailing comment
`);
    expect(parsed.DATABASE_URL).toBe("postgres://user:pass@localhost:5432/app");
    expect(parsed.TEST_DATABASE_URL).toBe(
      "postgres://test:pw@localhost:5432/test",
    );
    expect(parsed.PLAIN).toBe("value");
  });
});

describe("evaluateLocalEnvPreflight", () => {
  test("fails on stale shell DATABASE_URL override without leaking passwords", () => {
    const result = evaluateLocalEnvPreflight({
      envFileVars: {
        DATABASE_URL:
          "postgres://produser:envsecret99@db.supabase.co:5432/postgres",
      },
      shellEnv: {
        DATABASE_URL: "postgres://test:shellsecret88@localhost:5432/test",
      },
      journal: { ok: true, count: 94, latestTag: "0093_projects" },
    });

    expect(result.ok).toBe(false);
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain("envsecret99");
    expect(serialized).not.toContain("shellsecret88");
    const overrideCheck = result.checks.find(
      (c) => c.name === "shell-database-url-override",
    );
    expect(overrideCheck?.status).toBe("fail");
  });

  test("passes when shell DATABASE_URL is unset and .env has valid DATABASE_URL", () => {
    const result = evaluateLocalEnvPreflight({
      envFileVars: {
        DATABASE_URL: "postgres://user:pw@db.supabase.co:5432/postgres",
      },
      shellEnv: {},
      journal: { ok: true, count: 94, latestTag: "0093_projects" },
    });

    expect(result.ok).toBe(true);
    const testDbCheck = result.checks.find(
      (c) => c.name === "test-database-url",
    );
    expect(testDbCheck?.status).toBe("warn");
  });

  test("enforces TEST_DATABASE_URL isolation and requireTestDb flag", () => {
    const sameDb = evaluateLocalEnvPreflight({
      envFileVars: {
        DATABASE_URL: "postgres://user:pw@localhost:5432/app",
        TEST_DATABASE_URL: "postgres://user:pw@localhost:5432/app",
      },
      shellEnv: {},
      journal: { ok: true, count: 94 },
    });
    expect(sameDb.ok).toBe(false);

    const missingRequired = evaluateLocalEnvPreflight({
      envFileVars: {
        DATABASE_URL: "postgres://user:pw@localhost:5432/app",
      },
      shellEnv: {},
      journal: { ok: true, count: 94 },
      requireTestDb: true,
    });
    expect(missingRequired.ok).toBe(false);

    const validDistinct = evaluateLocalEnvPreflight({
      envFileVars: {
        DATABASE_URL: "postgres://user:pw@localhost:5432/app",
      },
      shellEnv: {
        TEST_DATABASE_URL: "postgres://test:pw@localhost:5432/app_test",
      },
      journal: { ok: true, count: 94 },
      requireTestDb: true,
    });
    expect(validDistinct.ok).toBe(true);
  });
});

describe("readMigrationJournalCount", () => {
  test("reads the repository drizzle journal and handles missing paths", () => {
    const repoRoot = resolve(import.meta.dir, "..");
    const journal = readMigrationJournalCount(
      join(repoRoot, "server", "drizzle", "meta", "_journal.json"),
    );
    expect(journal.ok).toBe(true);
    expect(journal.count).toBeGreaterThan(0);

    const missing = readMigrationJournalCount(
      join(repoRoot, "server", "drizzle", "meta", "_does_not_exist.json"),
    );
    expect(missing.ok).toBe(false);
    expect(missing.count).toBe(0);
  });
});

describe("CLI subprocess", () => {
  test("exits 1 on shell override and never prints raw password", () => {
    const dir = mkdtempSync(join(tmpdir(), "gn-preflight-"));
    try {
      const envPath = join(dir, ".env");
      writeFileSync(
        envPath,
        'DATABASE_URL="postgres://envuser:envpass123@db.example.com:5432/postgres"\n',
      );
      const repoRoot = resolve(import.meta.dir, "..");
      const proc = spawnSync(
        "bun",
        ["scripts/local-verify-env.ts", "--env-file", envPath, "--json"],
        {
          cwd: repoRoot,
          env: {
            ...process.env,
            DATABASE_URL: "postgres://test:shellpass456@localhost:5432/test",
            TEST_DATABASE_URL: "",
          },
          encoding: "utf8",
        },
      );
      expect(proc.status).toBe(1);
      expect(proc.stdout).not.toContain("envpass123");
      expect(proc.stdout).not.toContain("shellpass456");
      const parsed = JSON.parse(proc.stdout) as { ok: boolean };
      expect(parsed.ok).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
