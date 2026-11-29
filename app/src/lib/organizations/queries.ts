import type {
  ORGANIZATION_DEPARTMENTS,
  ORGANIZATION_TEMPLATES,
  OrganizationInstallInput,
  OrganizationRoleKey,
  OrganizationRoleTemplate,
} from "@openbot/shared/organization-templates";
import { queryOptions } from "@tanstack/react-query";
import { client } from "@/lib/client";

export type OrganizationTemplate = (typeof ORGANIZATION_TEMPLATES)[number];
export type OrganizationDepartment = (typeof ORGANIZATION_DEPARTMENTS)[number];

export type OrganizationRoleResult = {
  roleKey: OrganizationRoleKey;
  botId: string;
  name: string;
  department: string;
  state: "created" | "reused" | "preserved" | "needs-replacement";
  missingCapabilities: string[];
};

export type OrganizationDepartmentResult = {
  departmentKey: string;
  name: string;
  channelId: string;
  state: "created" | "reused" | "preserved" | "needs-replacement";
};

export type OrganizationResult = {
  organizationId: string;
  templateId: OrganizationInstallInput["templateId"];
  companyName: string;
  language: OrganizationInstallInput["language"];
  applied: boolean;
  roles: OrganizationRoleResult[];
  departments: OrganizationDepartmentResult[];
  missingCapabilities: string[];
  delegationGrants: { fromBotId: string; toBotId: string }[];
  auditRecorded?: boolean;
};

export type OrganizationCatalog = {
  templates: readonly OrganizationTemplate[];
  roles: readonly OrganizationRoleTemplate[];
  departments: readonly OrganizationDepartment[];
};

export const organizationKeys = {
  all: ["organization-templates"] as const,
  catalog: () => ["organization-templates", "catalog"] as const,
};

export function organizationCatalogQueryOptions() {
  return queryOptions({
    queryKey: organizationKeys.catalog(),
    queryFn: async (): Promise<OrganizationCatalog> => {
      const response = await client("/api/admin/organization-templates", {
        fallback: "Couldn't load organization templates.",
      });
      return response.json();
    },
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export async function previewOrganizationTemplate(
  input: OrganizationInstallInput,
  signal?: AbortSignal,
): Promise<OrganizationResult> {
  const response = await client("/api/admin/organization-templates/preview", {
    method: "POST",
    body: input,
    fallback: "Couldn't preview organization template.",
    signal,
  });
  return response.json();
}

export async function installOrganizationTemplate(
  input: OrganizationInstallInput,
  signal?: AbortSignal,
): Promise<OrganizationResult> {
  const response = await client("/api/admin/organization-templates/install", {
    method: "POST",
    body: input,
    fallback: "Couldn't install organization template.",
    signal,
  });
  return response.json();
}
