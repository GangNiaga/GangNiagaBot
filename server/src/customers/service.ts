import type { Database } from "../db/client";
import type { Customer } from "../db/schema/customers";
import {
  CustomerFeatureUnavailableError,
  CustomerNotFoundError,
  CustomerValidationError,
  findCustomerByEmail,
  linkCustomerPayment,
  proposeCustomerMergeStore,
} from "./store";
import type {
  CustomerDetail,
  CustomerInput,
  CustomerSummary,
  MergeApplyResult,
  MergeProposal,
  PaymentReference,
} from "./types";

export type {
  CustomerDetail,
  CustomerInput,
  CustomerSummary,
  MergeApplyResult,
  MergeProposal,
  PaymentReference,
};
export {
  CustomerFeatureUnavailableError,
  CustomerNotFoundError,
  CustomerValidationError,
};

function toCustomerSummary(customer: Customer): CustomerSummary {
  return {
    customerId: customer.id,
    name: customer.name,
    email: customer.email,
    status: customer.status,
    tags: customer.tags,
    companyId: customer.companyId,
    activityTimestamp: customer.activityTimestamp,
  };
}

/**
 * Business logic for customer operations.
 * All operations require authority verification via F01 access context FIRST.
 * See: server/src/access/context.ts - resolveAccessContext must succeed before any CRM operation.
 */

/**
 * Find customers by company with duplicate detection.
 * Advisory only - same email across companies stays separate (company-based identity).
 * Shared email is not proof of the same tenant.
 */
export async function findCustomersWithDuplicates(
  companyId: string,
  email: string,
  database: Database,
): Promise<{
  existingInSameCompany: CustomerSummary | null;
  existingInOtherCompany: CustomerSummary | null;
  advisory: string[];
}> {
  if (!database) {
    throw new Error(
      "Database is required to check customers for duplicates; there is no sample or in-memory mode.",
    );
  }

  const sameCompany = await findCustomerByEmail(database, companyId, email);

  // Shared email across different companies is never auto-linked
  const otherCompany = null;

  const advisory: string[] = [];

  if (sameCompany) {
    advisory.push(
      "Customer with this email already exists in the same company",
    );
  }

  advisory.push(
    "Shared email is not proof of the same tenant (company-based identity)",
  );

  return {
    existingInSameCompany: sameCompany ? toCustomerSummary(sameCompany) : null,
    existingInOtherCompany: otherCompany,
    advisory,
  };
}

/**
 * Propose a customer merge strictly scoped to companyId - advisory, requires review.
 * Merge proposal never authorizes its own execution.
 * The caller must review conflicts and request approval.
 */
export async function proposeCustomerMerge(
  companyId: string,
  sourceId: string,
  targetId: string,
  database: Database,
): Promise<MergeProposal> {
  if (!database) {
    throw new Error(
      "Database is required to propose a customer merge; there is no sample or in-memory mode.",
    );
  }

  const res = await proposeCustomerMergeStore(
    database,
    companyId,
    sourceId,
    targetId,
  );
  return {
    proposalId: res.proposalId,
    sourceCustomerId: sourceId,
    targetCustomerId: targetId,
    conflicts: res.conflicts,
    status: "pending",
  };
}

/**
 * Apply a customer merge - reviewed, with lineage preservation.
 * Undo requires unchanged target revisions and reviewed reconciliation.
 * Merge preserves references and lineage; never auto-merges.
 *
 * Applying a merge needs stored proposals, stored lineage and a revision check per
 * customer. None of that storage exists yet, so the operation refuses instead of
 * returning a token that would pretend a merge happened.
 */
export async function applyCustomerMerge(
  _proposalId: string,
  _expectedRevisions: Record<string, number>,
): Promise<MergeApplyResult> {
  throw new CustomerFeatureUnavailableError(
    "Reviewed customer merges are not available: merge proposal and lineage storage is not implemented.",
  );
}

/**
 * Link customer to payment transaction within companyId.
 * NEVER creates a new ledger row - only references existing ones.
 * Platform subscription payments and customer sales payments are DIFFERENT things.
 * Critical: source is always "customer-sale", never "platform-subscription".
 */
export async function linkCustomerToPayment(
  companyId: string,
  customerId: string,
  transactionId: string,
  database: Database,
): Promise<PaymentReference> {
  if (!database) {
    throw new Error(
      "Database is required to link a customer payment; there is no sample or in-memory mode.",
    );
  }

  return linkCustomerPayment(database, companyId, customerId, transactionId);
}

/**
 * Get merge lineage for a customer - preserves merge history.
 * Every merge is reviewed; lineage is preserved for audit.
 * Undo requires unchanged target revisions and reviewed reconciliation.
 *
 * Lineage is read from stored merge history, which does not exist yet, so this
 * refuses rather than reporting an empty history that hides missing merges.
 */
export async function getCustomerMergeLineage(_customerId: string): Promise<{
  proposals: Array<{
    proposalId: string;
    sourceId: string;
    targetId: string;
    status: string;
    createdAt: Date;
    conflicts: string[];
  }>;
  paymentReferenceUpdates: Array<{
    transactionId: string;
    changeType: "linked" | "unlinked" | "retained";
    timestamp: Date;
  }>;
  advisory: string;
}> {
  throw new CustomerFeatureUnavailableError(
    "Customer merge lineage is not available: merge proposal and lineage storage is not implemented.",
  );
}
