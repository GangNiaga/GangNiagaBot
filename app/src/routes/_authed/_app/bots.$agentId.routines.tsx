import { createFileRoute } from "@tanstack/react-router";
import { BotSubpage } from "@/components/bot-profile/bot-subpage";
import { NewRoutineButton } from "@/components/routines/new-routine-button";
import { RoutinesList } from "@/components/routines/routines-list";
import { useAutomationCopy } from "@/lib/automation-copy";

export const Route = createFileRoute("/_authed/_app/bots/$agentId/routines")({
  component: RoutinesPage,
});

function RoutinesPage() {
  const t = useAutomationCopy();
  const { agentId } = Route.useParams();
  return (
    <BotSubpage
      action={<NewRoutineButton agentId={agentId} />}
      agentId={agentId}
      description={t(
        "Manage this Bot’s scheduled routines. Turn a routine off, run it now, or delete it.",
        "Urus rutin berjadual Bot ini. Jeda, jalankan sekarang atau padam rutin.",
      )}
      title={t("Routines", "Rutin")}
    >
      {(agent) => <RoutinesList agentId={agent.id} />}
    </BotSubpage>
  );
}
