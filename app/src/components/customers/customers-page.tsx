import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  mutateCreateCustomer,
  queryListCustomers,
} from "@/lib/customers/queries";
import {
  applyCustomerMerge,
  findCustomersWithDuplicates,
  getCustomerMergeLineage,
  linkCustomerToPayment,
  proposeCustomerMerge,
} from "@/lib/customers/service";
import type {
  CustomerMergeLineage,
  CustomerRecord,
  DuplicateCheckResult,
  PaymentReference,
} from "@/lib/customers/types";
import { useAccessContext } from "@/lib/use-access-context";

function getCustomerId(record: CustomerRecord): string {
  return record.customerId || record.id || "";
}

function extractDuplicateRecords(
  result: DuplicateCheckResult | CustomerRecord[],
): CustomerRecord[] {
  if (Array.isArray(result)) {
    return result;
  }
  if (Array.isArray(result.duplicates)) {
    return result.duplicates;
  }
  if (Array.isArray(result.customers)) {
    return result.customers;
  }
  return [result.existingInSameCompany, result.existingInOtherCompany].filter(
    (item): item is CustomerRecord => Boolean(item),
  );
}

export function CustomersPage() {
  const { scope, companyId } = useAccessContext();
  const [email, setEmail] = useState("");
  const [transactionId, setTransactionId] = useState("");
  const [duplicates, setDuplicates] = useState<CustomerRecord[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [mergeSource, setMergeSource] = useState<string | null>(null);
  const [mergeTarget, setMergeTarget] = useState<string | null>(null);
  const [mergeProposal, setMergeProposal] = useState<{
    proposalId: string;
    conflicts: string[];
  } | null>(null);
  const [mergeApplied, setMergeApplied] = useState(false);
  const [paymentRef, setPaymentRef] = useState<PaymentReference | null>(null);
  const [lineage, setLineage] = useState<CustomerMergeLineage | null>(null);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerEmail, setNewCustomerEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadCustomers = useCallback(async () => {
    if (scope?.kind !== "company" || !companyId) {
      setCustomers([]);
      setLoadError(null);
      return;
    }
    setIsLoadingCustomers(true);
    setLoadError(null);
    try {
      const list = await queryListCustomers(companyId, scope);
      setCustomers(list);
    } catch (caught) {
      setCustomers([]);
      setLoadError(
        caught instanceof Error ? caught.message : "Failed to load customers.",
      );
    } finally {
      setIsLoadingCustomers(false);
    }
  }, [companyId, scope]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const handleCreateCustomer = useCallback(async () => {
    if (!companyId || !newCustomerName.trim()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const created = await mutateCreateCustomer(companyId, {
        name: newCustomerName.trim(),
        email: newCustomerEmail.trim() || null,
        status: "active",
      });
      setNewCustomerName("");
      setNewCustomerEmail("");
      const createdId = getCustomerId(created);
      if (createdId) {
        setSelectedCustomerId(createdId);
      }
      await loadCustomers();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create customer.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [companyId, loadCustomers, newCustomerEmail, newCustomerName]);

  const handleFindDuplicates = useCallback(
    async (targetEmail: string) => {
      if (!companyId || !targetEmail.trim()) return;
      setIsSubmitting(true);
      setError(null);
      try {
        const result = await findCustomersWithDuplicates(
          companyId,
          targetEmail.trim(),
        );
        const records = extractDuplicateRecords(result);
        setDuplicates(records);
        if (records.length > 0) {
          const firstId = getCustomerId(records[0]);
          setSelectedCustomerId((prev) => prev || firstId);
        }
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to check duplicates.",
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [companyId],
  );

  const handleProposeMerge = useCallback(async () => {
    if (!mergeSource || !mergeTarget) return;
    setIsSubmitting(true);
    setError(null);
    setMergeApplied(false);
    try {
      const result = await proposeCustomerMerge(mergeSource, mergeTarget);
      setMergeProposal(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to propose customer merge.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [mergeSource, mergeTarget]);

  const handleApplyMerge = useCallback(async () => {
    if (!mergeProposal) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await applyCustomerMerge(mergeProposal.proposalId, {});
      setMergeApplied(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to apply customer merge.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [mergeProposal]);

  const handleLinkPayment = useCallback(
    async (txnId: string) => {
      const targetCustomerId = selectedCustomerId.trim();
      if (!targetCustomerId || !txnId.trim()) return;
      setIsSubmitting(true);
      setError(null);
      try {
        const result = await linkCustomerToPayment(
          targetCustomerId,
          txnId.trim(),
        );
        setPaymentRef(result);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Failed to link customer payment.",
        );
      } finally {
        setIsSubmitting(false);
      }
    },
    [selectedCustomerId],
  );

  const handleGetLineage = useCallback(async () => {
    const targetCustomerId = selectedCustomerId.trim();
    if (!targetCustomerId) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const result = await getCustomerMergeLineage(targetCustomerId);
      setLineage(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to fetch customer merge lineage.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [selectedCustomerId]);

  const companyDisabled = scope?.kind !== "company" || !companyId;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 max-w-full break-all rounded-md border border-border bg-muted/60 px-2.5 py-1 font-mono text-xs text-muted-foreground">
          {companyDisabled
            ? "Company scope inactive"
            : loadError
              ? `Active Company: ${companyId} (records unavailable)`
              : isLoadingCustomers
                ? `Active Company: ${companyId} (loading...)`
                : `Active Company: ${companyId} (${customers.length} records)`}
        </span>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <span>{loadError}</span>
          <Button
            className="min-h-11 sm:min-h-0"
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void loadCustomers()}
            disabled={isLoadingCustomers}
          >
            Retry
          </Button>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {error}
        </div>
      ) : null}

      {!companyDisabled ? (
        <div className="space-y-4 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[200px] flex-1 space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                New Customer Name
              </span>
              <Input
                className="min-h-11 sm:min-h-0"
                placeholder="e.g. Syarikat Maju Jaya Sdn Bhd"
                value={newCustomerName}
                onChange={(e) => setNewCustomerName(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
            <div className="min-w-[200px] flex-1 space-y-1">
              <span className="text-xs font-medium text-muted-foreground">
                Billing Email
              </span>
              <Input
                className="min-h-11 sm:min-h-0"
                placeholder="e.g. akaun@majujaya.my"
                value={newCustomerEmail}
                onChange={(e) => setNewCustomerEmail(e.target.value)}
                disabled={isSubmitting}
              />
            </div>
            <Button
              className="min-h-11 sm:min-h-0"
              type="button"
              onClick={() => void handleCreateCustomer()}
              disabled={!newCustomerName.trim() || isSubmitting}
            >
              Add Customer
            </Button>
          </div>

          {customers.length > 0 ? (
            <div className="divide-y divide-border rounded-lg border border-border">
              {customers.map((cust) => {
                const cid = getCustomerId(cust);
                return (
                  <div
                    key={cid}
                    className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-foreground">
                          {cust.name}
                        </span>
                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                          {cust.status ?? "active"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {cust.email ?? "No email"} • ID: <code>{cid}</code>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {cust.email ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEmail(cust.email ?? "");
                            void handleFindDuplicates(cust.email ?? "");
                          }}
                        >
                          Check Email
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => setSelectedCustomerId(cid)}
                      >
                        Select
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Duplicate detection section */}
      <div className="space-y-2">
        <h2 className="font-medium mb-2">Duplicate Email Detection</h2>
        <Input
          className="min-h-11 sm:min-h-0"
          placeholder="Enter email to check for duplicates"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={companyDisabled || isSubmitting}
        />
        <Button
          className="min-h-11 sm:min-h-0"
          onClick={() => void handleFindDuplicates(email)}
          disabled={!email.trim() || companyDisabled || isSubmitting}
        >
          Check Duplicates
        </Button>

        {duplicates.length > 0 ? (
          <div className="mt-3 space-y-2" data-testid="duplicate-results">
            {duplicates.map((record) => {
              const id = getCustomerId(record);
              return (
                <div
                  key={id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border p-3"
                >
                  <div>
                    <p className="font-medium">{record.name}</p>
                    <p className="text-muted-foreground text-sm">
                      {record.email ?? "No email"} ({id})
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setMergeSource(id);
                        setMergeProposal(null);
                        setMergeApplied(false);
                      }}
                    >
                      Set as Source
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setMergeTarget(id);
                        setMergeProposal(null);
                        setMergeApplied(false);
                      }}
                    >
                      Set as Target
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setSelectedCustomerId(id)}
                    >
                      Select Customer
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Selected customer section */}
      <div className="space-y-2">
        <h2 className="font-medium mb-2">Selected Customer</h2>
        <Input
          className="min-h-11 sm:min-h-0"
          aria-label="Selected customer ID"
          placeholder="Select or enter customer ID"
          value={selectedCustomerId}
          onChange={(e) => setSelectedCustomerId(e.target.value)}
          disabled={companyDisabled || isSubmitting}
        />
      </div>

      {/* Merge proposal section */}
      {mergeSource && mergeTarget && (
        <div className="space-y-2">
          <h2 className="font-medium mb-2">Merge Proposal</h2>
          <p className="break-all">
            Source: {mergeSource} → Target: {mergeTarget}
          </p>
          <Button
            className="h-auto min-h-11 whitespace-normal text-left sm:min-h-9"
            onClick={() => void handleProposeMerge()}
            disabled={
              Boolean(mergeProposal) ||
              mergeSource === mergeTarget ||
              isSubmitting
            }
          >
            Propose Merge (advisory only, requires review)
          </Button>
          {mergeProposal && (
            <div className="space-y-2">
              <p>
                Conflicts:{" "}
                {mergeProposal.conflicts.length > 0
                  ? mergeProposal.conflicts.join(", ")
                  : "None"}
              </p>
              {/* Backend does not support applying a merge: merge proposal and
                lineage storage is not implemented (server throws
                CustomerFeatureUnavailableError). Keep the button honest by
                leaving it disabled rather than pretending the action works. */}
              <Button
                className="min-h-11 sm:min-h-0"
                onClick={() => void handleApplyMerge()}
                disabled={true}
              >
                Apply Merge (requires review)
              </Button>
              {mergeApplied ? (
                <p className="text-sm text-green-600">
                  Merge applied for proposal {mergeProposal.proposalId}
                </p>
              ) : null}
            </div>
          )}
        </div>
      )}

      {/* Payment reference section */}
      <div className="space-y-2">
        <h2 className="font-medium mb-2">Payment Reference</h2>
        <Input
          className="min-h-11 sm:min-h-0"
          placeholder="Enter payment transaction ID"
          value={transactionId}
          onChange={(e) => setTransactionId(e.target.value)}
          disabled={companyDisabled || isSubmitting}
        />
        <Button
          className="min-h-11 sm:min-h-0"
          onClick={() => void handleLinkPayment(transactionId)}
          disabled={
            !selectedCustomerId.trim() ||
            !transactionId.trim() ||
            companyDisabled ||
            isSubmitting
          }
        >
          Link to Payment Transaction
        </Button>
        {paymentRef && (
          <div>
            <p>Gateway: {paymentRef.gateway}</p>
            <p>
              Amount: {paymentRef.amount} {paymentRef.amountUnit}
            </p>
            <p>Source: {paymentRef.source}</p>
            <small>
              Critical: source is "customer-sale", never "platform-subscription"
            </small>
          </div>
        )}
      </div>

      {/* Merge lineage section */}
      <div className="space-y-2">
        <h2 className="font-medium mb-2">Merge Lineage</h2>
        <Button
          className="min-h-11 sm:min-h-0"
          onClick={() => void handleGetLineage()}
          disabled={
            !selectedCustomerId.trim() || companyDisabled || isSubmitting
          }
        >
          Show Lineage
        </Button>
        {lineage && (
          <div>
            <p>Proposals: {lineage.proposals.length}</p>
            <p>
              Payment reference updates:{" "}
              {lineage.paymentReferenceUpdates.length}
            </p>
            <p>
              {Array.isArray(lineage.advisory)
                ? lineage.advisory.join(" ")
                : lineage.advisory ||
                  "Every merge is reviewed; lineage preserved for audit"}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
