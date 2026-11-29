import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/layout/page-shell";
import { CustomersPage } from "@/components/customers/customers-page";

export const Route = createFileRoute("/_authed/_app/customers")({
  component: CustomersRoute,
});

function CustomersRoute() {
  return (
    <PageShell
      title="Customers"
      description="Company-scoped customer records, duplicate advisories, payment references and reviewed merge lineage."
    >
      <CustomersPage />
    </PageShell>
  );
}
