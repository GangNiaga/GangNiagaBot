import { createFileRoute } from "@tanstack/react-router";
import { BrokerDirectoryPage } from "@/components/manage/broker-directory-page";
import { personalOnly } from "@/lib/edition-guard";

export const Route = createFileRoute(
  "/_authed/_app/connections/browse/composio",
)({
  validateSearch: (search: Record<string, unknown>): { q?: string } =>
    typeof search.q === "string" ? { q: search.q.slice(0, 100) } : {},
  beforeLoad: personalOnly("/connections"),
  component: () => <BrokerDirectoryPage provider="composio" />,
});
