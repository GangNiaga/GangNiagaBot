import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { LivingGangPanel } from "@/components/agents/living-gang";
import { BoardroomWebAiHelper } from "@/components/ceo/boardroom-web-ai-helper";
import { NiagaIcon } from "@/components/edition/niaga-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  type BoardroomDecisionKind,
  type CeoMandateView,
  ceoMandatesQueryOptions,
  createCeoMandate,
  createProjectRoomTask,
  decideBoardroomProposal,
  formatMyrFromSen,
  parseMyrToSen,
  projectRoomsQueryOptions,
  projectRoomTasksQueryOptions,
  revokeCeoMandate,
  submitCeoReportProposal,
  unlockBoardroomExecution,
} from "@/lib/ceo/queries";
import { newId } from "@/lib/new-id";
import { useUiLanguage } from "@/lib/ui-language";

const decisionsBm: Record<BoardroomDecisionKind, string> = {
  approve: "lulus",
  amend: "minta pindaan",
  defer: "tangguh",
  reject: "tolak",
};
const statusesBm = {
  active: "aktif",
  revoked: "ditarik balik",
  completed: "selesai",
  open: "terbuka",
} as const;
type Copy = readonly [english: string, malay: string];

function MandateBoardroomCard({
  view,
  onChanged,
}: {
  view: CeoMandateView;
  onChanged: () => Promise<void>;
}) {
  const bm = useUiLanguage() === "bm";
  const t = (en: string, ms: string) => (bm ? ms : en);
  const {
    mandate,
    proposals,
    challenges,
    decisions,
    unlocks,
    specialistDraft,
  } = view;
  const latestProposal = proposals.at(-1);
  const reportProposal =
    latestProposal?.proposalType === "report" ? latestProposal : null;
  const forecast =
    latestProposal?.proposalType !== "report"
      ? latestProposal?.forecastComputed
      : undefined;
  const latestDecision = latestProposal
    ? decisions.find(
        (d) =>
          d.proposalVersion === latestProposal.version &&
          d.proposalDigest === latestProposal.digest,
      )
    : undefined;
  const alreadyUnlocked = latestDecision
    ? unlocks.some((u) => u.decisionId === latestDecision.decisionId)
    : false;

  const tasksQuery = useQuery(projectRoomTasksQueryOptions(mandate.projectId));

  const [note, setNote] = useState("");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "ok" | "error";
    copy: Copy;
  } | null>(null);

  async function handleSubmitReport() {
    if (busy || latestProposal || mandate.status !== "active") return;
    setBusy(true);
    setFeedback(null);
    try {
      const proposal = await submitCeoReportProposal(mandate.mandateId);
      await onChanged();
      setFeedback({
        kind: "ok",
        copy: [
          `Report v${proposal.version} submitted for Boardroom review.`,
          `Laporan v${proposal.version} dihantar untuk semakan Bilik Lembaga.`,
        ],
      });
    } catch (caught) {
      setFeedback({
        kind: "error",
        copy: [
          caught instanceof Error
            ? caught.message
            : "Couldn't submit the report.",
          "Tak dapat hantar laporan.",
        ],
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDecision(decision: BoardroomDecisionKind) {
    if (!latestProposal || busy || (reportProposal && decision === "amend"))
      return;
    setBusy(true);
    setFeedback(null);
    try {
      const expiresAt =
        decision === "approve"
          ? new Date(Date.now() + 24 * 60 * 60_000).toISOString()
          : undefined;
      await decideBoardroomProposal(mandate.mandateId, {
        proposalVersion: latestProposal.version,
        proposalDigest: latestProposal.digest,
        decision,
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(expiresAt ? { expiresAt } : {}),
      });
      setNote("");
      setFeedback({
        kind: "ok",
        copy: [
          `Boardroom decision '${decision}' recorded for v${latestProposal.version}.`,
          `Keputusan Bilik Lembaga untuk v${latestProposal.version} direkodkan: ${decisionsBm[decision]}.`,
        ],
      });
      await onChanged();
    } catch (caught) {
      setFeedback({
        kind: "error",
        copy: [
          caught instanceof Error
            ? caught.message
            : "Boardroom decision failed.",
          "Tak dapat merekodkan keputusan Bilik Lembaga.",
        ],
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleUnlock() {
    if (!latestProposal || reportProposal || !latestDecision || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await unlockBoardroomExecution(mandate.mandateId, {
        decisionId: latestDecision.decisionId,
        proposalVersion: latestProposal.version,
        proposalDigest: latestProposal.digest,
        actionSummary: `Authorized execution for ${mandate.objective.slice(0, 120)}`,
      });
      setFeedback({
        kind: "ok",
        copy: [
          `Execution unlocked once for approved revision v${latestProposal.version}.`,
          `Pelaksanaan dibenarkan sekali untuk versi v${latestProposal.version} yang diluluskan.`,
        ],
      });
      await onChanged();
    } catch (caught) {
      setFeedback({
        kind: "error",
        copy: [
          caught instanceof Error ? caught.message : "Execution unlock failed.",
          "Tak dapat memberi kebenaran untuk melaksanakan cadangan.",
        ],
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke() {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await revokeCeoMandate(
        mandate.mandateId,
        "Revoked by Owner in Boardroom",
      );
      setFeedback({
        kind: "ok",
        copy: ["Mandate revoked.", "Mandat ditarik balik."],
      });
      await onChanged();
    } catch (caught) {
      setFeedback({
        kind: "error",
        copy: [
          caught instanceof Error ? caught.message : "Revoke failed.",
          "Tak dapat menarik balik mandat.",
        ],
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleAddTask(event: React.FormEvent) {
    event.preventDefault();
    if (!newTaskTitle.trim() || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await createProjectRoomTask(mandate.projectId, {
        title: newTaskTitle.trim(),
      });
      setNewTaskTitle("");
      await onChanged();
    } catch (caught) {
      setFeedback({
        kind: "error",
        copy: [
          caught instanceof Error ? caught.message : "Could not add room task.",
          "Tak dapat menambah tugas ke ruang projek.",
        ],
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <article
      data-testid={`mandate-card-${mandate.mandateId}`}
      className="space-y-4 rounded-sm border border-border bg-card p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs uppercase tracking-wider text-primary">
              {t("PROJECT ROOM / MANDATE", "RUANG PROJEK / MANDAT")}
            </span>
            <span className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-xs uppercase">
              {bm ? statusesBm[mandate.status] : mandate.status}
            </span>
            <span className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-xs">
              {t("CAP:", "HAD:")} {formatMyrFromSen(mandate.budgetCapSen)}
            </span>
            <span className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-xs uppercase">
              {t("MODE:", "MOD:")}{" "}
              {mandate.scope === "plan"
                ? t("plan", "rancang")
                : t("execute", "laksana")}
            </span>
          </div>
          <h3 className="text-base font-semibold leading-snug">
            {mandate.objective}
          </h3>
          <p className="font-mono text-xs text-muted-foreground">
            {t("Room ID:", "ID ruang:")} {mandate.projectId} •{" "}
            {t("Root Task:", "Tugas utama:")} {mandate.taskId}
          </p>
        </div>
        {mandate.status === "active" && (
          <Button
            className="min-h-11 sm:min-h-0"
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void handleRevoke()}
          >
            {t("Revoke mandate", "Tarik balik mandat")}
          </Button>
        )}
      </div>

      {/* Project Room Tasks (LIVE-03 / P2) */}
      {specialistDraft && !reportProposal && (
        <section
          aria-label={t("Bot draft", "Draf daripada Bot")}
          className="space-y-2 border border-border p-3"
        >
          <h4 className="text-sm font-semibold">
            {t("Bot draft", "Draf daripada Bot")}
          </h4>
          <p className="text-xs text-muted-foreground">
            {t("Source:", "Sumber:")} {specialistDraft.botId}.{" "}
            {t(
              "Not yet approved by the Boardroom.",
              "Belum diluluskan oleh Bilik Lembaga.",
            )}
          </p>
          <p className="whitespace-pre-wrap break-words text-sm">
            {specialistDraft.text}
          </p>
          {!latestProposal && mandate.status === "active" && (
            <Button
              className="min-h-11 sm:min-h-0"
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => void handleSubmitReport()}
            >
              {t("Submit report for review", "Hantar laporan untuk semakan")}
            </Button>
          )}
        </section>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="font-mono text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t("Project Room Tasks", "Tugas ruang projek")}
            {tasksQuery.isPending
              ? " (…)"
              : tasksQuery.isSuccess
                ? ` (${tasksQuery.data.length})`
                : ""}
          </h4>
        </div>
        {tasksQuery.isPending ? (
          <p role="status" className="text-xs text-muted-foreground">
            {t("Loading tasks…", "Memuatkan tugas…")}
          </p>
        ) : tasksQuery.isError ? (
          <p role="status" className="text-xs text-destructive">
            {t(
              "Couldn't load tasks for this room.",
              "Tak dapat memuatkan tugas ruang ini.",
            )}
          </p>
        ) : (tasksQuery.data ?? []).length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {t(
              "No tasks in this room yet.",
              "Belum ada tugas dalam ruang ini.",
            )}
          </p>
        ) : (
          <ul className="space-y-1 text-xs">
            {(tasksQuery.data ?? []).map((task) => (
              <li
                key={task.id}
                className="flex items-center justify-between rounded-sm border border-border/70 bg-background px-2.5 py-1.5"
              >
                <span className="truncate font-medium">{task.title}</span>
                <span className="ml-2 shrink-0 font-mono text-xs uppercase text-muted-foreground">
                  {bm ? statusesBm[task.status] : task.status}
                </span>
              </li>
            ))}
          </ul>
        )}
        {mandate.status === "active" && (
          <form onSubmit={handleAddTask} className="flex gap-2">
            <Input
              className="min-h-11 sm:min-h-0"
              aria-label={t(
                `Add task to ${mandate.objective}`,
                `Tambah tugas kepada ${mandate.objective}`,
              )}
              placeholder={t(
                "Add scoped room task…",
                "Tambah tugas dalam skop ruang…",
              )}
              value={newTaskTitle}
              disabled={busy}
              onChange={(e) => setNewTaskTitle(e.target.value)}
            />
            <Button
              className="min-h-11 sm:min-h-0"
              type="submit"
              variant="outline"
              size="sm"
              disabled={busy || !newTaskTitle.trim()}
            >
              {t("Add task", "Tambah tugas")}
            </Button>
          </form>
        )}
      </div>

      {/* Latest Proposal & Cash Forecast (P3) */}
      {latestProposal ? (
        <div className="space-y-3 rounded-sm border border-border bg-background p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <NiagaIcon name="approval" size={16} />
              <span className="font-mono text-xs font-semibold">
                {reportProposal
                  ? t("Report", "Laporan")
                  : t("Proposal", "Cadangan")}{" "}
                v{latestProposal.version}
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                SHA {latestProposal.digest.slice(0, 12)}
              </span>
            </div>
            {reportProposal ? (
              <span className="font-mono text-xs text-muted-foreground">
                {t("REPORT REVIEW ONLY", "SEMAKAN LAPORAN SAHAJA")}
              </span>
            ) : forecast?.mandateBudgetBreached ? (
              <span className="rounded-sm border border-destructive/50 bg-destructive/10 px-2 py-0.5 font-mono text-xs font-semibold text-destructive">
                {t("BUDGET CAP BREACHED", "HAD BELANJAWAN DILANGGAR")}
              </span>
            ) : (
              <span className="rounded-sm border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {t("WITHIN MANDATE CAP", "DALAM HAD BELANJAWAN")}
              </span>
            )}
          </div>

          <p className="text-sm font-medium">{latestProposal.summary}</p>
          <p className="text-xs text-muted-foreground">
            <strong>{t("Recommendation:", "Syor:")}</strong>{" "}
            {latestProposal.recommendation}
          </p>

          {reportProposal && (
            <section
              aria-label={t("Report for review", "Laporan untuk semakan")}
              className="space-y-2"
            >
              <p className="text-xs text-muted-foreground">
                {t("Source:", "Sumber:")} {reportProposal.draftBotId}.{" "}
                {t(
                  "Accepting this report does not authorize execution or spending.",
                  "Menerima laporan ini tidak membenarkan pelaksanaan atau perbelanjaan.",
                )}
              </p>
              <p className="whitespace-pre-wrap break-words text-sm">
                {reportProposal.reportText}
              </p>
            </section>
          )}
          <BoardroomWebAiHelper
            text={
              reportProposal
                ? `${latestProposal.summary}\n\n${reportProposal.reportText}`
                : `${latestProposal.summary}\n${latestProposal.recommendation}`
            }
          />
          {/* 12-Month Low / Base / High Cash Forecast Table */}
          {forecast && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-1 pr-2">{t("Scenario", "Senario")}</th>
                    <th className="py-1 pr-2">
                      {t("12-Mo Cost", "Kos 12 bulan")}
                    </th>
                    <th className="py-1 pr-2">
                      {t("12-Mo Collected", "Kutipan 12 bulan")}
                    </th>
                    <th className="py-1 pr-2">
                      {t("Closing Cash", "Baki tunai akhir")}
                    </th>
                    <th className="py-1">
                      {t("Req Views/Mo", "Tontonan diperlukan/bulan")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(["low", "base", "high"] as const).map((tier) => {
                    const row = forecast[tier];
                    return (
                      <tr key={tier} className="border-b border-border/50">
                        <td className="py-1 pr-2 uppercase">
                          {bm
                            ? { low: "rendah", base: "asas", high: "tinggi" }[
                                tier
                              ]
                            : tier}
                        </td>
                        <td className="py-1 pr-2">
                          {formatMyrFromSen(row.totalCostSen)}
                        </td>
                        <td className="py-1 pr-2">
                          {formatMyrFromSen(row.totalCollectedSen)}
                        </td>
                        <td className="py-1 pr-2">
                          {formatMyrFromSen(row.closingCashSen)}
                        </td>
                        <td className="py-1">
                          {row.requiredViews !== null
                            ? row.requiredViews.toLocaleString(
                                bm ? "ms-MY" : "en-MY",
                              )
                            : t("Unknown", "Tidak diketahui")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {challenges.length > 0 && (
            <div className="space-y-1 border-t border-border pt-2">
              <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
                {t("Advisor Challenges", "Soalan penasihat")} (
                {challenges.length})
              </p>
              <ul className="space-y-1 text-xs">
                {challenges.map(({ proposalVersion, challenge }) => (
                  <li
                    key={challenge.challengeId}
                    className="rounded-sm border border-amber-500/30 bg-amber-500/5 px-2.5 py-1.5"
                  >
                    <span className="font-mono text-xs uppercase text-amber-700 dark:text-amber-300">
                      v{proposalVersion} • {challenge.reviewerRole} (
                      {challenge.reviewerBotId}) • Formula{" "}
                      {challenge.formulaVerified
                        ? t("verified", "disahkan")
                        : t("unverified", "belum disahkan")}
                    </span>
                    <p>{challenge.summary}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Boardroom Decision Controls (P4) */}
          <div className="space-y-2 border-t border-border pt-2">
            {latestDecision ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono uppercase font-semibold">
                    {t("Decision:", "Keputusan:")}{" "}
                    {bm
                      ? decisionsBm[latestDecision.decision]
                      : latestDecision.decision}
                  </span>{" "}
                  <span className="text-muted-foreground">
                    (v{latestDecision.proposalVersion} • {t("by", "oleh")}{" "}
                    {latestDecision.decidedBy})
                  </span>
                  {latestDecision.note && (
                    <p className="text-muted-foreground">
                      {latestDecision.note}
                    </p>
                  )}
                </div>
                {!reportProposal &&
                  latestDecision.decision === "approve" &&
                  mandate.status === "active" &&
                  !alreadyUnlocked && (
                    <Button
                      className="min-h-11 sm:min-h-0"
                      type="button"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleUnlock()}
                    >
                      {t(
                        "Unlock execution (once)",
                        "Benarkan pelaksanaan sekali",
                      )}
                    </Button>
                  )}
                {alreadyUnlocked && (
                  <span className="rounded-sm border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-xs text-emerald-700 dark:text-emerald-400">
                    {t("EXECUTION UNLOCKED", "PELAKSANAAN DIBENARKAN")}
                  </span>
                )}
              </div>
            ) : mandate.status === "active" ? (
              <div className="space-y-2">
                <Input
                  className="min-h-11 sm:min-h-0"
                  aria-label={t(
                    `Decision note for v${latestProposal.version}`,
                    `Nota keputusan untuk v${latestProposal.version}`,
                  )}
                  placeholder={t(
                    "Optional Boardroom note (bound to this revision)…",
                    "Nota Bilik Lembaga pilihan (untuk versi ini)…",
                  )}
                  value={note}
                  disabled={busy}
                  onChange={(e) => setNote(e.target.value)}
                />
                {reportProposal && (
                  <p className="text-xs text-muted-foreground">
                    {t(
                      "If the report needs correction, reject it and leave a reason in the decision note.",
                      "Jika laporan perlu dibetulkan, tolak laporan dan nyatakan sebab dalam nota keputusan.",
                    )}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    className="min-h-11 sm:min-h-0"
                    type="button"
                    size="sm"
                    disabled={busy || forecast?.mandateBudgetBreached === true}
                    onClick={() => void handleDecision("approve")}
                  >
                    {reportProposal
                      ? t("Accept report", "Terima laporan")
                      : t("Approve", "Luluskan")}{" "}
                    v{latestProposal.version}
                  </Button>
                  {!reportProposal && (
                    <Button
                      className="min-h-11 sm:min-h-0"
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void handleDecision("amend")}
                    >
                      {t("Amend", "Minta pindaan")}
                    </Button>
                  )}
                  <Button
                    className="min-h-11 sm:min-h-0"
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void handleDecision("defer")}
                  >
                    {t("Defer", "Tangguh")}
                  </Button>
                  <Button
                    className="min-h-11 sm:min-h-0"
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => void handleDecision("reject")}
                  >
                    {t("Reject", "Tolak")}
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="rounded-sm border border-dashed border-border p-3 text-xs text-muted-foreground">
          {t(
            "No proposal submitted yet for this mandate. Delegate research to authorized Bots and submit a versioned proposal before Boardroom approval.",
            "Belum ada cadangan untuk mandat ini. Serahkan kajian kepada bot yang dibenarkan dan hantar versi cadangan untuk kelulusan Bilik Lembaga.",
          )}
        </p>
      )}

      {feedback && (
        <p
          role={feedback.kind === "error" ? "alert" : "status"}
          className={
            feedback.kind === "error"
              ? "text-xs text-destructive"
              : "text-xs text-emerald-700 dark:text-emerald-400"
          }
        >
          {feedback.copy[bm ? 1 : 0]}
        </p>
      )}
    </article>
  );
}

export function BoardroomWorkspace() {
  const bm = useUiLanguage() === "bm";
  const t = (en: string, ms: string) => (bm ? ms : en);
  const queryClient = useQueryClient();
  const mandates = useQuery(ceoMandatesQueryOptions());
  const rooms = useQuery(projectRoomsQueryOptions());

  const [objective, setObjective] = useState("");
  const [budgetMyr, setBudgetMyr] = useState("0");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<Copy | null>(null);
  const submitInFlight = useRef(false);
  const pendingCreateKeys = useRef(new Map<string, string>());

  async function refreshAll() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["ceo", "mandates"] }),
      queryClient.invalidateQueries({ queryKey: ["projects", "rooms"] }),
    ]);
  }

  async function handleCreateMandate(event: React.FormEvent) {
    event.preventDefault();
    if (submitInFlight.current) return;
    setFormError(null);
    const trimmed = objective.trim();
    if (!trimmed) {
      setFormError([
        "Enter a business objective.",
        "Masukkan matlamat perniagaan.",
      ]);
      return;
    }
    let budgetCapSen: number;
    try {
      budgetCapSen = parseMyrToSen(budgetMyr);
    } catch (caught) {
      setFormError([
        caught instanceof Error ? caught.message : "Invalid MYR budget.",
        "Belanjawan dalam MYR tidak sah.",
      ]);
      return;
    }
    submitInFlight.current = true;
    setSubmitting(true);
    try {
      // A network error can occur after the server creates the room. Reuse
      // its key on retry, but use a new key for a different or completed draft.
      const draft = JSON.stringify([trimmed, budgetCapSen]);
      const idempotencyKey = pendingCreateKeys.current.get(draft) ?? newId();
      pendingCreateKeys.current.set(draft, idempotencyKey);
      await createCeoMandate({
        objective: trimmed,
        budgetCapSen,
        idempotencyKey,
      });
      pendingCreateKeys.current.delete(draft);
      setObjective("");
      setBudgetMyr("0");
      await refreshAll();
    } catch (caught) {
      setFormError([
        caught instanceof Error
          ? caught.message
          : "Couldn't create CEO mandate.",
        "Tak dapat mencipta mandat CEO.",
      ]);
    } finally {
      submitInFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Virtual Office / Authorized Workforce Status (LIVE-03) */}
      <section
        aria-label={t("Virtual Office Workforce", "Pasukan pejabat maya")}
      >
        <LivingGangPanel />
      </section>

      {/* P1: CEO Mandate Intake (Plan Mode Only) */}
      <section
        aria-label={t("Create CEO Mandate", "Cipta mandat CEO")}
        className="space-y-3 rounded-sm border border-border bg-card p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-mono text-sm font-semibold uppercase tracking-wider">
            {t(
              "New CEO Mandate (Plan Mode)",
              "Mandat CEO baharu (mod perancangan)",
            )}
          </h2>
          <span className="font-mono text-xs text-muted-foreground">
            {rooms.isSuccess
              ? t(
                  `${rooms.data.length} authorized Project Room(s)`,
                  `${rooms.data.length} ruang projek yang dibenarkan`,
                )
              : rooms.isError
                ? t("Project Rooms unavailable", "Ruang projek tidak tersedia")
                : t("Checking Project Rooms…", "Menyemak ruang projek…")}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          {t(
            "Creates one scoped Project Room and root task in plan mode. Spending, publishing, or external execution stays locked until a version-bound Boardroom approval is recorded.",
            "Cipta satu ruang projek dan tugas utama dalam mod perancangan. Belanja, penerbitan dan tindakan luar hanya dibenarkan selepas Bilik Lembaga meluluskan versi cadangan yang berkenaan.",
          )}
        </p>
        <form onSubmit={handleCreateMandate} className="space-y-3">
          <div className="space-y-1">
            <label
              className="block text-xs font-medium"
              htmlFor="boardroom-objective"
            >
              {t("Business objective", "Matlamat perniagaan")}
            </label>
            <Textarea
              id="boardroom-objective"
              className="min-h-20 w-full bg-background text-sm"
              maxLength={4000}
              disabled={submitting}
              placeholder={t(
                "e.g., Propose how to earn RM5,000/month from YouTube ads with RM0 additional cash.",
                "Contoh: Cadangkan cara menjana RM5,000 sebulan daripada iklan YouTube dengan modal tambahan RM0.",
              )}
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-48 space-y-1">
              <label
                className="block text-xs font-medium"
                htmlFor="boardroom-budget"
              >
                {t("Additional cash cap (MYR)", "Had tunai tambahan (MYR)")}
              </label>
              <Input
                className="min-h-11 sm:min-h-0"
                id="boardroom-budget"
                inputMode="decimal"
                disabled={submitting}
                value={budgetMyr}
                onChange={(e) => setBudgetMyr(e.target.value)}
              />
            </div>
            <Button
              className="min-h-11 sm:min-h-0"
              type="submit"
              disabled={submitting || !objective.trim()}
            >
              {submitting
                ? t("Creating mandate…", "Mencipta mandat…")
                : t(
                    "Create CEO Mandate & Room",
                    "Cipta mandat CEO dan ruang projek",
                  )}
            </Button>
          </div>
          {formError && (
            <p role="alert" className="text-xs text-destructive">
              {formError[bm ? 1 : 0]}
            </p>
          )}
        </form>
      </section>

      {/* Active Mandates & Boardroom Queue */}
      <section
        aria-label={t(
          "Active Mandates and Boardroom Decisions",
          "Mandat aktif dan keputusan Bilik Lembaga",
        )}
        className="space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-sm font-semibold uppercase tracking-wider">
            {t(
              "Mandates & Boardroom Queue",
              "Mandat dan giliran semakan Bilik Lembaga",
            )}
          </h2>
          <Button
            className="min-h-11 sm:min-h-0"
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refreshAll()}
          >
            {t("Refresh", "Muat semula")}
          </Button>
        </div>

        {mandates.isPending ? (
          <p className="text-xs text-muted-foreground">
            {t(
              "Loading authorized mandates…",
              "Memuatkan mandat yang dibenarkan…",
            )}
          </p>
        ) : mandates.isError ? (
          <p role="alert" className="text-xs text-destructive">
            {bm
              ? "Tak dapat memuatkan mandat CEO."
              : mandates.error instanceof Error
                ? mandates.error.message
                : "Couldn't load CEO mandates."}
          </p>
        ) : mandates.data.length === 0 ? (
          <p className="rounded-sm border border-dashed border-border p-4 text-xs text-muted-foreground">
            {t(
              "No CEO mandates yet. Create one above to open a scoped Project Room.",
              "Belum ada mandat CEO. Cipta mandat di atas untuk membuka ruang projek dengan skop tertentu.",
            )}
          </p>
        ) : (
          <div className="space-y-4">
            {mandates.data.map((view) => (
              <MandateBoardroomCard
                key={view.mandate.mandateId}
                view={view}
                onChanged={refreshAll}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
