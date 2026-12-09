import { Link } from "@tanstack/react-router";
import { type ReactNode, useMemo, useState } from "react";
import { IconSearch } from "@/components/edition/niaga-icons";
import { PageSection } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import directory from "@/lib/connections/composio-directory.json";
import {
  type ConnectionRow,
  nativeConnectionSummary,
} from "@/lib/connections/rows";
import { useManagePaths } from "@/lib/manage-paths";
import type { CatalogueItem } from "@/lib/plugins/queries";
import {
  type UiLanguage,
  uiLanguageTag,
  useUiLanguage,
} from "@/lib/ui-language";
import { ConnectionTile } from "./connection-tile";
import { ConnectorBrandLogo, connectorLogo } from "./connector-brand-logo";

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
  language: UiLanguage = "en",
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
      summary: nativeConnectionSummary(item.summary, language),
      native: item,
      docsUrl: item.docsUrl,
    });
    names.add(norm(item.title));
    keys.add(norm(item.key));
  }
  const external: Entry[] = directory.entries
    .filter((e) => !keys.has(norm(e.slug)) && !names.has(norm(e.title)))
    .map((e) => ({
      id: `catalogue:${e.slug}`,
      title: e.title,
      summary:
        language === "bm"
          ? "Penyambung terurus · perlu disediakan"
          : "Managed connector · setup required",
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
  const language = useUiLanguage();
  const bm = language === "bm";
  const tag = uiLanguageTag(language);
  const paths = useManagePaths();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState<"all" | "connected" | "setup">("all");
  const entries = useMemo(
    () => unifiedEntries(ready ? rows : [], native, language),
    [language, ready, rows, native],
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
      [
        e.title,
        e.summary,
        e.slug ?? "",
        e.id,
        e.slug
          ? bm
            ? "Managed connector · setup required"
            : "Penyambung terurus · perlu disediakan"
          : "",
      ]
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
          aria-label={bm ? "Penapis sambungan" : "Connection filters"}
        >
          {(
            [
              [
                "all",
                `${bm ? "Semua aplikasi" : "All apps"} (${entries.length.toLocaleString(tag)})`,
              ],
              [
                "connected",
                ready
                  ? `${bm ? "Disambungkan" : "Connected"} (${connected.length.toLocaleString(tag)})`
                  : bm
                    ? "Disambungkan"
                    : "Connected",
              ],
              ["setup", bm ? "Perlu disediakan" : "Needs setup"],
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
            {bm ? "Urus integrasi" : "Manage integrations"}
          </Button>
        )}
      </div>
      <div className="relative mt-3">
        <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="min-h-11 pl-9"
          aria-label={bm ? "Cari sambungan" : "Search connections"}
          placeholder={bm ? "Cari semua aplikasi…" : "Search all apps…"}
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(0);
          }}
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
        {bm
          ? `${matches.length.toLocaleString(tag)} hasil · ${ready ? "Status akaun semasa" : "Status akaun tidak tersedia"}. Katalog penyedia bertarikh ${directory.retrievedAt}; aplikasi dalam katalog perlu disediakan.`
          : `${matches.length.toLocaleString(tag)} results · ${ready ? "Live account status" : "Account status unavailable"}. Provider catalogue dated ${directory.retrievedAt}; listed apps require setup.`}
      </p>
      {!configured || provider !== "composio" ? (
        <p className="text-xs text-muted-foreground">
          {bm
            ? "Sediakan penyambung terurus untuk aplikasi pihak ketiga."
            : "Managed connector setup required for brokered apps."}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {bm
            ? "Kunci perantara telah disediakan. Ketersediaan penyedia dan kebenaran akaun disemak semasa persediaan."
            : "Broker key configured; live provider availability and account authorization are checked during setup."}
        </p>
      )}
      {matches.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {filter === "connected"
            ? bm
              ? "Tiada akaun yang disahkan tersambung sepadan dengan penapis ini."
              : "No confirmed connected accounts match this filter."
            : bm
              ? "Tiada aplikasi sepadan dengan carian ini."
              : "No apps match this search."}
        </p>
      ) : (
        <section
          className="mt-4 grid grid-cols-1 gap-3 @min-[36rem]:grid-cols-2"
          aria-label={bm ? "Katalog penyambung" : "Connector catalogue"}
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
                  testId={`catalogue-${e.id}`}
                  title={e.title}
                  summary={
                    e.native
                      ? e.summary
                      : bm
                        ? "Tersedia melalui penyambung terurus"
                        : "Available through managed apps"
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
                        {installed
                          ? bm
                            ? "Dipasang"
                            : "Installed"
                          : bm
                            ? "Perlu disediakan"
                            : "Setup required"}
                      </span>
                      <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">
                        {setup
                          ? installed
                            ? bm
                              ? "Urus"
                              : "Manage"
                            : bm
                              ? "Sediakan"
                              : "Set up"
                          : bm
                            ? "Butiran"
                            : "Details"}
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
            {bm ? "Sebelumnya" : "Previous"}
          </Button>
          <span className="text-xs">
            {bm
              ? `Halaman ${activePage + 1} daripada ${pages}`
              : `Page ${activePage + 1} of ${pages}`}
          </span>
          <Button
            className="min-h-11"
            size="sm"
            variant="outline"
            disabled={activePage + 1 >= pages}
            onClick={() => setPage(activePage + 1)}
          >
            {bm ? "Seterusnya" : "Next"}
          </Button>
        </div>
      )}
      <a
        className="text-xs text-muted-foreground underline"
        href={directory.source}
        target="_blank"
        rel="noreferrer"
      >
        {bm ? "Sumber katalog penyedia" : "Provider catalogue source"}
      </a>
    </PageSection>
  );
}
