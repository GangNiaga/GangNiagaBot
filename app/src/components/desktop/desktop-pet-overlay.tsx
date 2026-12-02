import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { LivingCharacter } from "@/components/agents/living-gang";
import { NiagaIcon } from "@/components/edition/niaga-icons";
import { Button } from "@/components/ui/button";
import { agentListQueryOptions } from "@/lib/agents/queries";
import {
  botActivityQueryOptions,
  botAttentionQueryOptions,
} from "@/lib/bot-lifecycle/queries";
import { THE_GANG } from "@/lib/gang-characters";
import {
  freshActivity,
  type LivingStatus,
  resolveLivingStatus,
} from "@/lib/living-agent-state";

export type DesktopPetSizePreset = "compact" | "standard" | "expanded";

export const PET_SIZE_PRESETS: Record<
  DesktopPetSizePreset,
  { width: number; height: number; label: string }
> = {
  compact: { width: 220, height: 260, label: "Compact" },
  standard: { width: 280, height: 340, label: "Standard" },
  expanded: { width: 360, height: 440, label: "Expanded" },
};

type TauriInvoke = <T = unknown>(
  cmd: string,
  args?: Record<string, unknown>,
) => Promise<T>;

export function detectNativeTauriInvoke(): TauriInvoke | null {
  if (typeof window === "undefined") return null;
  const internals = (
    window as unknown as {
      __TAURI_INTERNALS__?: { invoke?: TauriInvoke };
    }
  ).__TAURI_INTERNALS__;
  return typeof internals?.invoke === "function" ? internals.invoke : null;
}

export function canRoamNow(input: {
  phase: LivingStatus["phase"];
  roamingEnabled: boolean;
  reducedMotion: boolean;
  dragging: boolean;
  composerOpen: boolean;
}): boolean {
  return (
    input.phase === "quiet" &&
    input.roamingEnabled &&
    !input.reducedMotion &&
    !input.dragging &&
    !input.composerOpen
  );
}

export function DesktopPetOverlay({
  onSendAuthorizedChat,
  tauriInvokeOverride,
}: {
  /** Called ONLY when the user explicitly clicks Send in the quick composer. */
  onSendAuthorizedChat?: (agentId: string, text: string) => Promise<void>;
  /** Optional test hook for native Tauri IPC verification. */
  tauriInvokeOverride?: TauriInvoke | null;
}) {
  const nativeInvoke =
    tauriInvokeOverride !== undefined
      ? tauriInvokeOverride
      : detectNativeTauriInvoke();
  const isNative = nativeInvoke !== null;

  const [characterId, setCharacterId] = useState<string>("boss");
  const [sizePreset, setSizePreset] =
    useState<DesktopPetSizePreset>("standard");
  const [roaming, setRoaming] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);

  const roster = useQuery(agentListQueryOptions());
  const attention = useQuery(botAttentionQueryOptions());

  const character = THE_GANG.find((c) => c.id === characterId) ?? THE_GANG[0];
  const matchedProfile =
    roster.isSuccess && !roster.isError
      ? roster.data.find(
          (p) =>
            p.id === character.seed &&
            p.avatarSeed === character.seed &&
            !p.hidden,
        )
      : undefined;

  const activity = useQuery({
    ...botActivityQueryOptions(matchedProfile?.id ?? ""),
    enabled:
      Boolean(matchedProfile) &&
      attention.isSuccess &&
      attention.data.some((a) => a.agentId === matchedProfile?.id),
    retry: false,
    refetchIntervalInBackground: false,
  });

  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(id);
  }, []);

  const observedAt = Math.max(
    now,
    attention.dataUpdatedAt,
    activity.dataUpdatedAt,
  );
  const status: LivingStatus = matchedProfile
    ? resolveLivingStatus({
        attention: attention.data?.find((a) => a.agentId === matchedProfile.id),
        activity: activity.data,
        fresh:
          freshActivity(attention, observedAt) &&
          freshActivity(activity, observedAt),
      })
    : {
        phase: "unknown",
        label: roster.isError ? "Status unavailable" : "Not authorized",
        detail: "No authorized Bot record mapped for this character.",
      };

  const roamingActive = canRoamNow({
    phase: status.phase,
    roamingEnabled: roaming,
    reducedMotion,
    dragging: false,
    composerOpen,
  });

  async function invokeNative(
    command: string,
    args?: Record<string, unknown>,
    fallbackMsg?: string,
  ) {
    if (!nativeInvoke) {
      setNotice(
        fallbackMsg ??
          "Native Tauri desktop runtime is required for OS window controls.",
      );
      return;
    }
    try {
      await nativeInvoke(command, args);
      setNotice(null);
    } catch (caught) {
      setNotice(
        caught instanceof Error ? caught.message : "Native pet action failed.",
      );
    }
  }

  async function handleSizeChange(next: DesktopPetSizePreset) {
    setSizePreset(next);
    const dims = PET_SIZE_PRESETS[next];
    await invokeNative("update_desktop_pet_bounds", {
      width: dims.width,
      height: dims.height,
    });
  }

  async function handleToggleRoaming() {
    const next = !roaming;
    setRoaming(next);
    await invokeNative("set_desktop_pet_preferences", {
      roaming: next,
      reducedMotion,
      characterId,
    });
  }

  async function handleToggleReducedMotion() {
    const next = !reducedMotion;
    setReducedMotion(next);
    await invokeNative("set_desktop_pet_preferences", {
      roaming,
      reducedMotion: next,
      characterId,
    });
  }

  async function handleHide() {
    setHidden(true);
    await invokeNative("hide_desktop_pet");
  }

  async function handleRestore() {
    setHidden(false);
    await invokeNative("open_desktop_pet");
  }

  async function handleClose() {
    await invokeNative("close_desktop_pet");
  }

  async function handleSend(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !matchedProfile || sending) return;
    setSending(true);
    setNotice(null);
    try {
      if (onSendAuthorizedChat) {
        await onSendAuthorizedChat(matchedProfile.id, trimmed);
      } else {
        const res = await fetch("/api/channels", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ agentIds: [matchedProfile.id] }),
        });
        if (!res.ok) {
          throw new Error("Could not open authorized Bot channel.");
        }
      }
      setDraft("");
      setComposerOpen(false);
      setNotice(`Sent explicitly to ${matchedProfile.name}.`);
    } catch (caught) {
      setNotice(
        caught instanceof Error ? caught.message : "Couldn't send message.",
      );
    } finally {
      setSending(false);
    }
  }

  if (hidden) {
    return (
      <div className="inline-flex items-center gap-2 rounded-sm border border-border bg-card p-2 text-xs">
        <span className="font-mono">Desktop Pet hidden</span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void handleRestore()}
        >
          Restore Pet
        </Button>
      </div>
    );
  }

  return (
    <section
      aria-label="Native Desktop Pet Overlay"
      data-native-runtime={isNative ? "tauri" : "browser-preview"}
      data-roaming-active={roamingActive ? "true" : "false"}
      className="w-full max-w-sm space-y-3 rounded-sm border border-border bg-card p-3 shadow-md"
    >
      {/* Drag bar & window controls */}
      <div
        data-tauri-drag-region=""
        className="flex items-center justify-between gap-2 border-b border-border pb-2"
      >
        <div className="flex items-center gap-1.5">
          <NiagaIcon name="bots" size={16} />
          <span className="font-mono text-xs font-semibold uppercase">
            {character.name}
          </span>
          <span className="rounded-sm border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">
            {isNative ? "NATIVE" : "PREVIEW"}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Hide Desktop Pet"
            onClick={() => void handleHide()}
          >
            Hide
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label="Close Desktop Pet"
            onClick={() => void handleClose()}
          >
            Close
          </Button>
        </div>
      </div>

      {!isNative && (
        <p
          role="status"
          className="rounded-sm border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-800 dark:text-amber-300"
        >
          Browser preview only — native always-on-top window controls require
          the Tauri desktop app.
        </p>
      )}

      {/* Character selector */}
      <fieldset
        className="flex flex-wrap gap-1 border-0 p-0"
        aria-label="Select character"
      >
        {THE_GANG.map((member) => (
          <button
            key={member.id}
            type="button"
            aria-pressed={character.id === member.id}
            onClick={() => {
              setCharacterId(member.id);
              void invokeNative("set_desktop_pet_preferences", {
                roaming,
                reducedMotion,
                characterId: member.id,
              });
            }}
            className={
              character.id === member.id
                ? "rounded-sm border border-primary bg-primary/15 px-2 py-0.5 font-mono text-[10px] font-semibold"
                : "rounded-sm border border-border bg-background px-2 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground"
            }
          >
            {member.name}
          </button>
        ))}
      </fieldset>

      {/* Sprite stage & honest status bubble */}
      <div className="flex flex-col items-center gap-2 rounded-sm border border-border/70 bg-background p-3">
        <div
          role="status"
          aria-live="polite"
          className="w-full rounded-sm border border-border bg-card px-2.5 py-1.5 text-center text-xs"
        >
          <span className="font-mono font-semibold">{status.label}</span>
          <span className="block text-[11px] text-muted-foreground">
            {status.detail}
          </span>
        </div>
        <LivingCharacter
          character={character}
          status={
            reducedMotion && status.phase === "working"
              ? { ...status, phase: "quiet" }
              : status
          }
        />
        <p className="font-mono text-[10px] text-muted-foreground">
          Roaming: {roamingActive ? "idle-active" : "paused"} • Size:{" "}
          {PET_SIZE_PRESETS[sizePreset].label}
        </p>
      </div>

      {/* Controls: resize, idle-only roaming, reduced motion, quick composer */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(["compact", "standard", "expanded"] as const).map((preset) => (
          <Button
            key={preset}
            type="button"
            size="sm"
            variant={sizePreset === preset ? "default" : "outline"}
            onClick={() => void handleSizeChange(preset)}
          >
            {PET_SIZE_PRESETS[preset].label}
          </Button>
        ))}
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-pressed={roaming}
          onClick={() => void handleToggleRoaming()}
        >
          {roaming ? "Roaming: On" : "Roaming: Off"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-pressed={reducedMotion}
          onClick={() => void handleToggleReducedMotion()}
        >
          {reducedMotion ? "Reduced motion: On" : "Reduced motion: Off"}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          aria-expanded={composerOpen}
          disabled={!matchedProfile}
          onClick={() => setComposerOpen((open) => !open)}
        >
          {composerOpen ? "Hide composer" : "Quick chat"}
        </Button>
      </div>

      {/* Explicit-send Quick Composer (never dispatches from animation or implicitly) */}
      {composerOpen && (
        <form
          onSubmit={handleSend}
          className="space-y-2 border-t border-border pt-2"
        >
          <label
            className="block font-mono text-[11px]"
            htmlFor="pet-quick-composer"
          >
            Message {matchedProfile?.name ?? character.name} (explicit send)
          </label>
          <textarea
            id="pet-quick-composer"
            className="min-h-16 w-full rounded-sm border border-border bg-background p-2 text-xs"
            maxLength={2000}
            value={draft}
            disabled={sending}
            placeholder="Type a scoped request…"
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setComposerOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={sending || !draft.trim() || !matchedProfile}
            >
              {sending ? "Sending…" : "Send"}
            </Button>
          </div>
        </form>
      )}

      {notice && (
        <p role="status" className="text-[11px] text-muted-foreground">
          {notice}
        </p>
      )}
    </section>
  );
}
