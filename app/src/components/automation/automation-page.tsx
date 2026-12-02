import {
  IconChevronLeft,
  IconChevronRight,
  IconHierarchy2,
  IconPlus,
  IconSearch,
} from "@/components/edition/niaga-icons";
import { useState } from "react";
import {
  PageShell,
  PageSection,
  PageRows,
  PageEmpty,
  PageCard,
} from "@/components/layout/page-shell";
import { BotResponsibilities } from "@/components/responsibilities/responsibilities";
import { RoutinesList } from "@/components/routines/routines-list";
import { NewRoutineButton } from "@/components/routines/new-routine-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemMedia,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemActions,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { useWorkflows } from "@/lib/automation/queries";
import { useCreateWorkflow } from "@/lib/automation/mutations";
import { WorkflowEditor } from "./workflow-editor";

export type AutomationHubTab = "workflows" | "routines" | "goals";

export function AutomationPage() {
  const bm = globalThis.localStorage?.getItem("language") === "bm";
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
    (row.name + " " + (row.description ?? ""))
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
          ? "Urus aliran kerja, jadual dan matlamat Bot."
          : "Manage workflows, scheduled routines and ongoing Bot goals."
      }
      className="@container min-w-0"
    >
      <div
        role="tablist"
        aria-label="Automation Hub sections"
        className="mt-6 flex flex-wrap items-center gap-1"
      >
        {(
          [
            ["workflows", bm ? "Aliran kerja" : "Workflows"],
            ["routines", bm ? "Jadual" : "Scheduled Routines"],
            ["goals", bm ? "Matlamat" : "Bot Goals"],
          ] as const
        ).map(([key, label]) => (
          <Button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            aria-controls={"automation-" + key}
            id={"automation-tab-" + key}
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
        id={"automation-" + tab}
        aria-labelledby={"automation-tab-" + tab}
        className="min-w-0"
      >
        {tab === "routines" ? (
          <section aria-label="Scheduled Routines">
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
          <section aria-label="Bot Goals">
            <BotResponsibilities />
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
                      className="min-h-11"
                      value={name}
                      maxLength={200}
                      required
                      autoFocus
                      onChange={(e) => N(e.target.value)}
                    />
                  </div>
                  <label className="block space-y-1 text-sm">
                    <span>{bm ? "Keterangan" : "Description"}</span>
                    <textarea
                      className="min-h-20 w-full rounded-md border bg-background p-3 text-sm"
                      value={description}
                      maxLength={2000}
                      onChange={(e) => D(e.target.value)}
                    />
                  </label>
                  {create.error && (
                    <p role="alert" className="text-sm text-destructive">
                      {create.error.message}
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
                        ? "Creating…"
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
                Loading workflows…
              </p>
            ) : workflows.error ? (
              <div className="mt-4 space-y-2">
                <p role="alert" className="text-sm text-destructive">
                  {workflows.error.message}
                </p>
                <Button
                  variant="outline"
                  className="min-h-11"
                  onClick={() => void workflows.refetch()}
                >
                  Retry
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
                    className="min-h-11 pl-9"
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
                    No matching workflows.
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
