import { useState } from "react";
import { IconBook, IconSearch } from "@/components/edition/niaga-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageSection } from "@/components/layout/page-shell";
import { ConnectionTile } from "@/components/connections/connection-tile";
import source from "@/lib/skills/upstream-catalogue.json";
import templates from "@/lib/skills/gangniaga-templates.json";

export const skillTemplates = templates;
export function SkillCatalogue({
  installed,
  onSelect,
}: {
  installed: readonly string[];
  onSelect: (slug: string) => void;
}) {
  const [mode, M] = useState<"templates" | "upstream">("templates");
  const [query, Q] = useState("");
  const [provider, P] = useState("");
  const [page, G] = useState(0);
  const needle = query.trim().toLowerCase();
  const items =
    mode === "templates"
      ? templates.map((t) => ({
          id: t.slug,
          title: t.title,
          summary: t.category + " · Ready to customize",
          provider: t.provider,
          url: t.reference,
          slug: t.slug,
        }))
      : source.entries.map((e) => ({
          id: e.id,
          title: e.title,
          summary: e.provider + " · " + e.category,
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
      title="Skill catalogue"
      description="Ready-to-customize SOPs and upstream skill references. No external scripts or grants are installed automatically."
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
          Upstream ({source.entries.length})
        </Button>
      </div>
      <div className="mt-3 grid min-w-0 grid-cols-1 gap-2 @min-[36rem]:grid-cols-[1fr_auto]">
        <div className="relative min-w-0">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="min-h-11 pl-9"
            aria-label="Search skill catalogue"
            placeholder="Search skills…"
            value={query}
            onChange={(e) => {
              Q(e.target.value);
              G(0);
            }}
          />
        </div>
        <select
          className="min-h-11 min-w-0 rounded-md border bg-background px-3 text-sm"
          aria-label="Skill source"
          value={provider}
          onChange={(e) => {
            P(e.target.value);
            G(0);
          }}
        >
          <option value="">All sources</option>
          {source.sources.map((s) => (
            <option key={s.provider} value={s.provider}>
              {s.provider}
            </option>
          ))}
        </select>
      </div>
      <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
        {filtered.length} results ·{" "}
        {mode === "upstream"
          ? "Reference only — compatibility and license review required"
          : "Original GANGNIAGA instructions — review before saving"}
      </p>
      <section
        className="mt-3 grid min-w-0 grid-cols-1 gap-2 @min-[36rem]:grid-cols-2"
        aria-label="Skill catalogue results"
      >
        {filtered.slice(active * 24, (active + 1) * 24).map((e) => {
          const saved = !!e.slug && installed.includes(e.slug);
          return (
            <ConnectionTile
              key={e.id}
              testId={"skill-catalogue-" + e.id}
              title={e.title}
              summary={e.summary}
              mark={<IconBook className="size-5" />}
              render={
                e.slug && !saved ? (
                  <button type="button" onClick={() => onSelect(e.slug)} />
                ) : (
                  // biome-ignore lint/a11y/useAnchorContent: ConnectionTile injects accessible title and summary children via Base UI render prop
                  <a href={e.url} target="_blank" rel="noreferrer" />
                )
              }
              action={
                <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">
                  {saved ? "Saved" : e.slug ? "Customize" : "Source"}
                </span>
              }
            />
          );
        })}
      </section>
      {!filtered.length && (
        <p className="py-6 text-sm text-muted-foreground">
          No matching skills.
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
            Previous
          </Button>
          <span className="text-xs">
            Page {active + 1} of {pages}
          </span>
          <Button
            className="min-h-11"
            variant="outline"
            disabled={active + 1 === pages}
            onClick={() => G(active + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </PageSection>
  );
}
