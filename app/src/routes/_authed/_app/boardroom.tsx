import { createFileRoute } from "@tanstack/react-router";
import { BoardroomWorkspace } from "@/components/ceo/boardroom-workspace";
import { PageShell } from "@/components/layout/page-shell";

export const Route = createFileRoute("/_authed/_app/boardroom")({
  component: BoardroomRoute,
});

function BoardroomRoute() {
  return (
    <PageShell
      title="Boardroom & Project Rooms"
      description="Governed CEO mandates, scoped Project Rooms, formula-driven cash forecasts, and version-bound Owner decisions."
    >
      <BoardroomWorkspace />
    </PageShell>
  );
}
