import { client } from "@/lib/client";
import type { PaymentReference } from "./types";

export type {
  CustomerInput,
  CustomerSummary,
  CustomerRecord,
  CustomerDetail,
  DuplicateCheckResult,
} from "./types";

export {
  queryApplyMerge as mutateApplyMerge,
  queryFindDuplicates as mutateFindDuplicates,
  queryGetLineage as mutateGetLineage,
  queryProposeMerge as mutateProposeMerge,
} from "./queries";

export async function mutateCreateCustomer(
  name: string,
  email: string | null,
  statusId: string,
  tags: string[],
  ownerAgentId: string | null,
): Promise<{ customerId: string; revision: number }> {
  const response = await client("/api/customers", {
    method: "POST",
    body: { name, email, statusId, tags, ownerAgentId },
    fallback: "Failed to create customer.",
  });
  return response.json();
}

export async function mutateLinkPayment(
  customerId: string,
  transactionId: string,
): Promise<PaymentReference> {
  const response = await client(
    `/api/customers/${encodeURIComponent(customerId)}/payments`,
    {
      method: "POST",
      body: { transactionId },
      fallback: "Failed to link customer payment.",
    },
  );
  return response.json();
}
