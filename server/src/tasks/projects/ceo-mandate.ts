import { createHash, randomUUID } from "node:crypto";
import {
  type CashForecastInput,
  CashForecastProps,
  calculateForecast,
} from "@openbot/shared/ceo-cash-forecast";
import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { AppVariables } from "../../auth/guards";
import {
  type AdvisoryClient,
  adviseProposalCompliance,
  type ProposalAdvisoryResult,
} from "../../routing/typesafe-advisor";
import {
  ProjectConflictError,
  ProjectNotFoundError,
  type ProjectStore,
  ProjectValidationError,
} from "./contracts";

export type MandateScope = "plan" | "execute";
export type MandateStatus = "active" | "revoked" | "completed";

import { projectMessageEventId } from "./store";

export type BoardroomDecisionKind = "approve" | "amend" | "defer" | "reject";

export type CeoMandateRecord = {
  kind: "ceo_mandate";
  mandateId: string;
  projectId: string;
  taskId: string;
  ownerUserId: string;
  objective: string;
  budgetCapSen: number;
  scope: MandateScope;
  status: MandateStatus;
  createdAt: string;
};

export type ProposalChallenge = {
  challengeId: string;
  reviewerRole: "finance" | "risk" | "qa" | "owner";
  reviewerBotId: string;
  summary: string;
  assumptionChallenged: string;
  formulaVerified: boolean;
  createdAt: string;
};

type CeoProposalBase = {
  kind: "ceo_proposal";
  proposalId: string;
  mandateId: string;
  version: number;
  digest: string;
  summary: string;
  recommendation: string;
  alternatives: string[];
  assumptions: string[];
  sources: Array<{ label: string; ref: string; verifiedAt?: string }>;
  advisory?: ProposalAdvisoryResult;
  createdAt: string;
};

export type CeoProposalRecord = CeoProposalBase &
  (
    | {
        proposalType?: "business";
        cashForecast: CashForecastInput;
        forecastComputed: {
          low: ReturnType<typeof calculateForecast>;
          base: ReturnType<typeof calculateForecast>;
          high: ReturnType<typeof calculateForecast>;
          mandateBudgetBreached: boolean;
        };
      }
    | {
        proposalType: "report";
        reportText: string;
        draftBotId: string;
      }
  );

export type BoardroomDecisionRecord = {
  kind: "ceo_boardroom_decision";
  decisionId: string;
  mandateId: string;
  proposalVersion: number;
  proposalDigest: string;
  decision: BoardroomDecisionKind;
  decidedBy: string;
  note: string | null;
  expiresAt: string | null;
  createdAt: string;
};

export type CeoExecutionUnlockRecord = {
  kind: "ceo_execution_unlock";
  unlockId: string;
  mandateId: string;
  decisionId: string;
  proposalVersion: number;
  proposalDigest: string;
  actionSummary: string;
  unlockedBy: string;
  createdAt: string;
};

export type CeoSpecialistDraft = {
  kind: "ceo_specialist_draft";
  mandateId: string;
  botId: string;
  text: string;
  createdAt: string;
};

const SPECIALIST_DRAFT_KEY = "ceo-specialist-draft-v1";
const REPORT_PROPOSAL_KEY = "ceo-report-proposal-v1";
const reportDecisionKey = (digest: string) => `ceo-report-decision:${digest}`;

export type CeoMandateRevocationRecord = {
  kind: "ceo_mandate_revoked";
  mandateId: string;
  revokedBy: string;
  reason: string | null;
  createdAt: string;
};

export type CeoProposalChallengeRecord = {
  kind: "ceo_proposal_challenge";
  mandateId: string;
  proposalVersion: number;
  challenge: ProposalChallenge;
};

type CeoEnvelope =
  | CeoMandateRecord
  | CeoProposalRecord
  | CeoProposalChallengeRecord
  | BoardroomDecisionRecord
  | CeoExecutionUnlockRecord
  | CeoMandateRevocationRecord
  | CeoSpecialistDraft;

export const CEO_ENVELOPE_PREFIX = "__GN_CEO_V1__:";

export function hasCeoEnvelopePrefix(content: string): boolean {
  return content.trimStart().startsWith(CEO_ENVELOPE_PREFIX);
}

function encodeEnvelope(record: CeoEnvelope): string {
  return `${CEO_ENVELOPE_PREFIX}${JSON.stringify(record)}`;
}

function decodeEnvelope(content: string): CeoEnvelope | null {
  if (!content.startsWith(CEO_ENVELOPE_PREFIX)) return null;
  try {
    return JSON.parse(content.slice(CEO_ENVELOPE_PREFIX.length)) as CeoEnvelope;
  } catch {
    return null;
  }
}

export function computeProposalDigest(input: {
  mandateId: string;
  version: number;
  summary: string;
  recommendation: string;
  alternatives: string[];
  assumptions: string[];
  sources: Array<{ label: string; ref: string; verifiedAt?: string }>;
  cashForecast: CashForecastInput;
}): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

export class CeoMandateRefusedError extends Error {
  readonly status: 400 | 403 | 409 | 410;
  readonly code: string;
  constructor(status: 400 | 403 | 409 | 410, code: string, message: string) {
    super(message);
    this.name = "CeoMandateRefusedError";
    this.status = status;
    this.code = code;
  }
}

const createMandateSchema = z.object({
  objective: z.string().trim().min(1).max(4000),
  budgetCapSen: z.number().int().min(0).max(100_000_000_000).default(0),
  scope: z.enum(["plan", "execute"]).default("plan"),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

const createProposalSchema = z.object({
  summary: z.string().trim().min(1).max(2000),
  recommendation: z.string().trim().min(1).max(2000),
  alternatives: z.array(z.string().trim().min(1).max(500)).min(1).max(10),
  assumptions: z.array(z.string().trim().min(1).max(500)).min(1).max(20),
  sources: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(200),
        ref: z.string().trim().min(1).max(500),
        verifiedAt: z.string().trim().max(64).optional(),
      }),
    )
    .max(30)
    .default([]),
  cashForecast: CashForecastProps,
});

const challengeProposalSchema = z.object({
  proposalVersion: z.number().int().positive(),
  reviewerRole: z.enum(["finance", "risk", "qa", "owner"]),
  reviewerBotId: z.string().trim().min(1).max(120),
  summary: z.string().trim().min(1).max(2000),
  assumptionChallenged: z.string().trim().min(1).max(500),
  formulaVerified: z.boolean(),
});

const decideBoardroomSchema = z.object({
  proposalVersion: z.number().int().positive(),
  proposalDigest: z.string().trim().min(16).max(128),
  decision: z.enum(["approve", "amend", "defer", "reject"]),
  note: z.string().trim().max(1000).optional().nullable(),
  expiresAt: z.string().datetime().optional().nullable(),
});

const unlockExecutionSchema = z.object({
  decisionId: z.string().trim().min(1).max(120),
  proposalVersion: z.number().int().positive(),
  proposalDigest: z.string().trim().min(16).max(128),
  actionSummary: z.string().trim().min(1).max(500),
});

export type CeoMandateView = {
  mandate: CeoMandateRecord;
  proposals: CeoProposalRecord[];
  specialistDraft?: CeoSpecialistDraft;
  challenges: Array<{ proposalVersion: number; challenge: ProposalChallenge }>;
  decisions: BoardroomDecisionRecord[];
  unlocks: CeoExecutionUnlockRecord[];
};

export function createCeoMandateService(
  projectStore: ProjectStore,
  options: { now?: () => Date; advisoryClient?: AdvisoryClient | null } = {},
) {
  const now = options.now ?? (() => new Date());
  const advisoryClient = options.advisoryClient ?? null;

  async function loadMandateView(
    ownerUserId: string,
    mandateId: string,
  ): Promise<CeoMandateView> {
    const project = await projectStore.getProject(ownerUserId, mandateId);
    const messages = await projectStore.listMessages(ownerUserId, project.id);
    const ordered = [...messages].reverse();
    let mandate: CeoMandateRecord | null = null;
    const proposals: CeoProposalRecord[] = [];
    const challenges: Array<{
      proposalVersion: number;
      challenge: ProposalChallenge;
    }> = [];
    const decisionRows: Array<{
      decision: BoardroomDecisionRecord;
      messageId: string;
      taskId: string | null;
    }> = [];
    const unlocks: CeoExecutionUnlockRecord[] = [];
    let revoked = false;
    let specialistDraft: CeoSpecialistDraft | undefined;

    for (const msg of ordered) {
      const env = decodeEnvelope(msg.content);
      if (!env) continue;
      if (env.mandateId !== project.id) continue;
      const expectedKey = (() => {
        switch (env.kind) {
          case "ceo_mandate":
            return "ceo-mandate-created-v1";
          case "ceo_proposal":
            return env.proposalType === "report"
              ? REPORT_PROPOSAL_KEY
              : `ceo-proposal:${env.version}:${env.digest}`;
          case "ceo_proposal_challenge":
            return `ceo-challenge:${env.proposalVersion}:${env.challenge.challengeId}`;
          case "ceo_boardroom_decision":
            return `ceo-decision:${env.decisionId}`;
          case "ceo_execution_unlock":
            return `ceo-unlock:${env.unlockId}`;
          case "ceo_mandate_revoked":
            return "ceo-mandate-revoked-v1";
          case "ceo_specialist_draft":
            return SPECIALIST_DRAFT_KEY;
          default:
            return null;
        }
      })();
      if (expectedKey === null) continue;
      const boardroomAltKey =
        env.kind === "ceo_boardroom_decision"
          ? reportDecisionKey(env.proposalDigest)
          : null;
      const expectedEventId = projectMessageEventId(
        ownerUserId,
        project.id,
        msg.taskId,
        expectedKey,
      );
      const altEventId =
        boardroomAltKey === null
          ? null
          : projectMessageEventId(
              ownerUserId,
              project.id,
              msg.taskId,
              boardroomAltKey,
            );
      if (msg.id !== expectedEventId && msg.id !== altEventId) continue;
      if (env.kind === "ceo_mandate") mandate = env;
      else if (env.kind === "ceo_proposal") proposals.push(env);
      else if (env.kind === "ceo_proposal_challenge")
        challenges.push({
          proposalVersion: env.proposalVersion,
          challenge: env.challenge,
        });
      else if (env.kind === "ceo_boardroom_decision") {
        decisionRows.push({
          decision: env,
          messageId: msg.id,
          taskId: msg.taskId,
        });
      } else if (env.kind === "ceo_execution_unlock") unlocks.push(env);
      else if (env.kind === "ceo_mandate_revoked") revoked = true;
      else if (env.kind === "ceo_specialist_draft") specialistDraft = env;
    }

    if (!mandate) {
      throw new ProjectNotFoundError("mandate");
    }
    const effectiveMandate: CeoMandateRecord = {
      ...mandate,
      status: revoked
        ? "revoked"
        : project.status === "archived"
          ? "completed"
          : mandate.status,
    };

    const reports = new Set(
      proposals.flatMap((proposal) =>
        proposal.proposalType === "report" ? [proposal.digest] : [],
      ),
    );
    const decisions = decisionRows.flatMap(({ decision, messageId, taskId }) =>
      reports.has(decision.proposalDigest)
        ? messageId ===
          projectMessageEventId(
            ownerUserId,
            project.id,
            taskId,
            reportDecisionKey(decision.proposalDigest),
          )
          ? [decision]
          : []
        : messageId ===
            projectMessageEventId(
              ownerUserId,
              project.id,
              taskId,
              `ceo-decision:${decision.decisionId}`,
            )
          ? [decision]
          : [],
    );
    return {
      mandate: effectiveMandate,
      proposals,
      ...(specialistDraft ? { specialistDraft } : {}),
      challenges,
      decisions,
      unlocks,
    };
  }

  async function createMandate(
    ownerUserId: string,
    input: z.infer<typeof createMandateSchema>,
  ): Promise<CeoMandateView> {
    if (input.scope === "execute") {
      throw new CeoMandateRefusedError(
        403,
        "execution_requires_boardroom_approval",
        "New CEO mandates start in plan mode; execution beyond planning requires a version-bound Boardroom approval.",
      );
    }
    const idempotencyKey = input.idempotencyKey
      ? `ceo-mandate:${input.idempotencyKey}`
      : undefined;

    const project = await projectStore.createProject(ownerUserId, {
      title: `CEO Mandate: ${input.objective.slice(0, 140)}`,
      description: `Budget cap: MYR ${(input.budgetCapSen / 100).toFixed(2)} | Mode: ${input.scope}`,
      idempotencyKey,
    });

    const task = await projectStore.createTask(ownerUserId, project.id, {
      title: `Mandate Room Task: ${input.objective.slice(0, 140)}`,
      description: input.objective.slice(0, 1000),
      idempotencyKey: idempotencyKey
        ? `${idempotencyKey}:root-task`
        : `ceo-task:${project.id}`,
    });

    const existingMessages = await projectStore.listMessages(
      ownerUserId,
      project.id,
    );
    const hasMandate = existingMessages.some(
      (m) => decodeEnvelope(m.content)?.kind === "ceo_mandate",
    );
    if (!hasMandate) {
      const record: CeoMandateRecord = {
        kind: "ceo_mandate",
        mandateId: project.id,
        projectId: project.id,
        taskId: task.id,
        ownerUserId,
        objective: input.objective,
        budgetCapSen: input.budgetCapSen,
        scope: "plan",
        status: "active",
        createdAt: now().toISOString(),
      };
      await projectStore.createMessage(ownerUserId, project.id, {
        taskId: task.id,
        content: encodeEnvelope(record),
        internalDedupeKey: "ceo-mandate-created-v1",
      });
    }

    return loadMandateView(ownerUserId, project.id);
  }

  async function listMandates(ownerUserId: string): Promise<CeoMandateView[]> {
    const projects = await projectStore.listProjects(ownerUserId);
    const results: CeoMandateView[] = [];
    for (const p of projects) {
      try {
        results.push(await loadMandateView(ownerUserId, p.id));
      } catch (err) {
        if (err instanceof ProjectNotFoundError) continue;
        throw err;
      }
    }
    return results;
  }

  // Only server-owned delivery can call this. A draft is not a proposal, decision or permission.
  async function saveSpecialistDraft(
    ownerUserId: string,
    mandateId: string,
    botId: string,
    answer: string,
  ): Promise<void> {
    const view = await loadMandateView(ownerUserId, mandateId);
    if (view.mandate.status !== "active" || !answer.trim()) return;
    await projectStore.createMessage(ownerUserId, view.mandate.projectId, {
      taskId: view.mandate.taskId,
      internalDedupeKey: SPECIALIST_DRAFT_KEY,
      content: encodeEnvelope({
        kind: "ceo_specialist_draft",
        mandateId,
        botId,
        text: answer.trim().slice(0, 16_000),
        createdAt: now().toISOString(),
      }),
    });
  }

  async function submitReportProposal(
    ownerUserId: string,
    mandateId: string,
  ): Promise<CeoProposalRecord> {
    const view = await loadMandateView(ownerUserId, mandateId);
    if (view.mandate.status !== "active") {
      throw new CeoMandateRefusedError(
        403,
        "mandate_not_active",
        "Only an active mandate can submit a report.",
      );
    }
    const existing = view.proposals.find(
      (proposal) => proposal.proposalType === "report",
    );
    if (existing) return existing;
    const { specialistDraft } = view;
    if (!specialistDraft) {
      throw new CeoMandateRefusedError(
        409,
        "no_specialist_draft",
        "Wait for a saved specialist draft before submitting a report.",
      );
    }
    if (view.proposals.length > 0) {
      throw new CeoMandateRefusedError(
        409,
        "proposal_already_exists",
        "This mandate already has a proposal. A report must not replace it.",
      );
    }

    const version = 1;
    const digest = createHash("sha256")
      .update(
        JSON.stringify([
          "report",
          mandateId,
          version,
          specialistDraft.botId,
          specialistDraft.text,
        ]),
      )
      .digest("hex");
    const record: CeoProposalRecord = {
      kind: "ceo_proposal",
      proposalType: "report",
      proposalId: randomUUID(),
      mandateId,
      version,
      digest,
      summary: "Laporan daripada Bot",
      recommendation: "Semak dapatan sebelum menerima laporan sebagai rekod.",
      alternatives: [],
      assumptions: [],
      sources: [{ label: specialistDraft.botId, ref: view.mandate.projectId }],
      draftBotId: specialistDraft.botId,
      reportText: specialistDraft.text,
      createdAt: now().toISOString(),
    };
    const written = await projectStore.createMessage(ownerUserId, mandateId, {
      taskId: view.mandate.taskId,
      internalDedupeKey: REPORT_PROPOSAL_KEY,
      content: encodeEnvelope(record),
    });
    const canonical = decodeEnvelope(written.content);
    if (
      canonical?.kind !== "ceo_proposal" ||
      canonical.proposalType !== "report"
    ) {
      throw new ProjectConflictError(
        "Could not confirm the saved report proposal.",
      );
    }
    return canonical;
  }

  async function submitProposal(
    ownerUserId: string,
    mandateId: string,
    input: z.infer<typeof createProposalSchema>,
  ): Promise<CeoProposalRecord> {
    const view = await loadMandateView(ownerUserId, mandateId);
    if (view.mandate.status === "revoked") {
      throw new CeoMandateRefusedError(
        403,
        "mandate_revoked",
        "Cannot submit proposals to a revoked CEO mandate.",
      );
    }

    const low = calculateForecast(input.cashForecast, "low");
    const base = calculateForecast(input.cashForecast, "base");
    const high = calculateForecast(input.cashForecast, "high");
    const mandateBudgetBreached =
      low.totalCostSen > view.mandate.budgetCapSen ||
      base.totalCostSen > view.mandate.budgetCapSen ||
      high.totalCostSen > view.mandate.budgetCapSen ||
      low.budgetBreached ||
      base.budgetBreached ||
      high.budgetBreached;

    const version = view.proposals.length + 1;
    const digest = computeProposalDigest({
      mandateId,
      version,
      summary: input.summary,
      recommendation: input.recommendation,
      alternatives: input.alternatives,
      assumptions: input.assumptions,
      sources: input.sources,
      cashForecast: input.cashForecast,
    });

    const advisory = advisoryClient
      ? await adviseProposalCompliance({
          objective: view.mandate.objective,
          budgetCapSen: view.mandate.budgetCapSen,
          summary: `${input.summary}\n${input.recommendation}`,
          sourcesCount: input.sources.length,
          client: advisoryClient,
        })
      : undefined;

    const record: CeoProposalRecord = {
      kind: "ceo_proposal",
      proposalId: randomUUID(),
      mandateId,
      version,
      digest,
      summary: input.summary,
      recommendation: input.recommendation,
      alternatives: input.alternatives,
      assumptions: input.assumptions,
      sources: input.sources,
      ...(advisory ? { advisory } : {}),
      cashForecast: input.cashForecast,
      forecastComputed: { low, base, high, mandateBudgetBreached },
      createdAt: now().toISOString(),
    };

    await projectStore.createMessage(ownerUserId, mandateId, {
      taskId: view.mandate.taskId,
      internalDedupeKey: `ceo-proposal:${version}:${digest}`,
      content: encodeEnvelope(record),
    });

    return record;
  }

  async function addChallenge(
    ownerUserId: string,
    mandateId: string,
    input: z.infer<typeof challengeProposalSchema>,
  ): Promise<ProposalChallenge> {
    const view = await loadMandateView(ownerUserId, mandateId);
    const proposal = view.proposals.find(
      (p) => p.version === input.proposalVersion,
    );
    if (!proposal) {
      throw new CeoMandateRefusedError(
        400,
        "proposal_version_not_found",
        `Proposal version ${input.proposalVersion} does not exist.`,
      );
    }
    const challenge: ProposalChallenge = {
      challengeId: randomUUID(),
      reviewerRole: input.reviewerRole,
      reviewerBotId: input.reviewerBotId,
      summary: input.summary,
      assumptionChallenged: input.assumptionChallenged,
      formulaVerified: input.formulaVerified,
      createdAt: now().toISOString(),
    };
    const record: CeoProposalChallengeRecord = {
      kind: "ceo_proposal_challenge",
      mandateId,
      proposalVersion: input.proposalVersion,
      challenge,
    };
    await projectStore.createMessage(ownerUserId, mandateId, {
      taskId: view.mandate.taskId,
      internalDedupeKey: `ceo-challenge:${input.proposalVersion}:${challenge.challengeId}`,
      content: encodeEnvelope(record),
    });
    return challenge;
  }

  async function decideBoardroom(
    ownerUserId: string,
    mandateId: string,
    input: z.infer<typeof decideBoardroomSchema>,
  ): Promise<BoardroomDecisionRecord> {
    const view = await loadMandateView(ownerUserId, mandateId);
    if (view.mandate.status === "revoked") {
      throw new CeoMandateRefusedError(
        403,
        "mandate_revoked",
        "Cannot record a Boardroom decision on a revoked mandate.",
      );
    }
    const latest = view.proposals.at(-1);
    if (!latest) {
      throw new CeoMandateRefusedError(
        400,
        "no_proposal_to_decide",
        "Submit a proposal before recording a Boardroom decision.",
      );
    }
    if (
      latest.version !== input.proposalVersion ||
      latest.digest !== input.proposalDigest
    ) {
      throw new CeoMandateRefusedError(
        409,
        "proposal_version_mismatch",
        "Boardroom decision must bind to the latest proposal version and digest.",
      );
    }
    const duplicate = view.decisions.find(
      (d) =>
        d.proposalVersion === input.proposalVersion &&
        d.proposalDigest === input.proposalDigest,
    );
    if (duplicate) {
      throw new CeoMandateRefusedError(
        409,
        "decision_already_recorded",
        "A Boardroom decision is already recorded for this proposal revision; submit a new revision to amend.",
      );
    }
    if (
      input.decision === "approve" &&
      latest.proposalType !== "report" &&
      latest.forecastComputed.mandateBudgetBreached
    ) {
      throw new CeoMandateRefusedError(
        403,
        "mandate_budget_breached",
        "Proposal breaches the mandate cash budget cap and cannot be approved under this mandate.",
      );
    }
    if (
      input.expiresAt &&
      new Date(input.expiresAt).getTime() <= now().getTime()
    ) {
      throw new CeoMandateRefusedError(
        400,
        "expiry_in_past",
        "Approval expiry must be in the future.",
      );
    }

    const record: BoardroomDecisionRecord = {
      kind: "ceo_boardroom_decision",
      decisionId: randomUUID(),
      mandateId,
      proposalVersion: latest.version,
      proposalDigest: latest.digest,
      decision: input.decision,
      decidedBy: ownerUserId,
      note: input.note ?? null,
      expiresAt: input.expiresAt ?? null,
      createdAt: now().toISOString(),
    };
    const written = await projectStore.createMessage(ownerUserId, mandateId, {
      taskId: view.mandate.taskId,
      internalDedupeKey:
        latest.proposalType === "report"
          ? reportDecisionKey(latest.digest)
          : `ceo-decision:${record.decisionId}`,
      content: encodeEnvelope(record),
    });
    if (latest.proposalType === "report") {
      const canonical = decodeEnvelope(written.content);
      if (
        canonical?.kind !== "ceo_boardroom_decision" ||
        canonical.decision !== record.decision ||
        canonical.note !== record.note ||
        canonical.expiresAt !== record.expiresAt
      ) {
        throw new CeoMandateRefusedError(
          409,
          "decision_already_recorded",
          "A different decision is already saved for this report.",
        );
      }
      return canonical;
    }
    return record;
  }

  async function unlockExecution(
    ownerUserId: string,
    mandateId: string,
    input: z.infer<typeof unlockExecutionSchema>,
  ): Promise<CeoExecutionUnlockRecord> {
    const view = await loadMandateView(ownerUserId, mandateId);
    if (view.mandate.status === "revoked") {
      throw new CeoMandateRefusedError(
        403,
        "mandate_revoked",
        "Mandate has been revoked; execution is blocked.",
      );
    }
    const latest = view.proposals.at(-1);
    if (
      !latest ||
      latest.version !== input.proposalVersion ||
      latest.digest !== input.proposalDigest
    ) {
      throw new CeoMandateRefusedError(
        409,
        "proposal_version_mismatch",
        "Execution unlock requires the current approved proposal revision and digest.",
      );
    }
    if (latest.proposalType === "report") {
      throw new CeoMandateRefusedError(
        403,
        "report_only_approval",
        "Accepting a report does not authorize external execution.",
      );
    }
    const decision = view.decisions.find(
      (d) => d.decisionId === input.decisionId,
    );
    if (!decision) {
      throw new CeoMandateRefusedError(
        403,
        "decision_not_found",
        "No matching Boardroom decision found.",
      );
    }
    if (decision.decision !== "approve") {
      throw new CeoMandateRefusedError(
        403,
        "decision_not_approved",
        `Boardroom decision is '${decision.decision}', not 'approve'.`,
      );
    }
    if (
      decision.proposalVersion !== input.proposalVersion ||
      decision.proposalDigest !== input.proposalDigest
    ) {
      throw new CeoMandateRefusedError(
        409,
        "decision_revision_mismatch",
        "Boardroom approval was issued for a different proposal revision.",
      );
    }
    if (
      decision.expiresAt &&
      new Date(decision.expiresAt).getTime() <= now().getTime()
    ) {
      throw new CeoMandateRefusedError(
        410,
        "decision_expired",
        "Boardroom approval has expired; request a fresh decision.",
      );
    }
    const alreadyConsumed = view.unlocks.some(
      (u) => u.decisionId === decision.decisionId,
    );
    if (alreadyConsumed) {
      throw new CeoMandateRefusedError(
        409,
        "decision_replay_rejected",
        "Boardroom approval decision has already been consumed and cannot be replayed.",
      );
    }

    const record: CeoExecutionUnlockRecord = {
      kind: "ceo_execution_unlock",
      unlockId: randomUUID(),
      mandateId,
      decisionId: decision.decisionId,
      proposalVersion: latest.version,
      proposalDigest: latest.digest,
      actionSummary: input.actionSummary,
      unlockedBy: ownerUserId,
      createdAt: now().toISOString(),
    };
    await projectStore.createMessage(ownerUserId, mandateId, {
      taskId: view.mandate.taskId,
      internalDedupeKey: `ceo-unlock:${record.unlockId}`,
      content: encodeEnvelope(record),
    });
    return record;
  }

  async function revokeMandate(
    ownerUserId: string,
    mandateId: string,
    reason?: string | null,
  ): Promise<CeoMandateView> {
    const view = await loadMandateView(ownerUserId, mandateId);
    if (view.mandate.status !== "revoked") {
      const record: CeoMandateRevocationRecord = {
        kind: "ceo_mandate_revoked",
        mandateId,
        revokedBy: ownerUserId,
        reason: reason?.trim() || null,
        createdAt: now().toISOString(),
      };
      await projectStore.createMessage(ownerUserId, mandateId, {
        taskId: view.mandate.taskId,
        internalDedupeKey: "ceo-mandate-revoked-v1",
        content: encodeEnvelope(record),
      });
    }
    return loadMandateView(ownerUserId, mandateId);
  }

  return {
    createMandate,
    getMandate: loadMandateView,
    listMandates,
    submitProposal,
    submitReportProposal,
    saveSpecialistDraft,
    addChallenge,
    decideBoardroom,
    unlockExecution,
    revokeMandate,
  };
}

export function createCeoMandateRoutes(
  projectStore: ProjectStore,
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>,
  options: { now?: () => Date; advisoryClient?: AdvisoryClient | null } = {},
) {
  const service = createCeoMandateService(projectStore, options);
  const routes = new Hono<{ Variables: AppVariables }>();
  routes.use("*", requireUser, bodyLimit({ maxSize: 32_768 }));

  routes.onError((error, context) => {
    if (error instanceof ProjectNotFoundError)
      return context.json({ error: error.message }, 404);
    if (error instanceof ProjectConflictError)
      return context.json({ error: error.message }, 409);
    if (error instanceof ProjectValidationError)
      return context.json({ error: error.message }, 400);
    if (error instanceof CeoMandateRefusedError)
      return context.json(
        { error: error.message, code: error.code },
        error.status,
      );
    return context.json(
      { error: "Couldn't complete CEO mandate request." },
      503,
    );
  });

  routes.get("/mandates", async (context) =>
    context.json({
      mandates: await service.listMandates(context.var.actor.id),
    }),
  );

  routes.post("/mandates", async (context) => {
    const raw = await context.req.json().catch(() => null);
    const parsed = createMandateSchema.safeParse(raw);
    if (!parsed.success)
      return context.json(
        { error: "Invalid CEO mandate payload.", details: parsed.error.issues },
        400,
      );
    const view = await service.createMandate(context.var.actor.id, parsed.data);
    return context.json(view, 201);
  });

  routes.get("/mandates/:mandateId", async (context) =>
    context.json(
      await service.getMandate(
        context.var.actor.id,
        context.req.param("mandateId"),
      ),
    ),
  );

  routes.post("/mandates/:mandateId/revoke", async (context) => {
    const raw = (await context.req.json().catch(() => ({}))) as {
      reason?: string;
    };
    return context.json(
      await service.revokeMandate(
        context.var.actor.id,
        context.req.param("mandateId"),
        typeof raw?.reason === "string" ? raw.reason : null,
      ),
    );
  });

  routes.post("/mandates/:mandateId/report-proposal", async (context) => {
    const proposal = await service.submitReportProposal(
      context.var.actor.id,
      context.req.param("mandateId"),
    );
    return context.json({ proposal }, 201);
  });

  routes.post("/mandates/:mandateId/proposals", async (context) => {
    const raw = await context.req.json().catch(() => null);
    const parsed = createProposalSchema.safeParse(raw);
    if (!parsed.success)
      return context.json(
        { error: "Invalid proposal payload.", details: parsed.error.issues },
        400,
      );
    const proposal = await service.submitProposal(
      context.var.actor.id,
      context.req.param("mandateId"),
      parsed.data,
    );
    return context.json({ proposal }, 201);
  });

  routes.post("/mandates/:mandateId/challenges", async (context) => {
    const raw = await context.req.json().catch(() => null);
    const parsed = challengeProposalSchema.safeParse(raw);
    if (!parsed.success)
      return context.json(
        { error: "Invalid challenge payload.", details: parsed.error.issues },
        400,
      );
    const challenge = await service.addChallenge(
      context.var.actor.id,
      context.req.param("mandateId"),
      parsed.data,
    );
    return context.json({ challenge }, 201);
  });

  routes.post("/mandates/:mandateId/decisions", async (context) => {
    const raw = await context.req.json().catch(() => null);
    const parsed = decideBoardroomSchema.safeParse(raw);
    if (!parsed.success)
      return context.json(
        { error: "Invalid decision payload.", details: parsed.error.issues },
        400,
      );
    const decision = await service.decideBoardroom(
      context.var.actor.id,
      context.req.param("mandateId"),
      parsed.data,
    );
    return context.json({ decision }, 201);
  });

  routes.post("/mandates/:mandateId/unlock", async (context) => {
    const raw = await context.req.json().catch(() => null);
    const parsed = unlockExecutionSchema.safeParse(raw);
    if (!parsed.success)
      return context.json(
        { error: "Invalid unlock payload.", details: parsed.error.issues },
        400,
      );
    const unlock = await service.unlockExecution(
      context.var.actor.id,
      context.req.param("mandateId"),
      parsed.data,
    );
    return context.json({ unlock }, 200);
  });

  return routes;
}
