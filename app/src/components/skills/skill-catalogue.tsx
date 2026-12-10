import { useState } from "react";
import { ConnectionTile } from "@/components/connections/connection-tile";
import { IconBook, IconSearch } from "@/components/edition/niaga-icons";
import { PageSection } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import templates from "@/lib/skills/gangniaga-templates.json";
import source from "@/lib/skills/upstream-catalogue.json";
import { useUiLanguage } from "@/lib/ui-language";

export const skillTemplates = templates;
export function SkillCatalogue({
  installed,
  onSelect,
}: {
  installed: readonly string[];
  onSelect: (slug: string) => void;
}) {
  const bm = useUiLanguage() === "bm";
  const t = (en: string, ms: string) => (bm ? ms : en);
  const [mode, M] = useState<"templates" | "upstream">("templates");
  const [query, Q] = useState("");
  const [provider, P] = useState("");
  const [page, G] = useState(0);
  const needle = query.trim().toLowerCase();
  const items =
    mode === "templates"
      ? templates.map((template) => ({
          id: template.slug,
          title: template.title,
          summary: `${template.category} · ${t("Ready to customize", "Sedia disesuaikan")}`,
          provider: template.provider,
          url: template.reference,
          slug: template.slug,
        }))
      : source.entries.map((e) => ({
          id: e.id,
          title: e.title,
          summary: `${e.provider} · ${e.category}`,
          provider: e.provider,
          url: e.sourceUrl,
          slug: "",
        }));
  const filtered = items.filter(
    (e) =>
      (!provider || e.provider === provider) &&
      [e.title, e.summary, e.id].join(" ").toLowerCase().includes(needle),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 24)),
    active = Math.min(page, pages - 1);
  return (
    <PageSection
      title={t("Skill catalogue", "Katalog Kemahiran")}
      description={t(
        "Ready-to-customize SOPs and upstream skill references. No external scripts or grants are installed automatically.",
        "SOP yang boleh disesuaikan dan rujukan kemahiran luar. Skrip luar tidak dipasang dan kebenaran tidak diberi secara automatik.",
      )}
    >
      <div className="flex flex-wrap gap-2">
        <Button
          className="min-h-11"
          variant={mode === "templates" ? "default" : "ghost"}
          aria-pressed={mode === "templates"}
          onClick={() => {
            M("templates");
            P("");
            G(0);
          }}
        >
          GANGNIAGA ({templates.length})
        </Button>
        <Button
          className="min-h-11"
          variant={mode === "upstream" ? "default" : "ghost"}
          aria-pressed={mode === "upstream"}
          onClick={() => {
            M("upstream");
            P("");
            G(0);
          }}
        >
          {t("Upstream", "Sumber luar")} ({source.entries.length})
        </Button>
      </div>
      <div className="mt-3 grid min-w-0 grid-cols-1 gap-2 @min-[36rem]:grid-cols-[1fr_auto]">
        <div className="relative min-w-0">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="min-h-11 pl-9"
            aria-label={t(
              "Search skill catalogue",
              "Cari dalam katalog kemahiran",
            )}
            placeholder={t("Search skills…", "Cari kemahiran…")}
            value={query}
            onChange={(e) => {
              Q(e.target.value);
              G(0);
            }}
          />
        </div>
        <select
          id="skill-catalogue-source"
          name="skill-source"
          className="min-h-11 min-w-0 rounded-md border bg-background px-3 text-sm"
          aria-label={t("Skill source", "Sumber kemahiran")}
          value={provider}
          onChange={(e) => {
            P(e.target.value);
            G(0);
          }}
        >
          <option value="">{t("All sources", "Semua sumber")}</option>
          {source.sources.map((s) => (
            <option key={s.provider} value={s.provider}>
              {s.provider}
            </option>
          ))}
        </select>
      </div>
      <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
        {filtered.length} {t("results", "hasil")} ·{" "}
        {mode === "upstream"
          ? t(
              "Reference only — compatibility and license review required",
              "Rujukan sahaja. Semak keserasian dan lesen dahulu.",
            )
          : t(
              "Original GANGNIAGA instructions — review before saving",
              "Arahan asal GANGNIAGA. Semak sebelum menyimpan.",
            )}
      </p>
      <section
        className="mt-3 grid min-w-0 grid-cols-1 gap-2 @min-[36rem]:grid-cols-2"
        aria-label={t(
          "Skill catalogue results",
          "Hasil carian katalog kemahiran",
        )}
      >
        {filtered.slice(active * 24, (active + 1) * 24).map((e) => {
          const saved = !!e.slug && installed.includes(e.slug);
          return (
            <ConnectionTile
              key={e.id}
              testId={`skill-catalogue-${e.id}`}
              title={e.title}
              summary={e.summary}
              mark={<IconBook className="size-5" />}
              render={
                saved ? (
                  <div aria-disabled="true" />
                ) : e.slug ? (
                  <button type="button" onClick={() => onSelect(e.slug)} />
                ) : (
                  // biome-ignore lint/a11y/useAnchorContent: ConnectionTile injects accessible title and summary children via Base UI render prop
                  <a href={e.url} target="_blank" rel="noreferrer" />
                )
              }
              action={
                saved ? (
                  <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
                    {t("Saved", "Disimpan")}
                  </span>
                ) : e.slug ? (
                  <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">
                    {t("Customize", "Sesuaikan")}
                  </span>
                ) : (
                  <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">
                    {t("Source", "Sumber")}
                  </span>
                )
              }
            />
          );
        })}
      </section>
      {!filtered.length && (
        <p className="py-6 text-sm text-muted-foreground">
          {t("No matching skills.", "Tiada kemahiran sepadan.")}
        </p>
      )}
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-between gap-2">
          <Button
            className="min-h-11"
            variant="outline"
            disabled={active === 0}
            onClick={() => G(active - 1)}
          >
            {t("Previous", "Sebelumnya")}
          </Button>
          <span className="text-xs">
            {t(
              `Page ${active + 1} of ${pages}`,
              `Halaman ${active + 1} daripada ${pages}`,
            )}
          </span>
          <Button
            className="min-h-11"
            variant="outline"
            disabled={active + 1 === pages}
            onClick={() => G(active + 1)}
          >
            {t("Next", "Seterusnya")}
          </Button>
        </div>
      )}
    </PageSection>
  );
}
