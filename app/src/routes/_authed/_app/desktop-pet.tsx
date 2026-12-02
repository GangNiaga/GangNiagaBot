import { createFileRoute } from "@tanstack/react-router";
import { DesktopPetOverlay } from "@/components/desktop/desktop-pet-overlay";
import { PageShell } from "@/components/layout/page-shell";

export const Route = createFileRoute("/_authed/_app/desktop-pet")({
  component: DesktopPetRoute,
});

function DesktopPetRoute() {
  return (
    <PageShell
      title="Desktop Pet Companion"
      description="Opt-in native Desktop Pet companion bound to authorized Bot status, idle-only roaming, reduced motion, and explicit quick chat."
    >
      <DesktopPetOverlay />
    </PageShell>
  );
}
