import type { BotActivity, BotAttention } from "@/lib/bot-lifecycle/queries";

/** Activity, not presence. "quiet" never means an external runtime is online. */
export type LivingPhase =
  | "unknown"
  | "quiet"
  | "paused"
  | "working"
  | "handoff"
  | "approval"
  | "waiting"
  | "failed"
  | "review";
export type LivingStatus = {
  phase: LivingPhase;
  label: string;
  detail: string;
};
export const UNKNOWN_LIVING_STATUS: LivingStatus = {
  phase: "unknown",
  label: "Status unavailable",
  detail: "No fresh, authorized activity evidence.",
};
export const PETDEX_FRAME = {
  width: 192,
  height: 208,
  columns: 8,
  rows: 9,
  loopMs: 1100,
} as const;
export const PETDEX_ROWS = [
  "idle",
  "running-right",
  "running-left",
  "waving",
  "jumping",
  "failed",
  "waiting",
  "running",
  "review",
] as const;
export type PetdexRow = (typeof PETDEX_ROWS)[number];

export function petdexRowFor(phase: LivingPhase): PetdexRow {
  switch (phase) {
    case "working":
    case "handoff":
      return "running";
    case "approval":
    case "waiting":
    case "paused":
      return "waiting";
    case "failed":
      return "failed";
    case "review":
      return "review";
    default:
      return "idle";
  }
}

export function resolveLivingStatus(input: {
  attention?: BotAttention;
  activity?: BotActivity;
  fresh: boolean;
}): LivingStatus {
  const { attention, activity, fresh } = input;
  if (!fresh || !attention || !activity) return UNKNOWN_LIVING_STATUS;
  const ongoing = activity.inProgress;
  if (attention.paused)
    return {
      phase: "paused",
      label: "Paused",
      detail: "Paused in your Bot settings; this is not connectivity.",
    };
  if (
    attention.approvals > 0 ||
    ongoing.some((x) => x.kind === "approval" && x.needsYou)
  )
    return {
      phase: "approval",
      label: "Approval needed",
      detail: "An action is waiting for your decision.",
    };
  if (
    attention.questions > 0 ||
    ongoing.some(
      (x) => x.status === "waiting" || (x.kind === "question" && x.needsYou),
    )
  )
    return {
      phase: "waiting",
      label: "Input needed",
      detail: "This Bot has work waiting for you.",
    };
  if (activity.localRuntimeActive === true)
    return {
      phase: "working",
      label: "Active runtime turn",
      detail:
        "An asked AG-UI turn was observed on the answering server. This is not a provider connectivity check.",
    };
  if (ongoing.some((x) => x.status === "running" && x.kind !== "handoff"))
    return {
      phase: "working",
      label: "Tracked work active",
      detail:
        "The server reports a running routine, responsibility or follow-up.",
    };
  if (ongoing.some((x) => x.kind === "handoff" && x.status === "running"))
    return {
      phase: "handoff",
      label: "Handoff active",
      detail:
        "A tracked handoff involving this Bot is running; it may be delegated work.",
    };
  if (ongoing.some((x) => x.status === "failed") || attention.tasks.failed > 0)
    return {
      phase: "failed",
      label: "Needs attention",
      detail: "Tracked work needs review after a failure.",
    };
  if (attention.tasks.needsInput > 0 || ongoing.some((x) => x.needsYou))
    return {
      phase: "waiting",
      label: "Input needed",
      detail: "Tracked activity requires your attention.",
    };
  if (attention.tasks.ready > 0)
    return {
      phase: "review",
      label: "Result ready",
      detail: "A tracked result is waiting for review.",
    };
  return {
    phase: "quiet",
    label: "No tracked work",
    detail:
      "No ongoing tracked activity was reported. Direct chat or external runtime activity may not be covered.",
  };
}

/** Only current successful snapshots drive motion. Never replay stale status after a failed poll. */
export function freshActivity(
  snapshot: {
    isSuccess: boolean;
    isError: boolean;
    fetchStatus: string;
    dataUpdatedAt: number;
  },
  now: number,
): boolean {
  return (
    snapshot.isSuccess &&
    !snapshot.isError &&
    snapshot.fetchStatus !== "paused" &&
    snapshot.dataUpdatedAt > 0 &&
    now >= snapshot.dataUpdatedAt &&
    now - snapshot.dataUpdatedAt <= 35_000
  );
}
