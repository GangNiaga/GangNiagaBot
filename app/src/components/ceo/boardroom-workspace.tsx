import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { LivingGangPanel } from "@/components/agents/living-gang";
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

function MandateBoardroomCard({
  view,
  onChanged,
}: {
  view: CeoMandateView;
  onChanged: () => Promise<void>;
}) {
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
    text: string;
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
        text: `Laporan v${proposal.version} dihantar untuk semakan Boardroom.`,
      });
    } catch (caught) {
      setFeedback({
        kind: "error",
        text:
          caught instanceof Error
            ? caught.message
            : "Tak dapat hantar laporan.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleDecision(decision: BoardroomDecisionKind) {
    if (!latestProposal || busy) return;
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
        text: `Boardroom decision '${decision}' recorded for v${latestProposal.version}.`,
      });
      await onChanged();
    } catch (caught) {
      setFeedback({
        kind: "error",
        text:
          caught instanceof Error
            ? caught.message
            : "Boardroom decision failed.",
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
        text: `Execution unlocked once for approved revision v${latestProposal.version}.`,
      });
      await onChanged();
    } catch (caught) {
      setFeedback({
        kind: "error",
        text:
          caught instanceof Error ? caught.message : "Execution unlock failed.",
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
      setFeedback({ kind: "ok", text: "Mandate revoked." });
      await onChanged();
    } catch (caught) {
      setFeedback({
        kind: "error",
        text: caught instanceof Error ? caught.message : "Revoke failed.",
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
        text:
          caught instanceof Error ? caught.message : "Could not add room task.",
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
              PROJECT ROOM / MANDATE
            </span>
            <span className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-xs uppercase">
              {mandate.status}
            </span>
            <span className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-xs">
              CAP: {formatMyrFromSen(mandate.budgetCapSen)}
            </span>
            <span className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-xs uppercase">
              MODE: {mandate.scope}
            </span>
          </div>
          <h3 className="text-base font-semibold leading-snug">
            {mandate.objective}
          </h3>
          <p className="font-mono text-xs text-muted-foreground">
            Room ID: {mandate.projectId} • Root Task: {mandate.taskId}
          </p>
        </div>
        {mandate.status === "active" && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => void handleRevoke()}
          >
            Revoke mandate
          </Button>
        )}
      </div>

      {/* Project Room Tasks (LIVE-03 / P2) */}
      {specialistDraft && !reportProposal && (
        <section
          aria-label="Draf daripada Bot"
          className="space-y-2 border border-border p-3"
        >
          <h4 className="text-sm font-semibold">Draf daripada Bot</h4>
          <p className="text-xs text-muted-foreground">
            Sumber: {specialistDraft.botId}. Belum diluluskan oleh Boardroom.
          </p>
          <p className="whitespace-pre-wrap break-words text-sm">
            {specialistDraft.text}
          </p>
          {!latestProposal && mandate.status === "active" && (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => void handleSubmitReport()}
            >
              Hantar laporan untuk semakan
            </Button>
          )}
        </section>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="font-mono text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Project Room Tasks ({tasksQuery.data?.length ?? 0})
          </h4>
        </div>
        {tasksQuery.isError ? (
          <p role="status" className="text-xs text-destructive">
            Couldn&apos;t load tasks for this room.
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
                  {task.status}
                </span>
              </li>
            ))}
          </ul>
        )}
        {mandate.status === "active" && (
          <form onSubmit={handleAddTask} className="flex gap-2">
            <Input
              aria-label={`Add task to ${mandate.objective}`}
              placeholder="Add scoped room task…"
              value={newTaskTitle}
              disabled={busy}
              onChange={(e) => setNewTaskTitle(e.target.value)}
            />
            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={busy || !newTaskTitle.trim()}
            >
              Add task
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
                {reportProposal ? "Laporan" : "Proposal"} v
                {latestProposal.version}
              </span>
              <span className="font-mono text-xs text-muted-foreground">
                SHA {latestProposal.digest.slice(0, 12)}
              </span>
            </div>
            {reportProposal ? (
              <span className="font-mono text-xs text-muted-foreground">
                SEMAKAN LAPORAN SAHAJA
              </span>
            ) : forecast?.mandateBudgetBreached ? (
              <span className="rounded-sm border border-destructive/50 bg-destructive/10 px-2 py-0.5 font-mono text-xs font-semibold text-destructive">
                BUDGET CAP BREACHED
              </span>
            ) : (
              <span className="rounded-sm border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                WITHIN MANDATE CAP
              </span>
            )}
          </div>

          <p className="text-sm font-medium">{latestProposal.summary}</p>
          <p className="text-xs text-muted-foreground">
            <strong>Recommendation:</strong> {latestProposal.recommendation}
          </p>

          {reportProposal && (
            <section aria-label="Laporan untuk semakan" className="space-y-2">
              <p className="text-xs text-muted-foreground">
                Sumber: {reportProposal.draftBotId}. Menerima laporan ini tidak
                membenarkan pelaksanaan atau perbelanjaan.
              </p>
              <p className="whitespace-pre-wrap break-words text-sm">
                {reportProposal.reportText}
              </p>
            </section>
          )}
          {/* 12-Month Low / Base / High Cash Forecast Table */}
          {forecast && (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse font-mono text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-1 pr-2">Scenario</th>
                    <th className="py-1 pr-2">12-Mo Cost</th>
                    <th className="py-1 pr-2">12-Mo Collected</th>
                    <th className="py-1 pr-2">Closing Cash</th>
                    <th className="py-1">Req Views/Mo</th>
                  </tr>
                </thead>
                <tbody>
                  {(["low", "base", "high"] as const).map((tier) => {
                    const row = forecast[tier];
                    return (
                      <tr key={tier} className="border-b border-border/50">
                        <td className="py-1 pr-2 uppercase">{tier}</td>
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
                            ? row.requiredViews.toLocaleString("en-MY")
                            : "Unknown"}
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
                Advisor Challenges ({challenges.length})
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
                      {challenge.formulaVerified ? "verified" : "unverified"}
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
                    Decision: {latestDecision.decision}
                  </span>{" "}
                  <span className="text-muted-foreground">
                    (v{latestDecision.proposalVersion} • by{" "}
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
                      type="button"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleUnlock()}
                    >
                      Unlock execution (once)
                    </Button>
                  )}
                {alreadyUnlocked && (
                  <span className="rounded-sm border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-xs text-emerald-700 dark:text-emerald-400">
                    EXECUTION UNLOCKED
                  </span>
                )}
              </div>
            ) : mandate.status === "active" ? (
              <div className="space-y-2">
                <Input
                  aria-label={`Decision note for v${latestProposal.version}`}
                  placeholder="Optional Boardroom note (bound to this revision)…"
                  value={note}
                  disabled={busy}
                  onChange={(e) => setNote(e.target.value)}
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy || forecast?.mandateBudgetBreached === true}
                    onClick={() => void handleDecision("approve")}
                  >
                    {reportProposal ? "Terima laporan" : "Approve"} v
                    {latestProposal.version}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void handleDecision("amend")}
                  >
                    Amend
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void handleDecision("defer")}
                  >
                    Defer
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    onClick={() => void handleDecision("reject")}
                  >
                    Reject
                  </Button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="rounded-sm border border-dashed border-border p-3 text-xs text-muted-foreground">
          No proposal submitted yet for this mandate. Delegate research to
          authorized Bots and submit a versioned proposal before Boardroom
          approval.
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
          {feedback.text}
        </p>
      )}
    </article>
  );
}

export function BoardroomWorkspace() {
  const queryClient = useQueryClient();
  const mandates = useQuery(ceoMandatesQueryOptions());
  const rooms = useQuery(projectRoomsQueryOptions());

  const [objective, setObjective] = useState("");
  const [budgetMyr, setBudgetMyr] = useState("0");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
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
      setFormError("Enter a business objective.");
      return;
    }
    let budgetCapSen: number;
    try {
      budgetCapSen = parseMyrToSen(budgetMyr);
    } catch (caught) {
      setFormError(
        caught instanceof Error ? caught.message : "Invalid MYR budget.",
      );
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
      setFormError(
        caught instanceof Error
          ? caught.message
          : "Couldn't create CEO mandate.",
      );
    } finally {
      submitInFlight.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Virtual Office / Authorized Workforce Status (LIVE-03) */}
      <section aria-label="Virtual Office Workforce">
        <LivingGangPanel />
      </section>

      {/* P1: CEO Mandate Intake (Plan Mode Only) */}
      <section
        aria-label="Create CEO Mandate"
        className="space-y-3 rounded-sm border border-border bg-card p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-mono text-sm font-semibold uppercase tracking-wider">
            New CEO Mandate (Plan Mode)
          </h2>
          <span className="font-mono text-xs text-muted-foreground">
            {rooms.isSuccess
              ? `${rooms.data.length} authorized Project Room(s)`
              : rooms.isError
                ? "Project Rooms unavailable"
                : "Checking Project Rooms…"}
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          Creates one scoped Project Room and root task in plan mode. Spending,
          publishing, or external execution stays locked until a version-bound
          Boardroom approval is recorded.
        </p>
        <form onSubmit={handleCreateMandate} className="space-y-3">
          <div className="space-y-1">
            <label
              className="block text-xs font-medium"
              htmlFor="boardroom-objective"
            >
              Business objective
            </label>
            <Textarea
              id="boardroom-objective"
              className="min-h-20 w-full bg-background text-sm"
              maxLength={4000}
              disabled={submitting}
              placeholder="e.g., Cadangkan cara menjana RM5,000/bulan daripada iklan YouTube dengan modal tambahan RM0."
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
                Additional cash cap (MYR)
              </label>
              <Input
                id="boardroom-budget"
                inputMode="decimal"
                disabled={submitting}
                value={budgetMyr}
                onChange={(e) => setBudgetMyr(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={submitting || !objective.trim()}>
              {submitting ? "Creating mandate…" : "Create CEO Mandate & Room"}
            </Button>
          </div>
          {formError && (
            <p role="alert" className="text-xs text-destructive">
              {formError}
            </p>
          )}
        </form>
      </section>

      {/* Active Mandates & Boardroom Queue */}
      <section
        aria-label="Active Mandates and Boardroom Decisions"
        className="space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-mono text-sm font-semibold uppercase tracking-wider">
            Mandates &amp; Boardroom Queue
          </h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refreshAll()}
          >
            Refresh
          </Button>
        </div>

        {mandates.isPending ? (
          <p className="text-xs text-muted-foreground">
            Loading authorized mandates…
          </p>
        ) : mandates.isError ? (
          <p role="alert" className="text-xs text-destructive">
            {mandates.error instanceof Error
              ? mandates.error.message
              : "Couldn't load CEO mandates."}
          </p>
        ) : mandates.data.length === 0 ? (
          <p className="rounded-sm border border-dashed border-border p-4 text-xs text-muted-foreground">
            No CEO mandates yet. Create one above to open a scoped Project Room.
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
