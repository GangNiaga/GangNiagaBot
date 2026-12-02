import { useMemo, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { IconSearch } from "@/components/edition/niaga-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageSection } from "@/components/layout/page-shell";
import { ConnectorBrandLogo, connectorLogo } from "./connector-brand-logo";
import { ConnectionTile } from "./connection-tile";
import { useManagePaths } from "@/lib/manage-paths";
import type { ConnectionRow } from "@/lib/connections/rows";
import type { CatalogueItem } from "@/lib/plugins/queries";
import directory from "@/lib/connections/composio-directory.json";

type Entry = {
  id: string;
  title: string;
  summary: string;
  row?: ConnectionRow;
  native?: CatalogueItem;
  slug?: string;
  docsUrl: string;
};
const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");
const priority = [
  "googledrive",
  "gmail",
  "github",
  "slack",
  "notion",
  "googlesheets",
  "googlecalendar",
  "googledocs",
  "microsoftteams",
  "outlook",
  "onedrive",
  "sharepoint",
  "shopify",
  "stripe",
  "hubspot",
  "salesforce",
  "airtable",
  "linear",
  "asana",
  "trello",
  "clickup",
  "zoom",
  "dropbox",
  "figma",
  "canva",
  "youtube",
  "wordpress",
  "discord",
  "supabase",
  "postgresql",
  "vercel",
  "cloudflare",
];
const PAGE_SIZE = 24;
export function unifiedEntries(
  rows: readonly ConnectionRow[],
  native: readonly CatalogueItem[],
): Entry[] {
  const entries: Entry[] = rows.map((row) => ({
    id: row.key,
    title: row.title,
    summary: row.summary,
    row,
    docsUrl: "",
  }));
  const names = new Set(rows.map((row) => norm(row.title)));
  const keys = new Set(
    rows.map((row) => norm(row.key.replace(/^(composio|arcade)-/, ""))),
  );
  for (const item of native) {
    if (keys.has(norm(item.key)) || names.has(norm(item.title))) continue;
    entries.push({
      id: item.key,
      title: item.title,
      summary: item.summary,
      native: item,
      docsUrl: item.docsUrl,
    });
    names.add(norm(item.title));
    keys.add(norm(item.key));
  }
  const external: Entry[] = directory.entries
    .filter((e) => !keys.has(norm(e.slug)) && !names.has(norm(e.title)))
    .map((e) => ({
      id: "catalogue:" + e.slug,
      title: e.title,
      summary: "Managed connector · setup required",
      slug: e.slug,
      docsUrl: e.docsUrl,
    }));
  const rank = (e: Entry) => {
    const i = priority.indexOf(norm(e.slug ?? e.title));
    return i < 0 ? 999 : i;
  };
  return [...entries, ...external].sort(
    (a, b) =>
      Number(!a.row) - Number(!b.row) ||
      rank(a) - rank(b) ||
      a.title.localeCompare(b.title),
  );
}

export function DiscoverConnectors({
  configured,
  provider,
  admin,
  installed,
  rows,
  native,
  ready,
  renderRow,
}: {
  configured: boolean;
  provider: "composio" | "arcade";
  admin: boolean;
  installed: readonly string[];
  rows: readonly ConnectionRow[];
  native: readonly CatalogueItem[];
  ready: boolean;
  renderRow: (row: ConnectionRow) => ReactNode;
}) {
  const paths = useManagePaths();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState<"all" | "connected" | "setup">("all");
  const entries = useMemo(
    () => unifiedEntries(ready ? rows : [], native),
    [ready, rows, native],
  );
  const connected = entries.filter((e) => e.row?.state === "connected");
  const needle = search.trim().toLowerCase();
  const added = new Set(installed);
  const matches = entries.filter(
    (e) =>
      (filter === "all" ||
        (filter === "connected"
          ? e.row?.state === "connected"
          : !e.row ||
            e.row.state === "available" ||
            e.row.state === "needs_reconnect")) &&
      [e.title, e.summary, e.slug ?? "", e.id]
        .join(" ")
        .toLowerCase()
        .includes(needle),
  );
  const pages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const activePage = Math.min(page, pages - 1);
  const canManage = admin || paths.edition === "personal";
  const canBrowse = configured && provider === "composio" && canManage;
  return (
    <PageSection>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <fieldset
          className="flex flex-wrap gap-1 border-0 p-0"
          aria-label="Connection filters"
        >
          {(
            [
              ["all", "All apps (" + entries.length.toLocaleString() + ")"],
              [
                "connected",
                ready ? "Connected (" + connected.length + ")" : "Connected",
              ],
              ["setup", "Needs setup"],
            ] as const
          ).map(([key, label]) => (
            <Button
              key={key}
              size="sm"
              className="min-h-11"
              variant={filter === key ? "default" : "ghost"}
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                setPage(0);
              }}
            >
              {label}
            </Button>
          ))}
        </fieldset>
        {canManage && (
          <Button
            className="min-h-11"
            variant="outline"
            size="sm"
            render={<Link {...paths.plugins()} />}
          >
            Manage integrations
          </Button>
        )}
      </div>
      <div className="relative mt-3">
        <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="min-h-11 pl-9"
          aria-label="Search connections"
          placeholder="Search all apps…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
        {matches.length.toLocaleString()} results ·{" "}
        {ready ? "Live account status" : "Account status unavailable"}. Provider
        catalogue dated {directory.retrievedAt}; listed apps require setup.
      </p>
      {!configured || provider !== "composio" ? (
        <p className="text-xs text-muted-foreground">
          Managed connector setup required for brokered apps.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Broker key configured; live provider availability and account
          authorization are checked during setup.
        </p>
      )}
      {matches.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {filter === "connected"
            ? "No confirmed connected accounts match this filter."
            : "No apps match this search."}
        </p>
      ) : (
        <section
          className="mt-4 grid grid-cols-1 gap-3 @min-[36rem]:grid-cols-2"
          aria-label="Connector catalogue"
        >
          {matches
            .slice(activePage * PAGE_SIZE, (activePage + 1) * PAGE_SIZE)
            .map((e) => {
              if (e.row) return <div key={e.id}>{renderRow(e.row)}</div>;
              const installed = !!e.native && added.has(e.native.key);
              const setup =
                e.native && canManage ? (
                  <Link {...paths.plugin(e.native.key)} />
                ) : e.slug && canBrowse ? (
                  <Link
                    {...paths.brokerDirectory("composio")}
                    search={{ q: e.slug }}
                  />
                ) : null;
              return (
                <ConnectionTile
                  key={e.id}
                  testId={"catalogue-" + e.id}
                  title={e.title}
                  summary={
                    e.native ? e.summary : "Available through managed apps"
                  }
                  mark={
                    <ConnectorBrandLogo
                      logo={connectorLogo(e.slug ?? e.id, e.title)}
                    />
                  }
                  render={
                    setup ?? (
                      // biome-ignore lint/a11y/useAnchorContent: ConnectionTile injects accessible title and summary children via Base UI render prop
                      <a href={e.docsUrl} target="_blank" rel="noreferrer" />
                    )
                  }
                  action={
                    <span className="flex items-center gap-2">
                      <span className="hidden @min-[52rem]:inline text-xs text-muted-foreground">
                        {installed ? "Installed" : "Setup required"}
                      </span>
                      <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">
                        {setup ? (installed ? "Manage" : "Set up") : "Details"}
                      </span>
                    </span>
                  }
                />
              );
            })}
        </section>
      )}
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <Button
            className="min-h-11"
            size="sm"
            variant="outline"
            disabled={activePage === 0}
            onClick={() => setPage(activePage - 1)}
          >
            Previous
          </Button>
          <span className="text-xs">
            Page {activePage + 1} of {pages}
          </span>
          <Button
            className="min-h-11"
            size="sm"
            variant="outline"
            disabled={activePage + 1 >= pages}
            onClick={() => setPage(activePage + 1)}
          >
            Next
          </Button>
        </div>
      )}
      <a
        className="text-xs text-muted-foreground underline"
        href={directory.source}
        target="_blank"
        rel="noreferrer"
      >
        Provider catalogue source
      </a>
    </PageSection>
  );
}
