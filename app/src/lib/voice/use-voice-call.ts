import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { recordingSupported } from "@/lib/dictation/recording";
import { deploymentCapabilitiesQueryOptions } from "@/lib/deployment/queries";
import { queryClient } from "@/query-client";
import { saveVoiceSession } from "./archive";
import { connectVoice, voiceSupported } from "./connection";
import { voiceCallOwner } from "./outbox";
import { VoiceSession } from "./session";

export function useVoiceCall(options: {
  channelId: string;
  disabled: boolean;
  askAgent(request: string, signal: AbortSignal): Promise<string>;
  context(): string | Promise<string>;
  anchorMessageId(): string | null;
}) {
  const callbacks = useRef(options);
  const ownerId = useRef(voiceCallOwner());
  callbacks.current = options;
  const { data } = useQuery(deploymentCapabilitiesQueryOptions(), queryClient);
  const [session] = useState(
    () =>
      new VoiceSession({
        channelId: options.channelId,
        connect: connectVoice,
        askAgent: (request, signal) =>
          callbacks.current.askAgent(request, signal),
        context: () => callbacks.current.context(),
        anchorMessageId: () => callbacks.current.anchorMessageId(),
        onEnd: (call) => saveVoiceSession(call, ownerId.current),
      }),
  );
  const state = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
  const [minimized, setMinimized] = useState(false);
  const [turnBasedOpen, setTurnBasedOpen] = useState(false);
  const turnBased = data?.voice !== true && data?.transcription === true;
  useEffect(() => {
    if (options.disabled || !turnBased) setTurnBasedOpen(false);
  }, [options.disabled, turnBased]);
  useEffect(() => {
    if (options.disabled || !data?.voice) session.end();
    window.addEventListener("pagehide", session.end);
    return () => {
      window.removeEventListener("pagehide", session.end);
      session.end();
    };
  }, [options.disabled, data?.voice, session]);
  const active = state.phase === "connecting" || state.phase === "connected";
  return {
    session,
    state,
    minimized,
    setMinimized,
    active: active || turnBasedOpen,
    available: data?.voice === true || turnBased,
    supported: turnBased ? recordingSupported() : voiceSupported(),
    turnBasedOpen,
    closeTurnBased: () => setTurnBasedOpen(false),
    askTurn: (text: string, signal: AbortSignal) =>
      callbacks.current.askAgent(text, signal),
    open() {
      if (options.disabled) return;
      if (turnBased) {
        setTurnBasedOpen(true);
        return;
      }
      setMinimized(false);
      if (!active && data?.voice === true) void session.start();
    },
  };
}
