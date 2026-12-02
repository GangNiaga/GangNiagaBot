import { isPersonBrowserId } from "@openbot/shared/openbot-browser";
import { and, eq } from "drizzle-orm";
import type { AuditEventInput, AuditStore } from "../audit";
import type { ActionActor, ComputerGateway } from "../computer/gateway";
import type { SnapshotElement, SnapshotResult } from "../computer/schema";
import type { Database } from "../db/client";
import type { BrowserProcedure } from "../db/schema/browser-procedures";
import { browserProcedures } from "../db/schema/browser-procedures";
import { recorderTrajectoryBindings } from "../db/schema/recorder";
import { createTrajectoryBindingStore } from "./trajectory-bindings";

/** Bounds for procedure execution */
export const MAX_STEPS = 50;
export const MAX_MS = 5 * 60_000; // 5 minutes
export const MAX_OUTPUT_BYTES = 1_000_000; // 1 MiB

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SECRET_TARGET_RE =
  /\b(password|passwd|passcode|secret|token|otp|totp|api[_ -]?key|pin)\b/i;

export type ProcedureParameterSpec = BrowserProcedure["parameters"][number];

export type ProcedureSemanticTarget = {
  role: string;
  name: string;
  inputType?: string;
};

export type SanitizedStepInput =
  | { source: "parameter"; parameterName: string }
  | { source: "credential"; credentialName: string }
  | { source: "literal"; value: string };

export type SanitizedProcedureStep =
  | {
      kind: "navigate";
      url: string;
      expectedTitlePattern?: string;
    }
  | {
      kind: "click" | "submit";
      target: ProcedureSemanticTarget;
      expectedOrigin?: string;
      expectedTitlePattern?: string;
    }
  | {
      kind: "type" | "fill";
      target: ProcedureSemanticTarget;
      input: SanitizedStepInput;
      submit?: boolean;
      expectedOrigin?: string;
      expectedTitlePattern?: string;
    }
  | {
      kind: "read";
      expectedOrigin?: string;
      expectedTitlePattern?: string;
    }
  | {
      kind: "sign_in";
      reason?: string;
      expectedOrigin?: string;
      expectedTitlePattern?: string;
    };

export type RawTrajectoryStep =
  | {
      kind: "navigate";
      url: string;
      expectedTitlePattern?: string;
    }
  | {
      kind: "click" | "submit";
      target: ProcedureSemanticTarget;
      expectedOrigin?: string;
      expectedTitlePattern?: string;
    }
  | {
      kind: "type" | "fill";
      target: ProcedureSemanticTarget;
      parameterName?: string;
      credentialName?: string;
      value?: string;
      isSecret?: boolean;
      convertSecretToSignInTakeover?: boolean;
      submit?: boolean;
      expectedOrigin?: string;
      expectedTitlePattern?: string;
    }
  | {
      kind: "read";
      expectedOrigin?: string;
      expectedTitlePattern?: string;
    }
  | {
      kind: "sign_in";
      reason?: string;
      expectedOrigin?: string;
      expectedTitlePattern?: string;
    };

type StoredProcedurePayloadV1 = {
  version: 1;
  parameters: ProcedureParameterSpec[];
  steps: SanitizedProcedureStep[];
};

export class ProcedureDriftError extends Error {
  readonly stepIndex: number;
  readonly reason: string;
  readonly screenshotCaptured: boolean;

  constructor(options: {
    stepIndex: number;
    reason: string;
    screenshotCaptured?: boolean;
  }) {
    super(
      `Procedure drifted at step ${options.stepIndex + 1}: ${options.reason}`,
    );
    this.name = "ProcedureDriftError";
    this.stepIndex = options.stepIndex;
    this.reason = options.reason;
    this.screenshotCaptured = options.screenshotCaptured ?? false;
  }
}

export class ProcedureApprovalRequiredError extends Error {
  readonly stepIndex: number;
  readonly stepKind: string;

  constructor(stepIndex: number, stepKind: string) {
    super(
      `Approval required before executing mutating procedure step ${stepIndex + 1} (${stepKind}).`,
    );
    this.name = "ProcedureApprovalRequiredError";
    this.stepIndex = stepIndex;
    this.stepKind = stepKind;
  }
}

export interface ProcedurePreview {
  steps: string[];
  missingInputs: string[];
  stepsAvailable: boolean;
  unavailableReason?: string;
}

export type ProcedureExecutionContext = {
  database: Database;
  auditStore: AuditStore;
  computerGateway: ComputerGateway;
  credentialVault?: Map<string, string>;
  resolveCredential?: (input: {
    actorUserId: string;
    botId: string;
    procedureId: string;
    credentialName: string;
    origin: string;
    signal: AbortSignal;
  }) => Promise<string>;
  canUseComputer?: (actorUserId: string, botId: string) => Promise<boolean>;
  approveStep?: (
    step: SanitizedProcedureStep,
    stepIndex: number,
    signal?: AbortSignal,
  ) => Promise<boolean> | boolean;
  isAccessRevoked?: (actorId: string) => Promise<boolean> | boolean;
  now?: () => number;
};

export type ProcedureRunResult = {
  runId: string;
  completedSteps: number;
  status: "completed" | "awaiting_sign_in";
};

function parseStoredPayload(rawParameters: unknown): {
  parameters: ProcedureParameterSpec[];
  steps: SanitizedProcedureStep[];
} {
  if (Array.isArray(rawParameters)) {
    return {
      parameters: rawParameters as ProcedureParameterSpec[],
      steps: [],
    };
  }
  if (typeof rawParameters !== "string" || rawParameters.trim().length === 0) {
    return { parameters: [], steps: [] };
  }
  const parsed: unknown = JSON.parse(rawParameters);
  if (Array.isArray(parsed)) {
    return {
      parameters: parsed as ProcedureParameterSpec[],
      steps: [],
    };
  }
  if (
    parsed &&
    typeof parsed === "object" &&
    (parsed as { version?: unknown }).version === 1
  ) {
    const envelope = parsed as Partial<StoredProcedurePayloadV1>;
    return {
      parameters: Array.isArray(envelope.parameters) ? envelope.parameters : [],
      steps: Array.isArray(envelope.steps) ? envelope.steps : [],
    };
  }
  return { parameters: [], steps: [] };
}

function serializeStoredPayload(
  parameters: ProcedureParameterSpec[],
  steps: SanitizedProcedureStep[],
): string {
  const payload: StoredProcedurePayloadV1 = {
    version: 1,
    parameters,
    steps,
  };
  return JSON.stringify(payload);
}

async function emitAudit(
  auditStore: AuditStore | undefined,
  event: AuditEventInput,
): Promise<void> {
  const maybeInsert = (
    auditStore as
      | { insert?: (item: AuditEventInput) => Promise<void> }
      | undefined
  )?.insert;
  if (typeof maybeInsert === "function") {
    await maybeInsert.call(auditStore, event);
  }
}

function ensureOriginAllowed(
  urlText: string,
  allowedOrigins: string[],
): string {
  let origin: string;
  try {
    origin = new URL(urlText).origin;
  } catch {
    throw new Error(`Invalid procedure URL: ${urlText}`);
  }
  if (!allowedOrigins.includes(origin)) {
    throw new Error(
      `Origin "${origin}" is not permitted by procedure allowedOrigins [${allowedOrigins.join(", ")}].`,
    );
  }
  return origin;
}

/**
 * Sanitize raw recorder trajectory steps into replayable semantic steps.
 * Strips raw secrets/passwords so credentials never enter stored procedure state or model context.
 */
export function sanitizeTrajectorySteps(
  rawSteps: readonly RawTrajectoryStep[],
  options: {
    parameters: readonly ProcedureParameterSpec[];
    allowedOrigins: readonly string[];
  },
): SanitizedProcedureStep[] {
  if (rawSteps.length === 0) {
    throw new Error("Cannot persist a procedure from an empty trajectory.");
  }
  if (rawSteps.length > MAX_STEPS) {
    throw new Error(`Trajectory exceeds maximum step count (${MAX_STEPS}).`);
  }

  const allowedOrigins = [...options.allowedOrigins];
  if (allowedOrigins.length === 0) {
    throw new Error(
      "Procedure must declare at least one allowed origin before sanitizing steps.",
    );
  }
  const declaredParams = new Set(options.parameters.map((p) => p.name));

  return rawSteps.map((step, idx): SanitizedProcedureStep => {
    switch (step.kind) {
      case "navigate": {
        ensureOriginAllowed(step.url, allowedOrigins);
        return {
          kind: "navigate",
          url: step.url,
          ...(step.expectedTitlePattern
            ? { expectedTitlePattern: step.expectedTitlePattern }
            : {}),
        };
      }
      case "click":
      case "submit": {
        if (!step.target.role.trim() || !step.target.name.trim()) {
          throw new Error(
            `Step ${idx + 1} (${step.kind}) requires a non-empty semantic target role and name.`,
          );
        }
        if (
          step.expectedOrigin &&
          !allowedOrigins.includes(step.expectedOrigin)
        ) {
          throw new Error(
            `Step ${idx + 1} expectedOrigin "${step.expectedOrigin}" is outside allowedOrigins.`,
          );
        }
        return {
          kind: step.kind,
          target: {
            role: step.target.role.trim(),
            name: step.target.name.trim(),
          },
          ...(step.expectedOrigin
            ? { expectedOrigin: step.expectedOrigin }
            : {}),
          ...(step.expectedTitlePattern
            ? { expectedTitlePattern: step.expectedTitlePattern }
            : {}),
        };
      }
      case "type":
      case "fill": {
        if (!step.target.role.trim() || !step.target.name.trim()) {
          throw new Error(
            `Step ${idx + 1} (${step.kind}) requires a non-empty semantic target role and name.`,
          );
        }
        if (
          step.expectedOrigin &&
          !allowedOrigins.includes(step.expectedOrigin)
        ) {
          throw new Error(
            `Step ${idx + 1} expectedOrigin "${step.expectedOrigin}" is outside allowedOrigins.`,
          );
        }

        const isSecretField =
          step.isSecret === true ||
          step.target.inputType?.toLowerCase() === "password" ||
          SECRET_TARGET_RE.test(step.target.name);

        if (step.credentialName?.trim()) {
          return {
            kind: step.kind,
            target: {
              role: step.target.role.trim(),
              name: step.target.name.trim(),
              ...(step.target.inputType
                ? { inputType: step.target.inputType }
                : {}),
            },
            input: {
              source: "credential",
              credentialName: step.credentialName.trim(),
            },
            ...(step.submit !== undefined ? { submit: step.submit } : {}),
            ...(step.expectedOrigin
              ? { expectedOrigin: step.expectedOrigin }
              : {}),
            ...(step.expectedTitlePattern
              ? { expectedTitlePattern: step.expectedTitlePattern }
              : {}),
          };
        }

        if (isSecretField) {
          if (step.convertSecretToSignInTakeover) {
            return {
              kind: "sign_in",
              reason: `Private sign-in required for "${step.target.name.trim()}"`,
              ...(step.expectedOrigin
                ? { expectedOrigin: step.expectedOrigin }
                : {}),
              ...(step.expectedTitlePattern
                ? { expectedTitlePattern: step.expectedTitlePattern }
                : {}),
            };
          }
          throw new Error(
            `Step ${idx + 1} targets secret field "${step.target.name}" without vault credential indirection or private sign-in takeover.`,
          );
        }

        if (step.parameterName?.trim()) {
          const paramName = step.parameterName.trim();
          if (!declaredParams.has(paramName)) {
            throw new Error(
              `Step ${idx + 1} references undeclared parameter "${paramName}".`,
            );
          }
          return {
            kind: step.kind,
            target: {
              role: step.target.role.trim(),
              name: step.target.name.trim(),
            },
            input: { source: "parameter", parameterName: paramName },
            ...(step.submit !== undefined ? { submit: step.submit } : {}),
            ...(step.expectedOrigin
              ? { expectedOrigin: step.expectedOrigin }
              : {}),
            ...(step.expectedTitlePattern
              ? { expectedTitlePattern: step.expectedTitlePattern }
              : {}),
          };
        }

        const placeholderMatch =
          typeof step.value === "string"
            ? /^\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}$/.exec(step.value)
            : null;
        if (placeholderMatch) {
          const paramName = placeholderMatch[1] ?? "";
          if (!declaredParams.has(paramName)) {
            throw new Error(
              `Step ${idx + 1} references undeclared placeholder parameter "${paramName}".`,
            );
          }
          return {
            kind: step.kind,
            target: {
              role: step.target.role.trim(),
              name: step.target.name.trim(),
            },
            input: { source: "parameter", parameterName: paramName },
            ...(step.submit !== undefined ? { submit: step.submit } : {}),
            ...(step.expectedOrigin
              ? { expectedOrigin: step.expectedOrigin }
              : {}),
            ...(step.expectedTitlePattern
              ? { expectedTitlePattern: step.expectedTitlePattern }
              : {}),
          };
        }

        if (typeof step.value === "string") {
          return {
            kind: step.kind,
            target: {
              role: step.target.role.trim(),
              name: step.target.name.trim(),
            },
            input: { source: "literal", value: step.value },
            ...(step.submit !== undefined ? { submit: step.submit } : {}),
            ...(step.expectedOrigin
              ? { expectedOrigin: step.expectedOrigin }
              : {}),
            ...(step.expectedTitlePattern
              ? { expectedTitlePattern: step.expectedTitlePattern }
              : {}),
          };
        }

        throw new Error(
          `Step ${idx + 1} (${step.kind}) requires a parameterName, credentialName, or non-secret value.`,
        );
      }
      case "read": {
        return {
          kind: "read",
          ...(step.expectedOrigin
            ? { expectedOrigin: step.expectedOrigin }
            : {}),
          ...(step.expectedTitlePattern
            ? { expectedTitlePattern: step.expectedTitlePattern }
            : {}),
        };
      }
      case "sign_in": {
        return {
          kind: "sign_in",
          ...(step.reason ? { reason: step.reason } : {}),
          ...(step.expectedOrigin
            ? { expectedOrigin: step.expectedOrigin }
            : {}),
          ...(step.expectedTitlePattern
            ? { expectedTitlePattern: step.expectedTitlePattern }
            : {}),
        };
      }
    }
  });
}

/**
 * Persist a sanitized browser procedure and bind its recording trajectory to the owning user.
 */
export async function persistProcedureFromRecording(
  ctx: {
    database: Database;
    auditStore?: AuditStore;
  },
  input: {
    id?: string;
    recordingId: string;
    ownerUserId: string;
    revision?: number;
    expectedRevision?: number;
    name: string;
    parameters: ProcedureParameterSpec[];
    allowedOrigins: string[];
    preconditions: string[];
    rawSteps: RawTrajectoryStep[];
  },
): Promise<BrowserProcedure & { steps: SanitizedProcedureStep[] }> {
  if (!UUID_RE.test(input.recordingId)) {
    throw new Error(
      `recordingId "${input.recordingId}" must be a valid trajectory UUID.`,
    );
  }
  const procedureId = input.id ?? crypto.randomUUID();
  if (!UUID_RE.test(procedureId)) {
    throw new Error(`procedureId "${procedureId}" must be a valid UUID.`);
  }

  const sanitizedSteps = sanitizeTrajectorySteps(input.rawSteps, {
    parameters: input.parameters,
    allowedOrigins: input.allowedOrigins,
  });
  const serialized = serializeStoredPayload(input.parameters, sanitizedSteps);
  const revision = await ctx.database.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(browserProcedures)
      .where(eq(browserProcedures.id, procedureId))
      .limit(1);
    if (existing) {
      // Check the original binding before accepting any caller-supplied recording id.
      const [owner] = await tx
        .select({ userId: recorderTrajectoryBindings.userId })
        .from(recorderTrajectoryBindings)
        .where(
          eq(recorderTrajectoryBindings.trajectoryId, existing.recordingId),
        )
        .limit(1);
      if (
        !owner ||
        owner.userId !== input.ownerUserId ||
        existing.recordingId !== input.recordingId
      ) {
        throw new Error("Procedure belongs to another recording or owner.");
      }
    }
    const expected =
      input.expectedRevision ??
      (input.revision === undefined ? undefined : input.revision - 1);
    if (
      existing &&
      (!Number.isSafeInteger(expected) || expected !== existing.revision)
    ) {
      throw new Error(
        "Procedure revision mismatch. Reload before saving changes.",
      );
    }
    const nextRevision = existing ? existing.revision + 1 : 1;
    if (
      (input.revision !== undefined && input.revision !== nextRevision) ||
      (!existing &&
        input.expectedRevision !== undefined &&
        input.expectedRevision !== 0)
    ) {
      throw new Error(
        "Procedure revision mismatch. Reload before saving changes.",
      );
    }
    const bound = await createTrajectoryBindingStore(
      tx as unknown as Database,
    ).bind({
      trajectoryId: input.recordingId,
      userId: input.ownerUserId,
    });
    if (!bound)
      throw new Error("Procedure belongs to another recording owner.");
    const values = {
      id: procedureId,
      recordingId: input.recordingId,
      revision: nextRevision,
      name: input.name,
      parameters: serialized,
      allowedOrigins: input.allowedOrigins,
      preconditions: input.preconditions,
    };
    const changed = existing
      ? await tx
          .update(browserProcedures)
          .set({ ...values, updatedAt: new Date() })
          .where(
            and(
              eq(browserProcedures.id, procedureId),
              eq(browserProcedures.recordingId, existing.recordingId),
              eq(browserProcedures.revision, existing.revision),
            ),
          )
          .returning({ id: browserProcedures.id })
      : await tx
          .insert(browserProcedures)
          .values(values)
          .onConflictDoNothing({ target: browserProcedures.id })
          .returning({ id: browserProcedures.id });
    if (changed.length !== 1)
      throw new Error(
        "Procedure revision mismatch. Reload before saving changes.",
      );
    return nextRevision;
  });

  return {
    id: procedureId,
    recordingId: input.recordingId,
    revision,
    name: input.name,
    parameters: input.parameters,
    allowedOrigins: input.allowedOrigins,
    preconditions: input.preconditions,
    steps: sanitizedSteps,
  };
}

function formatPreviewStep(
  step: SanitizedProcedureStep,
  parameters: Record<string, string | number>,
): string {
  switch (step.kind) {
    case "navigate":
      return `Navigate to ${step.url}`;
    case "click":
    case "submit":
      return `${step.kind === "submit" ? "Submit" : "Click"} ${step.target.role} "${step.target.name}"`;
    case "type":
    case "fill": {
      const actionLabel = step.kind === "fill" ? "Fill" : "Type into";
      if (step.input.source === "credential") {
        return `${actionLabel} ${step.target.role} "${step.target.name}" using [vault:${step.input.credentialName}]`;
      }
      if (step.input.source === "parameter") {
        const supplied =
          step.input.parameterName in parameters
            ? String(parameters[step.input.parameterName])
            : `<missing:${step.input.parameterName}>`;
        return `${actionLabel} ${step.target.role} "${step.target.name}" with ${step.input.parameterName}="${supplied}"`;
      }
      return `${actionLabel} ${step.target.role} "${step.target.name}" with "${step.input.value}"`;
    }
    case "read":
      return "Read page text";
    case "sign_in":
      return `Request private sign-in takeover (${step.reason ?? "credentials required"})`;
  }
}

async function assertTrajectoryOwnershipIfBound(
  database: Database,
  auditStore: AuditStore | undefined,
  recordingId: string,
  actorUserId?: string,
): Promise<void> {
  if (!UUID_RE.test(recordingId)) return;
  const [binding] = await database
    .select({ userId: recorderTrajectoryBindings.userId })
    .from(recorderTrajectoryBindings)
    .where(eq(recorderTrajectoryBindings.trajectoryId, recordingId))
    .limit(1);

  if (!binding) return;
  if (!actorUserId || binding.userId !== actorUserId) {
    await emitAudit(auditStore, {
      eventType: "recorder.trajectory_refused",
      targetType: "trajectory",
      targetId: recordingId,
      ...(actorUserId ? { actorUserId } : {}),
      payload: { reason: "bound-elsewhere" },
    });
    throw new Error(
      `Trajectory ${recordingId} belongs to another recording owner.`,
    );
  }
}

/**
 * Preview a procedure: given a procedureId and optional parameters,
 * return formatted sanitized steps and missing inputs without exposing vault secrets.
 */
export async function previewProcedure(
  ctx: {
    database: Database;
    auditStore: AuditStore;
    computerGateway: ComputerGateway;
  },
  {
    procedureId,
    parameters,
    actorUserId,
  }: {
    procedureId: string;
    parameters?: Record<string, string | number>;
    actorUserId?: string;
  },
): Promise<ProcedurePreview> {
  if (!UUID_RE.test(procedureId)) {
    throw new Error(`Procedure ${procedureId} not found`);
  }
  const [proc] = await ctx.database
    .select()
    .from(browserProcedures)
    .where(eq(browserProcedures.id, procedureId));

  if (!proc) {
    throw new Error(`Procedure ${procedureId} not found`);
  }

  await assertTrajectoryOwnershipIfBound(
    ctx.database,
    ctx.auditStore,
    proc.recordingId,
    actorUserId,
  );

  const effectiveParameters = parameters ?? {};
  const { parameters: parsedParameters, steps } = parseStoredPayload(
    proc.parameters,
  );
  const missingInputs: string[] = [];

  for (const param of parsedParameters) {
    if (!(param.name in effectiveParameters)) {
      missingInputs.push(param.name);
    }
  }

  if (steps.length === 0) {
    return {
      steps: [],
      missingInputs,
      stepsAvailable: false,
      unavailableReason:
        "This procedure has no stored steps. Executable steps are derived from the recording trajectory, and this deployment has not stored one for it.",
    };
  }

  return {
    steps: steps.map((step) => formatPreviewStep(step, effectiveParameters)),
    missingInputs,
    stepsAvailable: true,
  };
}

/**
 * Run a procedure: given a procedureId, expected revision, and parameters,
 * execute the stored recording through ComputerGateway with drift detection,
 * credential indirection, cancellation, and explicit mutating-step approval.
 */
export async function runProcedure(
  ctx: ProcedureExecutionContext,
  {
    procedureId,
    expectedRevision,
    parameters,
    actor,
    botId,
  }: {
    procedureId: string;
    expectedRevision: number;
    parameters: Record<string, string | number>;
    actor?: ActionActor;
    botId?: string;
  },
  signal: AbortSignal,
): Promise<ProcedureRunResult> {
  if (!UUID_RE.test(procedureId)) {
    throw new Error(`Procedure ${procedureId} not found`);
  }
  const [proc] = await ctx.database
    .select()
    .from(browserProcedures)
    .where(eq(browserProcedures.id, procedureId));

  if (!proc) {
    throw new Error(`Procedure ${procedureId} not found`);
  }

  if (proc.revision !== expectedRevision) {
    throw new Error(
      `Procedure ${procedureId} revision mismatch: expected ${expectedRevision}, got ${proc.revision}`,
    );
  }

  const actorUserId = actor?.userId ?? actor?.id;
  if (
    actorUserId &&
    ctx.isAccessRevoked &&
    (await ctx.isAccessRevoked(actorUserId))
  ) {
    await emitAudit(ctx.auditStore, {
      eventType: "computer.action_refused",
      targetType: "browser_procedure",
      targetId: proc.id,
      ...(actor?.userId ? { actorUserId: actor.userId } : {}),
      payload: {
        reason: "actor_access_revoked",
        recordingId: proc.recordingId,
      },
    });
    throw new Error("Computer access has been revoked for this actor.");
  }

  await assertTrajectoryOwnershipIfBound(
    ctx.database,
    ctx.auditStore,
    proc.recordingId,
    actorUserId,
  );

  const { parameters: parsedParameters, steps } = parseStoredPayload(
    proc.parameters,
  );

  const procedure: BrowserProcedure = {
    id: proc.id,
    recordingId: proc.recordingId,
    revision: proc.revision,
    name: proc.name,
    parameters: parsedParameters,
    allowedOrigins: proc.allowedOrigins,
    preconditions: proc.preconditions,
  };

  const runId = crypto.randomUUID();
  return executeProcedureSteps(
    ctx,
    procedure,
    steps,
    parameters,
    runId,
    actor ?? { id: "procedure-runner" },
    botId ?? "recorder-procedure",
    signal,
  );
}

async function captureDriftScreenshot(
  gateway: ComputerGateway,
  seat: Awaited<ReturnType<ComputerGateway["seatFor"]>>,
): Promise<boolean> {
  try {
    if (typeof gateway.screenshot === "function") {
      await gateway.screenshot(seat);
      return true;
    }
  } catch {
    // Recovery screenshot is best-effort and must not mask the drift error
  }
  return false;
}

function resolveSemanticElement(
  snapshot: SnapshotResult,
  target: ProcedureSemanticTarget,
): { ok: true; element: SnapshotElement } | { ok: false; reason: string } {
  const wantedRole = target.role.trim().toLowerCase();
  const wantedName = target.name.trim().toLowerCase();
  const matches = snapshot.elements.filter(
    (el) =>
      !el.disabled &&
      el.role.trim().toLowerCase() === wantedRole &&
      el.name.trim().toLowerCase() === wantedName,
  );
  if (matches.length === 0) {
    return {
      ok: false,
      reason: `Missing target element ${target.role} "${target.name}" on ${snapshot.url}`,
    };
  }
  if (matches.length > 1) {
    return {
      ok: false,
      reason: `Ambiguous target element ${target.role} "${target.name}" (${matches.length} matches) on ${snapshot.url}`,
    };
  }
  const element = matches[0];
  if (!element) {
    return { ok: false, reason: "Missing target element" };
  }
  return { ok: true, element };
}

function validateParameterValues(
  specs: readonly ProcedureParameterSpec[],
  parameters: Record<string, string | number>,
): void {
  for (const spec of specs) {
    if (!(spec.name in parameters)) {
      throw new Error(`Missing required procedure parameter "${spec.name}".`);
    }
    const raw = parameters[spec.name];
    if (
      spec.kind === "number" &&
      (typeof raw !== "number" || !Number.isFinite(raw))
    ) {
      throw new Error(
        `Procedure parameter "${spec.name}" must be a finite number.`,
      );
    }
    if (spec.kind === "date") {
      const parsed = Date.parse(String(raw));
      if (Number.isNaN(parsed)) {
        throw new Error(
          `Procedure parameter "${spec.name}" must be a valid ISO date.`,
        );
      }
    }
  }
}

async function executeProcedureSteps(
  ctx: ProcedureExecutionContext,
  proc: BrowserProcedure,
  steps: readonly SanitizedProcedureStep[],
  parameters: Record<string, string | number>,
  runId: string,
  actor: ActionActor,
  botId: string,
  signal: AbortSignal,
): Promise<ProcedureRunResult> {
  if (proc.parameters.length > MAX_STEPS || steps.length > MAX_STEPS) {
    throw new Error(`Procedure exceeds maximum step count (${MAX_STEPS})`);
  }

  if (signal.aborted) {
    await emitAudit(ctx.auditStore, {
      eventType: "computer.action_stopped",
      targetType: "browser_procedure",
      targetId: proc.id,
      ...(actor.userId ? { actorUserId: actor.userId } : {}),
      payload: { runId, stepIndex: 0, reason: "cancelled_before_start" },
    });
    throw new Error("Procedure run was cancelled before it started.");
  }

  if (steps.length === 0) {
    throw new Error(
      "This procedure has no stored steps to run. Executable steps are derived from the recording trajectory, and this deployment has not stored one for it.",
    );
  }

  validateParameterValues(proc.parameters, parameters);

  if (proc.allowedOrigins.length === 0) {
    throw new Error("Procedure cannot execute without allowedOrigins.");
  }

  const now = ctx.now ?? (() => Date.now());
  const startedAt = now();
  let outputBytes = 0;

  const seat = await ctx.computerGateway.seatFor(botId, actor.id);
  let activeOrigin = proc.allowedOrigins[0] ?? "";

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (!step) continue;

    if (signal.aborted) {
      await emitAudit(ctx.auditStore, {
        eventType: "computer.action_stopped",
        targetType: "browser_procedure",
        targetId: proc.id,
        ...(actor.userId ? { actorUserId: actor.userId } : {}),
        payload: { runId, stepIndex: i, completedSteps: i },
      });
      throw new Error(`Procedure run was cancelled before step ${i + 1}.`);
    }

    const preBounds = checkBounds(i + 1, now() - startedAt, outputBytes);
    if (!preBounds.withinBounds) {
      await emitAudit(ctx.auditStore, {
        eventType: "computer.action_refused",
        targetType: "browser_procedure",
        targetId: proc.id,
        ...(actor.userId ? { actorUserId: actor.userId } : {}),
        payload: { runId, stepIndex: i, violation: preBounds.violation },
      });
      throw new Error(preBounds.violation ?? "Procedure bounds exceeded.");
    }

    if (requiresApproval(step, { effect: "external_mutation" })) {
      const approved = ctx.approveStep ? await ctx.approveStep(step, i) : false;
      if (!approved) {
        await emitAudit(ctx.auditStore, {
          eventType: "computer.action_refused",
          targetType: "browser_procedure",
          targetId: proc.id,
          ...(actor.userId ? { actorUserId: actor.userId } : {}),
          payload: {
            runId,
            stepIndex: i,
            stepKind: step.kind,
            reason: "approval_required",
          },
        });
        throw new ProcedureApprovalRequiredError(i, step.kind);
      }
    }

    if (step.kind === "navigate") {
      let targetOrigin: string;
      try {
        targetOrigin = new URL(step.url).origin;
      } catch {
        throw new ProcedureDriftError({
          stepIndex: i,
          reason: `Invalid URL "${step.url}"`,
        });
      }
      if (!proc.allowedOrigins.includes(targetOrigin)) {
        await emitAudit(ctx.auditStore, {
          eventType: "computer.action_refused",
          targetType: "browser_procedure",
          targetId: proc.id,
          ...(actor.userId ? { actorUserId: actor.userId } : {}),
          payload: {
            runId,
            stepIndex: i,
            reason: "origin_not_allowed",
            origin: targetOrigin,
          },
        });
        throw new ProcedureDriftError({
          stepIndex: i,
          reason: `Origin mismatch: ${targetOrigin} is not in allowedOrigins`,
        });
      }

      const navResult = await ctx.computerGateway.navigate(
        seat,
        actor,
        step.url,
        `${runId}:step:${i}`,
      );
      outputBytes += Buffer.byteLength(navResult.text ?? "", "utf8");

      const postBounds = checkBounds(i + 1, now() - startedAt, outputBytes);
      if (!postBounds.withinBounds) {
        throw new Error(postBounds.violation ?? "Procedure bounds exceeded.");
      }

      const landedOrigin = new URL(navResult.url).origin;
      const expectedPattern = step.expectedTitlePattern
        ? new RegExp(step.expectedTitlePattern)
        : /.*/s;
      const driftCheck = checkDrift(
        navResult.url,
        targetOrigin,
        navResult.title,
        expectedPattern,
      );
      if (driftCheck.drift || !proc.allowedOrigins.includes(landedOrigin)) {
        const screenshotCaptured = await captureDriftScreenshot(
          ctx.computerGateway,
          seat,
        );
        const reason =
          driftCheck.reason ??
          `Redirected to disallowed origin ${landedOrigin}`;
        await emitAudit(ctx.auditStore, {
          eventType: "computer.action_failed",
          targetType: "browser_procedure",
          targetId: proc.id,
          ...(actor.userId ? { actorUserId: actor.userId } : {}),
          payload: { runId, stepIndex: i, reason, screenshotCaptured },
        });
        throw new ProcedureDriftError({
          stepIndex: i,
          reason,
          screenshotCaptured,
        });
      }

      activeOrigin = landedOrigin;
      continue;
    }

    const snapshot = await ctx.computerGateway.snapshot(seat);
    const snapshotOrigin = new URL(snapshot.url).origin;
    const expectedOrigin = step.expectedOrigin ?? activeOrigin;
    const expectedTitlePattern = step.expectedTitlePattern
      ? new RegExp(step.expectedTitlePattern)
      : /.*/s;
    const pageDrift = checkDrift(
      snapshot.url,
      expectedOrigin,
      snapshot.title,
      expectedTitlePattern,
    );
    if (pageDrift.drift || !proc.allowedOrigins.includes(snapshotOrigin)) {
      const screenshotCaptured = await captureDriftScreenshot(
        ctx.computerGateway,
        seat,
      );
      const reason =
        pageDrift.reason ?? `Unexpected page origin ${snapshotOrigin}`;
      await emitAudit(ctx.auditStore, {
        eventType: "computer.action_failed",
        targetType: "browser_procedure",
        targetId: proc.id,
        ...(actor.userId ? { actorUserId: actor.userId } : {}),
        payload: { runId, stepIndex: i, reason, screenshotCaptured },
      });
      throw new ProcedureDriftError({
        stepIndex: i,
        reason,
        screenshotCaptured,
      });
    }

    if (step.kind === "read") {
      const readRes = await ctx.computerGateway.read(seat);
      outputBytes += Buffer.byteLength(readRes.text ?? "", "utf8");
      const postReadBounds = checkBounds(i + 1, now() - startedAt, outputBytes);
      if (!postReadBounds.withinBounds) {
        throw new Error(
          postReadBounds.violation ?? "Procedure bounds exceeded.",
        );
      }
      continue;
    }

    if (step.kind === "sign_in") {
      await ctx.computerGateway.requestHelp(
        seat,
        actor,
        step.reason ?? "Private sign-in required for procedure",
        `${runId}:step:${i}`,
        "model",
      );
      await emitAudit(ctx.auditStore, {
        eventType: "computer.help_requested",
        targetType: "browser_procedure",
        targetId: proc.id,
        ...(actor.userId ? { actorUserId: actor.userId } : {}),
        payload: { runId, stepIndex: i, reason: "private_sign_in_takeover" },
      });
      return {
        runId,
        completedSteps: i,
        status: "awaiting_sign_in",
      };
    }

    const resolvedTarget = resolveSemanticElement(snapshot, step.target);
    if (!resolvedTarget.ok) {
      const screenshotCaptured = await captureDriftScreenshot(
        ctx.computerGateway,
        seat,
      );
      await emitAudit(ctx.auditStore, {
        eventType: "computer.action_failed",
        targetType: "browser_procedure",
        targetId: proc.id,
        ...(actor.userId ? { actorUserId: actor.userId } : {}),
        payload: {
          runId,
          stepIndex: i,
          reason: resolvedTarget.reason,
          screenshotCaptured,
        },
      });
      throw new ProcedureDriftError({
        stepIndex: i,
        reason: resolvedTarget.reason,
        screenshotCaptured,
      });
    }

    if (step.kind === "click" || step.kind === "submit") {
      const actionResult = await ctx.computerGateway.click(
        seat,
        actor,
        { snapshotId: snapshot.snapshotId, ref: resolvedTarget.element.ref },
        signal,
      );
      const afterOrigin = new URL(actionResult.url).origin;
      if (!proc.allowedOrigins.includes(afterOrigin)) {
        const screenshotCaptured = await captureDriftScreenshot(
          ctx.computerGateway,
          seat,
        );
        const reason = `Navigation after ${step.kind} moved to disallowed origin ${afterOrigin}`;
        await emitAudit(ctx.auditStore, {
          eventType: "computer.action_failed",
          targetType: "browser_procedure",
          targetId: proc.id,
          ...(actor.userId ? { actorUserId: actor.userId } : {}),
          payload: { runId, stepIndex: i, reason, screenshotCaptured },
        });
        throw new ProcedureDriftError({
          stepIndex: i,
          reason,
          screenshotCaptured,
        });
      }
      activeOrigin = afterOrigin;
      continue;
    }

    if (step.kind === "type" || step.kind === "fill") {
      let textValue: string;
      if (step.input.source === "credential") {
        if (!ctx.credentialVault) {
          throw new Error(
            `Credential vault is required to resolve '${step.input.credentialName}'`,
          );
        }
        textValue = await resolveCredential(
          ctx.credentialVault,
          step.input.credentialName,
        );
      } else if (step.input.source === "parameter") {
        textValue = String(parameters[step.input.parameterName] ?? "");
      } else {
        textValue = step.input.value;
      }

      const typeResult = await ctx.computerGateway.type(
        seat,
        actor,
        {
          snapshotId: snapshot.snapshotId,
          ref: resolvedTarget.element.ref,
          text: textValue,
          ...(step.submit !== undefined ? { submit: step.submit } : {}),
        },
        signal,
      );
      const afterTypeOrigin = new URL(typeResult.url).origin;
      if (!proc.allowedOrigins.includes(afterTypeOrigin)) {
        const screenshotCaptured = await captureDriftScreenshot(
          ctx.computerGateway,
          seat,
        );
        const reason = `Navigation after ${step.kind} moved to disallowed origin ${afterTypeOrigin}`;
        await emitAudit(ctx.auditStore, {
          eventType: "computer.action_failed",
          targetType: "browser_procedure",
          targetId: proc.id,
          ...(actor.userId ? { actorUserId: actor.userId } : {}),
          payload: { runId, stepIndex: i, reason, screenshotCaptured },
        });
        throw new ProcedureDriftError({
          stepIndex: i,
          reason,
          screenshotCaptured,
        });
      }
      activeOrigin = afterTypeOrigin;
    }
  }

  await emitAudit(ctx.auditStore, {
    eventType: "computer.action_allowed",
    targetType: "browser_procedure",
    targetId: proc.id,
    ...(actor.userId ? { actorUserId: actor.userId } : {}),
    payload: {
      runId,
      recordingId: proc.recordingId,
      revision: proc.revision,
      completedSteps: steps.length,
    },
  });

  return {
    runId,
    completedSteps: steps.length,
    status: "completed",
  };
}

/**
 * Derive a BrowserProcedure from an existing recorder capture.
 */
export function deriveProcedureFromRecording(
  recordingId: string,
  revision: number,
  parameters: { name: string; kind: "text" | "number" | "date" }[],
  allowedOrigins: string[],
  preconditions: string[],
): BrowserProcedure {
  return {
    id: crypto.randomUUID(),
    recordingId,
    revision,
    name: `Procedure ${recordingId}`,
    parameters,
    allowedOrigins,
    preconditions,
  };
}

/** Drift detection: check that the current page state matches expectations. */
export function checkDrift(
  currentUrl: string,
  expectedOrigin: string,
  currentTitle: string,
  expectedTitlePattern: RegExp,
): { drift: boolean; reason?: string } {
  const originMatch = new URL(currentUrl).origin === expectedOrigin;
  const titleMatch = expectedTitlePattern.test(currentTitle);

  if (!originMatch) {
    return {
      drift: true,
      reason: `Origin mismatch: expected ${expectedOrigin}, got ${new URL(currentUrl).origin}`,
    };
  }
  if (!titleMatch) {
    return {
      drift: true,
      reason: `Title pattern mismatch: expected ${expectedTitlePattern}, got ${currentTitle}`,
    };
  }
  return { drift: false };
}

/** Credential indirection: look up credential from vault by name, never embed. */
export async function resolveCredential(
  vault: Map<string, string>,
  credentialName: string,
): Promise<string> {
  const value = vault.get(credentialName);
  if (!value) {
    throw new Error(`Credential '${credentialName}' not found in vault`);
  }
  return value;
}

/** Approval check for mutating steps - any step that performs a mutating
 * external action requires the existing approval boundary. */
export function requiresApproval(
  step: { kind: string },
  _intent: { effect?: string; scope?: string },
): boolean {
  const mutatingKinds = ["click", "type", "navigate", "submit", "fill"];
  return mutatingKinds.includes(step.kind);
}

/** Bounds check for procedure execution. */
export function checkBounds(
  stepCount: number,
  elapsedMs: number,
  outputBytes: number,
): { withinBounds: boolean; violation?: string } {
  if (stepCount > MAX_STEPS) {
    return {
      withinBounds: false,
      violation: `Step count ${stepCount} exceeds ${MAX_STEPS}`,
    };
  }
  if (elapsedMs >= MAX_MS) {
    return {
      withinBounds: false,
      violation: `Elapsed time ${elapsedMs}ms exceeds ${MAX_MS}ms`,
    };
  }
  if (outputBytes > MAX_OUTPUT_BYTES) {
    return {
      withinBounds: false,
      violation: `Output ${outputBytes} bytes exceeds ${MAX_OUTPUT_BYTES}`,
    };
  }
  return { withinBounds: true };
}
