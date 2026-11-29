import { createFileRoute } from "@tanstack/react-router";
import { StudioCanvas } from "@/components/studio/studio-canvas";
import {
  isStudioTab,
  type StudioTab,
} from "@/components/studio/studio-launcher";
import { searchTextEntry } from "@/lib/search-text";

export const Route = createFileRoute("/_authed/_app/studio")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { agent?: string; channel?: string; tab?: StudioTab } => ({
    ...searchTextEntry("agent", search.agent),
    ...searchTextEntry("channel", search.channel),
    ...(isStudioTab(search.tab) ? { tab: search.tab } : {}),
  }),
  component: StudioRoute,
});

function StudioRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();

  return (
    <div className="h-full w-full min-h-0 overflow-hidden bg-background">
      <StudioCanvas
        agentId={search.agent}
        channelId={search.channel}
        onSearchChange={(patch) => {
          void navigate({
            replace: true,
            search: (previous) => ({
              ...previous,
              ...patch,
            }),
          });
        }}
        tab={search.tab}
      />
    </div>
  );
}
