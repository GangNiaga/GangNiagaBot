/**
 * Idempotent local preview seeder strictly guarded for postgresql://127.0.0.1:55439/gn_local_preview.
 *
 * Safety invariants:
 * 1. Requires `LOCAL_PREVIEW_DATABASE_URL` explicitly (never falls back to ambient `DATABASE_URL`)
 *    and validates protocol, exact hostname (`127.0.0.1`), exact port (`55439`), exact database
 *    pathname (`/gn_local_preview`), and absence of URL fragments (`#...`).
 * 2. Never deletes or overwrites canonical tenant-package agents (`general-assistant`,
 *    `finance-specialist`, `knowledge`, `risk-analyst`). If a user-created or user-owned record
 *    collides on those IDs, seeding fails with `SeedCollisionError` rather than deleting or
 *    re-owning existing data.
 * 3. Seeded extra coworkers carry explicit `configuration.seedProvenance = SEED_PROVENANCE` and
 *    refuse to overwrite any existing agent/profile lacking that provenance marker.
 */
import postgres, { type Sql } from "postgres";
import { assertLocalPreviewDatabaseUrl } from "../src/db/local-preview-guard";

export const PREVIEW_COMPANY_ID = "comp_gangniaga_hq";
export const DEV_USER_ID = "dev-local-user";
export const TEAM_OWNER_ID = "team-lead-gangniaga";
export const OPS_CHANNEL_ID = "channel_gn_ops_hq";
export const OPS_THREAD_ID = "thread_gn_ops_hq_001";
export const SEED_PROVENANCE = "gn_local_preview_seed_v1";

export const CANONICAL_PACKAGE_AGENT_IDS = [
  "general-assistant",
  "finance-specialist",
  "knowledge",
  "risk-analyst",
] as const;

export class SeedCollisionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SeedCollisionError";
  }
}

export type SeedBotSpec = {
  id: string;
  name: string;
  title: string;
  roleDescription: string;
  avatarSeed: string;
};

export function resolveSeederDatabaseUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  const raw = env.LOCAL_PREVIEW_DATABASE_URL;
  if (!raw || raw.trim().length === 0) {
    throw new Error(
      "Refusing local preview operation: LOCAL_PREVIEW_DATABASE_URL must be explicitly set (ambient DATABASE_URL fallback is disabled).",
    );
  }
  assertLocalPreviewDatabaseUrl(raw, "LOCAL_PREVIEW_DATABASE_URL");
  return raw;
}

export async function assertNoUnownedCanonicalCollisions(
  sql: Sql,
): Promise<void> {
  const unownedAgents = await sql<
    { id: string; package_id: string | null }[]
  >`
    SELECT id, package_id
    FROM agents
    WHERE id IN ${sql(CANONICAL_PACKAGE_AGENT_IDS)}
      AND package_id IS NULL
  `;
  if (unownedAgents.length > 0) {
    const ids = unownedAgents.map((row) => row.id).join(", ");
    throw new SeedCollisionError(
      `Refusing to seed: canonical tenant-package agent ID(s) [${ids}] exist with package_id IS NULL (user-created collision).`,
    );
  }

  const userOwnedProfiles = await sql<
    { agent_id: string; owner_user_id: string | null }[]
  >`
    SELECT agent_id, owner_user_id
    FROM agent_profiles
    WHERE agent_id IN ${sql(CANONICAL_PACKAGE_AGENT_IDS)}
      AND owner_user_id IS NOT NULL
  `;
  if (userOwnedProfiles.length > 0) {
    const ids = userOwnedProfiles.map((row) => row.agent_id).join(", ");
    throw new SeedCollisionError(
      `Refusing to seed: canonical tenant-package profile(s) [${ids}] belong to a user owner (${userOwnedProfiles[0]?.owner_user_id}).`,
    );
  }
}

export async function upsertProvenanceSeededBot(
  sql: Sql,
  bot: SeedBotSpec,
): Promise<void> {
  const existingAgents = await sql<
    {
      id: string;
      package_id: string | null;
      configuration: Record<string, unknown> | null;
    }[]
  >`
    SELECT id, package_id, configuration
    FROM agents
    WHERE id = ${bot.id}
  `;

  const existingAgent = existingAgents[0];
  if (existingAgent) {
    if (existingAgent.package_id !== null) {
      throw new SeedCollisionError(
        `Refusing to overwrite packaged agent "${bot.id}" (package_id=${existingAgent.package_id}).`,
      );
    }
    const provenance = existingAgent.configuration?.seedProvenance;
    if (provenance !== SEED_PROVENANCE) {
      throw new SeedCollisionError(
        `Refusing to overwrite existing agent "${bot.id}" without seed provenance "${SEED_PROVENANCE}".`,
      );
    }
  }

  const existingProfiles = await sql<
    { agent_id: string; owner_user_id: string | null }[]
  >`
    SELECT agent_id, owner_user_id
    FROM agent_profiles
    WHERE agent_id = ${bot.id}
  `;
  const existingProfile = existingProfiles[0];
  if (existingProfile) {
    if (!existingAgent) {
      throw new SeedCollisionError(
        `Refusing to overwrite orphan profile "${bot.id}" without matching seeded agent provenance.`,
      );
    }
    if (existingProfile.owner_user_id !== TEAM_OWNER_ID) {
      throw new SeedCollisionError(
        `Refusing to overwrite profile "${bot.id}" owned by "${existingProfile.owner_user_id ?? "package"}" (expected "${TEAM_OWNER_ID}").`,
      );
    }
  }

  const configPayload = {
    instructions: bot.roleDescription,
    builtIn: true,
    seedProvenance: SEED_PROVENANCE,
  };

  const updatedAgents = await sql<{ id: string }[]>`
    INSERT INTO agents (id, name, type, configuration)
    VALUES (
      ${bot.id},
      ${bot.name},
      'built_in',
      ${sql.json(configPayload)}
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      configuration = EXCLUDED.configuration,
      updated_at = NOW()
    WHERE agents.package_id IS NULL
      AND agents.configuration->>'seedProvenance' = ${SEED_PROVENANCE}
    RETURNING id
  `;
  if (updatedAgents.length === 0) {
    throw new SeedCollisionError(
      `Conditional provenance upsert rejected for agent "${bot.id}".`,
    );
  }

  const updatedProfiles = await sql<{ agent_id: string }[]>`
    INSERT INTO agent_profiles (agent_id, owner_user_id, title, role_description, avatar_seed, visibility, isolated)
    VALUES (
      ${bot.id},
      ${TEAM_OWNER_ID},
      ${bot.title},
      ${bot.roleDescription},
      ${bot.avatarSeed},
      'public',
      false
    )
    ON CONFLICT (agent_id) DO UPDATE SET
      title = EXCLUDED.title,
      role_description = EXCLUDED.role_description,
      visibility = 'public',
      updated_at = NOW()
    WHERE agent_profiles.owner_user_id = ${TEAM_OWNER_ID}
    RETURNING agent_id
  `;
  if (updatedProfiles.length === 0) {
    throw new SeedCollisionError(
      `Conditional provenance upsert rejected for profile "${bot.id}".`,
    );
  }
}

export async function runLocalPreviewSeed(sql: Sql): Promise<{
  ok: true;
  companyId: string;
  seeded: Record<string, number>;
}> {
  // 1. Verify canonical package agent IDs have no user-created or user-owned collisions
  await assertNoUnownedCanonicalCollisions(sql);

  // 2. Seed local preview admin & teammate
  await sql`
    INSERT INTO users (id, email, name, email_verified, onboarding_step, onboarding_completed_at, preferences)
    VALUES
      (${DEV_USER_ID}, 'dev@openbot.local', 'Bo (GangNiaga Owner)', true, 4, NOW(), '{"skin":"openbot","proactive":"on","messageListEmphasis":"thread","selfHostBannerDismissed":true,"profileNameSet":true}'::jsonb),
      (${TEAM_OWNER_ID}, 'nadia@gangniaga.my', 'Nadia (Operasi GangNiaga)', true, 4, NOW(), '{"skin":"openbot","proactive":"on","messageListEmphasis":"thread","selfHostBannerDismissed":true,"profileNameSet":true}'::jsonb)
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      onboarding_completed_at = COALESCE(users.onboarding_completed_at, EXCLUDED.onboarding_completed_at),
      updated_at = NOW()
  `;

  // 3. Seed 2 shared team coworkers with explicit seed provenance
  const extraTeamBots: SeedBotSpec[] = [
    {
      id: "sales-crm-coordinator",
      name: "Penyelaras Jualan & CRM B2B",
      title: "Susulan Pelanggan & Sebut Harga",
      roleDescription:
        "Urus profil pelanggan korporat, semak rekod pendua CRM, dan sediakan draf sebut harga serta susulan invois.",
      avatarSeed: "sales-crm-coordinator",
    },
    {
      id: "supply-chain-coordinator",
      name: "Penyelaras Logistik & Inventori",
      title: "SLA Penghantaran & Stok Gudang",
      roleDescription:
        "Pantau penghantaran rakan logistik, jadualkan pesanan semula stok minimum, dan sahkan dokumen penerimaan.",
      avatarSeed: "supply-chain-coordinator",
    },
  ];

  for (const bot of extraTeamBots) {
    await upsertProvenanceSeededBot(sql, bot);
  }

  // 4. Ensure an active HQ operations channel exists for routines & goals
  await sql`
    INSERT INTO channels (id, name, description, title, summary, opening, last_message, last_message_at, last_message_agent_id)
    VALUES (
      ${OPS_CHANNEL_ID},
      'Bilik Gerakan Operasi GangNiaga',
      'Saluran utama laporan eksekutif harian, kutipan B2B, dan pemantauan margin.',
      'Bilik Gerakan Operasi GangNiaga',
      'Taklimat operasi & kutipan harian syarikat',
      'Semak status operasi dan kutipan B2B hari ini',
      'Ringkasan pagi sedia: 2 transaksi lejar B2B disahkan (RM 3,289.00), 5 akaun pelanggan aktif, dan 2 aliran kerja automasi berjalan lancar.',
      NOW(),
      'sales-crm-coordinator'
    )
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title,
      last_message = EXCLUDED.last_message,
      last_message_agent_id = EXCLUDED.last_message_agent_id,
      updated_at = NOW()
    WHERE channels.package_id IS NULL
  `;

  await sql`
    INSERT INTO channel_memberships (channel_id, user_id, pinned_at, last_read_at)
    VALUES (${OPS_CHANNEL_ID}, ${DEV_USER_ID}, NOW(), NOW())
    ON CONFLICT (channel_id, user_id) DO NOTHING
  `;

  await sql`
    INSERT INTO channel_agents (channel_id, agent_id)
    VALUES
      (${OPS_CHANNEL_ID}, 'sales-crm-coordinator'),
      (${OPS_CHANNEL_ID}, 'supply-chain-coordinator')
    ON CONFLICT (channel_id, agent_id) DO NOTHING
  `;

  await sql`
    INSERT INTO intelligence_channel_mappings (user_id, channel_id, thread_id)
    VALUES (${DEV_USER_ID}, ${OPS_CHANNEL_ID}, ${OPS_THREAD_ID})
    ON CONFLICT (user_id, channel_id) DO NOTHING
  `;

  // 5. Seed B2B Customers under comp_gangniaga_hq with seed provenance metadata
  const customerRows = [
    {
      id: "22222222-1111-4222-8333-000000000101",
      name: "Syarikat Mega Niaga Sdn Bhd",
      email: "akaun@meganiaga.my",
      status: "active",
      tags: ["enterprise", "b2b", "klang-valley"],
      notes:
        "Pelanggan korporat langganan tahunan; pembayaran melalui DuitNow QR & FPX.",
    },
    {
      id: "22222222-1111-4222-8333-000000000102",
      name: "Koperasi Usahawan Selangor Berhad",
      email: "kewangan@kuselangor.org.my",
      status: "active",
      tags: ["cooperative", "duitnow-qr", "vip"],
      notes:
        "25 akaun rakan sekerja AI aktif untuk unit kewangan dan perolehan.",
    },
    {
      id: "22222222-1111-4222-8333-000000000103",
      name: "Teras Logistik Nusantara Sdn Bhd",
      email: "billing@teraslogistik.my",
      status: "active",
      tags: ["logistics", "stripe-b2b", "fleet"],
      notes: "Integrasi penghantaran & pengesahan invois pod automatik.",
    },
    {
      id: "22222222-1111-4222-8333-000000000104",
      name: "Warisan Dagang Borneo Enterprise",
      email: "admin@warisandagang.my",
      status: "onboarding",
      tags: ["sme", "sabah-sarawak", "fpx"],
      notes: "Dalam fasa penyediaan SOP inventori dan katalog produk.",
    },
    {
      id: "22222222-1111-4222-8333-000000000105",
      name: "Mega Niaga Trading (Cawangan Shah Alam)",
      email: "cawangan@meganiaga.my",
      status: "lead",
      tags: ["branch", "review-merge"],
      notes:
        "Rekod cawangan berkaitan Syarikat Mega Niaga Sdn Bhd untuk semakan penggabungan.",
    },
  ];

  for (const c of customerRows) {
    await sql`
      INSERT INTO customers (id, company_id, name, email, status, tags, notes, metadata)
      VALUES (
        ${c.id}::uuid,
        ${PREVIEW_COMPANY_ID},
        ${c.name},
        ${c.email},
        ${c.status},
        ${c.tags},
        ${c.notes},
        ${sql.json({ seedProvenance: SEED_PROVENANCE })}
      )
      ON CONFLICT (company_id, email) DO UPDATE SET
        name = EXCLUDED.name,
        status = EXCLUDED.status,
        tags = EXCLUDED.tags,
        notes = EXCLUDED.notes,
        metadata = EXCLUDED.metadata,
        updated_at = NOW()
      WHERE customers.metadata->>'seedProvenance' = ${SEED_PROVENANCE}
    `;
  }

  // 6. Seed settled B2B Payment Transactions in minor units (MYR sen)
  await sql`
    INSERT INTO payment_transactions (
      id, company_id, gateway, gateway_txn_id, idempotency_key,
      amount, amount_unit, currency, status, customer_email, customer_name, metadata, paid_at
    )
    VALUES
      (
        '11111111-2222-4333-8444-555555555501'::uuid,
        ${PREVIEW_COMPANY_ID},
        'duitnow_qr',
        'DNQR-20261127-0001',
        'idem-preview-dnqr-0001',
        29900,
        'minor',
        'MYR',
        'paid',
        'akaun@meganiaga.my',
        'Syarikat Mega Niaga Sdn Bhd',
        '{"source":"customer-sale","invoiceNo":"INV-GN-2026-089","seedProvenance":"gn_local_preview_seed_v1"}'::jsonb,
        NOW()
      ),
      (
        '11111111-2222-4333-8444-555555555502'::uuid,
        ${PREVIEW_COMPANY_ID},
        'stripe',
        'pi_preview_gangniaga_0002',
        'idem-preview-stripe-0002',
        299000,
        'minor',
        'MYR',
        'paid',
        'billing@teraslogistik.my',
        'Teras Logistik Nusantara Sdn Bhd',
        '{"source":"customer-sale","invoiceNo":"INV-GN-2026-090","seedProvenance":"gn_local_preview_seed_v1"}'::jsonb,
        NOW()
      )
    ON CONFLICT (idempotency_key) DO NOTHING
  `;

  // 7. Seed Library Folders, Favorites, and Recent
  const folders = [
    {
      id: "33333333-2222-4333-8444-000000000201",
      name: "SOP Operasi & Kewangan 2026",
      ownerScope: "company",
      resourceRefId: `lib-root-company-${PREVIEW_COMPANY_ID}`,
    },
    {
      id: "33333333-2222-4333-8444-000000000202",
      name: "Invois & Penyata Kutipan B2B",
      ownerScope: "company",
      resourceRefId: `lib-root-company-${PREVIEW_COMPANY_ID}`,
    },
    {
      id: "33333333-2222-4333-8444-000000000203",
      name: "Kontrak Pembekal & SLA Logistik",
      ownerScope: "company",
      resourceRefId: `lib-root-company-${PREVIEW_COMPANY_ID}`,
    },
    {
      id: "33333333-2222-4333-8444-000000000204",
      name: "Katalog Kempen & Analisis Margin SKU",
      ownerScope: "company",
      resourceRefId: `lib-root-company-${PREVIEW_COMPANY_ID}`,
    },
    {
      id: "33333333-2222-4333-8444-000000000205",
      name: "Nota Eksekutif & Draf Peribadi",
      ownerScope: "personal",
      resourceRefId: `lib-root-${DEV_USER_ID}`,
    },
  ];

  for (const f of folders) {
    await sql`
      INSERT INTO library_folders (id, name, owner_scope, resource_ref_id, revision)
      VALUES (${f.id}::uuid, ${f.name}, ${f.ownerScope}, ${f.resourceRefId}, 1)
      ON CONFLICT (id) DO NOTHING
    `;
  }

  for (const scopedUser of [
    `company:${PREVIEW_COMPANY_ID}`,
    `personal:${DEV_USER_ID}`,
  ]) {
    await sql`
      INSERT INTO library_favorites (user_id, resource_ref_id)
      VALUES
        (${scopedUser}, 'SOP-Kutipan-DuitNow-B2B-v2.pdf'),
        (${scopedUser}, 'Jadual-Margin-SKU-Q4-2026.xlsx')
      ON CONFLICT (user_id, resource_ref_id) DO NOTHING
    `;
    await sql`
      INSERT INTO library_recent (user_id, resource_ref_id)
      VALUES
        (${scopedUser}, 'INV-GN-2026-089-MegaNiaga.pdf'),
        (${scopedUser}, 'SLA-Teras-Logistik-2026.pdf')
      ON CONFLICT (user_id, resource_ref_id) DO NOTHING
    `;
  }

  // 8. Seed Visual Workflows in Automation Hub
  const wf1Graph = JSON.stringify({
    nodes: [
      {
        id: "n-scan",
        kind: "tool",
        label: "Ekstrak Medan Invois PDF",
        config: { tool: "document_extract_fields", source: "library" },
      },
      {
        id: "n-threshold",
        kind: "condition",
        label: "Jumlah > RM 5,000?",
        config: { expression: "amount_myr > 5000" },
      },
      {
        id: "n-approve",
        kind: "approval",
        label: "Kelulusan Pengurus Kewangan",
        config: { approverRole: "admin", channel: OPS_CHANNEL_ID },
      },
    ],
    edges: [
      { id: "e-1", from: "n-scan", to: "n-threshold" },
      { id: "e-2", from: "n-threshold", to: "n-approve", branch: "true" },
    ],
  });

  const wf2Graph = JSON.stringify({
    nodes: [
      {
        id: "n-roas",
        kind: "tool",
        label: "Kira Margin & Break-Even ROAS",
        config: { tool: "commerce_analyze_margin" },
      },
      {
        id: "n-alert",
        kind: "approval",
        label: "Sahkan Pelarasan Kempen",
        config: { approverRole: "admin" },
      },
    ],
    edges: [{ id: "e-roas-1", from: "n-roas", to: "n-alert" }],
  });

  const workflows = [
    {
      id: "wf-b2b-invoice-audit",
      name: "Semakan & Kelulusan Invois B2B Harian",
      description:
        "Ekstrak butiran invois pembekal, semak had RM 5,000, dan hantar permohonan kelulusan ke Bilik Gerakan.",
      graph: wf1Graph,
    },
    {
      id: "wf-margin-guard",
      name: "Pemantauan Ketirisan Margin & ROAS Kempen",
      description:
        "Audit margin bersih SKU utama setiap hari dan tahan kempen di bawah sasaran ROAS.",
      graph: wf2Graph,
    },
  ];

  for (const wf of workflows) {
    await sql`
      INSERT INTO workflow (id, owner_user_id, name, description, current_revision, status)
      VALUES (${wf.id}, ${DEV_USER_ID}, ${wf.name}, ${wf.description}, 1, 'active')
      ON CONFLICT (id) DO NOTHING
    `;
    await sql`
      INSERT INTO workflow_revision (id, workflow_id, version, graph, description, created_by, status)
      VALUES (
        ${`${wf.id}-rev-1`},
        ${wf.id},
        1,
        ${wf.graph},
        'Versi permulaan GangNiaga operasi B2B',
        ${DEV_USER_ID},
        'active'
      )
      ON CONFLICT (workflow_id, version) DO NOTHING
    `;
  }

  // 9. Seed Goals (Responsibilities) & Scheduled Routines
  await sql`
    INSERT INTO responsibilities (
      id, owner_user_id, agent_id, channel_id, thread_id,
      title, instruction, success_criteria, status, progress, last_result, recurring
    )
    VALUES
      (
        'goal-b2b-collections',
        ${DEV_USER_ID},
        'sales-crm-coordinator',
        ${OPS_CHANNEL_ID},
        ${OPS_THREAD_ID},
        'Pantau Kutipan Invois B2B & Padanan DuitNow QR',
        'Semak transaksi baharu dalam payment_transactions dan maklumkan invois tertunggak melebihi 7 hari.',
        'Semua kutipan harian dipadankan dengan pelanggan tanpa percanggahan lejar.',
        'active',
        '2 transaksi berjumlah RM 3,289.00 disahkan minggu ini.',
        'Syarikat Mega Niaga (RM 299.00) & Teras Logistik (RM 2,990.00) selesai dipadankan.',
        true
      ),
      (
        'goal-sku-margin-health',
        ${DEV_USER_ID},
        'supply-chain-coordinator',
        ${OPS_CHANNEL_ID},
        ${OPS_THREAD_ID},
        'Kawal Margin Bersih SKU >= 25% & SLA Stok',
        'Imbas senarai harga promosi dan stok gudang untuk elak jualan di bawah margin keselamatan.',
        'Tiada SKU aktif dijual di bawah paras margin keselamatan.',
        'active',
        'Semua SKU utama berada pada julat margin 28%–42%.',
        'Tiada ketirisan margin dikesan pada semakan terakhir.',
        true
      )
    ON CONFLICT (id) DO NOTHING
  `;

  await sql`
    INSERT INTO routines (
      id, owner_user_id, agent_id, channel_id, goal_id,
      title, instruction, cron, timezone, enabled, next_run_at
    )
    VALUES
      (
        'rtn-morning-briefing',
        ${DEV_USER_ID},
        'sales-crm-coordinator',
        ${OPS_CHANNEL_ID},
        'goal-b2b-collections',
        'Taklimat Eksekutif Pagi (8:30 AM)',
        'Sediakan ringkasan kutipan B2B semalam, tugasan tertunggak, dan status jadual harian.',
        '30 8 * * 1-5',
        'Asia/Kuala_Lumpur',
        true,
        NOW() + INTERVAL '18 hours'
      ),
      (
        'rtn-friday-ledger-audit',
        ${DEV_USER_ID},
        'sales-crm-coordinator',
        ${OPS_CHANNEL_ID},
        'goal-b2b-collections',
        'Audit Mingguan Lejar DuitNow & Stripe (Jumaat 5:00 PM)',
        'Jalankan semakan penuh lejar payment_transactions dan senaraikan invois belum jelas.',
        '0 17 * * 5',
        'Asia/Kuala_Lumpur',
        true,
        NOW() + INTERVAL '2 days'
      ),
      (
        'rtn-margin-watch',
        ${DEV_USER_ID},
        'supply-chain-coordinator',
        ${OPS_CHANNEL_ID},
        'goal-sku-margin-health',
        'Imbasan Harian Margin SKU & SLA Logistik',
        'Periksa prestasi ROAS kempen aktif dan laporkan sebarang anomali kos iklan atau penghantaran.',
        '0 12 * * *',
        'Asia/Kuala_Lumpur',
        true,
        NOW() + INTERVAL '6 hours'
      )
    ON CONFLICT (id) DO NOTHING
  `;

  return {
    ok: true,
    companyId: PREVIEW_COMPANY_ID,
    seeded: {
      extraTeamBots: extraTeamBots.length,
      customers: customerRows.length,
      payments: 2,
      libraryFolders: folders.length,
      workflows: workflows.length,
      goals: 2,
      routines: 3,
    },
  };
}

export async function main() {
  let targetUrl: string;
  try {
    targetUrl = resolveSeederDatabaseUrl(process.env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(2);
  }

  const sql = postgres(targetUrl, { max: 1, onnotice: () => {} });
  try {
    const result = await runLocalPreviewSeed(sql);
    console.log(JSON.stringify(result));
  } finally {
    await sql.end({ timeout: 5 });
  }
}

if (import.meta.main) {
  await main();
}
