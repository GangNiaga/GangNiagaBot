import { createHash } from "node:crypto";
import type { OrganizationRoleKey } from "@openbot/shared/organization-templates";

/** JSON tuples avoid delimiter collisions. Ids are identities, never an authorization check. */
export function organizationIdentity(
  deploymentId: string,
  ownerId: string,
  organizationKey: string,
) {
  const hash = (kind: string, key = "") =>
    createHash("sha256")
      .update(
        JSON.stringify([deploymentId, ownerId, organizationKey, kind, key]),
      )
      .digest("hex")
      .slice(0, 40);
  return {
    id: `organization_${hash("organization")}`,
    roleId: (role: OrganizationRoleKey) => `agent_org_${hash("role", role)}`,
    channelId: (department: string) =>
      `channel_org_${hash("department", department)}`,
  };
}
