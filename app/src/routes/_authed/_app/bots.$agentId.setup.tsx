import { createFileRoute } from "@tanstack/react-router";
import { BotSubpage } from "@/components/bot-profile/bot-subpage";
import { RuntimeSettings } from "@/components/bot-profile/runtime-settings";
import { SetupSections } from "@/components/bot-profile/setup";

export const Route = createFileRoute("/_authed/_app/bots/$agentId/setup")({
  component: SetupPage,
});

function SetupPage() {
  const { agentId } = Route.useParams();
  return (
    <BotSubpage
      agentId={agentId}
      description="Edit this Bot’s profile, visibility, and runtime settings."
      title="Setup"
    >
      {(agent) => (
        <div className="space-y-8">
          <SetupSections agent={agent} />
          <RuntimeSettings />
        </div>
      )}
    </BotSubpage>
  );
}
