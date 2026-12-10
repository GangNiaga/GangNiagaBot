import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AbstractAvatar } from "@/components/agents/abstract-avatar";
import {
  IconCheck,
  IconDownload,
  IconLock,
  IconSparkles,
  IconWorld,
} from "@/components/edition/niaga-icons";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { agentKeys } from "@/lib/agents/queries";
import { client } from "@/lib/client";

export type MarketplaceCatalogAgent = {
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

async function fetchMarketplaceCatalog(): Promise<MarketplaceCatalogAgent[]> {
  const response = await fetch("/api/agents/marketplace", {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error("Could not load Agent Marketplace catalogue.");
  }
  const data = (await response.json()) as {
    agents?: MarketplaceCatalogAgent[];
  };
  return Array.isArray(data.agents) ? data.agents : [];
}

export function AgentMarketplaceSection() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [installedIds, setInstalledIds] = useState<Record<string, string>>({});

  const catalog = useQuery({
    queryKey: ["agents", "marketplace"] as const,
    queryFn: fetchMarketplaceCatalog,
  });

  const installMutation = useMutation({
    mutationFn: async (entry: MarketplaceCatalogAgent) => {
      setInstallingId(entry.id);
      const res = await client(
        `/api/agents/marketplace/${encodeURIComponent(entry.id)}/install`,
        {
          method: "POST",
          body: { version: entry.version },
          fallback: `Could not install ${entry.name}.`,
        },
      );
      return (await res.json()) as { agent?: { id: string; name: string } };
    },
    onSuccess: async (payload, entry) => {
      const newId = payload.agent?.id;
      if (newId) {
        setInstalledIds((prev) => ({ ...prev, [entry.id]: newId }));
      }
      await queryClient.invalidateQueries({ queryKey: agentKeys.all });
      toast.add({
        title: `${entry.name} (v${entry.version}) installed to your Bots.`,
        type: "success",
      });
    },
    onError: (err) => {
      toast.add({
        title:
          err instanceof Error ? err.message : "Marketplace install failed.",
        type: "error",
      });
    },
    onSettled: () => {
      setInstallingId(null);
    },
  });

  const entries = catalog.data ?? [];

  return (
    <section
      aria-label="Agent Marketplace Catalogue"
      className="mt-6 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
            <IconSparkles className="size-3.5" />
            <span>Reviewed Templates</span>
          </div>
          <h2 className="text-base font-semibold text-foreground">
            Agent Marketplace
          </h2>
          <p className="text-xs text-muted-foreground">
            Discover pre-configured GangNiaga AI coworkers with pinned versions
            and install them into your workspace in one click.
          </p>
        </div>
        <span className="rounded-md border border-border bg-muted/60 px-2.5 py-1 font-mono text-[11px] text-muted-foreground">
          {entries.length} template{entries.length === 1 ? "" : "s"}
        </span>
      </div>

      {catalog.isPending ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">
          Loading Agent Marketplace…
        </div>
      ) : catalog.isError ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
        >
          {catalog.error instanceof Error
            ? catalog.error.message
            : "Could not load Agent Marketplace."}
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">
          No marketplace templates are registered on this server.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {entries.map((entry) => {
            const installedAgentId = installedIds[entry.id];
            const busy = installingId === entry.id && installMutation.isPending;

            return (
              <div
                key={entry.id}
                data-testid={`marketplace-card-${entry.id}`}
                className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4 shadow-2xs transition hover:border-primary/40"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AbstractAvatar
                        name={entry.name}
                        seed={entry.id}
                        size={36}
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-foreground">
                          {entry.name}
                        </h3>
                        <p className="truncate text-xs text-muted-foreground">
                          {entry.title}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                      v{entry.version}
                    </span>
                  </div>

                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {entry.roleDescription}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3">
                  <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                    {entry.visibility === "public" ? (
                      <>
                        <IconWorld className="size-3.5" />
                        <span>Shared template</span>
                      </>
                    ) : (
                      <>
                        <IconLock className="size-3.5" />
                        <span>Private Bot</span>
                      </>
                    )}
                    {entry.framework ? ` • ${entry.framework}` : ""}
                  </span>

                  {installedAgentId ? (
                    <Button
                      className="min-h-11 sm:min-h-0"
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        void navigate({
                          to: "/bots/$agentId",
                          params: { agentId: installedAgentId },
                        })
                      }
                    >
                      <IconCheck className="size-3.5" />
                      Open Installed Bot
                    </Button>
                  ) : entry.installable ? (
                    <Button
                      className="min-h-11 sm:min-h-0"
                      type="button"
                      size="sm"
                      disabled={busy}
                      onClick={() => installMutation.mutate(entry)}
                    >
                      <IconDownload className="size-3.5" />
                      {busy ? "Installing…" : "Install Bot"}
                    </Button>
                  ) : (
                    <span className="rounded bg-muted px-2 py-1 text-[11px] text-muted-foreground">
                      Included in workspace
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
