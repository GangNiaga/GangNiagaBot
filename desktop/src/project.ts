/**
 * Local developer project lifecycle (F88).
 *
 * A developer chooses a folder explicitly, gives nonempty-folder consent, and the project
 * receives a stable identity. Scoped secret requests, a typed status and recovery are modelled
 * here, and every operation is read-only with respect to the person's repository: nothing is
 * written into the chosen folder, so the user repo is preserved.
 *
 * All of this is pure, synchronous and dependency-free so it can be unit-tested without the
 * Tauri host. The desktop UI layer wires `chooseFolder`/`invoke` onto it.
 */

/** Every recognised lifecycle state a project can be in, as the UI must render them. */
export type ProjectStatus =
  | "absent" // no project has been attached yet
  | "empty" // attached, empty folder, ready to use
  | "consent-required" // nonempty folder, awaiting explicit consent
  | "attaching" // attach is in progress
  | "attached" // attached, nonempty folder, consent given
  | "ready" // ready: preview and scoped secrets available
  | "recovering" // recovering after a failure, nothing destructive yet
  | "failed" // attach or recover failed, needs an explicit recover
  | "refused"; // refused: nonempty folder without consent

/** One thing in the workspace. Kept read-only: the project never writes into the user repo. */
export type ProjectEntry = {
  /** Relative to the chosen project folder, the only form a request may use. */
  path: string;
  kind: "file" | "folder";
  bytes?: number;
};

/** The outcome of assessing how full a chosen folder is. */
export type FolderAssessment = {
  kind: "empty" | "nonempty";
  /** Exactly the number of entries the folder held when assessed. */
  entryCount: number;
};

/** A secret request bound to one project, so it can never leak to another project's scope. */
export type ScopedSecretRequest = {
  /** The stable identity of the project this secret is scoped to. */
  projectId: string;
  /** What the person is being asked to type into the focused field. */
  label: string;
  /** Always "project": secrets never leave the project boundary. */
  scope: "project";
  /** When the request was made. */
  requestedAt: string;
};

/** One project: identity, chosen folder, lifecycle state and consent. */
export type Project = {
  /** Stable project identity, derived deterministically from the chosen folder. */
  id: string;
  /** Human name, taken from the folder's final segment. */
  name: string;
  /** The explicitly chosen folder path. */
  folder: string;
  status: ProjectStatus;
  /** True only when the person has explicitly consented to a nonempty folder. */
  consented: boolean;
  createdAt: string;
  updatedAt: string;
};

/** The result of attaching: either attached, or refused because consent is missing. */
export type AttachOutcome =
  | { kind: "attached"; project: Project }
  | {
      kind: "refused";
      project: Project;
      reason: "nonempty-folder-consent-required";
    };

/** The result of recovering a project. */
export type RecoverOutcome =
  | { kind: "recovered"; project: Project }
  | { kind: "nothing-to-recover"; project: Project };

function now(): string {
  return new Date().toISOString();
}

/**
 * Stable project identity derived deterministically from the chosen folder. The same folder always
 * yields the same id, so re-attaching after a reload resumes the same project without inventing a
 * new one. Nothing about the folder's contents is used, so renaming files inside never changes it.
 */
export function projectIdFor(folder: string): string {
  const normalised = folder.trim();
  if (!normalised) {
    throw new Error("A project identity needs a non-empty folder.");
  }
  let hash = 5381;
  for (let index = 0; index < normalised.length; index += 1) {
    hash = ((hash << 5) + hash + normalised.charCodeAt(index)) | 0;
  }
  return `project-${Math.abs(hash)}`;
}

/** The last path segment of a folder, used as the project's human name. */
function folderName(folder: string): string {
  const segments = folder
    .trim()
    .split(/[/\\]/)
    .filter((segment) => segment.length > 0);
  return segments.length > 0 ? segments[segments.length - 1] : folder.trim();
}

export type FolderEntryInput = {
  /** How many entries the chosen folder holds. Must be a non-negative integer. */
  entryCount: number;
};

/**
 * Assess how full a chosen folder is, before anything is done with it. Empty folders attach at
 * once; nonempty folders require explicit consent because attaching is a real decision about the
 * person's existing files.
 */
export function assessFolder(input: FolderEntryInput): FolderAssessment {
  const { entryCount } = input;
  if (!Number.isInteger(entryCount) || entryCount < 0) {
    throw new Error("Folder entry count must be a non-negative integer.");
  }
  return {
    kind: entryCount === 0 ? "empty" : "nonempty",
    entryCount,
  };
}

/**
 * Attach to a project folder. The folder choice is explicit: an empty or missing folder is an
 * error. A nonempty folder is refused unless `consent` is true, so nothing happens to the person's
 * files without their say-so. Nothing is ever written into the chosen folder: the user repo is
 * preserved.
 */
export function attachProject(input: {
  /** The explicitly chosen folder path. */
  folder: string;
  /** How many entries the folder holds, as assessed by `assessFolder`. */
  entryCount: number;
  /** True only when the person has explicitly consented to a nonempty folder. */
  consent: boolean;
}): AttachOutcome {
  const folder = input.folder.trim();
  if (!folder) {
    throw new Error("A folder must be chosen explicitly.");
  }
  const assessment = assessFolder({ entryCount: input.entryCount });
  const id = projectIdFor(folder);
  const base: Project = {
    id,
    name: folderName(folder),
    folder,
    status: "absent",
    consented: false,
    createdAt: now(),
    updatedAt: now(),
  };
  if (assessment.kind === "nonempty" && !input.consent) {
    const refused: Project = { ...base, status: "refused", consented: false };
    return {
      kind: "refused",
      project: refused,
      reason: "nonempty-folder-consent-required",
    };
  }
  const attached: Project = {
    ...base,
    status: assessment.kind === "empty" ? "empty" : "attached",
    consented: assessment.kind === "nonempty",
    updatedAt: now(),
  };
  return { kind: "attached", project: attached };
}

/** Give explicit consent to a nonempty folder that was previously refused or awaiting consent. */
export function attachConsent(project: Project): Project {
  if (
    project.status !== "consent-required" &&
    project.status !== "refused" &&
    project.status !== "absent"
  ) {
    throw new Error(
      "Consent is only meaningful for a folder awaiting consent or a refused attach.",
    );
  }
  return {
    ...project,
    status: "attached",
    consented: true,
    updatedAt: now(),
  };
}

/**
 * Request one secret scoped to a project. The request carries the project id so the desktop host
 * can bind the secret to this project alone and never surface it for another project. The secret
 * value itself is never stored, logged or returned here: it is typed straight into the focused
 * field by the person.
 */
export function requestSecret(
  project: Project,
  label: string,
): ScopedSecretRequest {
  if (!label || !label.trim()) {
    throw new Error("A secret label is required.");
  }
  if (
    project.status === "absent" ||
    project.status === "refused" ||
    project.status === "consent-required"
  ) {
    throw new Error(
      "No secret can be scoped to a project that is not attached.",
    );
  }
  return {
    projectId: project.id,
    label: label.trim(),
    scope: "project",
    requestedAt: now(),
  };
}

/** The typed status of a project, the single source of truth for what the UI may render. */
export function projectStatus(project: Project): ProjectStatus {
  return project.status;
}

/**
 * Mark a project as recovering after a failure. Recovery is read-only: it re-reads the folder and
 * re-establishes the project's identity without writing into the user repo.
 */
export function markRecovering(project: Project): Project {
  return { ...project, status: "recovering", updatedAt: now() };
}

/** Record that an attach or recover could not complete. */
export function markFailed(project: Project): Project {
  return { ...project, status: "failed", updatedAt: now() };
}

/**
 * Recover a project after a failure. A refused project moves back to awaiting consent (nothing
 * destructive), a failed project resets to absent so the person can choose again, and a healthy
 * project is returned unchanged.
 */
export function recoverProject(project: Project): RecoverOutcome {
  switch (project.status) {
    case "failed":
      return {
        kind: "recovered",
        project: {
          ...project,
          status: "absent",
          consented: false,
          updatedAt: now(),
        },
      };
    case "refused":
    case "consent-required":
      return {
        kind: "recovered",
        project: {
          ...project,
          status: "consent-required",
          consented: false,
          updatedAt: now(),
        },
      };
    case "recovering":
      return {
        kind: "recovered",
        project: {
          ...project,
          status: "absent",
          consented: false,
          updatedAt: now(),
        },
      };
    default:
      return { kind: "nothing-to-recover", project };
  }
}

/**
 * Attach to a project folder that is known to be empty, the happy path where no consent is
 * needed. Exported so callers can express intent without threading `consent: false`.
 */
export function attachEmptyFolder(input: { folder: string }): {
  kind: "attached";
  project: Project;
} {
  const { kind, project } = attachProject({
    folder: input.folder,
    entryCount: 0,
    consent: false,
  });
  if (kind === "refused") {
    throw new Error("An empty folder cannot be refused.");
  }
  return { kind, project };
}

/**
 * Attach to a project folder that is known to be nonempty, requiring explicit consent. Exported so
 * callers can express intent without threading `consent: true`.
 */
export function attachNonemptyFolder(input: {
  folder: string;
  /** True only when the person has explicitly consented to the nonempty folder. */
  consent: boolean;
}): AttachOutcome {
  return attachProject({
    folder: input.folder,
    entryCount: 1,
    consent: input.consent,
  });
}
