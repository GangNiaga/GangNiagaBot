import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ComponentPreview } from "@/components/component-preview";
import { IconSearch } from "@/components/edition/niaga-icons";
import { PageShell } from "@/components/layout/page-shell";
import { SettingsItemBackground } from "@/components/settings/background";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { componentListQueryOptions } from "@/lib/components/queries";
import { galleryComponent } from "@/lib/copilot/gallery-registry";
import { deploymentCapabilitiesQueryOptions } from "@/lib/deployment/queries";

/**
 * What a Bot can draw, for the person it draws for.
 *
 * The same gallery an administrator governs, with none of the governing. Published components only:
 * an unpublished one is not something any Bot can put on screen, so listing it here would describe a
 * capability nobody has.
 *
 * Each card says what the component shows in the person's words, its `summary`. Not the published
 * description: that is written for the model, names other tools and says "deployment", and was shown
 * here until a person on the personal edition read "Show what this deployment has actually been
 * doing" under Activity report. A playground component has no words but the ones its admin
 * published, so it keeps those.
 */
export const Route = createFileRoute("/_authed/settings/components-gallery/")({
  component: RouteComponent,
});

/**
 * The intro and the empty state, by edition. The team edition has an admin who publishes components
 * and decides which Bot uses which. The personal edition has no Admin: every component is published
 * when OpenBot starts and every Bot can use all of them, so there is nothing to say an admin does.
 */
const WORDS = {
  team: {
    intro:
      "Browse components that Bots can display in conversations. An admin controls which components each Bot can use.",
    emptyTitle: "Nothing published yet",
    empty: "When an admin publishes a component, it will show up here.",
  },
  personal: {
    intro:
      "Browse the components your Bots can show in conversations. Every Bot can use all of them.",
    emptyTitle: "No components yet",
    empty:
      "Components show up here once OpenBot has loaded them. Reload the page if this stays empty.",
  },
} as const;

function RouteComponent() {
  const components = useQuery(componentListQueryOptions());
  // Until the edition is known, the team edition's words, as everywhere else that reads it.
  const edition =
    useQuery(deploymentCapabilitiesQueryOptions()).data?.edition ?? "team";
  const words = WORDS[edition];
  const published = useMemo(
    () => components.data?.filter((component) => component.published) ?? [],
    [components.data],
  );
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState<string>("all");

  const kinds = useMemo(
    () => Array.from(new Set(published.map((c) => c.kind))).sort(),
    [published],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return published.filter((component) => {
      if (kindFilter !== "all" && component.kind !== kindFilter) return false;
      if (!q) return true;
      const summary =
        galleryComponent(component.name)?.summary ??
        component.publishedDescription ??
        "";
      return (
        component.title.toLowerCase().includes(q) ||
        component.name.toLowerCase().includes(q) ||
        component.kind.toLowerCase().includes(q) ||
        summary.toLowerCase().includes(q)
      );
    });
  }, [kindFilter, published, search]);

  return (
    <PageShell description={words.intro} title="Components gallery">
      {components.isPending ? null : components.error ? (
        <div className="mt-12 space-y-2">
          <p className="text-destructive text-sm" role="alert">
            Couldn't load components. Reload the page.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void components.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : published.length === 0 ? (
        <Empty className="mt-12 min-h-[30dvh] border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{words.emptyTitle}</EmptyTitle>
            <EmptyDescription className="text-pretty">
              {words.empty}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="mt-8 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-sm">
              <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                aria-label="Search components"
                className="pl-9"
                placeholder="Search components…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
            <fieldset
              aria-label="Filter components by category"
              className="m-0 border-0 p-0 flex flex-wrap items-center gap-1.5"
            >
              <Button
                type="button"
                size="xs"
                variant={kindFilter === "all" ? "default" : "outline"}
                aria-pressed={kindFilter === "all"}
                onClick={() => setKindFilter("all")}
              >
                All ({published.length})
              </Button>
              {kinds.map((kind) => (
                <Button
                  key={kind}
                  type="button"
                  size="xs"
                  variant={kindFilter === kind ? "default" : "outline"}
                  aria-pressed={kindFilter === kind}
                  onClick={() => setKindFilter(kind)}
                  className="capitalize"
                >
                  {kind}
                </Button>
              ))}
            </fieldset>
          </div>

          {filtered.length === 0 ? (
            <Empty className="min-h-[24dvh] border border-dashed">
              <EmptyHeader>
                <EmptyTitle>No matching components</EmptyTitle>
                <EmptyDescription className="text-pretty">
                  Clear your search or category filter to see all published
                  components.
                </EmptyDescription>
              </EmptyHeader>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearch("");
                  setKindFilter("all");
                }}
              >
                Clear filters
              </Button>
            </Empty>
          ) : (
            <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-2">
              {filtered.map((component) => {
                const compiled = galleryComponent(component.name);
                const fnCount = component.functions.length;
                return (
                  <Link
                    className="flex aspect-square flex-col overflow-hidden rounded-xs border border-border bg-card text-left outline-none transition-colors hover:border-ring focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    data-testid={`gallery-${component.name}`}
                    key={component.name}
                    params={{ name: component.name }}
                    to="/settings/components-gallery/$name"
                  >
                    <div className="min-h-32 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="line-clamp-1 font-medium text-sm">
                          {component.title}
                        </h4>
                        <span className="rounded-xs border border-border bg-muted px-1.5 py-0.5 font-mono text-xs uppercase text-muted-foreground">
                          {component.kind}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-muted-foreground text-xs">
                        {compiled?.summary ?? component.publishedDescription}
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 font-mono text-xs">
                        <span
                          className={
                            compiled
                              ? "rounded-xs border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-700 dark:text-emerald-400"
                              : "rounded-xs border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-amber-700 dark:text-amber-400"
                          }
                        >
                          {compiled ? "Renderer compiled" : "No local renderer"}
                        </span>
                        <span className="rounded-xs border border-border bg-muted/60 px-1.5 py-0.5 text-muted-foreground">
                          {component.withheldFrom.length > 0
                            ? `Restricted (${component.withheldFrom.length} Bot${component.withheldFrom.length === 1 ? "" : "s"} withheld)`
                            : "Access: all Bots"}
                        </span>
                        <span className="rounded-xs border border-border bg-muted/60 px-1.5 py-0.5 text-muted-foreground">
                          {component.hasUnpublishedChanges
                            ? "Draft changes pending"
                            : "Runtime not probed"}
                        </span>
                        <span className="rounded-xs border border-border bg-muted/60 px-1.5 py-0.5 text-muted-foreground">
                          {fnCount > 0
                            ? `${fnCount} data source${fnCount === 1 ? "" : "s"}`
                            : "Model input"}
                        </span>
                      </div>
                    </div>
                    <div className="relative flex-1">
                      <div className="absolute top-0 left-0 h-full w-full p-3">
                        <SettingsItemBackground className="h-full w-full rounded-xs" />
                      </div>
                      <div className="absolute top-0 left-0 z-10 h-full w-full p-3">
                        <ComponentPreview
                          kind={component.kind}
                          name={component.name}
                        />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}
    </PageShell>
  );
}
