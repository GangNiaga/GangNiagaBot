import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type * as React from "react";
import { AbstractAvatar } from "@/components/agents/abstract-avatar";
import {
  IconBell,
  IconChevronRight,
  IconMessage,
  IconPlayerPause,
} from "@/components/edition/niaga-icons";
import { PageRows, PageSection } from "@/components/layout/page-shell";
import { BotNeedsYou } from "@/components/needs-you/board";
import { DoneTasks, useNeedsYou } from "@/components/needs-you/needs-you";
import { SharedAppNotice } from "@/components/plugins/shared-app-notice";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import {
  botDisplayCharacter,
  botDisplayName,
} from "@/lib/agents/bot-display-name";
import type { AgentProfile } from "@/lib/agents/queries";
import { shownSubtitle } from "@/lib/agents/subtitle";
import {
  setBotNotifyMutationOptions,
  setBotPausedMutationOptions,
} from "@/lib/bot-lifecycle/mutations";
import {
  type BotNotify,
  botLifecycleQueryOptions,
} from "@/lib/bot-lifecycle/queries";
import { gangCharacterCopy } from "@/lib/gang-characters";
import {
  requestNotificationPermission,
  useNotificationPermission,
} from "@/lib/notifications/permission";
import { useUiLanguage } from "@/lib/ui-language";
import { queryClient } from "@/query-client";
import { BotActivityGlance, BotActivityRow } from "./activity";
import { BotPausedBanner } from "./pause-banner";

const NOTIFY_LABEL = {
  en: {
    all: "Everything",
    needs_input: "Only when it needs me",
    none: "Nothing (badges only)",
  },
  bm: {
    all: "Semua",
    needs_input: "Bila perlu perhatian",
    none: "Tiada (lencana sahaja)",
  },
} satisfies Record<"bm" | "en", Record<BotNotify, string>>;

/**
 * A Bot's own page: what it needs from you, its state for you, what it is doing, the tasks you marked
 * done this week, its settings, and what can be done to it.
 */
export function BotProfile({
  agent,
  settings,
  manage,
}: {
  agent: AgentProfile;
  /** The "Settings for this Bot" card. */
  settings?: React.ReactNode;
  /** Pin, hide, duplicate, reset, delete. */
  manage?: React.ReactNode;
}) {
  const language = useUiLanguage();
  const bm = language === "bm";
  const notifyLabels = NOTIFY_LABEL[language];
  const character = botDisplayCharacter(agent);
  const copy = character && gangCharacterCopy(character, language);
  const name = botDisplayName(agent);
  const lifecycle = useQuery(botLifecycleQueryOptions(agent.id));
  const { done } = useNeedsYou(agent.id);
  const pause = useMutation(setBotPausedMutationOptions(queryClient));
  const notify = useMutation(setBotNotifyMutationOptions(queryClient));
  // The browser's answer, shared with the prompt a conversation offers, so a yes there shows here.
  const permission = useNotificationPermission();

  return (
    <>
      <div className="mt-6 flex items-center gap-3">
        <AbstractAvatar name={name} seed={agent.avatarSeed} size={40} />
        <div className="min-w-0">
          {/* Up to three lines, so a phone shows the whole of a subtitle like the starter's. */}
          {(copy?.role || agent.title) && (
            <p className="line-clamp-3 text-pretty font-medium">
              {copy?.role ?? shownSubtitle(agent.title)}
            </p>
          )}
          <p className="line-clamp-2 text-muted-foreground text-sm">
            {copy?.description ?? agent.roleDescription}
          </p>
        </div>
      </div>
      <div className="mt-4">
        <BotPausedBanner agentId={agent.id} />
      </div>

      {/* Its questions and approvals, its tasks, and what its check-ins found, in one card. */}
      <BotNeedsYou agentId={agent.id} />

      <PageSection title={bm ? "Untuk kau" : "For you"}>
        {/* Whether this Bot's Shared-app calls are being refused right now, with the button that
            asks an administrator. About its present reach, so it lives here, not only where
            publishing happens. */}
        {agent.canManage ? (
          <SharedAppNotice botId={agent.id} reason="publish" />
        ) : null}
        {lifecycle.isPending ? null : lifecycle.error ? (
          <p className="mt-4 text-destructive text-sm" role="alert">
            {bm
              ? "Tetapan Bot tidak dapat dimuatkan. Muat semula halaman."
              : "Couldn't load this Bot's settings. Reload the page."}
          </p>
        ) : (
          <PageRows>
            <Item size="sm">
              <ItemMedia variant="icon">
                <IconPlayerPause />
              </ItemMedia>
              <ItemContent>
                {/* On means working, the way a responsibility's Active switch reads: titled "Paused",
                    the row showed the word "Paused" beside a switch that was off for a running Bot. */}
                <ItemTitle>{bm ? "Aktif" : "Active"}</ItemTitle>
                <ItemDescription>
                  {lifecycle.data.paused
                    ? bm
                      ? "Dijeda. Tiada tugasan berjalan sehingga diaktifkan semula."
                      : "Paused. Nothing runs for you until you turn it back on."
                    : bm
                      ? "Jalankan matlamat, rutin, serahan tugas dan tindakan susulan."
                      : "Works on its goals, routines, hand-offs and follow-ups for you."}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Switch
                  aria-label={bm ? "Aktif" : "Active"}
                  checked={!lifecycle.data.paused}
                  disabled={pause.isPending}
                  onCheckedChange={(active) =>
                    pause.mutate({ agentId: agent.id, paused: !active })
                  }
                />
              </ItemActions>
            </Item>
            <Separator />
            <Item size="sm">
              <ItemMedia variant="icon">
                <IconBell />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{bm ? "Pemberitahuan" : "Notifications"}</ItemTitle>
                <ItemDescription>
                  {notifyLabels[lifecycle.data.notify]}.{" "}
                  {bm
                    ? "Lencana bar sisi sentiasa dipaparkan."
                    : "Sidebar badges always show."}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Select
                  disabled={notify.isPending}
                  // The label map, so the closed trigger says "Everything" rather than the raw value.
                  items={notifyLabels}
                  onValueChange={(next) => {
                    if (next === lifecycle.data.notify) return;
                    notify.mutate({
                      agentId: agent.id,
                      notify: next as BotNotify,
                    });
                  }}
                  value={lifecycle.data.notify}
                >
                  <SelectTrigger
                    aria-label={bm ? "Pemberitahuan" : "Notifications"}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(notifyLabels) as BotNotify[]).map((value) => (
                      <SelectItem key={value} value={value}>
                        {notifyLabels[value]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </ItemActions>
            </Item>
            {permission === "default" ? (
              <>
                <Separator />
                <Item size="sm">
                  <ItemMedia variant="icon">
                    <IconBell />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>
                      {bm ? "Pemberitahuan pelayar" : "Browser notifications"}
                    </ItemTitle>
                    <ItemDescription>
                      {bm
                        ? "Dimatikan dalam pelayar ini. Hidupkan untuk menerima pemberitahuan apabila Bot memerlukan perhatian."
                        : "Off in this browser. Turn them on to hear when a Bot needs you."}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Button
                      onClick={() => void requestNotificationPermission()}
                      size="sm"
                      variant="outline"
                    >
                      {bm ? "Hidupkan" : "Turn on"}
                    </Button>
                  </ItemActions>
                </Item>
              </>
            ) : null}
            <Separator />
            <Item
              render={<Link to="/channel/new" search={{ agent: agent.id }} />}
              size="sm"
            >
              <ItemMedia variant="icon">
                <IconMessage />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>
                  {bm ? "Mesej" : "Message"} {name}
                </ItemTitle>
                <ItemDescription>
                  {bm ? "Mulakan perbualan." : "Start a conversation."}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <IconChevronRight className="size-4 text-muted-foreground" />
              </ItemActions>
            </Item>
            <BotActivityRow agentId={agent.id} />
          </PageRows>
        )}
      </PageSection>

      <BotActivityGlance agentId={agent.id} />
      <DoneTasks done={done} />
      {settings}
      {manage}
    </>
  );
}
