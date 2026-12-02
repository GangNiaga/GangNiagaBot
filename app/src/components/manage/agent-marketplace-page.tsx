import { IconDownload } from "@/components/edition/niaga-icons";
import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import * as React from "react";
import {
  PageEmpty,
  PageRows,
  PageSection,
  PageShell,
} from "@/components/layout/page-shell";
import { RowMark } from "@/components/layout/row-mark";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { client } from "@/lib/client";

export type MarketplaceAgent = {
  id: string;
  name: string;
  title: string;
  roleDescription: string;
  version: string;
  installable: boolean;
  visibility: "public" | "private";
  endpoint?: string;
  framework?: string;
};

export type AgentProfile = {
  id: string;
  name: string;
  title: string;
  roleDescription: string;
  avatarSeed: string;
  visibility: "public" | "private";
  ownerUserId: string;
  systemOwned: boolean;
  hidden: boolean;
  pinned: boolean;
  deletedAt: string | null;
  endpoint: string | null;
  hasAuth: boolean;
  hasCallbackToken: boolean;
  isolated: boolean;
};

/** Reads the catalogue the server reviewed. */
export function marketplaceListQueryOptions() {
  return {
    queryKey: ["agents", "marketplace"] as const,
    queryFn: (): Promise<MarketplaceAgent[]> =>
      client("/api/agents/marketplace", "agents", {
        fallback: "Couldn't load the agent catalogue.",
      }),
  };
}

/** Installs one scoped Bot from a marketplace entry, sending the previewed version. */
export function installAgentMutationOptions(queryClient: QueryClient) {
  return {
    mutationFn: async (variables: {
      agentId: string;
      version: string;
    }): Promise<AgentProfile> =>
      client(`/api/agents/marketplace/${variables.agentId}/install`, "agent", {
        method: "POST",
        body: { version: variables.version },
        fallback: "Couldn't install that agent.",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["agents"] });
    },
  };
}

/**
 * The Agent marketplace: discover what can be installed, preview one, and install it.
 *
 * Reads the catalogue the server reviewed, previews each entry with its version, and installs a
 * scoped Bot from the entry's own fields. Installs that fail validation (version, or not
 * installable) show the server's refusal instead of inventing a successor.
 */
export function AgentMarketplacePage() {
  const queryClient = useQueryClient();
  const catalogue = useQuery(marketplaceListQueryOptions());
  const install = useMutation({
    ...installAgentMutationOptions(queryClient),
    onMutate: (variables) => {
      setInstallingId(variables.agentId);
      setInstalledId(null);
    },
    onSettled: (data, _error, variables) => {
      setInstallingId(null);
      if (data) setInstalledId(variables.agentId);
    },
  });
  const [installedId, setInstalledId] = React.useState<string | null>(null);
  const [installingId, setInstallingId] = React.useState<string | null>(null);

  const agents = catalogue.data ?? [];

  if (catalogue.isPending) return null;
  if (catalogue.isError) {
    return (
      <PageShell
        title="Agent marketplace"
        description="Browse agents you can install."
      >
        <p className="mt-12 text-destructive text-sm" role="alert">
          {catalogue.error?.message ?? "That request failed."}
        </p>
      </PageShell>
    );
  }

  return (
    <PageShell
      title="Agent marketplace"
      description="Discover, preview and install a scoped agent."
    >
      {agents.length === 0 ? (
        <PageEmpty icon={IconDownload} title="No agents to install">
          The marketplace has nothing to offer this deployment right now.
        </PageEmpty>
      ) : (
        <>
          <PageSection
            description="An install creates a private Bot you own, scoped to the entry's fields."
            title="Agents you can install"
          >
            <PageRows>
              {agents.map((agent, index) => (
                <React.Fragment key={agent.id}>
                  <AgentRow
                    agent={agent}
                    installed={installedId === agent.id}
                    installing={installingId === agent.id}
                    onInstall={() => {
                      setInstalledId(null);
                      install.mutate({
                        agentId: agent.id,
                        version: agent.version,
                      });
                    }}
                  />
                  {index !== agents.length - 1 && <Separator />}
                </React.Fragment>
              ))}
            </PageRows>
          </PageSection>

          {install.isError ? (
            <PageSection title="Install refused">
              <p className="text-destructive text-sm" role="alert">
                {install.error?.message ?? "That request failed."}
              </p>
            </PageSection>
          ) : null}

          {installedId ? (
            <PageSection title="Installed">
              <p className="text-sm">
                Installed as a private Bot you own. Open it from your Bots list.
              </p>
            </PageSection>
          ) : null}
        </>
      )}
    </PageShell>
  );
}

function AgentRow({
  agent,
  installed,
  installing,
  onInstall,
}: {
  agent: MarketplaceAgent;
  installed: boolean;
  installing: boolean;
  onInstall: () => void;
}) {
  return (
    <Item size="sm">
      <RowMark>
        <IconDownload className="size-4 text-muted-foreground" />
      </RowMark>
      <ItemContent>
        <ItemTitle>{agent.name}</ItemTitle>
        <ItemDescription>{agent.roleDescription}</ItemDescription>
      </ItemContent>
      <ItemActions className="shrink-0 flex-wrap justify-end gap-2">
        <span className="text-muted-foreground text-xs tabular-nums">
          {agent.version}
        </span>
        {agent.installable ? (
          <Button
            disabled={installing || installed}
            onClick={onInstall}
            type="button"
          >
            {installed ? "Installed" : installing ? "Installing…" : "Install"}
            <IconDownload className="ml-1 size-3 shrink-0" />
          </Button>
        ) : (
          <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-[11px] text-muted-foreground">
            Not installable
          </span>
        )}
      </ItemActions>
    </Item>
  );
}
