import {
  IconAlertCircle,
  IconFolder,
  IconRefresh,
  IconShieldCheck,
  IconX,
} from "@tabler/icons-react";
import { useCallback, useState } from "react";
import {
  type AttachOutcome,
  attachConsent,
  attachProject,
  markFailed,
  markRecovering,
  type Project,
  type ProjectStatus,
  projectStatus,
  recoverProject,
  requestSecret,
} from "./project";

type StatusLabel = {
  readonly [K in ProjectStatus]: string;
};

const STATUS_LABEL: StatusLabel = {
  absent: "No project attached",
  empty: "Attached (empty folder)",
  "consent-required": "Nonempty folder: consent required",
  attaching: "Attaching…",
  attached: "Attached",
  ready: "Ready",
  recovering: "Recovering…",
  failed: "Attach failed",
  refused: "Refused: consent required",
};

function statusVariant(status: ProjectStatus): string {
  switch (status) {
    case "absent":
      return "text-muted-foreground";
    case "empty":
    case "attached":
    case "ready":
      return "text-emerald-foreground";
    case "consent-required":
    case "attaching":
    case "recovering":
      return "text-amber-foreground";
    case "failed":
    case "refused":
      return "text-destructive";
  }
}

/**
 * Attach to a local developer project folder: explicit folder choice, nonempty-folder consent,
 * project identity, scoped secret requests, typed status and recover. Nothing is ever written
 * into the chosen folder, so the user repo is preserved.
 *
 * `assessFolder` is injected so the component stays pure under test: the desktop host wires it to
 * a directory read (or a Tauri dialog) and passes the resulting entry count in.
 */
export function ProjectAttach({
  assessFolder,
  onAttached,
  onSecretRequested,
}: {
  /** How many entries the currently chosen folder holds (host-assessed). Defaults to 0. */
  assessFolder?: () => number;
  /** Fired once a project is attached, with the resulting project. */
  onAttached?: (project: Project) => void;
  /** Fired when the person asks for a scoped secret, with the secret label. */
  onSecretRequested?: (label: string) => void;
} = {}) {
  const readEntryCount = useCallback(() => {
    if (typeof assessFolder === "function") return assessFolder();
    return 0;
  }, [assessFolder]);

  const [folder, setFolder] = useState("");
  const [entryCount, setEntryCount] = useState(readEntryCount);
  const [consent, setConsent] = useState(false);
  const [project, setProject] = useState<Project | null>(null);
  const [_outcome, setOutcome] = useState<AttachOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [secretLabel, setSecretLabel] = useState("");

  const clear = useCallback(() => {
    setProject(null);
    setOutcome(null);
    setError(null);
    setEntryCount(readEntryCount());
    setConsent(false);
  }, [readEntryCount]);

  const refresh = useCallback(() => {
    setEntryCount(readEntryCount());
    setError(null);
  }, [readEntryCount]);

  const attach = useCallback(() => {
    setError(null);
    try {
      const result = attachProject({
        folder,
        entryCount,
        consent,
      });
      setOutcome(result);
      if (result.kind === "attached") {
        setProject(result.project);
        setEntryCount(0);
        setConsent(false);
        onAttached?.(result.project);
      }
    } catch (known) {
      setError(
        known instanceof Error
          ? known.message
          : "The project could not be attached.",
      );
    }
  }, [folder, entryCount, consent, onAttached]);

  const _giveConsent = useCallback(() => {
    if (!project) return;
    try {
      const next = attachConsent(project);
      setProject(next);
      setOutcome({ kind: "attached", project: next });
      setError(null);
      onAttached?.(next);
    } catch (known) {
      setError(
        known instanceof Error
          ? known.message
          : "Consent could not be recorded.",
      );
    }
  }, [project, onAttached]);

  const handleRecover = useCallback(() => {
    if (!project) return;
    try {
      setProject(markRecovering(project));
      const result = recoverProject(project);
      if (result.kind === "recovered") {
        setProject(result.project);
        setError(null);
      }
    } catch (known) {
      const failed = markFailed(project);
      setProject(failed);
      setError(
        known instanceof Error ? known.message : "Recovery did not complete.",
      );
    }
  }, [project]);

  const handleRequestSecret = useCallback(() => {
    if (!project) return;
    const label = secretLabel.trim();
    if (!label) {
      setError("A secret label is required.");
      return;
    }
    try {
      requestSecret(project, label);
      setError(null);
      setSecretLabel("");
      onSecretRequested?.(label);
    } catch (known) {
      setError(
        known instanceof Error
          ? known.message
          : "The secret request could not be scoped.",
      );
    }
  }, [project, secretLabel, onSecretRequested]);

  const currentStatus: ProjectStatus | null = project
    ? projectStatus(project)
    : null;
  const nonempty = entryCount > 0;

  return (
    <section className="blocker" aria-labelledby="project-attach-title">
      <h2 id="project-attach-title">Attach a project folder</h2>
      <p>
        Choose the folder explicitly. A nonempty folder needs your consent
        before anything is attached, and nothing is ever written into it.
      </p>
      <div className="row gap-2">
        <input
          id="project-folder"
          type="text"
          value={folder}
          onChange={(event) => setFolder(event.target.value)}
          placeholder="/Users/dev/my-app"
          className="flex-1 h-7 rounded-md border border-input bg-background px-3 py-2 text-sm font-mono text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        />
        <button
          type="button"
          onClick={refresh}
          className="flex size-8 items-center justify-center rounded-md border border-input bg-background px-3 text-sm hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
        >
          <IconFolder className="size-4" aria-hidden />
        </button>
      </div>
      <div className="flex items-center gap-1">
        <label
          htmlFor="project-entry-count"
          className="text-xs font-medium text-muted-foreground"
        >
          Entries in folder
        </label>
        <input
          id="project-entry-count"
          type="number"
          min="0"
          value={entryCount}
          onChange={(event) => {
            const parsed = Number(event.target.value);
            setEntryCount(Number.isFinite(parsed) ? Math.max(0, parsed) : 0);
          }}
          className="w-20 h-7 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        />
      </div>
      <div className="flex items-center gap-1">
        <input
          id="project-consent"
          type="checkbox"
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          disabled={!nonempty}
          className="h-4 w-4 shrink-0 rounded border border-input bg-background text-ring focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-50 disabled:cursor-not-allowed"
        />
        <label
          id="project-consent-label"
          htmlFor="project-consent"
          className="text-sm text-foreground cursor-pointer select-none disabled:opacity-50 disabled:cursor-not-allowed"
        >
          I consent to attaching this nonempty folder (nothing is written into
          it)
        </label>
      </div>
      {nonempty && consent && (
        <p className="text-xs text-emerald-foreground">
          <IconShieldCheck className="size-3.5 shrink-0" aria-hidden />
          Nonempty-folder consent recorded.
        </p>
      )}
      {nonempty && !consent && project?.status === "refused" && (
        <p className="text-xs text-destructive">
          <IconAlertCircle className="size-3.5 shrink-0" aria-hidden />
          Consent is required before this nonempty folder can be attached.
        </p>
      )}
      <div className="row gap-2">
        <button
          type="button"
          disabled={!folder.trim()}
          onClick={attach}
          className="flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Attach project
        </button>
        <button
          type="button"
          disabled={!project}
          onClick={handleRecover}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <IconRefresh className="size-3.5 shrink-0" aria-hidden />
          Recover
        </button>
        <button
          type="button"
          onClick={clear}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm text-muted-foreground hover:bg-muted"
        >
          <IconX className="size-3.5 shrink-0" aria-hidden />
          Clear
        </button>
      </div>

      {project && (
        <section className="mt-4 border-t border-border pt-4">
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Project identity
          </h3>
          <div className="space-y-1 mt-1">
            <div className="flex items-start gap-2 text-sm">
              <span className="shrink-0 font-mono text-muted-foreground">
                id
              </span>
              <code className="flex-1 break-all text-sm">{project.id}</code>
            </div>
            <div className="flex items-start gap-2 text-sm">
              <span className="shrink-0 font-mono text-muted-foreground">
                name
              </span>
              <span className="flex-1 break-all text-sm">{project.name}</span>
            </div>
            <div className="flex items-start gap-2 text-sm">
              <span className="shrink-0 font-mono text-muted-foreground">
                folder
              </span>
              <span className="flex-1 break-all text-sm font-mono">
                {project.folder}
              </span>
            </div>
            <div className="flex items-start gap-2 text-sm">
              <span className="shrink-0 font-mono text-muted-foreground">
                status
              </span>
              <span
                className={`flex-1 break-all text-sm font-medium ${statusVariant(project.status)}`}
              >
                {STATUS_LABEL[project.status]}
              </span>
            </div>
            <div className="flex items-start gap-2 text-sm">
              <span className="shrink-0 font-mono text-muted-foreground">
                consent
              </span>
              <span className="flex-1 break-all text-sm">
                {project.consented ? "Given" : "Not given"}
              </span>
            </div>
          </div>
        </section>
      )}

      {project && currentStatus === "attached" && (
        <section className="mt-4 border-t border-border pt-4">
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Scoped secret
          </h3>
          <p className="text-sm text-muted-foreground">
            The secret is scoped to this project only and is never stored here.
          </p>
          <div className="mt-2 row gap-2">
            <input
              id="project-secret-label"
              type="text"
              value={secretLabel}
              onChange={(event) => setSecretLabel(event.target.value)}
              placeholder="e.g. Deploy key"
              className="flex-1 h-7 rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <button
              type="button"
              disabled={!secretLabel.trim()}
              onClick={handleRequestSecret}
              className="rounded-md border border-input bg-background px-3 py-2 text-sm hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Request secret
            </button>
          </div>
        </section>
      )}

      {error && (
        <div
          role="alert"
          className="mt-3 rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <IconAlertCircle className="size-4 shrink-0" aria-hidden />
          <span className="ml-2">{error}</span>
        </div>
      )}
    </section>
  );
}
