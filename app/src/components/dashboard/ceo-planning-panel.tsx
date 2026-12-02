import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  agentHandoffQueryOptions,
  type AgentProfile,
} from "@/lib/agents/queries";
import {
  buildPlanningBrief,
  CEO_AGENT_ID,
  visibleReachableWorkers,
} from "@/lib/ceo-planning";

export function CeoPlanningPanel({
  agents,
  onStart,
}: {
  agents: AgentProfile[];
  onStart: (brief: string) => Promise<void>;
}) {
  const [objective, setObjective] = useState("");
  const [budgetMyr, setBudgetMyr] = useState("0");
  const [brief, setBrief] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);
  const handoff = useQuery(agentHandoffQueryOptions(CEO_AGENT_ID));
  const workers = visibleReachableWorkers(
    agents,
    handoff.data?.reachable ?? [],
    handoff.data?.enabled === true && !handoff.isError,
  );

  function clearDraft() {
    setBrief("");
    setError("");
  }

  return (
    <section
      aria-label="CEO planning pilot"
      className="mt-5 w-full max-w-2xl space-y-3 rounded-xl border bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">CEO Planning Pilot</h2>
        <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
          Proposal only
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        Prepare a scoped brief for General Assistant. No new grants or Bots are
        created. This brief requests planning; it does not enforce a runtime
        spending or publishing policy.
      </p>
      <p className="text-xs" aria-live="polite">
        {handoff.isPending
          ? "Checking existing handoff grants…"
          : handoff.isError
            ? "Workforce availability could not be verified."
            : workers.length
              ? "Currently granted coworkers: " +
                workers.map((bot) => bot.name).join(", ")
              : "No visible coworkers currently granted. General Assistant can plan directly."}
      </p>
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          try {
            setBrief(buildPlanningBrief({ objective, budgetMyr }));
            setError("");
          } catch (caught) {
            setBrief("");
            setError(
              caught instanceof Error ? caught.message : "Invalid brief.",
            );
          }
        }}
      >
        <label className="block text-sm font-medium" htmlFor="ceo-objective">
          Business objective
        </label>
        <textarea
          id="ceo-objective"
          className="min-h-20 w-full rounded-md border bg-background p-2 text-sm"
          maxLength={4000}
          value={objective}
          onChange={(event) => {
            setObjective(event.target.value);
            clearDraft();
          }}
          placeholder="What outcome should the CEO plan for?"
          disabled={pending}
        />
        <label className="block text-sm font-medium" htmlFor="ceo-budget">
          Proposed additional cash budget (MYR)
        </label>
        <Input
          id="ceo-budget"
          inputMode="decimal"
          value={budgetMyr}
          disabled={pending}
          onChange={(event) => {
            setBudgetMyr(event.target.value);
            clearDraft();
          }}
        />
        <Button
          type="submit"
          variant="outline"
          disabled={pending || !objective.trim()}
        >
          Prepare CEO brief
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {brief && (
        <div className="space-y-2">
          <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-md border bg-muted/40 p-3 text-xs">
            {brief}
          </pre>
          <Button
            disabled={pending}
            onClick={async () => {
              if (submitting.current) return;
              submitting.current = true;
              setPending(true);
              try {
                await onStart(brief);
              } catch (caught) {
                setError(
                  caught instanceof Error
                    ? caught.message
                    : "Could not start CEO conversation.",
                );
              } finally {
                submitting.current = false;
                setPending(false);
              }
            }}
          >
            Start CEO conversation
          </Button>
        </div>
      )}
    </section>
  );
}
