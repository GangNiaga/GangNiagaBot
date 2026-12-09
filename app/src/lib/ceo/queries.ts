import type { CashForecastInput } from "@openbot/shared/ceo-cash-forecast";
import { queryOptions } from "@tanstack/react-query";
import { client } from "@/lib/client";

export type ProjectRoom = {
  id: string;
  ownerUserId: string;
  title: string;
  description: string | null;
  status: "open" | "archived";
  createdAt: string;
  updatedAt: string;
};

export type ProjectRoomTask = {
  id: string;
  projectId: string;
  ownerUserId: string;
  title: string;
  description: string | null;
  status: "open" | "completed";
  createdAt: string;
  updatedAt: string;
};

export type MandateScope = "plan" | "execute";
export type MandateStatus = "active" | "revoked" | "completed";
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

export type ForecastScenarioResult = {
  rows: Array<{
    month: number;
    revenueSen: number | null;
    collectedSen: number | null;
    openingCashSen: number | null;
    closingCashSen: number | null;
    costSen: number;
    ownerMinutes: number;
  }>;
  totalCostSen: number;
  totalCollectedSen: number | null;
  closingCashSen: number | null;
  budgetBreached: boolean;
  requiredViews: number | null;
  ownerMinutes: number;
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
  createdAt: string;
};

export type CeoProposalRecord = CeoProposalBase &
  (
    | {
        proposalType?: "business";
        cashForecast: CashForecastInput;
        forecastComputed: {
          low: ForecastScenarioResult;
          base: ForecastScenarioResult;
          high: ForecastScenarioResult;
          mandateBudgetBreached: boolean;
        };
      }
    | {
        proposalType: "report";
        reportText: string;
        draftBotId: string;
      }
  );

export type ProposalChallenge = {
  challengeId: string;
  reviewerRole: "finance" | "risk" | "qa" | "owner";
  reviewerBotId: string;
  summary: string;
  assumptionChallenged: string;
  formulaVerified: boolean;
  createdAt: string;
};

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

export type CeoMandateView = {
  mandate: CeoMandateRecord;
  proposals: CeoProposalRecord[];
  specialistDraft?: {
    kind: "ceo_specialist_draft";
    mandateId: string;
    botId: string;
    text: string;
    createdAt: string;
  };
  challenges: Array<{ proposalVersion: number; challenge: ProposalChallenge }>;
  decisions: BoardroomDecisionRecord[];
  unlocks: CeoExecutionUnlockRecord[];
};

export function ceoMandatesQueryOptions() {
  return queryOptions({
    queryKey: ["ceo", "mandates"] as const,
    queryFn: () =>
      client<CeoMandateView[]>("/api/ceo/mandates", "mandates", {
        fallback: "Couldn't load CEO mandates.",
      }),
    staleTime: 10_000,
  });
}

export function projectRoomsQueryOptions() {
  return queryOptions({
    queryKey: ["projects", "rooms"] as const,
    queryFn: () =>
      client<ProjectRoom[]>("/api/projects", "projects", {
        fallback: "Couldn't load Project Rooms.",
      }),
    staleTime: 10_000,
  });
}

export function projectRoomTasksQueryOptions(projectId: string) {
  return queryOptions({
    queryKey: ["projects", "rooms", projectId, "tasks"] as const,
    queryFn: () =>
      client<ProjectRoomTask[]>(
        `/api/projects/${encodeURIComponent(projectId)}/tasks`,
        "tasks",
        { fallback: "Couldn't load room tasks." },
      ),
    enabled: Boolean(projectId),
    staleTime: 10_000,
  });
}

export function parseMyrToSen(raw: string): number {
  const trimmed = raw.trim();
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(trimmed)) {
    throw new Error(
      "Enter a non-negative MYR amount with up to two decimal places.",
    );
  }
  const [ringgit, cents = ""] = trimmed.split(".");
  return Number(ringgit) * 100 + Number(cents.padEnd(2, "0"));
}

export function formatMyrFromSen(sen: number | null): string {
  if (sen === null) return "Unknown";
  return `MYR ${(sen / 100).toLocaleString("en-MY", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function createCeoMandate(input: {
  objective: string;
  budgetCapSen: number;
  idempotencyKey?: string;
}): Promise<CeoMandateView> {
  const res = await client("/api/ceo/mandates", {
    method: "POST",
    body: {
      objective: input.objective,
      budgetCapSen: input.budgetCapSen,
      scope: "plan",
      ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
    },
    fallback: "Couldn't create CEO mandate.",
  });
  return (await res.json()) as CeoMandateView;
}

export async function submitCeoReportProposal(mandateId: string) {
  return client<CeoProposalRecord>(
    `/api/ceo/mandates/${encodeURIComponent(mandateId)}/report-proposal`,
    "proposal",
    { method: "POST", fallback: "Tak dapat hantar laporan untuk semakan." },
  );
}

export async function createProjectRoomTask(
  projectId: string,
  input: { title: string; description?: string },
): Promise<ProjectRoomTask> {
  return client<ProjectRoomTask>(
    `/api/projects/${encodeURIComponent(projectId)}/tasks`,
    "task",
    {
      method: "POST",
      body: input,
      fallback: "Couldn't add task to Project Room.",
    },
  );
}

export async function decideBoardroomProposal(
  mandateId: string,
  input: {
    proposalVersion: number;
    proposalDigest: string;
    decision: BoardroomDecisionKind;
    note?: string;
    expiresAt?: string;
  },
): Promise<BoardroomDecisionRecord> {
  return client<BoardroomDecisionRecord>(
    `/api/ceo/mandates/${encodeURIComponent(mandateId)}/decisions`,
    "decision",
    {
      method: "POST",
      body: input,
      fallback: "Couldn't record Boardroom decision.",
    },
  );
}

export async function unlockBoardroomExecution(
  mandateId: string,
  input: {
    decisionId: string;
    proposalVersion: number;
    proposalDigest: string;
    actionSummary: string;
  },
): Promise<CeoExecutionUnlockRecord> {
  return client<CeoExecutionUnlockRecord>(
    `/api/ceo/mandates/${encodeURIComponent(mandateId)}/unlock`,
    "unlock",
    {
      method: "POST",
      body: input,
      fallback: "Couldn't unlock execution.",
    },
  );
}

export async function revokeCeoMandate(
  mandateId: string,
  reason?: string,
): Promise<CeoMandateView> {
  const res = await client(
    `/api/ceo/mandates/${encodeURIComponent(mandateId)}/revoke`,
    {
      method: "POST",
      body: reason ? { reason } : {},
      fallback: "Couldn't revoke CEO mandate.",
    },
  );
  return (await res.json()) as CeoMandateView;
}
