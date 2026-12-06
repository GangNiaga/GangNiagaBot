import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  IconChevronLeft,
  IconChevronRight,
  IconHierarchy2,
  IconHistory,
  IconPlus,
  IconSearch,
} from "@/components/edition/niaga-icons";
import {
  PageCard,
  PageEmpty,
  PageRows,
  PageSection,
  PageShell,
} from "@/components/layout/page-shell";
import { BotResponsibilities } from "@/components/responsibilities/responsibilities";
import { NewRoutineButton } from "@/components/routines/new-routine-button";
import { RoutinesList } from "@/components/routines/routines-list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { useCreateWorkflow } from "@/lib/automation/mutations";
import { useWorkflows } from "@/lib/automation/queries";
import {
  automationRelativeTime,
  automationRunLabel,
  useAutomationCopy,
} from "@/lib/automation-copy";
import {
  type RoutineRecord,
  routineRunsQueryOptions,
  routinesQueryOptions,
} from "@/lib/routines/queries";
import { useUiLanguage } from "@/lib/ui-language";
import { WorkflowEditor } from "./workflow-editor";

export type AutomationHubTab = "workflows" | "routines" | "goals" | "history";

function RoutineRunDetailList({
  bm,
  routineId,
}: {
  bm: boolean;
  routineId: string;
}) {
  const t = useAutomationCopy();
  const runs = useQuery(routineRunsQueryOptions(routineId));
  if (runs.isPending) {
    return (
      <p role="status" className="text-xs text-muted-foreground">
        {bm ? "Memuatkan log pelaksanaan…" : "Loading run log…"}
      </p>
    );
  }
  if (runs.error) {
    return (
      <p role="alert" className="text-xs text-destructive">
        {t(runs.error.message, "Log pelaksanaan gagal dimuatkan.")}
      </p>
    );
  }
  if (!runs.data?.length) {
    return (
      <p className="text-xs text-muted-foreground">
        {bm ? "Belum ada pelaksanaan direkodkan." : "No recorded runs yet."}
      </p>
    );
  }
  return (
    <ul className="space-y-1.5 text-xs">
      {runs.data.map((run) => (
        <li
          key={run.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-xs border border-border/70 bg-background px-2.5 py-1.5"
        >
          <span className="font-mono uppercase">
            {automationRunLabel(run.status, t) ?? run.status}
          </span>
          <span className="text-muted-foreground">
            {run.source === "run_now"
              ? t("Run now", "Jalankan sekarang")
              : run.source === "trigger"
                ? t("Triggered", "Dicetuskan")
                : t("Scheduled", "Mengikut jadual")}{" "}
            · {automationRelativeTime(run.startedAt, bm ? "bm" : "en")}
          </span>
          {run.error ? (
            <span className="basis-full text-destructive">{run.error}</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function ExecutionHistoryPanel({ bm }: { bm: boolean }) {
  const t = useAutomationCopy();
  const routines = useQuery(routinesQueryOptions());
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const rows: RoutineRecord[] = routines.data?.routines ?? [];
  const withRuns = rows.filter((row) => row.lastRun !== null);

  return (
    <PageSection
      className="mt-0"
      title={bm ? "Sejarah Pelaksanaan Rutin" : "Routine Run History"}
      description={
        bm
          ? "Semak status pelaksanaan terkini bagi rutin berjadual aktif (sejarah aliran kerja belum disatukan di sini)."
          : "Inspect recent run outcomes for active scheduled routines (workflow run history is not aggregated here)."
      }
      action={
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-11"
          onClick={() => void routines.refetch()}
        >
          {bm ? "Muat semula" : "Refresh"}
        </Button>
      }
    >
      {routines.isPending ? (
        <p role="status" className="mt-4 text-sm text-muted-foreground">
          {bm ? "Memuatkan sejarah rutin…" : "Loading routine history…"}
        </p>
      ) : routines.error ? (
        <div className="mt-4 space-y-2">
          <p role="alert" className="text-sm text-destructive">
            {t(routines.error.message, "Sejarah rutin gagal dimuatkan.")}
          </p>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => void routines.refetch()}
          >
            {bm ? "Cuba lagi" : "Retry"}
          </Button>
        </div>
      ) : withRuns.length === 0 ? (
        <PageEmpty
          icon={IconHistory}
          title={
            bm
              ? "Belum ada pelaksanaan direkodkan"
              : "No executions recorded yet"
          }
        >
          {bm
            ? "Jalankan rutin berjadual untuk melihat rekod status di sini."
            : "Run a scheduled routine to inspect run status and errors here."}
        </PageEmpty>
      ) : (
        <PageRows>
          {withRuns.map((routine, index) => {
            const status = routine.lastRun?.status ?? "running";
            const expanded = expandedId === routine.id;
            return (
              <div key={routine.id}>
                {index > 0 && <Separator />}
                <Item
                  size="sm"
                  className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] @min-[36rem]:flex"
                >
                  <ItemMedia variant="icon">
                    <IconHistory />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle className="break-words">
                      {routine.title || routine.schedule}
                    </ItemTitle>
                    <ItemDescription className="line-clamp-none break-words">
                      {routine.schedule} · {routine.timezone}
                      {routine.lastRun?.at
                        ? ` · ${automationRelativeTime(routine.lastRun.at, bm ? "bm" : "en")}`
                        : ""}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions className="col-span-full shrink-0 justify-end">
                    <span
                      className={
                        status === "failed"
                          ? "rounded-xs border border-destructive/40 bg-destructive/10 px-1.5 py-0.5 font-mono text-xs uppercase text-destructive"
                          : status === "succeeded"
                            ? "rounded-xs border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-xs uppercase text-emerald-700 dark:text-emerald-400"
                            : "rounded-xs border border-border bg-muted px-1.5 py-0.5 font-mono text-xs uppercase text-muted-foreground"
                      }
                    >
                      {automationRunLabel(status, t) ?? status}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="min-h-11"
                      aria-expanded={expanded}
                      onClick={() =>
                        setExpandedId(expanded ? null : routine.id)
                      }
                    >
                      {expanded
                        ? bm
                          ? "Tutup log"
                          : "Hide log"
                        : bm
                          ? "Lihat log"
                          : "Inspect"}
                    </Button>
                  </ItemActions>
                </Item>
                {expanded ? (
                  <div className="border-t border-border/60 bg-muted/20 px-4 py-3">
                    <RoutineRunDetailList bm={bm} routineId={routine.id} />
                  </div>
                ) : null}
              </div>
            );
          })}
        </PageRows>
      )}
    </PageSection>
  );
}

export function AutomationPage() {
  const bm = useUiLanguage() === "bm";
  const [tab, T] = useState<AutomationHubTab>("workflows");
  const [selected, S] = useState("");
  const [creating, C] = useState(false);
  const [name, N] = useState("");
  const [description, D] = useState("");
  const [search, Q] = useState("");
  const workflows = useWorkflows({ language: bm ? "bm" : "en" });
  const create = useCreateWorkflow();
  const rows = workflows.data?.workflows ?? [];
  const matching = rows.filter((row) =>
    `${row.name} ${row.description ?? ""}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const newWorkflow = (
    <Button
      className="min-h-11 shrink-0"
      variant="outline"
      onClick={() => {
        create.reset();
        C(true);
      }}
    >
      <IconPlus />
      {bm ? "Aliran baharu" : "New workflow"}
    </Button>
  );
  if (selected)
    return (
      <PageShell
        title={
          rows.find((r) => r.id === selected)?.name ??
          (bm ? "Aliran kerja" : "Workflow")
        }
        className="@container min-w-0"
      >
        <div>
          <Button className="min-h-11" variant="ghost" onClick={() => S("")}>
            <IconChevronLeft />
            {bm ? "Semua aliran kerja" : "All workflows"}
          </Button>
        </div>
        <WorkflowEditor key={selected} workflowId={selected} />
      </PageShell>
    );
  return (
    <PageShell
      title={bm ? "Automasi" : "Automation"}
      description={
        bm
          ? "Urus aliran kerja, jadual, matlamat Bot dan sejarah pelaksanaan rutin."
          : "Manage workflows, scheduled routines, ongoing Bot goals, and routine run history."
      }
      className="@container min-w-0"
    >
      <div
        role="tablist"
        aria-label={bm ? "Bahagian hab automasi" : "Automation Hub sections"}
        className="mt-6 flex flex-wrap items-center gap-1"
      >
        {(
          [
            ["workflows", bm ? "Aliran kerja" : "Workflows"],
            ["routines", bm ? "Rutin Berjadual" : "Scheduled Routines"],
            ["goals", bm ? "Matlamat Bot" : "Bot Goals"],
            ["history", bm ? "Sejarah Rutin" : "Routine History"],
          ] as const
        ).map(([key, label]) => (
          <Button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-controls={`automation-${key}`}
            id={`automation-tab-${key}`}
            className="min-h-11 shrink-0 px-3"
            variant={tab === key ? "secondary" : "ghost"}
            onClick={() => {
              T(key);
              C(false);
            }}
          >
            {label}
          </Button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`automation-${tab}`}
        aria-labelledby={`automation-tab-${tab}`}
        className="min-w-0"
      >
        {tab === "routines" ? (
          <section aria-label={bm ? "Rutin berjadual" : "Scheduled Routines"}>
            <PageSection
              className="mt-0"
              title={bm ? "Jadual berkala" : "Routines"}
              action={<NewRoutineButton />}
              description={
                bm
                  ? "Tugasan yang Bot jalankan mengikut jadual."
                  : "Work your Bots do for you on a schedule."
              }
            />
            <RoutinesList embedded />
          </section>
        ) : tab === "goals" ? (
          <section aria-label={bm ? "Matlamat Bot" : "Bot Goals"}>
            <BotResponsibilities />
          </section>
        ) : tab === "history" ? (
          <section
            aria-label={bm ? "Sejarah pelaksanaan" : "Execution History"}
          >
            <ExecutionHistoryPanel bm={bm} />
          </section>
        ) : (
          <PageSection
            className="mt-0"
            title={bm ? "Aliran kerja" : "Workflows"}
            action={creating ? undefined : newWorkflow}
            description={
              bm
                ? "Bina definisi langkah dan simpan revisi."
                : "Build and manage versioned workflow definitions."
            }
          >
            {creating ? (
              <PageCard>
                <form
                  className="space-y-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!name.trim() || create.isPending) return;
                    create.mutate(
                      {
                        name: name.trim(),
                        description: description.trim() || undefined,
                      },
                      {
                        onSuccess: (result) => {
                          N("");
                          D("");
                          C(false);
                          S(result.id);
                        },
                      },
                    );
                  }}
                >
                  <div className="space-y-1 text-sm">
                    <label
                      className="block"
                      htmlFor="automation-new-workflow-name"
                    >
                      {bm ? "Nama aliran kerja" : "Workflow name"}
                    </label>
                    <Input
                      id="automation-new-workflow-name"
                      className="min-h-11 text-[16px] md:text-sm"
                      value={name}
                      maxLength={200}
                      required
                      autoFocus
                      onChange={(e) => N(e.target.value)}
                    />
                  </div>
                  <label
                    htmlFor="automation-new-workflow-description"
                    className="block space-y-1 text-sm"
                  >
                    <span>{bm ? "Keterangan" : "Description"}</span>
                    <Textarea
                      id="automation-new-workflow-description"
                      className="min-h-20 w-full bg-background text-[16px] md:text-sm"
                      value={description}
                      maxLength={2000}
                      onChange={(e) => D(e.target.value)}
                    />
                  </label>
                  {create.error && (
                    <p role="alert" className="text-sm text-destructive">
                      {bm
                        ? "Aliran kerja gagal dicipta. Cuba lagi."
                        : create.error.message}
                    </p>
                  )}
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button
                      className="min-h-11"
                      type="button"
                      variant="outline"
                      disabled={create.isPending}
                      onClick={() => C(false)}
                    >
                      {bm ? "Batal" : "Cancel"}
                    </Button>
                    <Button
                      className="min-h-11"
                      type="submit"
                      disabled={!name.trim() || create.isPending}
                    >
                      {create.isPending
                        ? bm
                          ? "Sedang mencipta…"
                          : "Creating…"
                        : bm
                          ? "Cipta"
                          : "Create workflow"}
                    </Button>
                  </div>
                </form>
              </PageCard>
            ) : null}
            {workflows.isPending ? (
              <p role="status" className="mt-4 text-sm text-muted-foreground">
                {bm ? "Memuatkan aliran kerja…" : "Loading workflows…"}
              </p>
            ) : workflows.error ? (
              <div className="mt-4 space-y-2">
                <p role="alert" className="text-sm text-destructive">
                  {bm
                    ? "Aliran kerja gagal dimuatkan."
                    : workflows.error.message}
                </p>
                <Button
                  variant="outline"
                  className="min-h-11"
                  onClick={() => void workflows.refetch()}
                >
                  {bm ? "Cuba lagi" : "Retry"}
                </Button>
              </div>
            ) : rows.length === 0 ? (
              <PageEmpty
                icon={IconHierarchy2}
                title={bm ? "Belum ada aliran kerja" : "No workflows yet"}
              >
                {bm
                  ? "Cipta aliran kerja pertama."
                  : "Create your first workflow to organize repeatable steps."}
              </PageEmpty>
            ) : (
              <>
                <div className="relative mt-4">
                  <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="min-h-11 pl-9 text-[16px] md:text-sm"
                    aria-label={bm ? "Cari aliran kerja" : "Search workflows"}
                    placeholder={bm ? "Cari…" : "Search workflows…"}
                    value={search}
                    onChange={(e) => Q(e.target.value)}
                  />
                </div>
                <p
                  className="mt-2 text-xs text-muted-foreground"
                  aria-live="polite"
                >
                  {matching.length} / {rows.length}
                </p>
                {matching.length ? (
                  <PageRows>
                    {matching.map((row, index) => (
                      <div key={row.id}>
                        {index > 0 && <Separator />}
                        <Item
                          size="sm"
                          className="min-h-14 min-w-0 flex-nowrap text-left"
                          render={
                            <button type="button" onClick={() => S(row.id)} />
                          }
                        >
                          <ItemMedia variant="icon">
                            <IconHierarchy2 />
                          </ItemMedia>
                          <ItemContent className="min-w-0">
                            <ItemTitle className="break-words">
                              {row.name}
                            </ItemTitle>
                            <ItemDescription className="break-words">
                              {row.description ||
                                (bm
                                  ? "Definisi aliran kerja"
                                  : "Workflow definition")}
                            </ItemDescription>
                          </ItemContent>
                          <ItemActions className="shrink-0">
                            <span className="text-xs text-muted-foreground">
                              v{row.currentRevision}
                            </span>
                            <IconChevronRight className="size-4 text-muted-foreground" />
                          </ItemActions>
                        </Item>
                      </div>
                    ))}
                  </PageRows>
                ) : (
                  <p className="mt-4 text-sm text-muted-foreground">
                    {bm
                      ? "Tiada aliran kerja yang sepadan."
                      : "No matching workflows."}
                  </p>
                )}
              </>
            )}
          </PageSection>
        )}
      </div>
    </PageShell>
  );
}
