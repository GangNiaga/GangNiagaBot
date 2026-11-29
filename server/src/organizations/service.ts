import {
  ORGANIZATION_DEPARTMENTS,
  ORGANIZATION_ROLES,
  ORGANIZATION_TEMPLATES,
  type OrganizationInstallInput,
  type OrganizationRoleKey,
  organizationInstallSchema,
  organizationRoleInstructions,
} from "@openbot/shared/organization-templates";
import { and, eq, sql } from "drizzle-orm";
import type { AgentProfileStore } from "../agents/profile-store";
import type { AgentActor } from "../agents/profile-types";
import type { ChannelStore } from "../channels/routes";
import type { Database } from "../db/client";
import {
  agentProfiles,
  agents,
  channelMemberships,
  channels,
  pluginGrants,
} from "../db/schema";
import { organizationIdentity } from "./identity";

export class OrganizationRefusedError extends Error {
  constructor(
    message: string,
    readonly status: 403 | 409 = 409,
  ) {
    super(message);
    this.name = "OrganizationRefusedError";
  }
}
type State = "created" | "reused" | "preserved" | "needs-replacement";
export type OrganizationRoleResult = {
  roleKey: OrganizationRoleKey;
  botId: string;
  name: string;
  department: string;
  state: State;
  missingCapabilities: string[];
};
export type OrganizationResult = {
  organizationId: string;
  templateId: OrganizationInstallInput["templateId"];
  companyName: string;
  language: OrganizationInstallInput["language"];
  applied: boolean;
  roles: OrganizationRoleResult[];
  departments: {
    departmentKey: string;
    name: string;
    channelId: string;
    state: State;
  }[];
  missingCapabilities: string[];
  delegationGrants: { fromBotId: string; toBotId: string }[];
};
type Provenance = Record<string, string | number>;
const NAMESPACE = "gangniaga-organization-v1";
function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}
function matches(value: unknown, expected: Provenance): boolean {
  const actual = record(record(value)?.organizationTemplate);
  return (
    actual !== null &&
    Object.entries(expected).every(([key, entry]) => actual[key] === entry)
  );
}

export function createOrganizationService(dependencies: {
  database: Database;
  profiles: AgentProfileStore;
  channels: ChannelStore;
  deploymentId: string;
}) {
  const {
    database,
    profiles,
    channels: channelStore,
    deploymentId,
  } = dependencies;
  if (!deploymentId.trim())
    throw new Error("Organization templates require a deployment identity.");

  async function execute(
    actor: AgentActor,
    rawInput: OrganizationInstallInput,
    apply: boolean,
  ): Promise<OrganizationResult> {
    if (actor.role !== "admin")
      throw new OrganizationRefusedError(
        "Only administrators can install organization templates.",
        403,
      );
    const input = organizationInstallSchema.parse(rawInput);
    const template = ORGANIZATION_TEMPLATES.find(
      (candidate) => candidate.id === input.templateId,
    );
    if (!template)
      throw new OrganizationRefusedError("Unknown organization template.");
    if (apply && !profiles.createWithin)
      throw new OrganizationRefusedError(
        "Organization installation is unavailable on this deployment.",
      );
    const identity = organizationIdentity(
      deploymentId,
      actor.id,
      input.organizationKey,
    );
    const base: Provenance = {
      namespace: NAMESPACE,
      deploymentId,
      ownerId: actor.id,
      organizationKey: input.organizationKey,
      organizationId: identity.id,
    };
    return database.transaction(async (transaction) => {
      // One transaction per organization across replicas; timeout prevents an unbounded lock wait.
      if (apply) {
        await transaction.execute(sql`set local lock_timeout = '10s'`);
        await transaction.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${identity.id}, 0))`,
        );
      }
      const roles: OrganizationRoleResult[] = [];
      for (const key of input.roleKeys) {
        const role = ORGANIZATION_ROLES.find(
          (candidate) => candidate.key === key,
        );
        if (!role)
          throw new OrganizationRefusedError("Unknown organization role.");
        const expectedId = identity.roleId(key);
        const [existing] = await transaction
          .select({
            id: agents.id,
            name: agents.name,
            packageId: agents.packageId,
            configuration: agents.configuration,
            ownerId: agentProfiles.ownerUserId,
            deletedAt: agentProfiles.deletedAt,
            profileId: agentProfiles.agentId,
          })
          .from(agents)
          .leftJoin(agentProfiles, eq(agentProfiles.agentId, agents.id))
          .where(eq(agents.id, expectedId));
        const binding = input.existingRoleBindings[key];
        if (binding && existing && binding !== expectedId)
          throw new OrganizationRefusedError(
            "This role already belongs to this organization. Keep its binding or choose a new organization key.",
          );
        if (
          existing &&
          (existing.profileId === null ||
            existing.ownerId !== actor.id ||
            existing.packageId !== null ||
            !matches(existing.configuration, {
              ...base,
              kind: "role",
              roleKey: key,
            }))
        ) {
          throw new OrganizationRefusedError(
            "An organization Bot identity belongs to another owner or source; nothing was changed.",
          );
        }
        if (binding && binding !== expectedId) {
          const profile = await profiles.getWithin(transaction, actor, binding);
          if (
            !profile ||
            profile.deletedAt !== null ||
            (profile.ownerUserId !== actor.id && !profile.systemOwned)
          )
            throw new OrganizationRefusedError(
              "The existing Bot is unavailable or belongs to another owner.",
            );
          roles.push({
            roleKey: key,
            botId: profile.id,
            name: profile.name,
            department: role.department,
            state: "reused",
            missingCapabilities: [...role.requiredCapabilities],
          });
        } else {
          roles.push({
            roleKey: key,
            botId: expectedId,
            name: existing?.name ?? role.name[input.language],
            department: role.department,
            state: existing
              ? existing.deletedAt
                ? "needs-replacement"
                : "preserved"
              : "created",
            missingCapabilities: [...role.requiredCapabilities],
          });
        }
      }
      if (apply)
        for (const result of roles.filter((role) => role.state === "created")) {
          const role = ORGANIZATION_ROLES.find(
            (candidate) => candidate.key === result.roleKey,
          );
          if (!role || !profiles.createWithin)
            throw new OrganizationRefusedError(
              "Organization installation is unavailable.",
            );
          const instructions = organizationRoleInstructions(
            result.roleKey,
            input.language,
            input.companyName,
          );
          await profiles.createWithin(
            transaction,
            actor,
            {
              name: result.name,
              title: role.purpose[input.language],
              roleDescription: instructions,
              systemPrompt: instructions,
              visibility: "private",
              isolated: false,
            },
            {
              id: result.botId,
              provenance: {
                ...base,
                kind: "role",
                roleKey: result.roleKey,
                templateId: template.id,
                version: template.version,
              },
            },
          );
        }
      const departments: OrganizationResult["departments"] = [];
      if (input.createDepartmentConversations)
        for (const department of ORGANIZATION_DEPARTMENTS) {
          const selected = roles.filter(
            (role) => role.department === department.key,
          );
          if (selected.length === 0) continue;
          const id = identity.channelId(department.key);
          const [existing] = await transaction
            .select()
            .from(channels)
            .where(eq(channels.id, id));
          const expected = {
            ...base,
            kind: "department",
            departmentKey: department.key,
          };
          if (existing) {
            const [membership] = await transaction
              .select({ userId: channelMemberships.userId })
              .from(channelMemberships)
              .where(
                and(
                  eq(channelMemberships.channelId, id),
                  eq(channelMemberships.userId, actor.id),
                ),
              );
            if (
              !matches(existing.override, expected) ||
              !membership ||
              existing.packageId !== null
            )
              throw new OrganizationRefusedError(
                "An organization conversation belongs to another owner or source; nothing was changed.",
              );
            departments.push({
              departmentKey: department.key,
              name: existing.title ?? existing.name,
              channelId: id,
              state: existing.deletedAt ? "needs-replacement" : "preserved",
            });
          } else {
            const available = selected.filter(
              (role) => role.state !== "needs-replacement",
            );
            const name = `${department.name[input.language]} · ${input.companyName}`;
            const state = available.length ? "created" : "needs-replacement";
            if (apply && available.length)
              await channelStore.create(
                actor,
                available.map((role) => role.botId),
                transaction,
                {
                  id,
                  title: name,
                  provenance: {
                    ...expected,
                    templateId: template.id,
                    version: template.version,
                  },
                },
              );
            departments.push({
              departmentKey: department.key,
              name,
              channelId: id,
              state,
            });
          }
        }
      const delegationGrants: OrganizationResult["delegationGrants"] = [];
      const coordinator = roles.find((role) => role.roleKey === "coordinator");
      // A newly-created private coordinator may reach only specialists created by this transaction.
      // Replays never restore a grant an administrator deliberately removed.
      if (coordinator?.state === "created")
        for (const specialist of roles.filter(
          (role) => role.roleKey !== "coordinator" && role.state === "created",
        )) {
          delegationGrants.push({
            fromBotId: coordinator.botId,
            toBotId: specialist.botId,
          });
          if (apply)
            await transaction
              .insert(pluginGrants)
              .values({
                kind: "bot",
                ref: specialist.botId,
                agentId: coordinator.botId,
                grantedBy: actor.id,
                grantedAs: "admin",
              })
              .onConflictDoNothing();
        }
      return {
        organizationId: identity.id,
        templateId: input.templateId,
        companyName: input.companyName,
        language: input.language,
        applied: apply,
        roles,
        departments,
        delegationGrants,
        missingCapabilities: [
          ...new Set(roles.flatMap((role) => role.missingCapabilities)),
        ],
      };
    });
  }
  return {
    catalog: () => ({
      templates: ORGANIZATION_TEMPLATES,
      roles: ORGANIZATION_ROLES,
      departments: ORGANIZATION_DEPARTMENTS,
    }),
    preview: (actor: AgentActor, input: OrganizationInstallInput) =>
      execute(actor, input, false),
    install: (actor: AgentActor, input: OrganizationInstallInput) =>
      execute(actor, input, true),
  };
}
export type OrganizationService = ReturnType<typeof createOrganizationService>;
