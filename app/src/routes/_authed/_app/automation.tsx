import { createFileRoute } from "@tanstack/react-router";
import { AutomationPage } from "@/components/automation/automation-page";

export const Route = createFileRoute("/_authed/_app/automation")({
  component: AutomationRoute,
});

function AutomationRoute() {
  return <AutomationPage />;
}
