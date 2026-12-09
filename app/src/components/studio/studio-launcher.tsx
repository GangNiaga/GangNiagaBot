import {
  IconDeviceDesktop,
  IconDeviceGamepad2,
  IconFiles,
  IconGitCompare,
  IconLayoutSidebar,
  IconMessagePlus,
  IconPlus,
  IconSearch,
  IconSettings,
  IconTerminal2,
  IconWorld,
} from "@tabler/icons-react";
import { useState } from "react";

export const STUDIO_VIEWS = {
  new: { label: "New tab", icon: IconPlus },
  browser: { label: "Browser", icon: IconWorld },
  files: { label: "Files", icon: IconFiles },
  "side-chat": { label: "Side chat", icon: IconMessagePlus },
  terminal: { label: "Bot Terminal", icon: IconTerminal2 },
  preview: { label: "Web Preview", icon: IconWorld },
  diff: { label: "Example Diff", icon: IconGitCompare },
  vision: { label: "Computer Screen", icon: IconDeviceDesktop },
  dock: { label: "Dock", icon: IconLayoutSidebar },
  assets: { label: "Game Assets", icon: IconDeviceGamepad2 },
  tweak: { label: "Game Tweak", icon: IconSettings },
} as const;
export type StudioTab = keyof typeof STUDIO_VIEWS;

export function isStudioTab(value: unknown): value is StudioTab {
  return typeof value === "string" && Object.hasOwn(STUDIO_VIEWS, value);
}

const KNOWN_FILE_EXTENSIONS = new Set([
  "md",
  "txt",
  "csv",
  "tsv",
  "pdf",
  "json",
  "yaml",
  "yml",
  "ts",
  "tsx",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "css",
  "scss",
  "html",
  "xml",
  "svg",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "xls",
  "xlsx",
  "doc",
  "docx",
  "ppt",
  "pptx",
  "log",
  "sql",
  "py",
  "rs",
  "go",
  "rb",
  "php",
  "java",
  "toml",
  "ini",
  "conf",
  "env",
  "lock",
  "sh",
  "ps1",
  "cmd",
  "bat",
  "map",
]);

export type LauncherTarget =
  | { kind: "empty" }
  | { kind: "files"; query: string }
  | { kind: "url"; url: string }
  | { kind: "error"; message: string };

const ADDRESS_ERROR =
  "Enter an HTTP or HTTPS address without embedded credentials.";

function isLocalHttpHost(value: string): boolean {
  return /^(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?(?:[/?#]|$)/i.test(
    value,
  );
}

function isIpv4WithPortOrPath(value: string): boolean {
  return /^(?:\d{1,3}\.){3}\d{1,3}(?::\d+)(?:[/?#]|$)/.test(value);
}

function isKnownFileName(value: string): boolean {
  if (/^\.[a-z0-9_.-]+$/i.test(value)) return true;
  if (/[/:?#]/.test(value)) return false;
  const dot = value.lastIndexOf(".");
  if (dot <= 0) return false;
  const ext = value.slice(dot + 1).toLowerCase();
  return KNOWN_FILE_EXTENSIONS.has(ext);
}

/**
 * Decide whether omnibox input targets the Bot's browser or workspace files.
 * Loopback hosts default to `http://`, while file names/dotfiles route to Files search.
 */
export function classifyLauncherInput(raw: string): LauncherTarget {
  const value = raw.trim();
  if (!value) return { kind: "empty" };

  const localWithoutScheme =
    !/^[a-z][\w+.-]*:\/\//i.test(value) &&
    (isLocalHttpHost(value) || isIpv4WithPortOrPath(value));

  const hasExplicitScheme =
    !localWithoutScheme && /^[a-z][\w+.-]*:/i.test(value);

  const looksLikeDomain =
    !hasExplicitScheme &&
    !localWithoutScheme &&
    !isKnownFileName(value) &&
    /^[^\s/\\]+\.[^\s/\\:]+(?::\d+)?(?:[/?#]|$)/.test(value);

  if (!hasExplicitScheme && !localWithoutScheme && !looksLikeDomain) {
    return { kind: "files", query: value };
  }

  const candidate = hasExplicitScheme
    ? value
    : `${localWithoutScheme ? "http" : "https"}://${value}`;

  try {
    const target = new URL(candidate);
    if (
      !["http:", "https:"].includes(target.protocol) ||
      target.username ||
      target.password
    ) {
      return { kind: "error", message: ADDRESS_ERROR };
    }
    return { kind: "url", url: target.href };
  } catch {
    return { kind: "error", message: ADDRESS_ERROR };
  }
}

export function StudioLauncher({
  openView,
  openAddress,
  searchFiles,
}: {
  openView: (tab: StudioTab) => void;
  openAddress: (url: string) => void;
  searchFiles: (term: string) => void;
}) {
  const [term, setTerm] = useState("");
  const [error, setError] = useState("");
  const shortcuts = [
    "terminal",
    "files",
    "side-chat",
    "browser",
    "assets",
  ] as const;
  const secondary = ["preview", "vision", "diff", "dock", "tweak"] as const;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const classified = classifyLauncherInput(term);
    if (classified.kind === "empty") return;
    if (classified.kind === "files") {
      searchFiles(classified.query);
      return;
    }
    if (classified.kind === "error") {
      setError(classified.message);
      return;
    }
    openAddress(classified.url);
  }

  return (
    <div className="mx-auto flex h-full max-w-lg flex-col justify-center gap-5 px-5 py-6">
      <form onSubmit={submit}>
        <label className="flex items-center gap-3 rounded-full border bg-background px-4 shadow-sm focus-within:ring-2 focus-within:ring-ring">
          <IconSearch
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground"
          />
          <input
            aria-label="Browser address"
            id="studio-browser-address"
            name="studio-browser-address"
            className="h-11 w-full min-w-0 bg-transparent text-[16px] outline-none md:text-sm"
            autoComplete="off"
            spellCheck={false}
            placeholder="Search files or enter a URL"
            value={term}
            onChange={(event) => {
              setTerm(event.target.value);
              setError("");
            }}
          />
        </label>
        {error && (
          <p role="alert" className="mt-2 text-xs text-destructive">
            {error}
          </p>
        )}
      </form>
      <div className="grid grid-cols-2 gap-2">
        {shortcuts.map((id) => {
          const { icon: Icon, label } = STUDIO_VIEWS[id];
          return (
            <button
              type="button"
              key={id}
              onClick={() => openView(id)}
              className="flex min-h-16 flex-col items-start justify-center gap-2 rounded-xl bg-muted/70 px-4 py-3 text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </button>
          );
        })}
      </div>
      <fieldset
        aria-label="Studio tools"
        className="m-0 flex flex-wrap gap-2 border-0 p-0"
      >
        {secondary.map((id) => (
          <button
            type="button"
            key={id}
            onClick={() => openView(id)}
            className="rounded-md border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            {STUDIO_VIEWS[id].label}
          </button>
        ))}
      </fieldset>
    </div>
  );
}
