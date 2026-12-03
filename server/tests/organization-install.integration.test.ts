import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq, inArray } from "drizzle-orm";
import { OPENBOT_HARNESS_NAME } from "@openbot/shared/harnesses";
import { createAgentProfileStore } from "../src/agents/profile-store";
import { createChannelStore } from "../src/channels/routes";
import { createThreadIdentity } from "../src/channels/thread-identity";
import { createDatabase } from "../src/db/client";
import {
  agentProfiles,
  agents,
  channelAgents,
  channelMemberships,
  channels,
  deploymentPackages,
  pluginGrants,
  users,
} from "../src/db/schema";
import { organizationIdentity } from "../src/organizations/identity";
import { createOrganizationService } from "../src/organizations/service";
import { TEST_POOL, testDatabaseUrl } from "./support/database";
import { ensureOrganizationTestSchema } from "./support/organization-database";

const enabled = Boolean(process.env.TEST_DATABASE_URL);
describe.skipIf(!enabled)(
  "organization additive install (dedicated PostgreSQL)",
  () => {
    const database = enabled
      ? createDatabase(testDatabaseUrl(), TEST_POOL)
      : undefined;
    const ownerId = `organization-test-${crypto.randomUUID()}`;
    const foreignId = `organization-test-${crypto.randomUUID()}`;
    const deploymentId = `organization-test-${crypto.randomUUID()}`;
    const actor = { id: ownerId, role: "admin" as const };
    const botIds: string[] = [];
    const channelIds: string[] = [];
    const packageIds: string[] = [];
    const input = {
      templateId: "my-sme" as const,
      companyName: "Kedai Test",
      language: "bm" as const,
      organizationKey: "test",
      roleKeys: ["coordinator", "sales"] as const,
      existingRoleBindings: {},
      createDepartmentConversations: true,
    };
    beforeAll(async () => {
      if (!database) return;
      await ensureOrganizationTestSchema(database);
      await database.insert(users).values([
        { id: ownerId, email: `${ownerId}@example.test`, name: "Test" },
        { id: foreignId, email: `${foreignId}@example.test`, name: "Foreign" },
      ]);
    });
    function setup() {
      if (!database) throw new Error("Dedicated test database required");
      const profiles = createAgentProfileStore(database, undefined);
      const channelStore = createChannelStore(
        database,
        profiles,
        createThreadIdentity(deploymentId),
      );
      return {
        database,
        profiles,
        service: createOrganizationService({
          database,
          profiles,
          channels: channelStore,
          deploymentId,
        }),
      };
    }
    afterAll(async () => {
      if (!database) return;
      if (channelIds.length)
        await database.delete(channels).where(inArray(channels.id, channelIds));
      if (botIds.length)
        await database.delete(agents).where(inArray(agents.id, botIds));
      if (packageIds.length)
        await database
          .delete(deploymentPackages)
          .where(inArray(deploymentPackages.id, packageIds));
      await database
        .delete(users)
        .where(inArray(users.id, [ownerId, foreignId]));
      await database.$client.close();
    });
    test("concurrent replay preserves edits and creates explicit owner-only channels and scoped grants", async () => {
      const { database, profiles, service } = setup();
      const identity = organizationIdentity(
        deploymentId,
        ownerId,
        input.organizationKey,
      );
      botIds.push(identity.roleId("coordinator"), identity.roleId("sales"));
      channelIds.push(
        identity.channelId("management"),
        identity.channelId("commercial"),
      );
      const before = await service.preview(actor, {
        ...input,
        roleKeys: [...input.roleKeys],
      });
      expect(before.roles.every((role) => role.state === "created")).toBe(true);
      const [first, replay] = await Promise.all([
        service.install(actor, { ...input, roleKeys: [...input.roleKeys] }),
        service.install(actor, { ...input, roleKeys: [...input.roleKeys] }),
      ]);
      expect(first.roles.map((r) => r.botId)).toEqual(
        replay.roles.map((r) => r.botId),
      );
      const sales = await profiles.get(actor, identity.roleId("sales"));
      expect(sales?.visibility).toBe("private");
      if (!sales) throw new Error("sales missing");
      await profiles.update(actor, sales.id, {
        name: "Custom Sales",
        title: "Custom",
        roleDescription: "Keep my custom instructions",
        visibility: "private",
      });
      const again = await service.install(actor, {
        ...input,
        roleKeys: [...input.roleKeys],
      });
      expect(again.roles.find((role) => role.roleKey === "sales")?.state).toBe(
        "preserved",
      );
      expect((await profiles.get(actor, sales.id))?.roleDescription).toBe(
        "Keep my custom instructions",
      );
      const memberships = await database
        .select()
        .from(channelMemberships)
        .where(inArray(channelMemberships.channelId, channelIds));
      expect(memberships).toHaveLength(2);
      expect(memberships.every((row) => row.userId === ownerId)).toBe(true);
      const grants = await database
        .select()
        .from(pluginGrants)
        .where(eq(pluginGrants.agentId, identity.roleId("coordinator")));
      expect(grants.map((grant) => [grant.kind, grant.ref])).toEqual([
        ["bot", sales.id],
      ]);
      const snapshot = await database
        .select()
        .from(agents)
        .where(inArray(agents.id, [sales.id, identity.roleId("coordinator")]));
      await database
        .delete(pluginGrants)
        .where(eq(pluginGrants.agentId, identity.roleId("coordinator")));
      const replayWithoutGrant = await service.install(actor, {
        ...input,
        roleKeys: [...input.roleKeys],
      });
      expect(replayWithoutGrant.delegationGrants).toHaveLength(0);
      expect(
        await database
          .select()
          .from(pluginGrants)
          .where(eq(pluginGrants.agentId, identity.roleId("coordinator"))),
      ).toHaveLength(0);
      expect(
        await database
          .select()
          .from(agents)
          .where(
            inArray(agents.id, [sales.id, identity.roleId("coordinator")]),
          ),
      ).toEqual(snapshot);
      await profiles.softDelete(actor, sales.id);
      const tombstone = await service.install(actor, {
        ...input,
        roleKeys: [...input.roleKeys],
      });
      expect(
        tombstone.roles.find((role) => role.roleKey === "sales")?.state,
      ).toBe("needs-replacement");
      expect(
        (
          await database
            .select()
            .from(agentProfiles)
            .where(eq(agentProfiles.agentId, sales.id))
        )[0]?.deletedAt,
      ).not.toBeNull();
      expect(
        (
          await database
            .select()
            .from(channelAgents)
            .where(inArray(channelAgents.channelId, channelIds))
        ).length,
      ).toBe(2);
    });
    test("refuses foreign provenance without adopting or changing the colliding Bot", async () => {
      const { database, service } = setup();
      const identity = organizationIdentity(deploymentId, ownerId, "collision");
      const badId = identity.roleId("finance");
      botIds.push(badId, identity.roleId("coordinator"));
      await database.insert(agents).values({
        id: badId,
        name: "Foreign",
        type: "built_in",
        configuration: { systemPrompt: "Foreign" },
      });
      await database.insert(agentProfiles).values({
        agentId: badId,
        ownerUserId: foreignId,
        title: "Foreign",
        roleDescription: "Foreign",
        avatarSeed: badId,
        visibility: "private",
      });
      await expect(
        service.install(actor, {
          ...input,
          roleKeys: ["coordinator", "finance"],
          organizationKey: "collision",
          createDepartmentConversations: false,
        }),
      ).rejects.toThrow("belongs");
      expect(
        await database
          .select()
          .from(agents)
          .where(eq(agents.id, identity.roleId("coordinator"))),
      ).toHaveLength(0);
      expect(
        (await database.select().from(agents).where(eq(agents.id, badId)))[0]
          ?.name,
      ).toBe("Foreign");
    });
    test("rolls back created Bots and conversations after a failure during channel creation", async () => {
      const { database, profiles } = setup();
      const channelStore = createChannelStore(
        database,
        profiles,
        createThreadIdentity(deploymentId),
      );
      const failingChannels = {
        ...channelStore,
        create: async (...args: Parameters<typeof channelStore.create>) => {
          await channelStore.create(...args);
          throw new Error("injected channel failure");
        },
      };
      const service = createOrganizationService({
        database,
        profiles,
        channels: failingChannels,
        deploymentId,
      });
      const identity = organizationIdentity(deploymentId, ownerId, "rollback");
      const ids = [identity.roleId("coordinator"), identity.roleId("sales")];
      botIds.push(...ids);
      channelIds.push(
        identity.channelId("management"),
        identity.channelId("commercial"),
      );
      await expect(
        service.install(actor, {
          ...input,
          organizationKey: "rollback",
          roleKeys: [...input.roleKeys],
        }),
      ).rejects.toThrow("injected channel failure");
      expect(
        await database.select().from(agents).where(inArray(agents.id, ids)),
      ).toHaveLength(0);
      expect(
        await database
          .select()
          .from(channels)
          .where(eq(channels.id, identity.channelId("management"))),
      ).toHaveLength(0);
    });
    test("reuses explicit owned/package bindings without editing them or expanding their grants", async () => {
      const { database, profiles, service } = setup();
      const coordinator = await profiles.create(actor, {
        name: "Existing Coordinator",
        title: "Original",
        roleDescription: "Original instructions",
        systemPrompt: "Original instructions",
        visibility: "private",
      });
      botIds.push(coordinator.id);
      const [pkg] = await database
        .insert(deploymentPackages)
        .values({
          tenantId: `organization-test-${crypto.randomUUID()}`,
          sourcePath: "test fixture",
          checksum: "test",
        })
        .returning();
      if (!pkg) throw new Error("Missing fixture package");
      packageIds.push(pkg.id);
      const financeId = `organization-test-${crypto.randomUUID()}`;
      botIds.push(financeId);
      await database.insert(agents).values({
        id: financeId,
        name: "Package Finance",
        type: "built_in",
        packageId: pkg.id,
        configuration: { systemPrompt: "Package instructions" },
      });
      await database.insert(agentProfiles).values({
        agentId: financeId,
        ownerUserId: null,
        title: "Finance",
        roleDescription: "Package description",
        avatarSeed: financeId,
        visibility: "public",
      });
      const snapshot = await database
        .select()
        .from(agents)
        .where(inArray(agents.id, [coordinator.id, financeId]));
      const identity = organizationIdentity(deploymentId, ownerId, "bindings");
      botIds.push(identity.roleId("marketing"));
      const boundInput = {
        ...input,
        organizationKey: "bindings",
        roleKeys: ["coordinator", "finance", "marketing"] as const,
        existingRoleBindings: {
          coordinator: coordinator.id,
          finance: financeId,
        },
        createDepartmentConversations: false,
      };
      const result = await service.install(actor, {
        ...boundInput,
        roleKeys: [...boundInput.roleKeys],
      });
      expect(result.roles.map((role) => role.state)).toEqual([
        "reused",
        "reused",
        "created",
      ]);
      expect(result.delegationGrants).toHaveLength(0);
      expect(
        await database
          .select()
          .from(pluginGrants)
          .where(eq(pluginGrants.agentId, coordinator.id)),
      ).toHaveLength(0);
      expect(
        await database
          .select()
          .from(agents)
          .where(inArray(agents.id, [coordinator.id, financeId])),
      ).toEqual(snapshot);
      const foreign = await profiles.create(
        { id: foreignId, role: "admin" },
        {
          name: "Foreign private",
          title: "Foreign",
          roleDescription: "Foreign instructions",
          systemPrompt: "Foreign instructions",
          visibility: "private",
        },
      );
      botIds.push(foreign.id);
      await expect(
        service.install(actor, {
          ...input,
          organizationKey: "foreign-binding",
          roleKeys: ["sales"],
          existingRoleBindings: { sales: foreign.id },
          createDepartmentConversations: false,
        }),
      ).rejects.toThrow("belongs");
    });
    test("installing twice creates no duplicate records and preserves configured rights and the default engine", async () => {
      const { database, profiles, service } = setup();
      const organizationKey = "twice-install";
      const identity = organizationIdentity(
        deploymentId,
        ownerId,
        organizationKey,
      );
      botIds.push(
        identity.roleId("coordinator"),
        identity.roleId("sales"),
        identity.roleId("finance"),
      );
      channelIds.push(
        identity.channelId("management"),
        identity.channelId("finance"),
        identity.channelId("commercial"),
      );
      const installInput = {
        ...input,
        organizationKey,
        roleKeys: [
          "coordinator" as const,
          "sales" as const,
          "finance" as const,
        ],
        createDepartmentConversations: true,
      };
      const before = await service.preview(actor, installInput);
      expect(before.roles.map((role) => role.state)).toEqual([
        "created",
        "created",
        "created",
      ]);
      const first = await service.install(actor, installInput);
      expect(first.roles.map((role) => role.state)).toEqual([
        "created",
        "created",
        "created",
      ]);
      expect(first.roles.map((role) => role.botId)).toEqual(
        first.roles.map((role) => identity.roleId(role.roleKey)),
      );
      const salesBefore = await profiles.get(actor, identity.roleId("sales"));
      if (!salesBefore) throw new Error("sales missing");
      // Default engine: installed Bots run on OpenBot with no external endpoint.
      expect(salesBefore.endpoint).toBeNull();
      expect(salesBefore.framework).toBe(OPENBOT_HARNESS_NAME);
      // No duplicate agent or channel records after the first install.
      const roleIds = [
        identity.roleId("coordinator"),
        identity.roleId("sales"),
        identity.roleId("finance"),
      ];
      const channelIdsForKey = [
        identity.channelId("management"),
        identity.channelId("finance"),
        identity.channelId("commercial"),
      ];
      const agentsBefore = await database
        .select({ id: agents.id })
        .from(agents)
        .where(inArray(agents.id, roleIds));
      expect(agentsBefore).toHaveLength(3);
      const channelsBefore = await database
        .select({ id: channels.id })
        .from(channels)
        .where(inArray(channels.id, channelIdsForKey));
      expect(channelsBefore).toHaveLength(3);
      // Preserve configured rights: customize the sales Bot, then replay.
      await profiles.update(actor, salesBefore.id, {
        name: "Custom Sales",
        title: "Custom",
        roleDescription: "Keep my custom instructions",
        visibility: "private",
      });
      const grantsBefore = await database
        .select()
        .from(pluginGrants)
        .where(eq(pluginGrants.agentId, identity.roleId("coordinator")));
      expect(grantsBefore).toHaveLength(2);
      expect(grantsBefore.map((grant) => grant.ref).sort()).toEqual(
        [identity.roleId("sales"), identity.roleId("finance")].sort(),
      );
      const replay = await service.install(actor, installInput);
      expect(replay.roles.map((role) => role.state)).toEqual([
        "preserved",
        "preserved",
        "preserved",
      ]);
      expect(replay.roles.map((role) => role.botId)).toEqual(
        first.roles.map((role) => role.botId),
      );
      // No duplicate records: agent and channel rows are unchanged by the replay.
      const agentsAfter = await database
        .select({ id: agents.id })
        .from(agents)
        .where(inArray(agents.id, roleIds));
      expect(agentsAfter).toHaveLength(3);
      expect(agentsAfter.map((row) => row.id).sort()).toEqual(
        agentsBefore.map((row) => row.id).sort(),
      );
      const channelsAfter = await database
        .select({ id: channels.id })
        .from(channels)
        .where(inArray(channels.id, channelIdsForKey));
      expect(channelsAfter).toHaveLength(3);
      expect(channelsAfter.map((row) => row.id).sort()).toEqual(
        channelsBefore.map((row) => row.id).sort(),
      );
      // Configured rights survive the replay unchanged.
      const salesAfter = await profiles.get(actor, identity.roleId("sales"));
      if (!salesAfter) throw new Error("sales missing after replay");
      expect(salesAfter.roleDescription).toBe("Keep my custom instructions");
      expect(salesAfter.name).toBe("Custom Sales");
      expect(salesAfter.endpoint).toBeNull();
      const grantsAfter = await database
        .select()
        .from(pluginGrants)
        .where(eq(pluginGrants.agentId, identity.roleId("coordinator")));
      expect(grantsAfter).toHaveLength(2);
    });
  },
);
