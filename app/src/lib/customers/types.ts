export type CustomerInput = {
  name: string;
  statusId: string;
  tags: string[];
  ownerAgentId: string | null;
  email: string | null;
};

export type CustomerSummary = {
  customerId: string;
  id?: string;
  name: string;
  email: string | null;
  status: string;
  tags: string[];
  companyId: string;
  activityTimestamp: Date | string;
};

export type CustomerRecord = CustomerSummary;

export type DuplicateCheckResult = {
  existingInSameCompany?: CustomerSummary | null;
  existingInOtherCompany?: CustomerSummary | null;
  duplicates?: CustomerRecord[];
  customers?: CustomerRecord[];
  advisory?: string[];
};

export type CustomerDetail = {
  customerId: string;
  name: string;
  email: string | null;
  status: string;
  tags: string[];
  companyId: string;
  activityTimestamp: Date | string;
  createdAt: Date | string;
  notes: string | null;
  paymentReferenceCount: number;
  mergeProposalId: string | null;
};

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

export type PaymentReference = {
  transactionId: string;
  gateway: string;
  gatewayTxnId: string;
  amount: number;
  amountUnit: "minor" | "major";
  currency: string;
  status: string;
  linkedAt: Date | string;
  source: "platform-subscription" | "customer-sale";
};

export type CustomerMergeLineage = {
  proposals: Array<{
    proposalId: string;
    sourceId: string;
    targetId: string;
    status: string;
    createdAt: Date | string;
    conflicts: string[];
  }>;
  paymentReferenceUpdates: Array<{
    transactionId: string;
    changeType: string;
    timestamp: Date | string;
  }>;
  advisory: string[] | string;
};
