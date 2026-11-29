/**
 * Customer input schema - company-scoped, authority-verified.
 * IDs are scoped by AccessContext, not raw input.
 */

export type CustomerInput = {
  name: string;
  statusId: string;
  tags: string[];
  ownerAgentId: string | null;
  email: string | null;
};

export type CustomerSummary = {
  customerId: string;
  name: string;
  email: string | null;
  status: string;
  tags: string[];
  companyId: string;
  activityTimestamp: Date;
};

export type CustomerDetail = {
  customerId: string;
  name: string;
  email: string | null;
  status: string;
  tags: string[];
  companyId: string;
  activityTimestamp: Date;
  createdAt: Date;
  notes: string | null;
  paymentReferenceCount: number;
  mergeProposalId: string | null;
};

/**
 * Merge proposal result - never auto-executes.
 * The caller must review conflicts and request approval.
 */

export type MergeProposal = {
  proposalId: string;
  sourceCustomerId: string;
  targetCustomerId: string;
  conflicts: string[];
  status: "pending" | "approved" | "rejected";
};

export type MergeApplyResult = {
  undoToken: string;
  mergedRevisions: Record<string, number>;
};

/**
 * Payment reference - links to existing ledger row NEVER creates duplicate.
 * Platform subscription payments and customer sales payments are DIFFERENT things.
 */

export type PaymentReference = {
  transactionId: string;
  gateway: string;
  gatewayTxnId: string;
  amount: number;
  amountUnit: "minor" | "major";
  currency: string;
  status: string;
  linkedAt: Date;
  source: "platform-subscription" | "customer-sale";
};
