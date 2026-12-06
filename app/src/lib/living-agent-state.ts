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
  language?: "bm" | "en";
}): LivingStatus {
  const { attention, activity, fresh, language = "en" } = input;
  const text = (english: string, malay: string) =>
    language === "bm" ? malay : english;
  if (!fresh || !attention || !activity) {
    return language === "bm"
      ? {
          phase: "unknown",
          label: "Status tidak tersedia",
          detail: "Tiada bukti aktiviti semasa yang dibenarkan.",
        }
      : UNKNOWN_LIVING_STATUS;
  }
  const ongoing = activity.inProgress;
  if (attention.paused)
    return {
      phase: "paused",
      label: text("Paused", "Dijeda"),
      detail: text(
        "Paused in your Bot settings; this is not connectivity.",
        "Dijeda dalam tetapan Bot; ini bukan status sambungan.",
      ),
    };
  if (
    attention.approvals > 0 ||
    ongoing.some((x) => x.kind === "approval" && x.needsYou)
  )
    return {
      phase: "approval",
      label: text("Approval needed", "Perlu kelulusan"),
      detail: text(
        "An action is waiting for your decision.",
        "Tindakan sedang menunggu keputusan kau.",
      ),
    };
  if (
    attention.questions > 0 ||
    ongoing.some(
      (x) => x.status === "waiting" || (x.kind === "question" && x.needsYou),
    )
  )
    return {
      phase: "waiting",
      label: text("Input needed", "Perlu maklum balas"),
      detail: text(
        "This Bot has work waiting for you.",
        "Bot ini ada tugasan yang menunggu maklum balas kau.",
      ),
    };
  if (activity.localRuntimeActive === true)
    return {
      phase: "working",
      label: text("Active runtime turn", "Sesi Bot aktif"),
      detail: text(
        "An asked AG-UI turn was observed on the answering server. This is not a provider connectivity check.",
        "Pelayan melaporkan sesi AG-UI aktif. Ini bukan semakan sambungan penyedia.",
      ),
    };
  if (ongoing.some((x) => x.status === "running" && x.kind !== "handoff"))
    return {
      phase: "working",
      label: text("Tracked work active", "Tugasan sedang berjalan"),
      detail: text(
        "The server reports a running routine, responsibility or follow-up.",
        "Pelayan melaporkan rutin, tanggungjawab atau tindakan susulan yang sedang berjalan.",
      ),
    };
  if (ongoing.some((x) => x.kind === "handoff" && x.status === "running"))
    return {
      phase: "handoff",
      label: text("Handoff active", "Serahan tugas aktif"),
      detail: text(
        "A tracked handoff involving this Bot is running; it may be delegated work.",
        "Serahan tugas yang melibatkan Bot ini sedang berjalan.",
      ),
    };
  if (ongoing.some((x) => x.status === "failed") || attention.tasks.failed > 0)
    return {
      phase: "failed",
      label: text("Needs attention", "Perlu perhatian"),
      detail: text(
        "Tracked work needs review after a failure.",
        "Tugasan gagal dan perlu disemak.",
      ),
    };
  if (attention.tasks.needsInput > 0 || ongoing.some((x) => x.needsYou))
    return {
      phase: "waiting",
      label: text("Input needed", "Perlu maklum balas"),
      detail: text(
        "Tracked activity requires your attention.",
        "Aktiviti yang direkodkan memerlukan perhatian kau.",
      ),
    };
  if (attention.tasks.ready > 0)
    return {
      phase: "review",
      label: text("Result ready", "Hasil sedia"),
      detail: text(
        "A tracked result is waiting for review.",
        "Hasil yang direkodkan menunggu semakan.",
      ),
    };
  return {
    phase: "quiet",
    label: text("No tracked work", "Tiada tugasan direkodkan"),
    detail: text(
      "No ongoing tracked activity was reported. Direct chat or external runtime activity may not be covered.",
      "Tiada aktiviti semasa yang dilaporkan. Sembang terus atau aktiviti luar mungkin tidak direkodkan.",
    ),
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
