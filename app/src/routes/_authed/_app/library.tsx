import { createFileRoute } from "@tanstack/react-router";
import { PageShell } from "@/components/layout/page-shell";
import { LibraryPage } from "@/components/library/library-page";

export const Route = createFileRoute("/_authed/_app/library")({
  component: LibraryRoute,
});

function LibraryRoute() {
  return (
    <PageShell
      title="Library"
      description="Organise saved resources, favourites and recent files."
    >
      <LibraryPage autoLoad />
    </PageShell>
  );
}
