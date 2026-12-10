import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { AgentMarketplaceSection } from "@/components/agents/agent-marketplace-section";
import { NewBotSheet } from "@/components/agents/new-bot-sheet";
import { BotRoster } from "@/components/bots/bot-roster";
import {
  IconBook,
  IconBuildingStore,
  IconChevronRight,
  IconPlus,
  IconRobot,
} from "@/components/edition/niaga-icons";
import {
  PageRows,
  PageSection,
  PageShell,
} from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { deploymentCapabilitiesQueryOptions } from "@/lib/deployment/queries";

/** Just longer than the sheet's 200ms exit, so it has finished sliding away before the page changes. */
const SHEET_CLOSE_MS = 240;

/** Creating a Bot is a search-parameter state, so the roster stays mounted and Back closes it. */
export const Route = createFileRoute("/_authed/_app/bots/")({
  validateSearch: z.object({
    new: z.boolean().optional(),
    tab: z.enum(["roster", "marketplace"]).optional(),
  }),
  component: BotsPage,
});

function BotsPage() {
  const { new: creating, tab } = Route.useSearch();
  const activeTab = tab === "marketplace" ? "marketplace" : "roster";
  const navigate = Route.useNavigate();
  const personal =
    useQuery(deploymentCapabilitiesQueryOptions()).data?.edition === "personal";
  return (
    <PageShell
      action={
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Bots sections"
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "roster"}
              onClick={() => void navigate({ search: {} })}
              className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition sm:min-h-8 ${
                activeTab === "roster"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <IconRobot className="size-3.5" />
              <span>Installed Bots</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "marketplace"}
              onClick={() => void navigate({ search: { tab: "marketplace" } })}
              className={`inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-medium transition sm:min-h-8 ${
                activeTab === "marketplace"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <IconBuildingStore className="size-3.5" />
              <span>Marketplace</span>
            </button>
          </div>
          <Button
            className="min-h-11 sm:min-h-0"
            render={(props) => (
              <Link {...props} search={{ new: true }} to="/bots" />
            )}
            size="sm"
            variant="ghost"
          >
            <IconPlus />
            New Bot
          </Button>
        </div>
      }
      description={
        personal
          ? "Your Bots for everyday work."
          : "Manage your Bots, install reviewed Marketplace templates, and access Bots shared with you."
      }
      title="Bots"
    >
      {activeTab === "marketplace" ? (
        <AgentMarketplaceSection />
      ) : (
        <>
          <BotRoster />
          <AgentMarketplaceSection />
          {personal ? <WhatYourBotsKnow /> : null}
        </>
      )}
      <NewBotSheet
        onClose={() => void navigate({ search: {} })}
        onCreated={(agentId) => {
          /*
           * Close first, then go. Navigating straight to the Bot unmounted this page with the sheet
           * still on it, so it vanished instead of sliding away. Replacing the `?new` entry means Back
           * from the new Bot lands on the roster, not on an empty sheet.
           */
          void navigate({ replace: true, search: {} });
          window.setTimeout(
            () =>
              void navigate({
                params: { agentId },
                search: {},
                to: "/bots/$agentId",
              }),
            SHEET_CLOSE_MS,
          );
        }}
        open={creating === true}
      />
    </PageShell>
  );
}

/**
 * Capabilities, in the personal edition, where it is not a page of its own: what a person's Bots
 * know how to do, beneath the Bots themselves. No Memory row: the personal edition has no memory
 * (see `offersMemory`).
 */
function WhatYourBotsKnow() {
  return (
    <PageSection title="What your Bots know">
      <PageRows>
        <Item render={<Link to="/capabilities/skills" />} size="sm">
          <ItemMedia variant="icon">
            <IconBook />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>Skills</ItemTitle>
            <ItemDescription>
              Step-by-step instructions you wrote or your Bots learned.
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <IconChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </ItemActions>
        </Item>
      </PageRows>
    </PageSection>
  );
}
