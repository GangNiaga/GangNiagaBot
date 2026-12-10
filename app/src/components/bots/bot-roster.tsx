import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Fragment, useState } from "react";
import { AbstractAvatar } from "@/components/agents/abstract-avatar";
import {
  attentionSummary,
  waitingOnYou,
} from "@/components/bot-profile/attention";
import {
  IconBolt,
  IconChevronRight,
  IconPlus,
  IconShare,
} from "@/components/edition/niaga-icons";
import {
  PageEmpty,
  PageRows,
  PageSection,
} from "@/components/layout/page-shell";
import { NeedsYouBoard } from "@/components/needs-you/board";
import { DoneTasks, useNeedsYou } from "@/components/needs-you/needs-you";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import {
  botDisplayCharacter,
  botDisplayName,
} from "@/lib/agents/bot-display-name";
import { type AgentProfile, agentListQueryOptions } from "@/lib/agents/queries";
import { groupRoster } from "@/lib/agents/roster";
import { shownSubtitle } from "@/lib/agents/subtitle";
import {
  type BotAttention,
  botAttentionQueryOptions,
} from "@/lib/bot-lifecycle/queries";
import { deploymentCapabilitiesQueryOptions } from "@/lib/deployment/queries";
import { gangCharacterCopy } from "@/lib/gang-characters";
import { appConfig } from "@/lib/generated/application-config";
import { useUiLanguage } from "@/lib/ui-language";

/**
 * Every Bot the person can reach, in the one place they are listed: what needs the person first,
 * then pinned, then their own, then the ones shared with them, and the ones they hid folded away at
 * the end.
 *
 * Needs you is where the sidebar's badge leads, so it holds everything behind that number in one
 * card: the Bots with a question, an approval or a stalled hand-off (answered on the Bot's page),
 * the tasks started from check-ins, and what every Bot's check-ins found, each row naming its Bot.
 *
 * This replaces three screens (Bots, Agents and Team Bots) that listed the same Bots three ways.
 */
export function BotRoster() {
  const bm = useUiLanguage() === "bm";
  const personal =
    useQuery(deploymentCapabilitiesQueryOptions()).data?.edition === "personal";
  const agents = useQuery(agentListQueryOptions());
  const hidden = useQuery(agentListQueryOptions(true));
  const attention = useQuery(botAttentionQueryOptions());
  const list = useNeedsYou();
  const byId = new Map((attention.data ?? []).map((bot) => [bot.agentId, bot]));

  if (agents.isPending) return null;
  // Only when nothing ever loaded: a failed background refetch keeps the roster it had.
  if (agents.data === undefined) {
    return (
      <p className="mt-6 text-destructive text-sm" role="alert">
        {bm
          ? "Senarai Bot tidak dapat dimuatkan. Muat semula halaman."
          : "Couldn't load your Bots. Reload the page."}
      </p>
    );
  }
  // Every Bot stays in its own section; what it waits on is on the board above, by name.
  const { pinned, yours, shared } = groupRoster(agents.data);
  const yoursPinned = pinned.some((agent) => agent.mine);

  return (
    <>
      {/*
       * What waits on the person, each thing under the Bot it came from and decided where it is.
       * A Bot waiting on them stays in its own section below too, with its badge.
       */}
      <NeedsYouBoard />
      {pinned.length ? (
        <PageSection title={bm ? "Disemat" : "Pinned"}>
          <RosterRows agents={pinned} byId={byId} />
        </PageSection>
      ) : null}
      <PageSection title={bm ? "Bot kau" : "Yours"}>
        {yours.length ? (
          <RosterRows agents={yours} byId={byId} />
        ) : (
          <PageEmpty
            action={
              yoursPinned ? undefined : (
                <Button
                  className="min-h-11 sm:min-h-0"
                  render={(props) => (
                    <Link {...props} search={{ new: true }} to="/bots" />
                  )}
                  size="sm"
                  variant="outline"
                >
                  <IconPlus />
                  {bm ? "Bot baharu" : "New Bot"}
                </Button>
              )
            }
            icon={IconBolt}
            title={
              yoursPinned
                ? bm
                  ? "Semua disemat"
                  : "All pinned"
                : bm
                  ? "Belum ada Bot"
                  : "No Bots yet"
            }
          >
            {yoursPinned
              ? bm
                ? "Semua Bot kau disemat di atas."
                : "Your Bots are all pinned above."
              : bm
                ? "Bot yang kau cipta akan muncul di sini."
                : "Bots you create show up here."}
          </PageEmpty>
        )}
      </PageSection>
      {shared.length > 0 || !personal ? (
        <PageSection
          title={
            personal
              ? bm
                ? `Disertakan dengan ${appConfig.brand.productName}`
                : `Included with ${appConfig.brand.productName}`
              : bm
                ? "Dikongsi dengan kau"
                : "Shared with you"
          }
        >
          {shared.length ? (
            <RosterRows agents={shared} byId={byId} />
          ) : (
            <PageEmpty
              icon={IconShare}
              title={bm ? "Belum ada perkongsian" : "Nothing shared yet"}
            >
              {bm
                ? "Bot yang dikongsi dengan kau akan muncul di sini."
                : "Bots somebody shares with you show up here."}
            </PageEmpty>
          )}
        </PageSection>
      ) : null}
      <DoneTasks done={list.done} />
      {hidden.data?.length ? (
        <HiddenSection agents={hidden.data} byId={byId} personal={personal} />
      ) : null}
    </>
  );
}

/**
 * The Bots this person hid, folded until asked for: a way back for somebody who hid something, not
 * a fourth list everybody reads past. A Bot's page is where Unhide lives. The personal edition has
 * nobody else with a list, so it doesn't say only theirs changed.
 */
function HiddenSection({
  agents,
  byId,
  personal,
}: {
  agents: AgentProfile[];
  byId: Map<string, BotAttention>;
  personal: boolean;
}) {
  const bm = useUiLanguage() === "bm";
  const [open, setOpen] = useState(false);
  return (
    <PageSection
      action={
        <Button onClick={() => setOpen(!open)} size="sm" variant="ghost">
          {open ? (bm ? "Sembunyikan" : "Hide") : bm ? "Tunjukkan" : "Show"}
        </Button>
      }
      description={
        bm
          ? `${agents.length} Bot disembunyikan.${personal ? "" : " Hanya senarai peribadi berubah."}`
          : `${agents.length} ${agents.length === 1 ? "Bot" : "Bots"} you hid.${personal ? "" : " Only your list changes."}`
      }
      title={bm ? "Disembunyikan" : "Hidden"}
    >
      {open ? <RosterRows agents={agents} byId={byId} /> : null}
    </PageSection>
  );
}

function RosterRows({
  agents,
  byId,
}: {
  agents: AgentProfile[];
  byId: Map<string, BotAttention>;
}) {
  return (
    <PageRows>
      {agents.map((agent, index) => (
        <Fragment key={agent.id}>
          {index > 0 ? <Separator /> : null}
          <RosterRow agent={agent} state={byId.get(agent.id)} />
        </Fragment>
      ))}
    </PageRows>
  );
}

/**
 * One Bot, opening its page. The count is everything from it that waits on the person, its
 * check-in items and tasks included, so a Bot whose items are listed under Needs you still says so
 * wherever it sits.
 */
function RosterRow({
  agent,
  state,
}: {
  agent: AgentProfile;
  state: BotAttention | undefined;
}) {
  const language = useUiLanguage();
  const character = botDisplayCharacter(agent);
  const name = botDisplayName(agent);
  const summary = state
    ? [
        state.paused ? (language === "bm" ? "Dijeda" : "Paused") : "",
        attentionSummary(state, language),
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  const waiting = state ? waitingOnYou(state) : 0;
  return (
    <Item
      render={<Link params={{ agentId: agent.id }} to="/bots/$agentId" />}
      size="sm"
    >
      <ItemMedia>
        <AbstractAvatar name={name} seed={agent.avatarSeed} size={28} />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{name}</ItemTitle>
        <ItemDescription>
          {summary ||
            (character
              ? gangCharacterCopy(character, language).role
              : shownSubtitle(agent.title))}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        {waiting > 0 ? (
          <span className="rounded-full bg-primary px-1.5 text-[11px] font-medium text-primary-foreground tabular-nums">
            {waiting}
          </span>
        ) : null}
        <IconChevronRight className="size-4 text-muted-foreground" />
      </ItemActions>
    </Item>
  );
}
