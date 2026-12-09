import { createFileRoute } from "@tanstack/react-router";
import { TeamApprovalSettings } from "@/components/approvals/team-settings";
import { PageShell } from "@/components/layout/page-shell";
import { useUiLanguage } from "@/lib/ui-language";

export const Route = createFileRoute("/_authed/admin/approvals")({
  component: AdminApprovalsPage,
});

function AdminApprovalsPage() {
  const bm = useUiLanguage() === "bm";
  return (
    <PageShell
      description={
        bm
          ? "Tetapkan peraturan kelulusan untuk Bot ahli dan semak permintaan menggunakan akaun kongsi."
          : "Set approval rules for members’ Bots and review requests to use shared accounts."
      }
      title={bm ? "Kelulusan" : "Approvals"}
    >
      <TeamApprovalSettings />
    </PageShell>
  );
}
