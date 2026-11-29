import { and, eq } from "drizzle-orm";
import type { Database } from "../db/client";
import {
  type Customer,
  type CustomerPatch,
  customers,
  type NewCustomerInput,
} from "../db/schema/customers";
import { paymentTransactions } from "../db/schema/payment";
import type { PaymentReference } from "./types";

export class CustomerNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CustomerNotFoundError";
  }
}

export class CustomerValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CustomerValidationError";
  }
}

export class CustomerFeatureUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CustomerFeatureUnavailableError";
  }
}

function toCustomer(row: typeof customers.$inferSelect): Customer {
  return {
    id: row.id,
    companyId: row.companyId,
    name: row.name,
    email: row.email,
    status: row.status,
    tags: row.tags ?? [],
    notes: row.notes ?? null,
    activityTimestamp: row.activityTimestamp ?? new Date(),
    createdAt: row.createdAt ?? new Date(),
    updatedAt: row.updatedAt ?? new Date(),
    metadata: (row.metadata as Record<string, unknown> | null) ?? {},
  };
}

/**
 * Create a new customer scoped to a company.
 * Requires authority verification via F01 access context FIRST.
 */
export async function createCustomer(
  database: Database,
  companyId: string,
  input: NewCustomerInput,
): Promise<Customer> {
  const [row] = await database
    .insert(customers)
    .values({
      companyId,
      name: input.name,
      email: input.email,
      status: input.status || "active",
      tags: input.tags || [],
      metadata: { actorId: input.ownerAgentId ?? null },
    })
    .returning();

  if (!row) {
    throw new Error("Failed to create customer");
  }
  return toCustomer(row);
}

/**
 * Find customers by companyId (company-scoped lookup).
 * Authority check must happen via accessContext BEFORE this call.
 */
export async function getCustomersByCompany(
  database: Database,
  companyId: string,
): Promise<Customer[]> {
  const rows = await database
    .select()
    .from(customers)
    .where(eq(customers.companyId, companyId));
  return rows.map(toCustomer);
}

/**
 * Find a customer by companyId and email (advisory duplicate check).
 * Returns null if no match or if email belongs to different company.
 */
export async function findCustomerByEmail(
  database: Database,
  companyId: string,
  email: string | null,
): Promise<Customer | null> {
  if (!email) return null;
  const [row] = await database
    .select()
    .from(customers)
    .where(and(eq(customers.companyId, companyId), eq(customers.email, email)))
    .limit(1);
  return row ? toCustomer(row) : null;
}

/**
 * Update a customer strictly scoped to companyId.
 */
export async function updateCustomer(
  database: Database,
  companyId: string,
  customerId: string,
  patch: CustomerPatch,
): Promise<Customer | null> {
  const [row] = await database
    .update(customers)
    .set({ ...patch, updatedAt: new Date() })
    .where(
      and(eq(customers.id, customerId), eq(customers.companyId, companyId)),
    )
    .returning();
  return row ? toCustomer(row) : null;
}

/**
 * Link a customer to an existing payment transaction within the same companyId.
 * NEVER creates a new payment ledger row - only references existing ones and
 * persists the linked transaction ID in customer metadata.
 * Platform subscription payments and customer sales payments are DIFFERENT things.
 */
export async function linkCustomerPayment(
  database: Database,
  companyId: string,
  customerId: string,
  transactionId: string,
): Promise<PaymentReference> {
  const [customer] = await database
    .select()
    .from(customers)
    .where(
      and(eq(customers.id, customerId), eq(customers.companyId, companyId)),
    )
    .limit(1);

  if (!customer) {
    throw new CustomerNotFoundError("Customer not found or not accessible");
  }

  // Verify the transaction exists in the ledger and belongs to the same company
  const [txn] = await database
    .select()
    .from(paymentTransactions)
    .where(
      and(
        eq(paymentTransactions.id, transactionId),
        eq(paymentTransactions.companyId, companyId),
      ),
    )
    .limit(1);

  if (!txn) {
    throw new CustomerNotFoundError(
      "Payment transaction not found or not accessible",
    );
  }

  const linkedAt = new Date();
  const existingMetadata =
    customer.metadata && typeof customer.metadata === "object"
      ? (customer.metadata as Record<string, unknown>)
      : {};
  const existingIds = Array.isArray(existingMetadata.linkedTransactionIds)
    ? existingMetadata.linkedTransactionIds.filter(
        (id): id is string => typeof id === "string",
      )
    : [];
  const linkedTransactionIds = existingIds.includes(txn.id)
    ? existingIds
    : [...existingIds, txn.id];

  await database
    .update(customers)
    .set({
      metadata: {
        ...existingMetadata,
        linkedTransactionIds,
        lastLinkedTransactionId: txn.id,
        lastLinkedAt: linkedAt.toISOString(),
      },
      updatedAt: linkedAt,
    })
    .where(
      and(eq(customers.id, customerId), eq(customers.companyId, companyId)),
    );

  return {
    transactionId: txn.id,
    gateway: txn.gateway,
    gatewayTxnId: txn.gatewayTxnId ?? "",
    amount: Number(txn.amount),
    amountUnit: txn.amountUnit as "minor" | "major",
    currency: txn.currency,
    status: txn.status,
    linkedAt,
    source: "customer-sale", // never "platform-subscription"
  };
}

/**
 * Propose a customer merge strictly within companyId - advisory only, requires review.
 * Never auto-authorizes its own execution.
 */
export async function proposeCustomerMergeStore(
  database: Database,
  companyId: string,
  sourceId: string,
  targetId: string,
): Promise<{
  proposalId: string;
  conflicts: string[];
}> {
  if (sourceId === targetId) {
    throw new CustomerValidationError("Cannot merge a customer into itself");
  }

  const [source] = await database
    .select()
    .from(customers)
    .where(and(eq(customers.id, sourceId), eq(customers.companyId, companyId)))
    .limit(1);

  const [target] = await database
    .select()
    .from(customers)
    .where(and(eq(customers.id, targetId), eq(customers.companyId, companyId)))
    .limit(1);

  if (!source || !target) {
    throw new CustomerNotFoundError("One or both customers not found");
  }

  const conflicts: string[] = [];

  if (source.companyId !== target.companyId) {
    conflicts.push(
      "Customers belong to different companies (company-based identity prohibits cross-tenant auto-merge)",
    );
  }

  if (source.email && source.email === target.email) {
    conflicts.push(
      "Same email address found in both customers (advisory: may belong to different tenants)",
    );
  }

  const sourceTags = new Set(source.tags || []);
  const targetTags = new Set(target.tags || []);
  for (const tag of sourceTags) {
    if (targetTags.has(tag)) {
      conflicts.push(`Tag "${tag}" exists on both customers`);
    }
  }

  const proposalId = `merge-proposal-${crypto.randomUUID()}`;

  return {
    proposalId,
    conflicts,
  };
}

/**
 * Apply a customer merge - reviewed, with lineage preservation.
 *
 * A merge needs stored proposals, stored lineage and a revision check per customer.
 * That storage does not exist yet, so this refuses. Returning a token for a merge
 * that was never applied would make a reviewed merge look done.
 */
export async function applyCustomerMergeStore(
  _proposalId: string,
  _expectedRevisions: Record<string, number>,
): Promise<{
  undoToken: string;
  mergedRevisions: Record<string, number>;
}> {
  throw new CustomerFeatureUnavailableError(
    "Reviewed customer merges are not available: merge proposal and lineage storage is not implemented.",
  );
}

/**
 * Get merge lineage for a customer - preserves merge history.
 *
 * Lineage is read from stored merge history, which does not exist yet, so this
 * refuses rather than reporting an empty history that hides missing merges.
 */
export async function getCustomerMergeLineageStore(
  _customerId: string,
): Promise<{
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
}> {
  throw new CustomerFeatureUnavailableError(
    "Customer merge lineage is not available: merge proposal and lineage storage is not implemented.",
  );
}
