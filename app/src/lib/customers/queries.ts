import { client } from "@/lib/client";
import type {
  CustomerMergeLineage,
  CustomerRecord,
  DuplicateCheckResult,
  MergeApplyResult,
  MergeProposal,
} from "./types";
import type { AccessContext } from "../use-access-context";

export type {
  CustomerInput,
  CustomerSummary,
  CustomerRecord,
  CustomerDetail,
  DuplicateCheckResult,
} from "./types";

function companyHeaders(companyId: string): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "x-openbot-company-id": companyId,
  };
}

export async function queryListCustomers(
  companyId?: string,
  scope?: AccessContext["scope"],
): Promise<CustomerRecord[]> {
  if ((scope && scope.kind !== "company") || !companyId) {
    return [];
  }
  const params = new URLSearchParams({ companyId });
  const response = await fetch(`/api/customers?${params.toString()}`, {
    method: "GET",
    headers: companyHeaders(companyId),
    credentials: "include",
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      (errorData as { error?: string }).error ?? "Failed to load customers",
    );
  }
  const body = (await response.json()) as { customers?: CustomerRecord[] };
  return Array.isArray(body.customers) ? body.customers : [];
}

export async function mutateCreateCustomer(
  companyId: string,
  input: {
    name: string;
    email?: string | null;
    status?: string;
    tags?: string[];
  },
): Promise<CustomerRecord> {
  const params = new URLSearchParams({ companyId });
  const response = await fetch(`/api/customers?${params.toString()}`, {
    method: "POST",
    headers: companyHeaders(companyId),
    credentials: "include",
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      (errorData as { error?: string }).error ?? "Failed to create customer",
    );
  }
  const body = (await response.json()) as {
    customer?: CustomerRecord;
    customerId?: string;
  };
  return (
    body.customer ?? {
      id: body.customerId ?? "",
      customerId: body.customerId ?? "",
      companyId,
      name: input.name,
      email: input.email ?? null,
      status: input.status ?? "active",
      tags: input.tags ?? [],
      activityTimestamp: new Date().toISOString(),
    }
  );
}

export async function queryFindDuplicates(
  email: string,
  companyId?: string,
  scope?: AccessContext["scope"],
): Promise<DuplicateCheckResult | CustomerRecord[]> {
  if ((scope && scope.kind !== "company") || !companyId) {
    return {
      existingInSameCompany: null,
      existingInOtherCompany: null,
      duplicates: [],
      advisory: ["Company scope not configured"],
    };
  }
  const params = new URLSearchParams({ companyId, email });
  const response = await fetch(
    `/api/customers/duplicates?${params.toString()}`,
    {
      method: "GET",
      headers: companyHeaders(companyId),
      credentials: "include",
    },
  );
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(
      (errorData as { error?: string }).error ?? "Failed to check duplicates",
    );
  }
  return response.json();
}

export async function queryProposeMerge(
  sourceId: string,
  targetId: string,
  companyId?: string,
): Promise<MergeProposal> {
  const response = await client("/api/customers/merge/propose", {
    method: "POST",
    body: { sourceId, targetId, companyId },
    fallback: "Failed to propose customer merge.",
  });
  return response.json();
}

export async function queryApplyMerge(
  proposalId: string,
  expectedRevisions: Record<string, number>,
): Promise<MergeApplyResult> {
  const response = await client("/api/customers/merge/apply", {
    method: "POST",
    body: { proposalId, expectedRevisions },
    fallback: "Failed to apply customer merge.",
  });
  return response.json();
}

export async function queryGetLineage(
  customerId: string,
): Promise<CustomerMergeLineage> {
  const response = await client(
    `/api/customers/${encodeURIComponent(customerId)}/lineage`,
    {
      method: "GET",
      fallback: "Failed to fetch customer merge lineage.",
    },
  );
  return response.json();
}
