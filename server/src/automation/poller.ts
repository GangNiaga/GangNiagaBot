/**
 * Polling for F80 event rules. A rule of kind `poll` is pulled from an external source on a
 * schedule. The caller supplies `fetchEvents`, which returns events newer than the rule's cursor;
 * each event is deduplicated and delivered through the same engine as webhooks, and the cursor
 * advances only after every event is handled.
 */

import type { EventEngineDeps, EventRule } from "./event-rule";

export interface PollerDeps {
  store: EventEngineDeps["store"];
  eventEngine: {
    handleEvent(
      rule: EventRule,
      eventId: string,
      payload: Record<string, unknown>,
    ): Promise<{
      matched: boolean;
      runId: string | null;
      reason?: string;
    }>;
  };
  fetchEvents(input: { rule: EventRule; cursor: string | null }): Promise<{
    events: Array<{ id: string; payload: Record<string, unknown> }>;
    nextCursor: string | null;
  }>;
}

export interface PollResult {
  ruleId: string;
  polled: number;
  matched: number;
  cursor: string | null;
}

export function createPoller(deps: PollerDeps) {
  const store = deps.store;
  const eventEngine = deps.eventEngine;

  /**
   * Poll one rule once. Returns how many events were fetched and how many matched. Disabled or
   * non-poll rules are skipped. The cursor advances to the last page's marker so the next poll
   * resumes where this one left off; events already recorded for this rule are skipped by the
   * engine's dedupe.
   */
  async function pollRule(rule: EventRule): Promise<PollResult> {
    if (rule.kind !== "poll" || !rule.enabled)
      return { ruleId: rule.id, polled: 0, matched: 0, cursor: rule.cursor };

    const { events, nextCursor } = await deps.fetchEvents({
      rule,
      cursor: rule.cursor,
    });

    let matched = 0;
    for (const event of events) {
      const result = await eventEngine.handleEvent(
        rule,
        event.id,
        event.payload,
      );
      if (result.matched) matched += 1;
    }

    await store.setCursor(rule.id, nextCursor ?? rule.cursor);
    return {
      ruleId: rule.id,
      polled: events.length,
      matched,
      cursor: nextCursor ?? rule.cursor,
    };
  }

  return { pollRule };
}
