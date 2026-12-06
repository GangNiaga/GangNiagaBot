import { createFileRoute } from "@tanstack/react-router";
import { BoardroomWorkspace } from "@/components/ceo/boardroom-workspace";
import { PageShell } from "@/components/layout/page-shell";

import { useUiLanguage } from "@/lib/ui-language";

export const Route = createFileRoute("/_authed/_app/boardroom")({
  component: BoardroomRoute,
});

function BoardroomRoute() {
  const bm = useUiLanguage() === "bm";
  return (
    <PageShell
      title={
        bm ? "Bilik Lembaga dan ruang projek" : "Boardroom & Project Rooms"
      }
      description={
        bm
          ? "Mandat CEO, ruang projek mengikut skop, ramalan tunai dan keputusan pemilik bagi setiap versi cadangan."
          : "Governed CEO mandates, scoped Project Rooms, formula-driven cash forecasts, and version-bound Owner decisions."
      }
    >
      <BoardroomWorkspace />
    </PageShell>
  );
}
