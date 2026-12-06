import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import * as React from "react";
import {
  IconChevronRight,
  IconFileText,
  IconPlus,
  IconSearch,
} from "@/components/edition/niaga-icons";
import {
  PageEmpty,
  PageRows,
  PageSection,
  PageShell,
} from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { grantRoster } from "@/lib/agents/grant-roster";
import { grantSummary } from "@/lib/agents/grant-summary";
import { agentListQueryOptions } from "@/lib/agents/queries";
import { deploymentCapabilitiesQueryOptions } from "@/lib/deployment/queries";
import { useManagePaths } from "@/lib/manage-paths";
import { pluginsPageQueryOptions } from "@/lib/plugins/queries";
import { useUiLanguage } from "@/lib/ui-language";

/**
 * The deployment's skills: named instructions a person invokes with `/` and a Bot follows.
 *
 * Its own screen rather than a tab on Plugins, because a skill is not a connector. It adds no
 * capability at all: it can only ask a Bot to use tools that Bot was already granted, and every one
 * of those calls is still decided, policy-checked and audited. That is why anybody may write one for
 * themselves on their own Skills page, while adding an MCP server stays an administrator's decision.
 *
 * A list of rows that each open the skill's own page (`skill-page.tsx`), as Plugins does for its
 * tools. Each row used to carry a chip for every Bot and a Remove button, so at a few Bots the
 * skill's own name lost the fight for attention. Writing one is its own page too
 * (`new-skill-page.tsx`).
 */
export function SkillsPage() {
  const bm = useUiLanguage() === "bm";
  const t = (en: string, ms: string) => (bm ? ms : en);
  const paths = useManagePaths();
  const plugins = useQuery(pluginsPageQueryOptions());
  const { data: agents } = useQuery(agentListQueryOptions());
  const { data: hiddenAgents } = useQuery(agentListQueryOptions(true));
  // In the personal edition this sits under Settings, beside the person's own skills on Capabilities.
  const personal =
    useQuery(deploymentCapabilitiesQueryOptions()).data?.edition === "personal";

  const skills = plugins.data?.skills ?? [];
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<
    "all" | "active" | "unassigned"
  >("all");
  const serverIds = React.useMemo(
    () => new Set((plugins.data?.servers ?? []).map((srv) => srv.id)),
    [plugins.data?.servers],
  );
  const filteredSkills = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return skills.filter((skill) => {
      const bots = grantRoster({
        roster: agents ?? [],
        hidden: hiddenAgents ?? [],
        holders: skill.grantedTo,
      });
      const held = bots.filter((bot) =>
        skill.grantedTo.includes(bot.id),
      ).length;
      if (statusFilter === "active" && held === 0) return false;
      if (statusFilter === "unassigned" && held > 0) return false;
      if (!q) return true;
      return (
        skill.title.toLowerCase().includes(q) ||
        (skill.summary ?? "").toLowerCase().includes(q) ||
        skill.slug.toLowerCase().includes(q)
      );
    });
  }, [agents, hiddenAgents, search, skills, statusFilter]);

  const newSkill = (size: "lg" | "sm") => (
    <Button
      render={(props) => <Link {...props} {...paths.newSkill()} />}
      size={size}
      variant={size === "lg" ? "default" : "outline"}
    >
      <IconPlus />
      {t("New skill", "Kemahiran baharu")}
    </Button>
  );

  return (
    <PageShell
      action={newSkill("lg")}
      description={
        personal
          ? t(
              "Write instructions your Bots follow when you pick a skill from the / menu. A skill only uses what a Bot can already do.",
              "Tulis arahan yang diikuti oleh bot apabila kau memilih kemahiran dalam menu /. Kemahiran hanya menggunakan fungsi yang bot sudah boleh jalankan.",
            )
          : t(
              "Write instructions a Bot follows when someone picks a skill from the / menu. A skill only uses what a Bot can already do, and you choose which Bots offer it.",
              "Tulis arahan yang diikuti apabila seseorang memilih kemahiran dalam menu /. Pilih bot yang menyediakannya. Kemahiran hanya menggunakan fungsi yang bot sudah boleh jalankan.",
            )
      }
      title={t("Skills", "Kemahiran")}
    >
      {/* One section, so no title: the page title already names it. */}
      <PageSection>
        {/* A read that failed says so; `isPending` goes false on it too, and it is not "none". */}
        {plugins.isPending ? null : !plugins.data ? (
          <div className="mt-4 space-y-2">
            <p className="text-destructive text-sm" role="alert">
              {t(
                "Couldn't load skills. Reload the page.",
                "Tak dapat memuatkan kemahiran. Muat semula halaman.",
              )}
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void plugins.refetch()}
            >
              {t("Retry", "Cuba lagi")}
            </Button>
          </div>
        ) : skills.length === 0 ? (
          <PageEmpty
            action={newSkill("sm")}
            icon={IconFileText}
            title={t("No skills yet", "Belum ada kemahiran")}
          >
            {personal
              ? t(
                  "Write one. Your Bots offer it as soon as you save.",
                  "Tulis kemahiran baharu. Bot boleh menawarkannya sebaik sahaja disimpan.",
                )
              : t(
                  "Write one, then choose which Bots offer it.",
                  "Tulis kemahiran baharu, kemudian pilih bot yang menawarkannya.",
                )}
          </PageEmpty>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 max-w-sm">
                <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  aria-label={t("Search skills", "Cari kemahiran")}
                  className="pl-9"
                  placeholder={t("Search skills…", "Cari kemahiran…")}
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              <fieldset
                aria-label={t(
                  "Filter skills by assignment",
                  "Tapis kemahiran mengikut penugasan",
                )}
                className="m-0 border-0 p-0 flex flex-wrap items-center gap-1.5"
              >
                {(
                  [
                    [
                      "all",
                      t(`All (${skills.length})`, `Semua (${skills.length})`),
                    ],
                    ["active", t("Assigned", "Diberi tugas")],
                    ["unassigned", t("Unassigned", "Belum diberi tugas")],
                  ] as const
                ).map(([key, label]) => (
                  <Button
                    key={key}
                    type="button"
                    size="xs"
                    variant={statusFilter === key ? "default" : "outline"}
                    aria-pressed={statusFilter === key}
                    onClick={() => setStatusFilter(key)}
                  >
                    {label}
                  </Button>
                ))}
              </fieldset>
            </div>

            {filteredSkills.length === 0 ? (
              <PageEmpty
                action={
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setSearch("");
                      setStatusFilter("all");
                    }}
                  >
                    {t("Clear filters", "Kosongkan penapis")}
                  </Button>
                }
                icon={IconFileText}
                title={t("No matching skills", "Tiada kemahiran sepadan")}
              >
                {t(
                  "Clear your search or filter to see all registered Bot skills.",
                  "Kosongkan carian atau penapis untuk melihat semua kemahiran bot berdaftar.",
                )}
              </PageEmpty>
            ) : (
              <PageRows>
                {filteredSkills.map((skill, index) => {
                  /*
                   * Counted over the same Bots the skill's page draws a switch for, so the number here
                   * and the switches there always agree. See `grantRoster` for why hidden holders count.
                   */
                  const bots = grantRoster({
                    roster: agents ?? [],
                    hidden: hiddenAgents ?? [],
                    holders: skill.grantedTo,
                  });
                  const held = bots.filter((bot) =>
                    skill.grantedTo.includes(bot.id),
                  ).length;
                  const missingServers = skill.tools
                    .map((ref) => ref.split("/")[0] ?? "")
                    .filter((srv) => srv.length > 0 && !serverIds.has(srv));
                  return (
                    <React.Fragment key={skill.slug}>
                      {/* A real link with no children: children passed to `render` replace the row's own. */}
                      <Item
                        render={<Link {...paths.skill(skill.slug)} />}
                        size="sm"
                      >
                        <ItemContent>
                          <ItemTitle>{skill.title}</ItemTitle>
                          {/*
                           * The name and what it is for. Not the command: the `/` menu finds a skill by
                           * its name, so the command is the skill's key rather than something to read.
                           */}
                          {skill.summary ? (
                            <ItemDescription>{skill.summary}</ItemDescription>
                          ) : null}
                        </ItemContent>
                        <ItemActions>
                          {missingServers.length > 0 ? (
                            <span className="rounded-xs border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-xs text-amber-700 dark:text-amber-400">
                              {t("Tool missing", "Alat tidak tersedia")}
                            </span>
                          ) : null}
                          <span className="text-muted-foreground text-xs">
                            {bm
                              ? `${held} daripada ${bots.length} bot`
                              : grantSummary(held, bots.length)}
                          </span>
                          <IconChevronRight className="size-4 shrink-0 text-muted-foreground" />
                        </ItemActions>
                      </Item>
                      {index !== filteredSkills.length - 1 && <Separator />}
                    </React.Fragment>
                  );
                })}
              </PageRows>
            )}
          </div>
        )}
      </PageSection>
    </PageShell>
  );
}
