import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Fragment, useState } from "react";
import { AbstractAvatar } from "@/components/agents/abstract-avatar";
import {
  IconClock,
  IconHistory,
  IconPlayerPause,
  IconPlayerPlay,
  IconTrash,
} from "@/components/edition/niaga-icons";
import {
  PageEmpty,
  PageRows,
  PageSection,
} from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { agentListQueryOptions } from "@/lib/agents/queries";
import {
  type AutomationCopy,
  automationRelativeTime,
  automationRunLabel,
  useAutomationCopy,
} from "@/lib/automation-copy";
import {
  deleteRoutineMutationOptions,
  runRoutineNowMutationOptions,
  setRoutineEnabledMutationOptions,
} from "@/lib/routines/mutations";
import {
  nothingIsFiring,
  type RoutineRecord,
  type RoutineRunRecord,
  routineRunsQueryOptions,
  routinesQueryOptions,
} from "@/lib/routines/queries";
import { type UiLanguage, useUiLanguage } from "@/lib/ui-language";
import { cn } from "@/lib/utils";
import { queryClient } from "@/query-client";
import { NewRoutineButton } from "./new-routine-button";

/**
 * What the last-run cell says, and in what tone.
 *
 * `lastRun === null` and `lastRun.status === null` are different facts, and saying the wrong one
 * invents news: the first is "this routine has never finished a run," the second is "one is open
 * right now" — which is also what a run stuck open after repeated dispatch failures looks like from
 * here. Neither is a failure, so neither gets the destructive tone; only `status: "failed"` does.
 */
function lastRunLabel(
  lastRun: RoutineRecord["lastRun"],
  t: AutomationCopy,
  language: UiLanguage,
): {
  text: string;
  className: string;
  /** The chip's dot, which carries the tone so the text can stay readable. */
  dot: string;
} {
  if (lastRun === null) {
    return {
      text: t("Hasn't run yet", "Belum pernah dijalankan"),
      className: "text-muted-foreground",
      dot: "bg-muted-foreground/40",
    };
  }
  if (lastRun.status === null) {
    return {
      text: t("Running…", "Sedang berjalan…"),
      className: "text-muted-foreground",
      dot: "animate-pulse bg-muted-foreground",
    };
  }
  const when = lastRun.at
    ? automationRelativeTime(lastRun.at, language)
    : t("recently", "sebentar tadi");
  if (lastRun.status === "failed") {
    return {
      text: `${t("Failed", "Gagal")} ${when}`,
      className: "text-destructive",
      dot: "bg-destructive",
    };
  }
  if (lastRun.status === "skipped") {
    return {
      text: `${t("Skipped", "Dilangkau")} ${when}`,
      className: "text-amber-600 dark:text-amber-500",
      dot: "bg-amber-500",
    };
  }
  if (lastRun.status === "succeeded") {
    return {
      text: `${t("Ran", "Dijalankan")} ${when}`,
      className: "text-muted-foreground",
      dot: "bg-emerald-500",
    };
  }
  // An outcome this DTO doesn't recognise degrades to a neutral label rather than an invented
  // success — the contract typing (`RoutineRunOutcome | null`) makes a fourth outcome a build-time
  // error, but this is the runtime fallback if that ever slips through.
  return {
    text: `${t("Finished", "Selesai")} ${when}`,
    className: "text-muted-foreground",
    dot: "bg-muted-foreground/40",
  };
}

/**
 * One fact about a routine, worn as a small pill so the footer reads as a row of states rather
 * than a sentence.
 */
function Chip({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border bg-background/60 px-2 py-0.5 text-xs",
        className,
      )}
    >
      {children}
    </span>
  );
}

const RUN_STATUS: Record<
  RoutineRunRecord["status"],
  { text: string; dot: string; className: string }
> = {
  running: {
    text: "Running",
    dot: "animate-pulse bg-muted-foreground",
    className: "",
  },
  succeeded: { text: "Succeeded", dot: "bg-emerald-500", className: "" },
  failed: {
    text: "Failed",
    dot: "bg-destructive",
    className: "text-destructive",
  },
  skipped: {
    text: "Skipped",
    dot: "bg-amber-500",
    className: "text-amber-600 dark:text-amber-500",
  },
  waiting: { text: "Waiting for you", dot: "bg-sky-500", className: "" },
};

/** Every firing of one routine, newest first, each linking to the thread it ran in. */
function RoutineRuns({ routine }: { routine: RoutineRecord }) {
  const t = useAutomationCopy();
  const language = useUiLanguage();
  const runs = useQuery(routineRunsQueryOptions(routine.id));
  // Pending renders nothing: t("No runs yet.", "Belum ada pelaksanaan.") would otherwise flash for the fetch.
  if (runs.isPending) return null;
  if (runs.error)
    return (
      <p className="text-destructive text-xs" role="alert">
        {t(runs.error.message, "Sejarah rutin gagal dimuatkan.")}
      </p>
    );
  if (!runs.data?.length)
    return (
      <p className="text-muted-foreground text-xs">
        {t("No runs yet.", "Belum ada pelaksanaan.")}
      </p>
    );
  return (
    <ul className="flex w-full flex-col gap-1.5">
      {runs.data.map((run) => {
        const status = RUN_STATUS[run.status] ?? RUN_STATUS.skipped;
        return (
          <li
            className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs"
            key={run.id}
          >
            <span
              className={cn(
                "inline-flex items-center gap-1.5",
                status.className,
              )}
            >
              <span className={cn("size-1.5 rounded-full", status.dot)} />
              {automationRunLabel(run.status, t) ?? status.text}
            </span>
            <span className="text-muted-foreground">
              {run.source === "run_now"
                ? t("Run now", "Jalankan sekarang")
                : run.source === "trigger"
                  ? t("Triggered", "Dicetuskan")
                  : t("Scheduled", "Mengikut jadual")}{" "}
              · {automationRelativeTime(run.startedAt, language)}
            </span>
            {routine.channel.gone ? null : (
              <Link
                className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
                params={{ channelId: routine.channel.id }}
                to="/channel/$channelId"
              >
                {t("Open conversation", "Buka perbualan")}
              </Link>
            )}
            {run.error ? (
              <span className="basis-full text-muted-foreground">
                {run.error}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The signed-in person's standing instructions: a switch to stop one taking effect, and a delete
 * that ends it for good.
 *
 * Scoped by `agentId` on a Bot's Routines page, unscoped on the Routines page. One query either way —
 * the list is owner-scoped and small, so the scope is a filter here rather than a second endpoint.
 */
export function RoutinesList({
  agentId,
  embedded = false,
}: {
  /** Show only the routines this Bot carries out. Absent shows all of the person's. */
  agentId?: string;
  /** Where the page section's own top margin is somebody else's spacing. */
  embedded?: boolean;
} = {}) {
  const t = useAutomationCopy();
  const language = useUiLanguage();
  const routines = useQuery(routinesQueryOptions());
  /* Names and faces for the Bot chip, hidden Bots included: a routine outlives hiding its Bot. */
  const shownBots = useQuery({
    ...agentListQueryOptions(),
    enabled: agentId === undefined,
  });
  const hiddenBots = useQuery({
    ...agentListQueryOptions(true),
    enabled: agentId === undefined,
  });
  const bots = new Map(
    [...(shownBots.data ?? []), ...(hiddenBots.data ?? [])].map((bot) => [
      bot.id,
      bot,
    ]),
  );
  const setEnabled = useMutation(setRoutineEnabledMutationOptions(queryClient));
  const deleteRoutine = useMutation(deleteRoutineMutationOptions(queryClient));
  const runNow = useMutation(runRoutineNowMutationOptions(queryClient));
  /** Which routine's run history is open. One at a time keeps the list scannable. */
  const [historyId, setHistoryId] = useState<string | null>(null);
  /** The routine a delete is being confirmed for, or null. Its own dialog rather than one per row. */
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [botFilter, setBotFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "enabled" | "paused"
  >("all");
  const scopedRows = (routines.data?.routines ?? []).filter(
    (row) => agentId === undefined || row.agentId === agentId,
  );
  const rows = scopedRows.filter((row) => {
    if (
      agentId === undefined &&
      botFilter !== "all" &&
      row.agentId !== botFilter
    ) {
      return false;
    }
    if (statusFilter === "enabled" && !row.enabled) return false;
    if (statusFilter === "paused" && row.enabled) return false;
    return true;
  });
  const sweep = routines.data?.sweep;
  const noWorker = nothingIsFiring(sweep, scopedRows.length);
  const confirming = scopedRows.find((row) => row.id === confirmingId) ?? null;
  const botFilterOptions = [...new Set(scopedRows.map((row) => row.agentId))];

  return (
    <PageSection className={embedded ? "mt-0" : undefined}>
      {agentId === undefined && scopedRows.length > 0 ? (
        <section
          aria-label={t("Filter routines", "Tapis rutin")}
          className="mt-4 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { value: "all", label: t("All statuses", "Semua status") },
                { value: "enabled", label: t("Enabled", "Aktif") },
                { value: "paused", label: t("Paused", "Dijeda") },
              ] as const
            ).map((option) => (
              <Button
                aria-pressed={statusFilter === option.value}
                key={option.value}
                onClick={() => setStatusFilter(option.value)}
                size="xs"
                type="button"
                variant={statusFilter === option.value ? "default" : "ghost"}
              >
                {option.label}
              </Button>
            ))}
          </div>
          {botFilterOptions.length > 1 ? (
            <select
              aria-label={t(
                "Filter routines by Bot",
                "Tapis rutin mengikut Bot",
              )}
              className="h-8 min-w-0 rounded-md border border-border bg-background px-2.5 text-xs text-foreground outline-none focus:border-ring"
              onChange={(event) => setBotFilter(event.target.value)}
              value={botFilter}
            >
              <option value="all">{t("All Bots", "Semua Bot")}</option>
              {botFilterOptions.map((id) => (
                <option key={id} value={id}>
                  {bots.get(id)?.name ?? id}
                </option>
              ))}
            </select>
          ) : null}
        </section>
      ) : null}

      {setEnabled.error || runNow.error ? (
        <p className="mt-4 text-destructive text-sm" role="alert">
          {t(
            setEnabled.error?.message ?? runNow.error?.message ?? "",
            "Tindakan rutin gagal. Cuba lagi.",
          )}
        </p>
      ) : null}

      {/* A fact about the deployment rather than a row to act on, so said as a sentence. */}
      {noWorker ? (
        <p className="mt-4 text-muted-foreground text-sm" role="alert">
          <span className="font-medium text-amber-600 dark:text-amber-500">
            {t("Routines aren't running.", "Rutin tidak berjalan.")}
          </span>{" "}
          {sweep?.lastSweptAt
            ? t(
                `OpenBot last checked them ${automationRelativeTime(sweep.lastSweptAt, language)}. None will run until it starts again. Ask an admin if this keeps happening.`,
                `Semakan terakhir ${automationRelativeTime(sweep.lastSweptAt, language)}. Rutin tidak akan berjalan sehingga perkhidmatan disambung. Hubungi pentadbir jika masalah berterusan.`,
              )
            : t(
                "OpenBot hasn't started running routines yet, so none of these will run. Ask an admin to set this up.",
                "Aplikasi belum menjalankan rutin ini. Minta pentadbir menyediakannya.",
              )}
        </p>
      ) : null}

      {/* Pending renders nothing: the empty-state sentence would otherwise flash for the fetch. */}
      {routines.isPending ? null : routines.error ? (
        <p className="mt-4 text-destructive text-sm" role="alert">
          {t(
            "Couldn't load your routines. Reload the page.",
            "Rutin gagal dimuatkan. Muat semula halaman.",
          )}
        </p>
      ) : scopedRows.length === 0 ? (
        <PageEmpty
          action={<NewRoutineButton agentId={agentId} variant="outline" />}
          icon={IconClock}
          title={
            agentId
              ? t(
                  "No routines for this Bot yet",
                  "Bot ini belum mempunyai rutin",
                )
              : t("No routines yet", "Belum ada rutin")
          }
        >
          {agentId
            ? t(
                'Set one up with New routine, or ask it something like "every weekday at 9, send me…".',
                "Pilih Rutin baharu atau beritahu Bot ini, contohnya “setiap hari bekerja pada pukul 9, hantar…”.",
              )
            : t(
                'Set one up with New routine, or ask a Bot something like "every weekday at 9, send me…".',
                "Pilih Rutin baharu atau beritahu Bot, contohnya “setiap hari bekerja pada pukul 9, hantar…”.",
              )}
        </PageEmpty>
      ) : rows.length === 0 ? (
        <PageEmpty
          action={
            <Button
              onClick={() => {
                setBotFilter("all");
                setStatusFilter("all");
              }}
              size="sm"
              type="button"
              variant="outline"
            >
              {t("Clear filters", "Kosongkan penapis")}
            </Button>
          }
          icon={IconClock}
          title={t(
            "No routines match these filters",
            "Tiada rutin sepadan dengan penapis ini",
          )}
        >
          {t(
            "Change or clear the Bot and status filters to see your routines.",
            "Ubah atau kosongkan penapis Bot dan status untuk melihat rutin anda.",
          )}
        </PageEmpty>
      ) : (
        <PageRows>
          {rows.map((routine, index) => {
            const lastRun = lastRunLabel(routine.lastRun, t, language);
            const bot = bots.get(routine.agentId);
            return (
              <Fragment key={routine.id}>
                {index > 0 ? <Separator /> : null}
                <Item size="sm">
                  <ItemMedia variant="icon">
                    {routine.enabled ? <IconClock /> : <IconPlayerPause />}
                  </ItemMedia>
                  {/* Paused reads at a glance: the content dims, and a chip below says the word. */}
                  <ItemContent className={routine.enabled ? "" : "opacity-60"}>
                    {/*
                     * Named by the person, the name heads the row and the schedule takes a line of
                     * its own under it, so a narrow window never squeezes the name to fit it.
                     */}
                    {routine.title ? (
                      <>
                        <ItemTitle>{routine.title}</ItemTitle>
                        <p className="text-muted-foreground text-xs">
                          {routine.schedule} · {routine.timezone}
                        </p>
                      </>
                    ) : (
                      <ItemTitle>
                        {routine.schedule}
                        <span className="font-normal text-muted-foreground text-xs">
                          {routine.timezone}
                        </span>
                      </ItemTitle>
                    )}
                    <ItemDescription>{routine.instruction}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    {/*
                     * Binary and immediate: it takes effect when switched, there is no save.
                     * Disabled only while its own write is in flight, so switching one routine
                     * does not freeze the rest of the list — the same idiom the per-tool plugins
                     * page uses for its per-Bot grant switches.
                     */}
                    <Switch
                      aria-label={t(
                        `Enable the routine scheduled ${routine.schedule}`,
                        `Aktifkan rutin berjadual ${routine.schedule}`,
                      )}
                      checked={routine.enabled}
                      disabled={
                        setEnabled.isPending &&
                        setEnabled.variables?.id === routine.id
                      }
                      onCheckedChange={(next) =>
                        setEnabled.mutate({ id: routine.id, enabled: next })
                      }
                    />
                  </ItemActions>
                  {/* Two sets — where it stands, and what can be done to it — so they wrap onto a
                      line of their own rather than crowding the title. */}
                  <ItemFooter className="flex-wrap">
                    <div
                      className={cn(
                        "flex flex-wrap items-center gap-1.5",
                        routine.enabled ? "" : "opacity-60",
                      )}
                    >
                      {/* Every Bot's routines are on one page, so each says whose it is. */}
                      {agentId === undefined ? (
                        <Link
                          params={{ agentId: routine.agentId }}
                          to="/bots/$agentId/routines"
                        >
                          <Chip className="text-foreground transition-colors hover:bg-muted">
                            {bot ? (
                              <span aria-hidden="true" className="contents">
                                <AbstractAvatar
                                  name={bot.name}
                                  seed={bot.avatarSeed}
                                  size={14}
                                />
                              </span>
                            ) : null}
                            {bot?.name ?? t("A Bot", "Bot")}
                          </Chip>
                        </Link>
                      ) : null}
                      {routine.channel.gone ? (
                        <Chip className="border-destructive/40 text-destructive">
                          {t("Conversation deleted", "Perbualan dipadam")}
                        </Chip>
                      ) : (
                        // Where it posts is a place, so the chip goes there.
                        <Link
                          params={{ channelId: routine.channel.id }}
                          to="/channel/$channelId"
                        >
                          <Chip className="text-muted-foreground transition-colors hover:text-foreground">
                            {routine.channel.title ??
                              t(
                                "Untitled conversation",
                                "Perbualan tanpa tajuk",
                              )}
                          </Chip>
                        </Link>
                      )}
                      <Chip className={lastRun.className}>
                        <span
                          className={cn("size-1.5 rounded-full", lastRun.dot)}
                        />
                        {lastRun.text}
                      </Chip>
                      {/*
                       * Enabled only: the store recomputes nextRunAt on cron/timezone change or
                       * re-enable, so a disabled routine's stamp is frozen in the past — rendering
                       * it unguarded would announce a stale "3 days ago" as the next run. Paused
                       * takes its place, so the switch's state has a word as well as a position.
                       */}
                      {!routine.enabled ? (
                        <Chip className="text-muted-foreground">
                          {t("Paused", "Dijeda")}
                        </Chip>
                      ) : new Date(routine.nextRunAt).getTime() <=
                        Date.now() ? (
                        /*
                         * A stamp in the past is a firing the sweep has not picked up, and "Next 5
                         * hours ago" is nonsense. Said as what it is: due, and visibly waiting.
                         */
                        <Chip className="text-amber-600 dark:text-amber-500">
                          <span className="size-1.5 animate-pulse rounded-full bg-amber-500" />
                          {t("Due", "Tiba masa")}
                        </Chip>
                      ) : (
                        <Chip className="text-muted-foreground">
                          {t("Next", "Seterusnya")}{" "}
                          {automationRelativeTime(routine.nextRunAt, language)}
                        </Chip>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      {/*
                       * Run now is the Test button, and it does real work: the Bot carries out the
                       * instruction in the channel right away. Offered only while the routine is
                       * on, because a paused routine never runs.
                       */}
                      <Button
                        aria-label={t(
                          `Run the routine scheduled ${routine.schedule} now`,
                          `Jalankan rutin berjadual ${routine.schedule} sekarang`,
                        )}
                        disabled={
                          !routine.enabled ||
                          (runNow.isPending && runNow.variables === routine.id)
                        }
                        onClick={() =>
                          runNow.mutate(routine.id, {
                            onSuccess: () => setHistoryId(routine.id),
                          })
                        }
                        size="sm"
                        title={
                          routine.enabled
                            ? t(
                                "Runs it now, for real. The Bot does the work and posts in the conversation.",
                                "Jalankan tugas sebenar sekarang. Bot akan melaksanakan tugas dan menghantar hasil dalam perbualan.",
                              )
                            : t(
                                "This routine is paused. Turn it on first.",
                                "Rutin ini dijeda. Aktifkan dahulu.",
                              )
                        }
                        type="button"
                        variant="outline"
                      >
                        <IconPlayerPlay />
                        {t("Run now", "Jalankan sekarang")}
                      </Button>
                      <Button
                        aria-expanded={historyId === routine.id}
                        aria-label={t(
                          `Run history for the routine scheduled ${routine.schedule}`,
                          `Sejarah pelaksanaan rutin berjadual ${routine.schedule}`,
                        )}
                        onClick={() =>
                          setHistoryId(
                            historyId === routine.id ? null : routine.id,
                          )
                        }
                        size="sm"
                        type="button"
                        variant="ghost"
                      >
                        <IconHistory />
                        {t("History", "Sejarah")}
                      </Button>
                      <Button
                        aria-label={t(
                          `Delete the routine scheduled ${routine.schedule}`,
                          `Padam rutin berjadual ${routine.schedule}`,
                        )}
                        onClick={() => {
                          deleteRoutine.reset();
                          setConfirmingId(routine.id);
                        }}
                        size="sm"
                        type="button"
                        variant="ghost"
                      >
                        <IconTrash />
                        {t("Delete", "Padam")}
                      </Button>
                    </div>
                  </ItemFooter>
                  {historyId === routine.id ? (
                    <div className="basis-full border-border border-t pt-2">
                      <RoutineRuns routine={routine} />
                    </div>
                  ) : null}
                </Item>
              </Fragment>
            );
          })}
        </PageRows>
      )}

      {/*
       * One dialog for the whole list rather than one per row, keyed by which routine is being
       * confirmed. It names the schedule, not the id or the instruction, because the schedule is
       * the word a person reads first on the row and the one most likely to tell two routines apart
       * at a glance.
       */}
      <Dialog
        onOpenChange={(open) => {
          if (!open) setConfirmingId(null);
        }}
        open={confirming !== null}
      >
        {/* The heavier backdrop, forced: opened from a Bot's dialog this stacks over it, and Base
            UI would otherwise render a nested dialog with no backdrop at all. */}
        <DialogContent overlayClassName="bg-black/20 supports-backdrop-filter:backdrop-blur-sm">
          <DialogHeader>
            <DialogTitle>
              {t("Delete", "Padam")} "{confirming?.schedule}"?
            </DialogTitle>
            <DialogDescription>
              {t(
                "This routine stops for good. You can't undo this.",
                "Rutin ini akan berhenti secara kekal. Tindakan ini tidak boleh dibuat asal.",
              )}
            </DialogDescription>
          </DialogHeader>
          {deleteRoutine.error ? (
            <DialogBody className="mt-4">
              <p className="text-destructive text-sm" role="alert">
                {t(
                  deleteRoutine.error.message,
                  "Rutin gagal dipadam. Cuba lagi.",
                )}
              </p>
            </DialogBody>
          ) : null}
          <DialogFooter className="mt-4">
            <Button
              onClick={() => setConfirmingId(null)}
              size="sm"
              type="button"
              variant="outline"
            >
              {t("Cancel", "Batal")}
            </Button>
            <Button
              disabled={deleteRoutine.isPending}
              onClick={() => {
                if (!confirmingId) return;
                deleteRoutine.mutate(confirmingId, {
                  onSuccess: () => setConfirmingId(null),
                });
              }}
              size="sm"
              type="button"
              variant="destructive"
            >
              {deleteRoutine.isPending
                ? t("Deleting…", "Sedang memadam…")
                : t("Delete", "Padam")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageSection>
  );
}
