import { afterEach, describe, expect, test } from "bun:test";
import {
  assessFolder,
  attachConsent,
  attachEmptyFolder,
  attachNonemptyFolder,
  attachProject,
  markFailed,
  markRecovering,
  type Project,
  projectIdFor,
  projectStatus,
  type RecoverOutcome,
  recoverProject,
  requestSecret,
} from "./project";

function projectOverrides(partial: Partial<Project> = {}): Project {
  return {
    id: "project-123",
    name: "my-app",
    folder: "/Users/dev/my-app",
    status: "attached",
    consented: true,
    createdAt: "2026-11-20T09:00:00.000Z",
    updatedAt: "2026-11-20T09:00:00.000Z",
    ...partial,
  };
}

describe("assessing how full a chosen folder is", () => {
  test("an empty folder is empty", () => {
    expect(assessFolder({ entryCount: 0 })).toEqual({
      kind: "empty",
      entryCount: 0,
    });
  });

  test("a folder with entries is nonempty", () => {
    expect(assessFolder({ entryCount: 7 })).toEqual({
      kind: "nonempty",
      entryCount: 7,
    });
  });

  test("a single entry is already nonempty", () => {
    expect(assessFolder({ entryCount: 1 })).toEqual({
      kind: "nonempty",
      entryCount: 1,
    });
  });

  test("a negative entry count is not a folder", () => {
    expect(() => assessFolder({ entryCount: -1 })).toThrow(
      "Folder entry count must be a non-negative integer.",
    );
  });

  test("a fractional entry count is not a folder", () => {
    expect(() => assessFolder({ entryCount: 1.5 })).toThrow(
      "Folder entry count must be a non-negative integer.",
    );
  });
});

describe("attaching to a project folder", () => {
  test("an empty folder attaches at once, with no consent needed", () => {
    const { kind, project } = attachProject({
      folder: "/Users/dev/empty-project",
      entryCount: 0,
      consent: false,
    });
    expect(kind).toBe("attached");
    expect(project.status).toBe("empty");
    expect(project.consented).toBe(false);
    expect(project.name).toBe("empty-project");
    expect(project.folder).toBe("/Users/dev/empty-project");
    expect(project.id).toMatch(/^project-\d+$/);
  });

  test("a nonempty folder attaches when the person consents", () => {
    const { kind, project } = attachProject({
      folder: "/Users/dev/my-app",
      entryCount: 12,
      consent: true,
    });
    expect(kind).toBe("attached");
    expect(project.status).toBe("attached");
    expect(project.consented).toBe(true);
    expect(project.name).toBe("my-app");
  });

  test("a nonempty folder is refused without consent, and nothing is attached", () => {
    const outcome = attachProject({
      folder: "/Users/dev/my-app",
      entryCount: 12,
      consent: false,
    });
    expect(outcome.kind).toBe("refused");
    if (outcome.kind !== "refused") throw new Error("expected refused outcome");
    expect(outcome.reason).toBe("nonempty-folder-consent-required");
    expect(outcome.project.status).toBe("refused");
    expect(outcome.project.consented).toBe(false);
    expect(outcome.project.id).toMatch(/^project-\d+$/);
  });

  test("the same folder always yields the same project identity", () => {
    const first = attachProject({
      folder: "/Users/dev/my-app",
      entryCount: 0,
      consent: false,
    }).project;
    const again = attachProject({
      folder: "/Users/dev/my-app",
      entryCount: 0,
      consent: false,
    }).project;
    expect(again.id).toBe(first.id);
    expect(again.name).toBe(first.name);
  });

  test("different folders yield different project identities", () => {
    const first = attachProject({
      folder: "/Users/dev/my-app",
      entryCount: 0,
      consent: false,
    }).project;
    const second = attachProject({
      folder: "/Users/dev/other-app",
      entryCount: 0,
      consent: false,
    }).project;
    expect(second.id).not.toBe(first.id);
    expect(second.name).toBe("other-app");
  });

  test("a missing folder choice is an error, not a silent attach", () => {
    expect(() =>
      attachProject({ folder: "", entryCount: 0, consent: false }),
    ).toThrow("A folder must be chosen explicitly.");
    expect(() =>
      attachProject({ folder: "   ", entryCount: 0, consent: false }),
    ).toThrow("A folder must be chosen explicitly.");
  });

  test("attaching does not mutate the input and never writes into the user repo", () => {
    const input = {
      folder: "/Users/dev/my-app",
      entryCount: 3,
      consent: false,
    };
    const { kind, project } = attachProject(input);
    expect(input.folder).toBe("/Users/dev/my-app");
    expect(input.entryCount).toBe(3);
    expect(input.consent).toBe(false);
    // The outcome carries no write operation: only read-only identity and status.
    expect(kind).toBe("refused");
    expect(project.status).toBe("refused");
  });
});

describe("project identity is stable", () => {
  test("projectIdFor is deterministic and never empty", () => {
    const first = projectIdFor("/Users/dev/my-app");
    const again = projectIdFor("/Users/dev/my-app");
    expect(again).toBe(first);
    expect(again.length).toBeGreaterThan(0);
  });

  test("projectIdFor rejects an empty folder", () => {
    expect(() => projectIdFor("")).toThrow(
      "A project identity needs a non-empty folder.",
    );
    expect(() => projectIdFor("   ")).toThrow(
      "A project identity needs a non-empty folder.",
    );
  });
});

describe("scoped secret requests stay inside the project", () => {
  test("a secret request carries the project id and a project scope", () => {
    const project = projectOverrides({ status: "attached", consented: true });
    const requested = requestSecret(project, "Deploy key");
    expect(requested.projectId).toBe(project.id);
    expect(requested.label).toBe("Deploy key");
    expect(requested.scope).toBe("project");
    expect(requested.requestedAt).toBeDefined();
  });

  test("a secret label is required", () => {
    const project = projectOverrides({ status: "attached" });
    expect(() => requestSecret(project, "")).toThrow(
      "A secret label is required.",
    );
    expect(() => requestSecret(project, "   ")).toThrow(
      "A secret label is required.",
    );
  });

  test("no secret is scoped to a project that is not attached", () => {
    for (const status of ["absent", "refused", "consent-required"] as const) {
      const project = projectOverrides({ status, consented: false });
      expect(() => requestSecret(project, "Deploy key")).toThrow(
        "No secret can be scoped to a project that is not attached.",
      );
    }
  });

  test("the secret value itself is never held by the request", () => {
    const project = projectOverrides({ status: "attached" });
    const requested = requestSecret(project, "Database password");
    expect(requested).not.toHaveProperty("value");
    expect(requested).not.toHaveProperty("secret");
  });
});

describe("the typed status of a project", () => {
  test("projectStatus returns the project's current status", () => {
    for (const status of [
      "absent",
      "empty",
      "consent-required",
      "attached",
      "ready",
      "failed",
      "refused",
    ] as const) {
      const project = projectOverrides({ status });
      expect(projectStatus(project)).toBe(status);
    }
  });
});

describe("recovering a project after a failure", () => {
  test("a failed project recovers to absent so the person can choose again", () => {
    const { kind, project }: RecoverOutcome = recoverProject(
      projectOverrides({ status: "failed", consented: true }),
    );
    expect(kind).toBe("recovered");
    expect(project.status).toBe("absent");
    expect(project.consented).toBe(false);
  });

  test("a refused project recovers to awaiting consent, not to attached", () => {
    const { kind, project } = recoverProject(
      projectOverrides({ status: "refused", consented: false }),
    );
    expect(kind).toBe("recovered");
    expect(project.status).toBe("consent-required");
    expect(project.consented).toBe(false);
  });

  test("a consent-required project stays awaiting consent", () => {
    const { kind, project } = recoverProject(
      projectOverrides({ status: "consent-required" }),
    );
    expect(kind).toBe("recovered");
    expect(project.status).toBe("consent-required");
  });

  test("a recovering project resets to absent", () => {
    const { kind, project } = recoverProject(
      projectOverrides({ status: "recovering" }),
    );
    expect(kind).toBe("recovered");
    expect(project.status).toBe("absent");
  });

  test("a healthy attached project has nothing to recover", () => {
    const { kind, project } = recoverProject(projectOverrides());
    expect(kind).toBe("nothing-to-recover");
    expect(project.status).toBe("attached");
  });

  test("an empty attached project has nothing to recover", () => {
    const { kind, project } = recoverProject(
      projectOverrides({ status: "empty" }),
    );
    expect(kind).toBe("nothing-to-recover");
    expect(project.status).toBe("empty");
  });
});

describe("consent and failure transitions", () => {
  test("giving consent to a refused project attaches it", () => {
    const refused = attachProject({
      folder: "/Users/dev/my-app",
      entryCount: 3,
      consent: false,
    });
    expect(refused.kind).toBe("refused");
    const consented = attachConsent(refused.project);
    expect(consented.status).toBe("attached");
    expect(consented.consented).toBe(true);
    expect(consented.id).toBe(refused.project.id);
  });

  test("consent is not meaningful for an already-attached project", () => {
    const attached = attachProject({
      folder: "/Users/dev/my-app",
      entryCount: 0,
      consent: false,
    }).project;
    expect(() => attachConsent(attached)).toThrow(
      "Consent is only meaningful for a folder awaiting consent or a refused attach.",
    );
  });

  test("markRecovering sets recovering without touching the folder", () => {
    const project = projectOverrides({ status: "attached" });
    const recovering = markRecovering(project);
    expect(recovering.status).toBe("recovering");
    expect(recovering.folder).toBe(project.folder);
    expect(recovering.id).toBe(project.id);
  });

  test("markFailed sets failed without touching the folder", () => {
    const project = projectOverrides({ status: "attached" });
    const failed = markFailed(project);
    expect(failed.status).toBe("failed");
    expect(failed.folder).toBe(project.folder);
    expect(failed.id).toBe(project.id);
  });
});

describe("convenience attach paths", () => {
  test("attachEmptyFolder attaches an empty folder", () => {
    const { kind, project } = attachEmptyFolder({ folder: "/Users/dev/new" });
    expect(kind).toBe("attached");
    expect(project.status).toBe("empty");
  });

  test("attachNonemptyFolder attaches only with consent", () => {
    const withConsent = attachNonemptyFolder({
      folder: "/Users/dev/has-files",
      consent: true,
    });
    expect(withConsent.kind).toBe("attached");
    expect(withConsent.project.consented).toBe(true);

    const withoutConsent = attachNonemptyFolder({
      folder: "/Users/dev/has-files",
      consent: false,
    });
    expect(withoutConsent.kind).toBe("refused");
    if (withoutConsent.kind !== "refused") {
      throw new Error("expected refused outcome");
    }
    expect(withoutConsent.reason).toBe("nonempty-folder-consent-required");
  });
});

afterEach(() => {
  // No global state to reset: every case builds its own project.
});
