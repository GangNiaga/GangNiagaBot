import { setUiLanguage, useUiLanguage } from "@/lib/ui-language";
import { cn } from "@/lib/utils";

export function UiLanguageSelect({ className }: { className?: string } = {}) {
  const language = useUiLanguage();
  return (
    <label className={cn("inline-flex items-center gap-2 text-sm", className)}>
      <span>{language === "bm" ? "Bahasa" : "Language"}</span>
      <select
        className="min-h-11 rounded-sm border border-current/25 bg-background px-2 text-foreground focus-visible:outline-2"
        onChange={(event) =>
          setUiLanguage(event.target.value === "bm" ? "bm" : "en")
        }
        value={language}
      >
        <option lang="ms-MY" value="bm">
          Bahasa Melayu
        </option>
        <option lang="en" value="en">
          English
        </option>
      </select>
    </label>
  );
}
