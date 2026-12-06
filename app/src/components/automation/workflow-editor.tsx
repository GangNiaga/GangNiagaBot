import {
  WorkflowGraph as GraphSchema,
  type WorkflowGraph,
  type WorkflowNode,
} from "@openbot/shared/workflows";
import {
  IconHierarchy2,
  IconHistory,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { PageRows, PageSection } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { UiLanguageSelect } from "@/components/ui-language-select";
import {
  useDeleteWorkflowVersion,
  useRestoreWorkflowVersion,
  useSaveWorkflowRevision,
  useValidateGraphMutation,
} from "@/lib/automation/mutations";
import {
  useWorkflowDetail,
  useWorkflowRevisions,
  type WorkflowRevisionRow,
} from "@/lib/automation/queries";
import { useAutomationCopy } from "@/lib/automation-copy";
import { newId } from "@/lib/new-id";
import { useUiLanguage } from "@/lib/ui-language";

const kinds = ["tool", "condition", "approval", "delay"] as const;
const labels = {
  en: {
    tool: "Tool",
    condition: "Condition",
    approval: "Approval",
    delay: "Delay",
  },
  bm: {
    tool: "Alat",
    condition: "Syarat",
    approval: "Kelulusan",
    delay: "Pencetus",
  },
};
const empty: WorkflowGraph = { nodes: [], edges: [] };
function parseGraph(value: string): WorkflowGraph {
  return GraphSchema.parse(JSON.parse(value));
}

export function WorkflowEditor({
  workflowId,
  initialGraph,
}: {
  workflowId: string;
  initialGraph?: WorkflowGraph;
}) {
  const t = useAutomationCopy();
  const detail = useWorkflowDetail({ workflowId });
  const revisions = useWorkflowRevisions({ workflowId });
  if (detail.isPending || revisions.isPending)
    return (
      <p role="status" className="py-8 text-sm text-muted-foreground">
        {t("Loading workflow…", "Memuatkan aliran kerja…")}
      </p>
    );
  if (detail.error || revisions.error)
    return (
      <p role="alert" className="py-4 text-sm text-destructive">
        {t(
          (detail.error ?? revisions.error)?.message ?? "",
          "Aliran kerja gagal dimuatkan.",
        )}
      </p>
    );
  const current = detail.data?.workflow.currentRevision ?? 0;
  const versions = revisions.data?.versions ?? [];
  const saved = versions.find((v) => v.version === current);
  let graph: WorkflowGraph;
  try {
    if (current > 0 && !saved)
      throw new Error(
        t(
          "Current revision unavailable. Refresh before editing.",
          "Versi semasa tidak tersedia. Muat semula sebelum menyunting.",
        ),
      );
    graph = saved ? parseGraph(saved.graph) : (initialGraph ?? empty);
  } catch (e) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {e instanceof Error
          ? e.message
          : t("Invalid saved graph", "Graf tersimpan tidak sah")}
      </p>
    );
  }
  return (
    <Editor
      key={workflowId}
      workflowId={workflowId}
      initialGraph={graph}
      revision={current}
      versions={versions}
    />
  );
}

function Editor({
  workflowId,
  initialGraph,
  revision,
  versions,
}: {
  workflowId: string;
  initialGraph: WorkflowGraph;
  revision: number;
  versions: WorkflowRevisionRow[];
}) {
  const t = useAutomationCopy();
  const language = useUiLanguage();
  const [graph, G] = useState(initialGraph),
    [base, B] = useState(revision),
    [savedGraph, SG] = useState(initialGraph);
  const [selected, S] = useState<string | null>(null),
    [target, T] = useState(""),
    [branch, BR] = useState("");
  const [history, H] = useState(false),
    [notice, N] = useState<{
      operation: "save" | "restore";
      revision: number;
    } | null>(null),
    [validationKey, VK] = useState("");
  const [confirmDelete, CD] = useState<number | null>(null);
  const [past, P] = useState<WorkflowGraph[]>([]),
    [future, F] = useState<WorkflowGraph[]>([]);
  const [zoom, Z] = useState(1),
    [palette, Q] = useState(""),
    [listMode, LM] = useState(false);
  const [preview, PV] = useState<{ id: string; x: number; y: number } | null>(
    null,
  );
  const drag = useRef<{
    id: string;
    pointer: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
    nextX: number;
    nextY: number;
    moved: boolean;
  } | null>(null);
  const clamp = (v: number) => Math.round(Math.max(0, Math.min(100000, v)));
  const save = useSaveWorkflowRevision(),
    restore = useRestoreWorkflowVersion(),
    remove = useDeleteWorkflowVersion(),
    validate = useValidateGraphMutation();
  const busy = save.isPending || restore.isPending || remove.isPending;
  const bm = language === "bm",
    names = labels[language],
    node = graph.nodes.find((n) => n.id === selected);
  const dirty = JSON.stringify(graph) !== JSON.stringify(savedGraph);
  const serialized = JSON.stringify(graph);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const position = (n: WorkflowNode, i: number) => ({
    x: Math.max(
      0,
      Math.min(
        100000,
        typeof n.config.x === "number" && Number.isFinite(n.config.x)
          ? n.config.x
          : 24,
      ),
    ),
    y: Math.max(
      0,
      Math.min(
        100000,
        typeof n.config.y === "number" && Number.isFinite(n.config.y)
          ? n.config.y
          : 24 + i * 90,
      ),
    ),
  });
  const positions = new Map(
    graph.nodes.map((n, i) => [
      n.id,
      preview?.id === n.id ? { x: preview.x, y: preview.y } : position(n, i),
    ]),
  );
  const width = Math.max(
      260,
      ...Array.from(positions.values(), (p) => p.x + 184),
    ),
    height = Math.max(260, ...Array.from(positions.values(), (p) => p.y + 84));
  const clearFeedback = () => {
    N(null);
    VK("");
  };
  const change = (next: WorkflowGraph) => {
    if (JSON.stringify(next) === serialized) return;
    P((old) => [...old.slice(-49), graph]);
    F([]);
    G(next);
    clearFeedback();
  };
  const undo = () => {
    const previous = past.at(-1);
    if (!previous) return;
    P(past.slice(0, -1));
    F((old) => [graph, ...old].slice(0, 50));
    G(previous);
    S(null);
    T("");
    clearFeedback();
  };
  const redo = () => {
    const next = future[0];
    if (!next) return;
    F(future.slice(1));
    P((old) => [...old.slice(-49), graph]);
    G(next);
    S(null);
    T("");
    clearFeedback();
  };
  // Kahn-style layered layout. Preserve graph semantics; cyclic nodes get a final layer.
  const arrange = () => {
    const ids = new Set(graph.nodes.map((n) => n.id));
    const incoming = new Map(graph.nodes.map((n) => [n.id, 0]));
    const links = new Map<string, string[]>();
    for (const e of graph.edges) {
      if (!ids.has(e.from) || !ids.has(e.to)) continue;
      incoming.set(e.to, (incoming.get(e.to) ?? 0) + 1);
      links.set(e.from, [...(links.get(e.from) ?? []), e.to]);
    }
    let layer = 0;
    let ready = graph.nodes
      .filter((n) => incoming.get(n.id) === 0)
      .map((n) => n.id);
    const layout = new Map<string, { x: number; y: number }>();
    while (ready.length) {
      const next: string[] = [];
      ready.forEach((id, i) => {
        layout.set(id, { x: 24 + layer * 210, y: 24 + i * 90 });
        for (const to of links.get(id) ?? []) {
          const count = (incoming.get(to) ?? 0) - 1;
          incoming.set(to, count);
          if (count === 0) next.push(to);
        }
      });
      ready = next;
      layer++;
    }
    graph.nodes
      .filter((n) => !layout.has(n.id))
      .forEach((n, i) => {
        layout.set(n.id, { x: 24 + layer * 210, y: 24 + i * 90 });
      });
    change({
      ...graph,
      nodes: graph.nodes.map((n) => ({
        ...n,
        config: { ...n.config, ...layout.get(n.id) },
      })),
    });
  };
  const pick = (id: string) => {
    S(id);
    T("");
    BR("");
  };
  const move = (id: string, x: number, y: number) =>
    change({
      ...graph,
      nodes: graph.nodes.map((n) =>
        n.id === id
          ? { ...n, config: { ...n.config, x: clamp(x), y: clamp(y) } }
          : n,
      ),
    });
  const duplicate = (n: WorkflowNode) => {
    const p = positions.get(n.id) ?? { x: 24, y: 24 };
    const copy = {
      ...n,
      id: newId(),
      config: { ...n.config, x: clamp(p.x + 32), y: clamp(p.y + 72) },
    };
    change({ ...graph, nodes: [...graph.nodes, copy] });
    pick(copy.id);
  };
  const beginDrag = (event: PointerEvent<HTMLButtonElement>, id: string) => {
    if (busy || event.button !== 0 || drag.current) return;
    const p = positions.get(id);
    if (!p) return;
    drag.current = {
      id,
      pointer: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      x: p.x,
      y: p.y,
      nextX: p.x,
      nextY: p.y,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const updateDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    const dx = (event.clientX - d.startX) / zoom,
      dy = (event.clientY - d.startY) / zoom;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    d.nextX = clamp(d.x + dx);
    d.nextY = clamp(d.y + dy);
    PV({ id: d.id, x: d.nextX, y: d.nextY });
  };
  const finishDrag = (
    event: PointerEvent<HTMLButtonElement>,
    commit: boolean,
  ) => {
    const d = drag.current;
    if (!d || d.pointer !== event.pointerId) return;
    drag.current = null;
    PV(null);
    if (commit && d.moved) {
      move(d.id, d.nextX, d.nextY);
      pick(d.id);
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  };
  const add = (kind: WorkflowNode["kind"]) => {
    const n: WorkflowNode = {
      id: newId(),
      kind,
      config: { x: 24, y: 24 + graph.nodes.length * 90 },
      outputSchema: {},
    };
    change({ ...graph, nodes: [...graph.nodes, n] });
    pick(n.id);
  };
  const applyNode = (
    id: string,
    config: Record<string, unknown>,
    outputSchema: Record<string, unknown>,
  ) =>
    change({
      ...graph,
      nodes: graph.nodes.map((n) =>
        n.id === id ? { ...n, config, outputSchema } : n,
      ),
    });
  const discard = () => {
    G(savedGraph);
    P([]);
    F([]);
    S(null);
    T("");
    VK("");
    N(null);
  };
  const doSave = async () => {
    try {
      const result = await save.mutateAsync({
        workflowId,
        expectedRevision: base,
        graph,
      });
      B(result.revision);
      SG(graph);
      N({ operation: "save", revision: result.revision });
    } catch {
      /* mutation error below */
    }
  };
  const doRestore = async (version: number) => {
    try {
      const result = await restore.mutateAsync({ workflowId, version });
      G(result.graph);
      SG(result.graph);
      P([]);
      F([]);
      B(result.revision);
      S(null);
      VK("");
      N({ operation: "restore", revision: result.revision });
    } catch {
      /* shown below */
    }
  };
  const doValidate = () => {
    VK(serialized);
    validate.mutate({ graph });
  };
  return (
    <section
      className="min-w-0 space-y-4"
      dir="ltr"
      aria-label={bm ? "Penyunting aliran kerja" : "Workflow editor"}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">
            {bm ? "Editor Aliran Kerja" : "Workflow Definition Editor"}
          </h2>
          <p className="text-xs text-muted-foreground">
            {bm
              ? "Reka bentuk aliran kerja visual dengan sejarah versi"
              : `Versioned definitions · v${base}`}
            {dirty
              ? bm
                ? " · Perubahan belum disimpan"
                : " · Unsaved changes"
              : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <UiLanguageSelect />
          <Button
            className="min-h-11"
            variant="outline"
            aria-expanded={history}
            onClick={() => H(!history)}
          >
            <IconHistory />
            {bm ? "Sejarah" : "History"}
          </Button>
        </div>
      </div>
      {revision > base && (
        <p role="alert" className="text-sm text-destructive">
          A newer revision exists. Reload before saving this draft.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border p-2">
        <Input
          aria-label={bm ? "Cari jenis langkah" : "Search step types"}
          placeholder={bm ? "Cari langkah…" : "Find step…"}
          value={palette}
          onChange={(e) => Q(e.target.value)}
          className="min-h-11 w-full sm:w-40"
        />
        {kinds
          .filter((kind) =>
            `${kind} ${names[kind]}`
              .toLowerCase()
              .includes(palette.trim().toLowerCase()),
          )
          .map((kind) => (
            <Button
              key={kind}
              variant="outline"
              className="min-h-11"
              disabled={busy}
              aria-label={t(`Add ${names[kind]}`, `Tambah ${names[kind]}`)}
              onClick={() => add(kind)}
            >
              <IconPlus className="size-4" />
              {names[kind]}
            </Button>
          ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          className="min-h-11"
          disabled={busy || !!preview || !past.length}
          onClick={undo}
        >
          {t("Undo", "Buat asal")}
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={busy || !!preview || !future.length}
          onClick={redo}
        >
          {t("Redo", "Buat semula")}
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          disabled={busy || !!preview || !graph.nodes.length}
          onClick={arrange}
        >
          {t("Auto arrange", "Susun automatik")}
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          aria-pressed={listMode}
          onClick={() => LM(!listMode)}
        >
          {listMode
            ? bm
              ? "Paparan kanvas"
              : "Canvas view"
            : bm
              ? "Paparan senarai"
              : "List view"}
        </Button>
        {!listMode && (
          <>
            <Button
              variant="ghost"
              className="min-h-11"
              aria-label={bm ? "Zum keluar" : "Zoom out"}
              disabled={!!preview || zoom <= 0.5}
              onClick={() => Z((v) => Math.max(0.5, v - 0.25))}
            >
              −
            </Button>
            <Button
              variant="ghost"
              className="min-h-11 tabular-nums"
              aria-label={bm ? "Tetapkan semula zum" : "Reset zoom"}
              onClick={() => Z(1)}
            >
              {Math.round(zoom * 100)}%
            </Button>
            <Button
              variant="ghost"
              className="min-h-11"
              aria-label={bm ? "Zum masuk" : "Zoom in"}
              disabled={!!preview || zoom >= 2}
              onClick={() => Z((v) => Math.min(2, v + 0.25))}
            >
              +
            </Button>
          </>
        )}
        <span className="text-xs text-muted-foreground">
          {graph.nodes.length} steps · {graph.edges.length} connections
        </span>
      </div>
      {listMode ? (
        <section
          className="space-y-2 rounded-lg border p-2"
          aria-label={
            bm ? "Senarai langkah aliran kerja" : "Workflow step list"
          }
        >
          {graph.nodes.map((n, i) => (
            <Button
              key={n.id}
              variant={selected === n.id ? "secondary" : "outline"}
              className="min-h-11 w-full justify-start"
              onClick={() => pick(n.id)}
            >
              {i + 1}. {names[n.kind]} · {n.id.slice(0, 6)}
            </Button>
          ))}
        </section>
      ) : (
        // biome-ignore lint/a11y/useSemanticElements: interactive drag-and-drop workflow canvas uses grid role intentionally
        <div
          className="min-w-0 max-h-[65vh] overflow-auto rounded-lg border bg-muted/20"
          role="grid"
          aria-label={bm ? "Kanvas graf aliran kerja" : "Workflow graph canvas"}
          tabIndex={0}
        >
          <div style={{ width: width * zoom, height: height * zoom }}>
            <div
              className="relative origin-top-left"
              style={{
                width,
                height,
                transform: `scale(${zoom})`,
                backgroundImage:
                  "radial-gradient(currentColor 0.65px, transparent 0.65px)",
                backgroundSize: "16px 16px",
              }}
            >
              <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden"
              >
                {graph.edges.map((e) => {
                  const a = positions.get(e.from),
                    b = positions.get(e.to);
                  return a && b ? (
                    // biome-ignore lint/a11y/noInteractiveElementToNoninteractiveRole: SVG connector line is purely decorative
                    <line
                      key={`${e.from}->${e.to}`}
                      role="presentation"
                      x1={a.x + 76}
                      y1={a.y + 56}
                      x2={b.x + 76}
                      y2={b.y}
                      stroke="currentColor"
                      strokeWidth={1.5}
                      className="text-muted-foreground"
                    />
                  ) : null;
                })}
              </svg>
              {!graph.nodes.length && (
                <div className="flex h-full flex-col items-center justify-center gap-2 p-5 text-center text-sm text-muted-foreground">
                  <IconHierarchy2 className="size-8" />
                  {bm
                    ? "Tambah nod untuk bermula."
                    : "Add a step to start building."}
                </div>
              )}
              {graph.nodes.map((n, i) => {
                const p = positions.get(n.id) ?? { x: 24, y: 24 };
                return (
                  <button
                    key={n.id}
                    type="button"
                    tabIndex={0}
                    aria-label={`Node ${n.id}: ${names[n.kind]}`}
                    aria-pressed={n.id === selected}
                    onClick={() => pick(n.id)}
                    onPointerDown={(event) => beginDrag(event, n.id)}
                    onPointerMove={updateDrag}
                    onPointerUp={(event) => finishDrag(event, true)}
                    onPointerCancel={(event) => finishDrag(event, false)}
                    onLostPointerCapture={(event) => finishDrag(event, false)}
                    onKeyDown={(event) => {
                      const delta: Record<string, [number, number]> = {
                        ArrowLeft: [-16, 0],
                        ArrowRight: [16, 0],
                        ArrowUp: [0, -16],
                        ArrowDown: [0, 16],
                      };
                      const offset = delta[event.key];
                      if (!offset || !event.altKey || busy) return;
                      event.preventDefault();
                      move(n.id, p.x + offset[0], p.y + offset[1]);
                    }}
                    disabled={busy}
                    className={
                      "absolute touch-none cursor-grab active:cursor-grabbing flex h-14 w-38 items-center gap-2 rounded-lg border bg-card px-3 text-left text-sm focus-visible:ring-2 focus-visible:ring-ring " +
                      (n.id === selected
                        ? "border-primary ring-1 ring-primary"
                        : "border-border")
                    }
                    style={{ left: p.x, top: p.y }}
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold">
                      {i + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        {names[n.kind]}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {n.id.slice(0, 6)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {node ? (
        <PageSection
          className="mt-4"
          title={bm ? "Perincian nod" : "Step details"}
          action={
            <Button
              className="min-h-11"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                change({
                  nodes: graph.nodes.filter((n) => n.id !== node.id),
                  edges: graph.edges.filter(
                    (e) => e.from !== node.id && e.to !== node.id,
                  ),
                });
                S(null);
              }}
            >
              <IconTrash />
              {bm ? "Padam" : "Remove"}
            </Button>
          }
        >
          <div className="space-y-3">
            <p className="break-all text-xs text-muted-foreground">{node.id}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                className="min-h-11"
                disabled={busy}
                onClick={() => duplicate(node)}
              >
                {t("Duplicate step", "Gandakan langkah")}
              </Button>
              <span className="text-xs text-muted-foreground">
                {t(
                  "Copies configuration, not connections. Drag a step or use Alt + arrow keys to move it.",
                  "Salin konfigurasi tanpa sambungan. Seret langkah atau gunakan Alt + kekunci anak panah untuk mengalihkannya.",
                )}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="text-sm">
                <label className="block" htmlFor={`step-x-${node.id}`}>
                  {t("X position", "Kedudukan X")}
                </label>
                <Input
                  id={`step-x-${node.id}`}
                  aria-label={bm ? "Kedudukan X langkah" : "Step X position"}
                  type="number"
                  min={0}
                  max={100000}
                  className="min-h-11"
                  value={positions.get(node.id)?.x ?? 0}
                  disabled={busy}
                  onChange={(e) => {
                    if (e.target.value !== "")
                      move(
                        node.id,
                        Number(e.target.value),
                        positions.get(node.id)?.y ?? 0,
                      );
                  }}
                />
              </div>
              <div className="text-sm">
                <label className="block" htmlFor={`step-y-${node.id}`}>
                  {t("Y position", "Kedudukan Y")}
                </label>
                <Input
                  id={`step-y-${node.id}`}
                  aria-label={bm ? "Kedudukan Y langkah" : "Step Y position"}
                  type="number"
                  min={0}
                  max={100000}
                  className="min-h-11"
                  value={positions.get(node.id)?.y ?? 0}
                  disabled={busy}
                  onChange={(e) => {
                    if (e.target.value !== "")
                      move(
                        node.id,
                        positions.get(node.id)?.x ?? 0,
                        Number(e.target.value),
                      );
                  }}
                />
              </div>
            </div>
            <NodeConfig
              key={
                node.id +
                JSON.stringify(node.config) +
                JSON.stringify(node.outputSchema)
              }
              node={node}
              disabled={busy}
              onApply={(c, o) => applyNode(node.id, c, o)}
            />
            <label className="block space-y-1 text-sm">
              <span>{bm ? "Sambung nod" : "Connect node"}</span>
              <select
                className="min-h-11 w-full rounded-md border bg-background px-2 text-sm"
                aria-label={bm ? "Pilih langkah sasaran" : "Select target node"}
                value={target}
                onChange={(e) => T(e.target.value)}
              >
                <option value="">
                  {bm ? "Pilih langkah sasaran" : "Select target node"}
                </option>
                {graph.nodes
                  .filter((n) => n.id !== node.id)
                  .map((n) => (
                    <option key={n.id} value={n.id}>
                      {names[n.kind]} · {n.id.slice(0, 6)}
                    </option>
                  ))}
              </select>
            </label>
            <Input
              className="min-h-11"
              aria-label={t(
                "Branch label (optional)",
                "Label cabang (pilihan)",
              )}
              placeholder={t(
                "Branch label (optional)",
                "Label cabang (pilihan)",
              )}
              value={branch}
              onChange={(e) => BR(e.target.value)}
            />
            <Button
              className="min-h-11"
              variant="outline"
              disabled={!target || busy}
              onClick={() => {
                if (
                  !graph.edges.some(
                    (e) =>
                      e.from === node.id &&
                      e.to === target &&
                      (e.branch ?? "") === branch.trim(),
                  )
                )
                  change({
                    ...graph,
                    edges: [
                      ...graph.edges,
                      {
                        from: node.id,
                        to: target,
                        ...(branch.trim() ? { branch: branch.trim() } : {}),
                      },
                    ],
                  });
                T("");
                BR("");
              }}
            >
              {t("Connect Node", "Sambung langkah")}
            </Button>
            {graph.edges
              .filter((e) => e.from === node.id)
              .map((e) => (
                <Item key={`${e.to}:${e.branch}`} size="sm">
                  <ItemContent>
                    <ItemTitle className="break-all">
                      {e.to.slice(0, 6)}
                      {e.branch ? ` · ${e.branch}` : ""}
                    </ItemTitle>
                  </ItemContent>
                  <ItemActions>
                    <Button
                      variant="ghost"
                      className="min-h-11"
                      disabled={busy}
                      onClick={() =>
                        change({
                          ...graph,
                          edges: graph.edges.filter((x) => x !== e),
                        })
                      }
                    >
                      {t("Disconnect", "Putuskan sambungan")}
                    </Button>
                  </ItemActions>
                </Item>
              ))}
          </div>
        </PageSection>
      ) : (
        <p className="text-xs text-muted-foreground">
          {bm
            ? "Pilih nod untuk mengubah konfigurasi."
            : "Select a step to configure it and connect it to another step."}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t pt-4">
        <Button
          className="min-h-11"
          variant="outline"
          aria-label={
            bm ? "Semak graf aliran kerja" : "Validate workflow graph"
          }
          disabled={validate.isPending || !graph.nodes.length || busy}
          onClick={doValidate}
        >
          {validate.isPending
            ? bm
              ? "Menyemak…"
              : "Validating…"
            : bm
              ? "Semak"
              : "Validate"}
        </Button>
        <Button
          className="min-h-11"
          aria-label={
            bm ? "Simpan versi aliran kerja" : "Save workflow revision"
          }
          disabled={busy || !dirty || revision > base}
          onClick={() => void doSave()}
        >
          {save.isPending
            ? bm
              ? "Menyimpan…"
              : "Saving…"
            : bm
              ? "Simpan revisi"
              : "Save revision"}
        </Button>
        {dirty && (
          <Button
            className="min-h-11"
            variant="ghost"
            disabled={busy}
            onClick={discard}
          >
            {t("Discard draft", "Buang draf")}
          </Button>
        )}
      </div>
      <div aria-live="polite" className="space-y-1 text-sm">
        {notice && (
          <p>
            {notice.operation === "save"
              ? t(
                  `Saved revision v${notice.revision}`,
                  `Versi v${notice.revision} disimpan`,
                )
              : t(
                  `Restored as v${notice.revision}`,
                  `Dipulihkan sebagai v${notice.revision}`,
                )}
          </p>
        )}
        {validationKey === serialized &&
          validate.data &&
          (validate.data.ok ? (
            <p>{bm ? "Graf sah" : "Graph is valid"}</p>
          ) : (
            <div role="alert" className="text-destructive">
              {validate.data.errors.map((e) => (
                <p key={`${e.nodeId ?? "graph"}-${e.code}`}>
                  {e.nodeId ? `${e.nodeId}: ` : ""}
                  {e.code}
                </p>
              ))}
            </div>
          ))}
      </div>
      {(
        [
          ["save", save.error],
          ["restore", restore.error],
          ["remove", remove.error],
          ["validate", validate.error],
        ] as const
      )
        .flatMap(([label, err]) => (err ? [[label, err] as const] : []))
        .map(([label, e]) => (
          <p
            key={label}
            role="alert"
            className="break-words text-sm text-destructive"
          >
            {t(e.message, "Tindakan aliran kerja gagal. Cuba lagi.")}
          </p>
        ))}
      {history && (
        <PageSection
          className="mt-4"
          title={bm ? "Sejarah versi" : "Version history"}
          description={
            bm
              ? "Revisi terdahulu tidak boleh diubah."
              : "Restoring a version creates a new revision. Existing runs are unchanged."
          }
        >
          {versions.length ? (
            <PageRows>
              {versions.map((v, i) => (
                <div key={v.id}>
                  {i > 0 && <Separator />}
                  <Item size="sm" className="min-h-14">
                    <ItemContent>
                      <ItemTitle>
                        v{v.version}
                        {v.version === base ? t(" · Current", " · Semasa") : ""}
                      </ItemTitle>
                      <ItemDescription>
                        {new Date(v.createdAt).toLocaleDateString(
                          bm ? "ms-MY" : undefined,
                        )}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions className="flex-wrap">
                      <Button
                        className="min-h-11"
                        variant="ghost"
                        disabled={busy || dirty || v.version === base}
                        aria-label={t(
                          `Restore version ${v.version}`,
                          `Pulihkan versi ${v.version}`,
                        )}
                        onClick={() => void doRestore(v.version)}
                      >
                        {t("Restore", "Pulihkan")}
                      </Button>
                      <Button
                        className="min-h-11"
                        variant="ghost"
                        disabled={busy || dirty || v.version === base}
                        aria-label={t(
                          `Delete version ${v.version}`,
                          `Padam versi ${v.version}`,
                        )}
                        onClick={() => CD(v.version)}
                      >
                        {t("Delete", "Padam")}
                      </Button>
                    </ItemActions>
                  </Item>
                  {confirmDelete === v.version && (
                    <div className="flex flex-wrap items-center gap-2 p-3 text-sm">
                      <span>
                        {t(
                          `Delete revision v${v.version}?`,
                          `Padam versi v${v.version}?`,
                        )}
                      </span>
                      <Button
                        variant="destructive"
                        disabled={busy}
                        className="min-h-11"
                        onClick={() =>
                          remove.mutate(
                            { workflowId, version: v.version },
                            { onSuccess: () => CD(null) },
                          )
                        }
                      >
                        {t("Confirm delete", "Sahkan padam")}
                      </Button>
                      <Button
                        variant="ghost"
                        className="min-h-11"
                        onClick={() => CD(null)}
                      >
                        {t("Cancel", "Batal")}
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </PageRows>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t("No saved versions yet.", "Belum ada versi tersimpan.")}
            </p>
          )}
        </PageSection>
      )}
    </section>
  );
}

function NodeConfig({
  node,
  onApply,
  disabled,
}: {
  node: WorkflowNode;
  onApply: (
    config: Record<string, unknown>,
    output: Record<string, unknown>,
  ) => void;
  disabled: boolean;
}) {
  const t = useAutomationCopy();
  const [config, C] = useState(JSON.stringify(node.config, null, 2)),
    [output, O] = useState(JSON.stringify(node.outputSchema, null, 2)),
    [invalidConfig, E] = useState(false);
  const apply = () => {
    try {
      const next = GraphSchema.parse({
        nodes: [
          {
            ...node,
            config: JSON.parse(config),
            outputSchema: JSON.parse(output),
          },
        ],
        edges: [],
      }).nodes[0];
      if (!next) return;
      onApply(next.config, next.outputSchema);
      E(false);
    } catch {
      E(true);
    }
  };
  return (
    <details className="rounded-lg border p-3">
      <summary className="min-h-11 cursor-pointer text-sm font-medium">
        {t("Configuration & output schema", "Konfigurasi & skema output")}
      </summary>
      <div className="space-y-3">
        <label className="block space-y-1 text-sm">
          <span>{t("Configuration (JSON)", "Konfigurasi (JSON)")}</span>
          <textarea
            className="min-h-28 w-full rounded-md border bg-background p-2 font-mono text-xs"
            value={config}
            onChange={(e) => C(e.target.value)}
          />
        </label>
        <label className="block space-y-1 text-sm">
          <span>{t("Output schema (JSON)", "Skema output (JSON)")}</span>
          <textarea
            className="min-h-20 w-full rounded-md border bg-background p-2 font-mono text-xs"
            value={output}
            onChange={(e) => O(e.target.value)}
          />
        </label>
        {invalidConfig && (
          <p role="alert" className="text-sm text-destructive">
            {t(
              "Configuration and output schema must be valid JSON objects.",
              "Konfigurasi dan skema output mestilah objek JSON yang sah.",
            )}
          </p>
        )}
        <Button
          className="min-h-11"
          variant="outline"
          disabled={disabled}
          onClick={apply}
        >
          {t("Apply configuration", "Gunakan konfigurasi")}
        </Button>
      </div>
    </details>
  );
}
