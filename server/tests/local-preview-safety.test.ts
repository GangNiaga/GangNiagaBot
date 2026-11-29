import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import postgres, { type Sql } from "postgres";
import {
  assertNoUnownedCanonicalCollisions,
  resolveSeederDatabaseUrl,
  SEED_PROVENANCE,
  SeedCollisionError,
  TEAM_OWNER_ID,
  upsertProvenanceSeededBot,
} from "../scripts/seed-local-preview";
import { resolveAccessContext } from "../src/access/context";
import { DEV_ACTOR } from "../src/auth/dev-actor";
import { loadConfig } from "../src/config";
import {
  assertLocalPreviewDatabaseUrl,
  isStrictLocalPreviewDatabaseUrl,
  validateLocalPreviewDatabaseUrl,
} from "../src/db/local-preview-guard";
import { testDatabaseUrl } from "./support/database";

const VALID_PREVIEW_URL =
  "postgresql://openbot:secret@127.0.0.1:55439/gn_local_preview";

function minimalEnv(overrides: Record<string, string | undefined> = {}) {
  return {
    DATABASE_URL: VALID_PREVIEW_URL,
    KEY_ENCRYPTION_KEY: "b3BlbmJvdC1wcm9kdWN0aW9uLXRlc3Qta2V5LTMyMzI=",
    INTELLIGENCE_API_URL: "http://127.0.0.1:7100",
    INTELLIGENCE_GATEWAY_WS_URL: "ws://127.0.0.1:7103",
    INTELLIGENCE_API_KEY: "tenant-api-key",
    AGENT_COMPUTER_URL: "http://127.0.0.1:4100",
    COMPUTER_TOKEN: "computer-test-token-0123456789abcdef",
    OPENBOT_SINGLE_USER: "true",
    ...overrides,
  };
}

describe("Strict local preview database URL guard (Finding 3)", () => {
  test("accepts exact loopback preview URL on 127.0.0.1:55439/gn_local_preview", () => {
    expect(isStrictLocalPreviewDatabaseUrl(VALID_PREVIEW_URL)).toBe(true);
    expect(
      isStrictLocalPreviewDatabaseUrl(
        "postgres://u:p@127.0.0.1:55439/gn_local_preview?sslmode=disable",
      ),
    ).toBe(true);
  });

  test("rejects fragment spoofing, database name prefixes, wrong host, wrong port, and non-postgres schemes", () => {
    const spoofedCases = [
      // Fragment spoofing with external host
      "postgresql://user:pass@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres#@127.0.0.1:55439/gn_local_preview",
      // Fragment present even on loopback
      "postgresql://user:pass@127.0.0.1:55439/gn_local_preview#frag",
      // Query parameter spoofing
      "postgresql://user:pass@evil.example:55439/postgres?target=@127.0.0.1:55439/gn_local_preview",
      // Credential username/password spoofing
      "postgresql://127.0.0.1:55439@evil.example:55439/gn_local_preview",
      // Database prefix/suffix mismatch
      "postgresql://user:pass@127.0.0.1:55439/gn_local_preview_other",
      "postgresql://user:pass@127.0.0.1:55439/gn_local_preview/sub",
      "postgresql://user:pass@127.0.0.1:55439/gn_fix07_test",
      // Wrong host or port
      "postgresql://user:pass@localhost:55439/gn_local_preview",
      "postgresql://user:pass@127.0.0.1:5432/gn_local_preview",
      "postgresql://user:pass@127.0.0.1/gn_local_preview",
      // Non-postgres protocol
      "http://user:pass@127.0.0.1:55439/gn_local_preview",
      // Empty or padded
      "",
      ` ${VALID_PREVIEW_URL} `,
    ];

    for (const candidate of spoofedCases) {
      const verdict = validateLocalPreviewDatabaseUrl(candidate);
      expect(verdict.ok).toBe(false);
      expect(() => assertLocalPreviewDatabaseUrl(candidate)).toThrow();
    }
  });

  test("seeder refuses ambient DATABASE_URL when LOCAL_PREVIEW_DATABASE_URL is unset", () => {
    expect(() =>
      resolveSeederDatabaseUrl({
        DATABASE_URL: VALID_PREVIEW_URL,
      }),
    ).toThrow("LOCAL_PREVIEW_DATABASE_URL must be explicitly set");

    expect(
      resolveSeederDatabaseUrl({
        LOCAL_PREVIEW_DATABASE_URL: VALID_PREVIEW_URL,
      }),
    ).toBe(VALID_PREVIEW_URL);
  });
});

describe("Local preview company startup & context binding (Finding 4)", () => {
  test("loadConfig binds localPreviewCompanyId only when singleUser=true and DATABASE_URL is strict preview DB", () => {
    const cfg = loadConfig(
      minimalEnv({
        OPENBOT_LOCAL_PREVIEW_COMPANY_ID: "comp_gangniaga_hq",
      }),
    );
    expect(cfg.localPreviewCompanyId).toBe("comp_gangniaga_hq");
  });

  test("loadConfig fails startup if OPENBOT_LOCAL_PREVIEW_COMPANY_ID is set against non-preview DB, fragment spoof, production, or multi-user auth", () => {
    // Non-preview DB
    expect(() =>
      loadConfig(
        minimalEnv({
          DATABASE_URL:
            "postgresql://u:p@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres",
          OPENBOT_LOCAL_PREVIEW_COMPANY_ID: "comp_gangniaga_hq",
        }),
      ),
    ).toThrow("Refusing local preview operation");

    // Fragment spoofed DB
    expect(() =>
      loadConfig(
        minimalEnv({
          DATABASE_URL:
            "postgresql://u:p@evil.example:5432/prod#@127.0.0.1:55439/gn_local_preview",
          OPENBOT_LOCAL_PREVIEW_COMPANY_ID: "comp_gangniaga_hq",
        }),
      ),
    ).toThrow("Refusing local preview operation");

    // Production mode
    expect(() =>
      loadConfig(
        minimalEnv({
          NODE_ENV: "production",
          OPENBOT_LOCAL_PREVIEW_COMPANY_ID: "comp_gangniaga_hq",
        }),
      ),
    ).toThrow("forbidden in production");

    // Organization authority configured
    expect(() =>
      loadConfig(
        minimalEnv({
          OPENBOT_ORGANIZATION_AUTH_URL: "https://org.gangniaga.example",
          OPENBOT_LOCAL_PREVIEW_COMPANY_ID: "comp_gangniaga_hq",
        }),
      ),
    ).toThrow("cannot be combined");
  });

  test("resolveAccessContext rejects DEV_ACTOR company scope when databaseUrl is non-preview or spoofed", async () => {
    const ok = await resolveAccessContext(
      DEV_ACTOR,
      { kind: "company", companyId: "comp_gangniaga_hq" },
      {
        localPreview: {
          companyId: "comp_gangniaga_hq",
          databaseUrl: VALID_PREVIEW_URL,
        },
      },
    );
    expect(ok.scope).toEqual({
      kind: "company",
      companyId: "comp_gangniaga_hq",
    });

    await expect(
      resolveAccessContext(
        DEV_ACTOR,
        { kind: "company", companyId: "comp_gangniaga_hq" },
        {
          localPreview: {
            companyId: "comp_gangniaga_hq",
            databaseUrl:
              "postgresql://u:p@evil.example:5432/prod#@127.0.0.1:55439/gn_local_preview",
          },
        },
      ),
    ).rejects.toMatchObject({
      reason: "unverified_authority",
      status: 403,
    });

    await expect(
      resolveAccessContext(
        DEV_ACTOR,
        { kind: "company", companyId: "comp_other" },
        {
          localPreview: {
            companyId: "comp_gangniaga_hq",
            databaseUrl: VALID_PREVIEW_URL,
          },
        },
      ),
    ).rejects.toMatchObject({
      reason: "unverified_authority",
      status: 403,
    });
  });
});

describe("Seeder collision & provenance protection (Finding 2)", () => {
  let sql: Sql;
  const userOwnedId = `test-user-owner-${crypto.randomUUID().slice(0, 8)}`;
  const customBotId = `test-seed-bot-${crypto.randomUUID().slice(0, 8)}`;

  beforeAll(async () => {
    sql = postgres(testDatabaseUrl(), { max: 2, onnotice: () => {} });
    await sql`
      INSERT INTO users (id, email, name, email_verified)
      VALUES
        (${userOwnedId}, ${`${userOwnedId}@example.test`}, 'Custom Bot Owner', true),
        (${TEAM_OWNER_ID}, 'nadia-test@gangniaga.my', 'Nadia Test', true)
      ON CONFLICT (id) DO NOTHING
    `;
  });

  afterAll(async () => {
    await sql`DELETE FROM agent_profiles WHERE agent_id = ${customBotId}`;
    await sql`DELETE FROM agents WHERE id = ${customBotId}`;
    await sql`DELETE FROM users WHERE id = ${userOwnedId}`;
    await sql.end({ timeout: 5 });
  });

  test("refuses canonical package collision instead of deleting or re-owning user-created canonical agent", async () => {
    await expect(
      sql.begin(async (tx) => {
        const trx = tx as unknown as Sql;
        await trx`DELETE FROM agent_profiles WHERE agent_id = 'general-assistant'`;
        await trx`DELETE FROM agents WHERE id = 'general-assistant'`;
        await trx`
          INSERT INTO agents (id, name, type, configuration, package_id)
          VALUES ('general-assistant', 'User Custom General Assistant', 'built_in', '{"custom":true}'::jsonb, NULL)
        `;

        await assertNoUnownedCanonicalCollisions(trx);
      }),
    ).rejects.toBeInstanceOf(SeedCollisionError);
  });

  test("refuses to overwrite existing bot without seed provenance, and updates cleanly when provenance matches", async () => {
    // 1. Insert user-created bot without seedProvenance
    await sql`
      INSERT INTO agents (id, name, type, configuration)
      VALUES (${customBotId}, 'User Custom Bot', 'built_in', '{"custom":true}'::jsonb)
    `;
    await sql`
      INSERT INTO agent_profiles (agent_id, owner_user_id, title, role_description, avatar_seed, visibility, isolated)
      VALUES (${customBotId}, ${userOwnedId}, 'User Title', 'User Role', ${customBotId}, 'private', false)
    `;

    await expect(
      upsertProvenanceSeededBot(sql, {
        id: customBotId,
        name: "Seeded Replacement",
        title: "Seeded Title",
        roleDescription: "Seeded Role",
        avatarSeed: customBotId,
      }),
    ).rejects.toBeInstanceOf(SeedCollisionError);

    // Verify user's bot & profile remain completely untouched
    const [untouchedProfile] = await sql<
      { owner_user_id: string | null; visibility: string; title: string }[]
    >`
      SELECT owner_user_id, visibility, title FROM agent_profiles WHERE agent_id = ${customBotId}
    `;
    expect(untouchedProfile).toEqual({
      owner_user_id: userOwnedId,
      visibility: "private",
      title: "User Title",
    });

    // 2. Clean user row, then seed with provenance and verify idempotent re-run succeeds
    await sql`DELETE FROM agent_profiles WHERE agent_id = ${customBotId}`;
    await sql`DELETE FROM agents WHERE id = ${customBotId}`;

    await upsertProvenanceSeededBot(sql, {
      id: customBotId,
      name: "Seeded Bot v1",
      title: "Seeded Title v1",
      roleDescription: "Seeded Role v1",
      avatarSeed: customBotId,
    });
    await upsertProvenanceSeededBot(sql, {
      id: customBotId,
      name: "Seeded Bot v2",
      title: "Seeded Title v2",
      roleDescription: "Seeded Role v2",
      avatarSeed: customBotId,
    });

    const [seededAgent] = await sql<
      { name: string; provenance: string | null }[]
    >`
      SELECT name, configuration->>'seedProvenance' AS provenance
      FROM agents WHERE id = ${customBotId}
    `;
    expect(seededAgent).toEqual({
      name: "Seeded Bot v2",
      provenance: SEED_PROVENANCE,
    });
  });
});
