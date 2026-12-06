import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import * as React from "react";
import {
  IconApps,
  IconBrandGoogleDrive,
  IconBrandNotion,
  IconChevronRight,
  IconCircleCheck,
  IconPlug,
  IconRefresh,
  IconSearch,
  IconX,
} from "@/components/edition/niaga-icons";
import {
  PageEmpty,
  PageRows,
  PageSection,
  PageShell,
} from "@/components/layout/page-shell";
import { RowMark } from "@/components/layout/row-mark";
import {
  AccessRequestsSection,
  usePendingRequestCounts,
} from "@/components/plugins/access-requests";
import { PluginLogo } from "@/components/plugins/plugin-logo";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import {
  ALWAYS_ON_BUILTIN_APPS,
  isAlwaysOnApp,
  KEYLESS_DEFAULT_APPS,
  nativeConnectionSummary,
} from "@/lib/connections/rows";
import { useManagePaths } from "@/lib/manage-paths";
import {
  refreshAllPluginServersMutationOptions,
  syncPackageDefaultsMutationOptions,
} from "@/lib/plugins/mutations";
import {
  moreAppsRow,
  moreAppsSectionDescription,
  providerVocabulary,
} from "@/lib/plugins/provider-vocabulary";
import {
  type CatalogueItem,
  connectionsQueryOptions,
  type PluginServer,
  personalConnections,
  pluginsPageQueryOptions,
  pluginsProvider,
} from "@/lib/plugins/queries";
import { toolsListError } from "@/lib/plugins/tools-error";
import { type UiLanguage, useUiLanguage } from "@/lib/ui-language";
import { cn } from "@/lib/utils";

/**
 * What this deployment can reach, as one list per state.
 *
 * This screen used to be three tabs: a catalogue of what could be added, a second tab for what had
 * been, and skills. Answering one question about one vendor — is Drive available, and what can it
 * do — meant visiting two of them, and the third was a different kind of thing altogether. Two
 * lists say the same thing in one read: what is connected, and what else there is.
 *
 * Every row goes to that vendor's own page, because what a connector needs configured is not the
 * same from one vendor to the next. A token, an OAuth client, an instance hostname, and a grant per
 * tool per Bot do not fit on a row, and the previous screen's attempt to fit them made a page that
 * scrolled sideways.
 *
 * Drawn under Admin in the team edition and under Settings in the personal one: see `manage-paths`.
 */

/**
 * A vendor's own mark where Tabler ships one. Everything else draws the server's logo, or its
 * initial: a server an administrator added by URL has no catalogue entry and so no mark of its own,
 * and a column of identical plugs would tell one vendor from another no better than no icon at all.
 */
const MARKS: Record<string, React.ComponentType<{ className?: string }>> = {
  "google-drive": IconBrandGoogleDrive,
  notion: IconBrandNotion,
};

function VendorMark({
  id,
  logo,
  name,
}: {
  id: string;
  logo?: string | null;
  name: string;
}) {
  const Brand = MARKS[id];
  if (Brand) return <Brand className="size-4" />;
  return <PluginLogo logo={logo} name={name} />;
}

/**
 * What a connected row says on the right.
 *
 * The current answer rather than the field's name, which is what the layout skill asks of a summary:
 * "4 tools · 2 Bots" tells an administrator where this vendor stands, and "Tools" would not.
 *
 * A vendor reached as the person asking is a special case worth its own words. It can be fully
 * configured — client registered, tools listed — and still answer nothing, because the thing that
 * reads anything is a grant belonging to whoever is asking. "Not connected" is about you, not about
 * the deployment.
 */
function summaryFor(
  server: PluginServer,
  /**
   * The vendor's auth kind, from the catalogue rather than the server record.
   *
   * A server row says what this deployment has stored; whose credential reaches it is a fact about
   * the vendor. Undefined for a server added by URL, which has no catalogue entry and is therefore
   * never reached as a person.
   */
  auth: CatalogueItem["auth"] | undefined,
  youConnected: boolean,
  language: UiLanguage,
): string {
  const bm = language === "bm";
  if (auth === "user-oauth" && !youConnected)
    return bm ? "Belum disambungkan" : "Not connected";
  if (server.tools.length === 0) return bm ? "Belum ada alat" : "No tools yet";

  const bots = new Set(server.tools.flatMap((tool) => tool.grantedTo)).size;
  if (bm)
    return `${server.tools.length} alat · ${bots === 0 ? "tiada Bot" : `${bots} Bot`}`;
  const tools = `${server.tools.length} ${server.tools.length === 1 ? "tool" : "tools"}`;
  if (bots === 0) return `${tools} · no Bots`;
  return `${tools} · ${bots} ${bots === 1 ? "Bot" : "Bots"}`;
}

/**
 * `children` are sections only the team edition's Admin adds below the page's own (the admin's
 * controls for these). The personal edition's Settings renders this page with none.
 */
export function PluginsListPage({
  children,
}: {
  children?: React.ReactNode;
} = {}) {
  const language = useUiLanguage();
  const bm = language === "bm";
  const paths = useManagePaths();
  const queryClient = useQueryClient();
  const plugins = useQuery(pluginsPageQueryOptions());
  const connections = useQuery(connectionsQueryOptions());
  const refreshAll = useMutation(
    refreshAllPluginServersMutationOptions(queryClient),
  );
  const syncDefaults = useMutation(
    syncPackageDefaultsMutationOptions(queryClient),
  );
  /*
   * Requests waiting per app, so an administrator sees which app somebody is asking about from the
   * list, without opening each one. Every request is also listed in full above the lists.
   */
  const requestCounts = usePendingRequestCounts();
  // A NAME for the "More apps" row, which cannot be read off a row that may not exist yet.
  const provider = pluginsProvider(plugins.data);
  const moreApps = moreAppsRow(
    provider,
    plugins.data?.composioConfigured ?? false,
  );

  /*
   * PERSONAL ONLY: a Shared app's connection is the deployment's standing account, not something
   * the signed-in admin connected themselves. Reading it into this set would mark that row "you
   * connected" on a deployment-wide list where nobody connected anything personally.
   */
  const { envVar } = providerVocabulary(provider);
  const connected = new Set(
    personalConnections(connections.data?.connections ?? []).map(
      (row) => row.serverId,
    ),
  );
  const [pluginFilter, setPluginFilter] = React.useState("");
  const query = pluginFilter.trim().toLowerCase();
  const servers = plugins.data?.servers ?? [];
  const catalogue = plugins.data?.catalogue ?? [];
  const added = new Set(servers.map((s) => s.id));
  const explore = catalogue.filter((entry) => !added.has(entry.key));
  /** Keyed by catalogue key, which is also the server id, so a row can ask how it is reached. */
  const authByKey = new Map(catalogue.map((entry) => [entry.key, entry.auth]));

  const filteredServers = query
    ? servers.filter(
        (s) =>
          s.title.toLowerCase().includes(query) ||
          s.id.toLowerCase().includes(query) ||
          s.summary.toLowerCase().includes(query) ||
          nativeConnectionSummary(s.summary, language)
            .toLowerCase()
            .includes(query),
      )
    : servers;
  const filteredExplore = query
    ? explore.filter(
        (entry) =>
          entry.title.toLowerCase().includes(query) ||
          entry.key.toLowerCase().includes(query) ||
          entry.summary.toLowerCase().includes(query) ||
          nativeConnectionSummary(entry.summary, language)
            .toLowerCase()
            .includes(query),
      )
    : explore;

  const totalTools = servers.reduce((sum, s) => sum + s.tools.length, 0);
  const autoLoadedCount = servers.filter((server) => {
    const auth = authByKey.get(server.id);
    return (
      auth === "builtin" ||
      isAlwaysOnApp(server.id) ||
      (auth === "none" && KEYLESS_DEFAULT_APPS.includes(server.id))
    );
  }).length;

  const defaultKeys = [...ALWAYS_ON_BUILTIN_APPS, ...KEYLESS_DEFAULT_APPS];
  const catalogueKeys = new Set(catalogue.map((entry) => entry.key));
  const missingDefaults = defaultKeys.filter(
    (key) => catalogueKeys.has(key) && !added.has(key),
  );
  const connectedDefaultIds = defaultKeys.filter((key) => added.has(key));
  const busy = refreshAll.isPending || syncDefaults.isPending;
  const actionError = refreshAll.error ?? syncDefaults.error;

  return (
    <PageShell
      description={
        bm
          ? "Sambungkan perkhidmatan syarikat dan tentukan Bot yang boleh menggunakan alat bagi setiap perkhidmatan."
          : "Connect services for your company, then choose which Bots can use each service’s tools."
      }
      title={bm ? "Pemalam" : "Plugins"}
    >
      {/* Pending, error, empty, rows — pending first, so no sentence asserts anything mid-fetch. */}
      {plugins.isPending ? null : plugins.error ? (
        <p className="mt-12 text-destructive text-sm" role="alert">
          {bm
            ? "Pemalam tidak dapat dimuatkan. Muat semula halaman."
            : "Couldn't load plugins. Reload the page."}
        </p>
      ) : (
        <>
          {actionError ? (
            <p className="mt-4 text-destructive text-sm" role="alert">
              {actionError.message}
            </p>
          ) : null}

          {/*
           * First, because each one is somebody waiting. All of them, not only those about an app
           * that is connected: an app nobody has switched on has no page of its own to list them on.
           */}
          <AccessRequestsSection />

          {servers.length + explore.length > 0 ? (
            <div
              className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/80 bg-card px-3.5 py-2.5"
              data-slot="plugins-telemetry-bar"
            >
              <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  {servers.length} {bm ? "disambungkan" : "Connected"}
                </span>
                <span className="text-border">•</span>
                <span className="text-muted-foreground">
                  {bm
                    ? `${totalTools} alat dimuatkan`
                    : `${totalTools} ${totalTools === 1 ? "tool" : "tools"} loaded`}
                </span>
                <span className="text-border">•</span>
                <span className="text-muted-foreground">
                  {autoLoadedCount}{" "}
                  {bm ? "dimuatkan secara automatik" : "auto-loaded"}
                </span>
              </div>

              <div className="relative w-full sm:w-64">
                <IconSearch className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  aria-label={bm ? "Tapis pemalam" : "Filter plugins"}
                  className="h-8 w-full rounded-md border border-border bg-background pr-7 pl-8 text-xs text-foreground outline-none transition-colors placeholder:text-muted-foreground focus:border-ring"
                  onChange={(e) => setPluginFilter(e.target.value)}
                  placeholder={
                    bm
                      ? "Tapis pemalam atau keupayaan…"
                      : "Filter plugins or capabilities…"
                  }
                  type="search"
                  value={pluginFilter}
                />
                {pluginFilter ? (
                  <button
                    aria-label={
                      bm ? "Kosongkan penapis pemalam" : "Clear plugin filter"
                    }
                    className="absolute right-1.5 top-1/2 flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                    onClick={() => setPluginFilter("")}
                    type="button"
                  >
                    <IconX className="size-3" />
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          <PageSection
            action={
              servers.length > 0 || missingDefaults.length > 0 ? (
                <div className="flex items-center gap-1.5">
                  {missingDefaults.length > 0 ? (
                    <Button
                      disabled={busy}
                      onClick={() => {
                        refreshAll.reset();
                        syncDefaults.mutate({
                          missingKeys: missingDefaults,
                          refreshIds: connectedDefaultIds,
                        });
                      }}
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      {syncDefaults.isPending
                        ? bm
                          ? "Menyegerakkan tetapan lalai…"
                          : "Syncing defaults…"
                        : bm
                          ? "Segerakkan tetapan lalai pakej"
                          : "Sync package defaults"}
                    </Button>
                  ) : null}
                  {servers.length > 0 ? (
                    <Button
                      disabled={busy}
                      onClick={() => {
                        syncDefaults.reset();
                        refreshAll.mutate(servers.map((s) => s.id));
                      }}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      <IconRefresh
                        className={cn(
                          "size-3.5",
                          refreshAll.isPending && "motion-safe:animate-spin",
                        )}
                      />
                      {refreshAll.isPending
                        ? bm
                          ? "Memuat semula…"
                          : "Refreshing…"
                        : bm
                          ? "Muat semula semua"
                          : "Refresh all"}
                    </Button>
                  ) : null}
                </div>
              ) : undefined
            }
            description={
              bm
                ? "Ditambah untuk semua pengguna. Buka pemalam untuk menyediakannya dan memilih Bot yang boleh menggunakan alatnya."
                : "Added for everybody. Open one to set it up and choose which Bots get its tools."
            }
            title={bm ? "Disambungkan" : "Connected"}
          >
            {servers.length === 0 ? (
              <PageEmpty
                icon={IconPlug}
                title={bm ? "Belum ada sambungan" : "Nothing connected yet"}
              >
                {bm
                  ? "Pilih daripada senarai di bawah."
                  : "Pick one from the list below."}
              </PageEmpty>
            ) : filteredServers.length === 0 ? (
              <PageEmpty
                icon={IconSearch}
                title={
                  bm
                    ? "Tiada pemalam tersambung yang sepadan"
                    : "No matching connected plugins"
                }
              >
                {bm
                  ? `Kosongkan penapis untuk melihat semua ${servers.length} pemalam yang disambungkan.`
                  : `Clear the filter to see all ${servers.length} connected plugins.`}
              </PageEmpty>
            ) : (
              <PageRows>
                {filteredServers.map((server, index) => {
                  const auth = authByKey.get(server.id);
                  const autoLoaded =
                    auth === "builtin" ||
                    isAlwaysOnApp(server.id) ||
                    (auth === "none" &&
                      KEYLESS_DEFAULT_APPS.includes(server.id));
                  return (
                    <React.Fragment key={server.id}>
                      {/*
                       * A real link with no children. `useRender` merges props, and children passed
                       * here replace the row's own — the media, content and actions all vanish and
                       * the row draws empty. Its accessible name comes from the title inside it.
                       */}
                      <Item
                        data-testid={`plugin-${server.id}`}
                        render={<Link {...paths.plugin(server.id)} />}
                        size="sm"
                      >
                        <RowMark>
                          <VendorMark
                            id={server.id}
                            logo={server.logo}
                            name={server.title}
                          />
                        </RowMark>
                        <ItemContent>
                          <ItemTitle>{server.title}</ItemTitle>
                          {/*
                           * The vendor's last failure takes the description's place when there is
                           * one. A server with no tools and no explanation reads as a server that
                           * offers nothing, which sends somebody looking in the wrong place.
                           */}
                          <ItemDescription
                            className={
                              server.lastError ? "text-destructive" : undefined
                            }
                          >
                            {toolsListError(server.lastError, {
                              title: server.title,
                              personal: false,
                            }) ??
                              nativeConnectionSummary(server.summary, language)}
                          </ItemDescription>
                        </ItemContent>
                        <ItemActions className="shrink-0 flex-wrap justify-end gap-2">
                          <PendingRequests
                            count={requestCounts?.byApp[server.id] ?? 0}
                          />
                          {autoLoaded ? (
                            <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 font-medium text-[11px] text-emerald-700 dark:text-emerald-400">
                              {bm
                                ? "Dimuatkan secara automatik"
                                : "Auto-loaded"}
                            </span>
                          ) : auth === "none" ? (
                            <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-[11px] text-muted-foreground">
                              {bm ? "Tanpa kunci" : "Keyless"}
                            </span>
                          ) : null}
                          <span className="text-muted-foreground text-xs tabular-nums">
                            {summaryFor(
                              server,
                              auth,
                              connected.has(server.id),
                              language,
                            )}
                          </span>
                          <IconChevronRight className="size-4 shrink-0 text-muted-foreground" />
                        </ItemActions>
                      </Item>
                      {index !== filteredServers.length - 1 && <Separator />}
                    </React.Fragment>
                  );
                })}
              </PageRows>
            )}
          </PageSection>

          <PageSection
            description={
              bm
                ? "Pelayan pihak pertama yang sudah disemak. Buka pemalam untuk menambahnya."
                : "Reviewed, first-party servers. Open one to add it."
            }
            title={bm ? "Terokai pemalam" : "Explore plugins"}
          >
            {catalogue.length === 0 ? (
              <PageEmpty
                icon={IconPlug}
                title={bm ? "Katalog belum tersedia" : "No catalogue available"}
              >
                {bm
                  ? "Tiada pemalam dalam katalog buat masa ini."
                  : "There are no catalogue plugins to show yet."}
              </PageEmpty>
            ) : explore.length === 0 ? (
              <PageEmpty
                icon={IconCircleCheck}
                title={bm ? "Semua sudah disambungkan" : "All connected"}
              >
                {bm
                  ? "Semua pemalam dalam katalog sudah disambungkan."
                  : "Every plugin in the catalogue is connected."}
              </PageEmpty>
            ) : filteredExplore.length === 0 ? (
              <PageEmpty
                icon={IconSearch}
                title={
                  bm
                    ? "Tiada pemalam sepadan dalam katalog"
                    : "No matching plugins in catalogue"
                }
              >
                {bm
                  ? `Kosongkan penapis untuk melihat semua ${explore.length} pemalam dalam katalog.`
                  : `Clear the filter to see all ${explore.length} catalogue plugins.`}
              </PageEmpty>
            ) : (
              <PageRows>
                {filteredExplore.map((entry: CatalogueItem, index) => {
                  return (
                    <React.Fragment key={entry.key}>
                      <Item
                        data-testid={`plugin-${entry.key}`}
                        render={<Link {...paths.plugin(entry.key)} />}
                        size="sm"
                      >
                        <RowMark>
                          <VendorMark id={entry.key} name={entry.title} />
                        </RowMark>
                        <ItemContent>
                          <ItemTitle>{entry.title}</ItemTitle>
                          <ItemDescription>
                            {nativeConnectionSummary(entry.summary, language)}
                          </ItemDescription>
                        </ItemContent>
                        <ItemActions className="shrink-0 flex-wrap justify-end gap-2">
                          <PendingRequests
                            count={requestCounts?.byApp[entry.key] ?? 0}
                          />
                          {entry.auth === "none" ? (
                            <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-[11px] text-muted-foreground">
                              {bm ? "Tanpa kunci" : "Keyless"}
                            </span>
                          ) : entry.auth === "builtin" ? (
                            <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-[11px] text-muted-foreground">
                              {bm ? "Terbina dalam" : "Built-in"}
                            </span>
                          ) : null}
                          <span className="text-muted-foreground text-xs">
                            {bm ? "Belum ditambah" : "Not added"}
                          </span>
                          <IconChevronRight className="size-4 shrink-0 text-muted-foreground" />
                        </ItemActions>
                      </Item>
                      {index !== filteredExplore.length - 1 && <Separator />}
                    </React.Fragment>
                  );
                })}
              </PageRows>
            )}
          </PageSection>

          <PageSection
            description={
              bm
                ? "Aplikasi tambahan boleh disambungkan melalui OpenBot. Aplikasi ini belum disemak."
                : moreAppsSectionDescription(provider)
            }
            title={bm ? "Aplikasi lain" : "More apps"}
          >
            <PageRows>
              {/*
               * The row states the setting rather than hiding the feature. A deployment with no
               * Composio key still says that Composio is a thing this build can do and names the
               * variable that turns it on — a section that simply vanished would leave an
               * administrator with nothing to search for, and nothing to tell them the handful of
               * connectors above is not the whole story.
               */}
              {moreApps.linked ? (
                <Item
                  data-testid="plugin-directory"
                  /* The ACTIVE provider's own directory, by the provider rather than a path
                     written here: a hard-coded path is the lowercase spelling of a vendor name,
                     which is how this row pointed every Arcade deployment at a screen that
                     redirected it straight back. `brokerDirectory` names only routes the
                     generated route tree has, so a path no route answers does not compile. */
                  render={<Link {...paths.brokerDirectory(provider)} />}
                  size="sm"
                >
                  <RowMark>
                    <IconApps className="size-4" />
                  </RowMark>
                  <ItemContent>
                    <ItemTitle>
                      {bm ? "Terokai aplikasi" : moreApps.title}
                    </ItemTitle>
                    <ItemDescription>
                      {bm
                        ? moreApps.linked
                          ? "Semak katalog untuk mencari aplikasi yang boleh disambungkan."
                          : `Tetapkan ${envVar} untuk memaparkan katalog aplikasi.`
                        : moreApps.description}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <IconChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </ItemActions>
                </Item>
              ) : (
                /* No chevron and no link: the row goes nowhere, because there is nowhere to go
                   until the key is set. */
                <Item data-testid="plugin-directory" size="sm">
                  <RowMark>
                    <IconApps className="size-4" />
                  </RowMark>
                  <ItemContent>
                    <ItemTitle>
                      {bm ? "Terokai aplikasi" : moreApps.title}
                    </ItemTitle>
                    <ItemDescription>
                      {bm
                        ? moreApps.linked
                          ? "Semak katalog untuk mencari aplikasi yang boleh disambungkan."
                          : `Tetapkan ${envVar} untuk memaparkan katalog aplikasi.`
                        : moreApps.description}
                    </ItemDescription>
                  </ItemContent>
                </Item>
              )}
            </PageRows>
          </PageSection>
        </>
      )}
      {children}
    </PageShell>
  );
}

/**
 * "2 requests", beside a row's summary, in the foreground colour so it is the first thing on the
 * row that reads as something to do. Nothing at zero: a count of nothing on every row is noise.
 */
function PendingRequests({ count }: { count: number }) {
  const bm = useUiLanguage() === "bm";
  if (count === 0) return null;
  return (
    <span className="font-medium text-foreground text-xs tabular-nums">
      {count} {bm ? "permintaan" : count === 1 ? "request" : "requests"}
    </span>
  );
}
