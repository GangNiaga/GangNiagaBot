import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { sql } from "drizzle-orm";
import type { Database } from "../../src/db/client";
import {
  agentPreferences,
  agentProfiles,
  agents,
  channelAgents,
  channelMemberships,
  channels,
  deploymentPackages,
  intelligenceChannelMappings,
  pluginGrants,
  recorderConnectCodes,
  recorderConnections,
  recorderTrajectoryBindings,
  teamBotAssignments,
  teamBotAudience,
  teamBotPublications,
  userInstructions,
  userRoles,
  users,
} from "../../src/db/schema";
import { agentType, role } from "../../src/db/schema/core";
import { agentVisibility } from "../../src/db/schema/coworker";
import { testDatabaseUrl } from "./database";

/** Isolated organization-store fixture only; this does not certify the production migration chain. */
export async function ensureOrganizationTestSchema(
  database: Database,
): Promise<void> {
  const url = new URL(testDatabaseUrl());
  if (!/(?:^|_)test(?:_|$)/.test(url.pathname.slice(1)))
    throw new Error(
      "Organization fixtures require an explicitly named test database.",
    );
  await database.transaction(async (transaction) => {
    await transaction.execute(sql`select pg_advisory_xact_lock(1834821741)`);
    const existing = await transaction.execute(
      sql`select to_regclass('public.users') as present`,
    );
    if (existing[0]?.present) return;
    const schema = {
      agents,
      agentProfiles,
      agentPreferences,
      channels,
      channelAgents,
      channelMemberships,
      deploymentPackages,
      intelligenceChannelMappings,
      pluginGrants,
      recorderConnectCodes,
      recorderConnections,
      recorderTrajectoryBindings,
      teamBotAssignments,
      teamBotAudience,
      teamBotPublications,
      userInstructions,
      userRoles,
      users,
      agentType,
      agentVisibility,
      role,
    };
    const statements = await generateMigration(
      generateDrizzleJson({}),
      generateDrizzleJson(schema),
    );
    for (const statement of statements)
      await transaction.execute(sql.raw(statement));
  });
}
