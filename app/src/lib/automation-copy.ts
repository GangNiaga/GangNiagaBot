import { relativeTime } from "@/lib/relative-time";
import { type UiLanguage, useUiLanguage } from "@/lib/ui-language";

export type AutomationCopy = (english: string, malay: string) => string;

export function useAutomationCopy(): AutomationCopy {
  return useUiLanguage() === "bm"
    ? (_english, malay) => malay
    : (english) => english;
}

export function automationRunLabel(
  status: string,
  t: AutomationCopy,
): string | undefined {
  switch (status) {
    case "queued":
      return t("Queued", "Dalam giliran");
    case "running":
      return t("Running", "Sedang berjalan");
    case "waiting":
      return t("Waiting for you", "Menunggu tindakan anda");
    case "succeeded":
      return t("Succeeded", "Berjaya");
    case "failed":
      return t("Failed", "Gagal");
    case "skipped":
      return t("Skipped", "Dilangkau");
    default:
      return undefined;
  }
}

export function automationRelativeTime(
  iso: string,
  language: UiLanguage,
): string {
  if (language === "en") return relativeTime(iso);
  const delta = (new Date(iso).getTime() - Date.now()) / 1000;
  if (!Number.isFinite(delta)) return "Masa tidak diketahui";
  const format = new Intl.RelativeTimeFormat("ms-MY", { numeric: "auto" });
  for (const [unit, seconds] of [
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ] as const) {
    if (Math.abs(delta) >= seconds)
      return format.format(Math.round(delta / seconds), unit);
  }
  return format.format(0, "second");
}
