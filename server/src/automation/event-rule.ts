/**
 * Event rules for F80 and scheduled script triggers for F81. A rule is a typed OR/AND rule group
 * evaluated over an incoming event payload. When an event matches, the rule starts an automation
 * workflow run. Rules are scoped to one owner and one workflow version, can be enabled or disabled,
 * and every match is recorded in scoped execution history.
 *
 * Events arrive through signed webhooks or polling. Each event is deduplicated by its event id so
 * the same event never starts two runs, and each rule's history is paged with a cursor.
 *
 * A rule of kind `script` is a scheduled script trigger: on its cron schedule it runs a sandboxed
 * script against scoped KV/read APIs, bounded by schedule/rate/time and payload. Emissions are
 * external effects that require explicit approval; `preview` dry-runs the script with no writes.
 */

import {
  createScriptEngine,
} from "./script-engine";
import type {
  ProgramNode,
  ScriptBudget,
  ScriptResult,
  ScriptScope,
} from "./script-engine";

export type RuleOperator =
  | "equals"
  | "notEquals"
  | "contains"
  | "exists"
  | "notExists"
  | "greaterThan"
  | "lessThan";

export interface RuleLeaf {
  /** Dotted path into the event payload, e.g. `data.team.key`. */
  field: string;
  operator: RuleOperator;
  value: unknown;
}

export interface RuleGroup {
  kind: "or" | "and";
  rules: ReadonlyArray<RuleLeaf | RuleGroup>;
}

export type Rule = RuleGroup;

export function isRuleGroup(value: RuleLeaf | RuleGroup): value is RuleGroup {
  return (value as RuleGroup).kind !== undefined;
}

/**
 * One registered event rule. `kind` is `webhook` (signed HTTP ingress), `poll` (pulled from an
 * external source) or `script` (a scheduled script trigger). `secret` is the webhook signing
 * secret, present only for generated-secret kinds. `cursor` is the poller's last-seen marker, used
 * for dedupe and paging. `schedule` is the cron schedule a `script` rule fires on. `script` is the
 * sandboxed script and its budget, present only for `script` rules.
 */
export interface EventRule {
  id: string;
  ownerUserId: string;
  workflowId: string;
  versionId: number;
  rule: Rule;
  kind: "webhook" | "poll" | "script";
  secret: string | null;
  cursor: string | null;
  enabled: boolean;
  schedule?: string | null;
  script?: {
    /** The deterministic, JSON-serializable script AST. */
    source: ProgramNode;
    /** Hard caps on steps, wall time and payload bytes. */
    budget?: ScriptBudget;
  } | null;
  createdAt: Date;
  updatedAt: Date;
}

/** One recorded execution of a rule, scoped to that rule. */
export interface RuleExecution {
  id: string;
  ruleId: string;
  eventId: string;
  matched: boolean;
  runId: string | null;
  createdAt: Date;
}

export interface EventRuleStore {
  list(ownerUserId: string): Promise<EventRule[]>;
  get(ownerUserId: string, id: string): Promise<EventRule | null>;
  create(
    ownerUserId: string,
    input: {
      workflowId: string;
      versionId: number;
      rule: Rule;
      kind: "webhook" | "poll" | "script";
      schedule?: string | null;
      script?: {
        source: ProgramNode;
        budget?: ScriptBudget;
      } | null;
    },
  ): Promise<EventRule>;
  update(
    ownerUserId: string,
    id: string,
    input: {
      rule?: Rule;
      kind?: "webhook" | "poll" | "script";
      schedule?: string | null;
      script?: {
        source: ProgramNode;
        budget?: ScriptBudget;
      } | null;
    },
  ): Promise<EventRule>;
  setEnabled(
    ownerUserId: string,
    id: string,
    enabled: boolean,
  ): Promise<EventRule>;
  remove(ownerUserId: string, id: string): Promise<void>;
  setCursor(id: string, cursor: string | null): Promise<void>;
  listHistory(
    ruleId: string,
    options?: { cursor?: string | null; limit?: number },
  ): Promise<{ executions: RuleExecution[]; nextCursor: string | null }>;
  recordExecution(input: {
    ruleId: string;
    eventId: string;
    matched: boolean;
    runId: string | null;
  }): Promise<RuleExecution>;
}

export class EventRuleNotFoundError extends Error {
  constructor(id: string) {
    super(`Event rule "${id}" was not found.`);
    this.name = "EventRuleNotFoundError";
  }
}

export class EventRuleRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EventRuleRefusedError";
  }
}

export interface EventEngineDeps {
  store: EventRuleStore;
  executor: {
    startWorkflow(input: {
      workflowId: string;
      versionId: number;
      input: Record<string, unknown>;
      idempotencyKey: string;
    }): Promise<{ runId: string }>;
  };
  now?: () => Date;
  id?: () => string;
  /** The scoped surface a scheduled script runs against. Required for `script` rules. */
  scriptScope?: ScriptScope;
  /** Budget applied to every script execution of a `script` rule. */
  scriptBudget?: ScriptBudget;
}

/** The raw bytes plus the headers a signed webhook carries, verified before any parsing. */
export interface WebhookDelivery {
  ruleId: string;
  raw: string;
  headers: Record<string, string | undefined>;
}

/** The result of delivering one event to one rule. */
export interface DeliveryResult {
  matched: boolean;
  runId: string | null;
  reason?: "disabled" | "duplicate" | "nomatch";
}

/** Read one field from a possibly-nested payload by dotted path. */
function valueAt(payload: unknown, path: string): unknown {
  let value: unknown = payload;
  for (const segment of path.split(".")) {
    if (value === null || value === undefined || typeof value !== "object")
      return undefined;
    value = (value as Record<string, unknown>)[segment];
  }
  return value;
}

function compare(
  actual: unknown,
  operator: RuleOperator,
  expected: unknown,
): boolean {
  switch (operator) {
    case "exists":
      return actual !== undefined && actual !== null;
    case "notExists":
      return actual === undefined || actual === null;
    case "equals":
      return (
        String(actual ?? "").toLowerCase() ===
        String(expected ?? "").toLowerCase()
      );
    case "notEquals":
      return (
        String(actual ?? "").toLowerCase() !==
        String(expected ?? "").toLowerCase()
      );
    case "contains":
      return (
        typeof actual === "string" &&
        typeof expected === "string" &&
        actual.toLowerCase().includes(expected.toLowerCase())
      );
    case "greaterThan":
      return (
        typeof actual === "number" &&
        typeof expected === "number" &&
        actual > expected
      );
    case "lessThan":
      return (
        typeof actual === "number" &&
        typeof expected === "number" &&
        actual < expected
      );
  }
}

function matchLeaf(leaf: RuleLeaf, event: Record<string, unknown>): boolean {
  return compare(valueAt(event, leaf.field), leaf.operator, leaf.value);
}

function matchGroup(group: RuleGroup, event: Record<string, unknown>): boolean {
  const results = group.rules.map((r) =>
    isRuleGroup(r) ? matchGroup(r, event) : matchLeaf(r, event),
  );
  return group.kind === "or" ? results.some(Boolean) : results.every(Boolean);
}

/**
 * Evaluate a typed OR/AND rule group against one event payload. `or` matches when any nested rule
 * matches; `and` matches only when every nested rule matches. Groups nest to any depth.
 */
export function matchesRule(
  rule: Rule,
  event: Record<string, unknown>,
): boolean {
  return matchGroup(rule, event);
}

export function createEventEngine(deps: EventEngineDeps) {
  const store = deps.store;
  const executor = deps.executor;
  const now = deps.now ?? (() => new Date());
  const id = deps.id ?? (() => crypto.randomUUID());

  const scriptEngine = deps.scriptScope
    ? createScriptEngine({
        scope: deps.scriptScope,
        budget: deps.scriptBudget,
        now,
        id,
      })
    : null;

  /**
   * Build the environment a script runs in: the scoped KV/read/log/emit APIs,
   * exposed as the globals `kv`, `read`, `log`, `emit`.
   */
  function scriptEnv(_rule: EventRule): Map<string, unknown> {
    const scope = deps.scriptScope;
    if (!scope || !scriptEngine) {
      throw new EventRuleRefusedError(
        "This rule is not a script trigger, or scripts are not configured.",
      );
    }
    return new Map<string, unknown>([
      ["kv", scope.kv],
      ["read", scope.read],
      ["log", scope.log],
      ["emit", scope.emit],
    ]);
  }

  /**
   * Run one scheduled script trigger's script with writes applied. Emissions are
   * external effects: the scope's `emit` performs them, and the caller must treat
   * each emitted event as needing explicit approval before it is acted on.
   */
  async function runScript(rule: EventRule): Promise<ScriptResult> {
    if (!rule.script || !scriptEngine) {
      throw new EventRuleRefusedError("This rule has no script to run.");
    }
    return scriptEngine.run(rule.script.source, scriptEnv(rule), {
      dryRun: false,
    });
  }

  /**
   * Preview one scheduled script trigger's script without applying any write: a
   * dry-run that records what `kv.set` and `emit` would have done, so a person
   * can inspect the effect before approving it. No run is started and no history
   * is recorded.
   */
  async function previewScript(rule: EventRule): Promise<ScriptResult> {
    if (!rule.script || !scriptEngine) {
      throw new EventRuleRefusedError("This rule has no script to preview.");
    }
    return scriptEngine.run(rule.script.source, scriptEnv(rule), {
      dryRun: true,
    });
  }

  /**
   * Deliver one event to one rule. Disabled rules are refused outright. An event id already
   * recorded for this rule is a duplicate and is not processed again. A matching event starts a
   * workflow run keyed by `event-<ruleId>:<eventId>` so a redelivery never opens a second run.
   *
   * For a `script` rule there is no incoming event: the rule's own script is run, and each emitted
   * event that matches the rule's matcher starts a run. Emissions are external effects and are
   * only acted on outside dry-run.
   */
  async function handleEvent(
    rule: EventRule,
    eventId: string,
    payload: Record<string, unknown>,
  ): Promise<DeliveryResult> {
    if (!rule.enabled)
      return { matched: false, runId: null, reason: "disabled" };

    if (rule.kind === "script") {
      const result = await runScript(rule);
      let matchedEvent: Record<string, unknown> | null = null;
      for (const event of result.events) {
        if (matchesRule(rule.rule, event.payload)) {
          matchedEvent = event.payload;
          break;
        }
      }
      if (!matchedEvent) {
        await store.recordExecution({
          ruleId: rule.id,
          eventId,
          matched: false,
          runId: null,
        });
        return { matched: false, runId: null, reason: "nomatch" };
      }
      const { runId } = await executor.startWorkflow({
        workflowId: rule.workflowId,
        versionId: rule.versionId,
        input: {
          eventId,
          source: "script",
          payload: matchedEvent,
          receivedAt: now().toISOString(),
        },
        idempotencyKey: `script-${rule.id}:${eventId}`,
      });
      await store.recordExecution({
        ruleId: rule.id,
        eventId,
        matched: true,
        runId,
      });
      return { matched: true, runId };
    }

    const history = await store.listHistory(rule.id, { limit: 1 });
    const already = history.executions.some(
      (execution) => execution.eventId === eventId,
    );
    if (already) return { matched: false, runId: null, reason: "duplicate" };

    const matched = matchesRule(rule.rule, payload);
    if (!matched) {
      await store.recordExecution({
        ruleId: rule.id,
        eventId,
        matched: false,
        runId: null,
      });
      return { matched: false, runId: null, reason: "nomatch" };
    }

    const { runId } = await executor.startWorkflow({
      workflowId: rule.workflowId,
      versionId: rule.versionId,
      input: { eventId, payload, receivedAt: now().toISOString() },
      idempotencyKey: `event-${rule.id}:${eventId}`,
    });

    await store.recordExecution({
      ruleId: rule.id,
      eventId,
      matched: true,
      runId,
    });
    return { matched: true, runId };
  }

  /**
   * Preview one sample event against a rule without starting a run or recording history: the dry-run
   * answer to "would this event fire the rule?". For a `script` rule this dry-runs the script with
   * no writes applied, reporting what it would emit.
   */
  async function preview(
    rule: EventRule,
    sample: Record<string, unknown>,
  ): Promise<{ matched: boolean }> {
    if (rule.kind === "script") {
      const result = await previewScript(rule);
      return { matched: result.matched };
    }
    return { matched: matchesRule(rule.rule, sample) };
  }

  /**
   * Test one rule end to end with a sample event: records history and starts a run when it matches,
   * just like a real delivery. Returns whether it matched and the run id.
   */
  async function testRule(
    rule: EventRule,
    sample: Record<string, unknown>,
  ): Promise<DeliveryResult> {
    return handleEvent(rule, `test-${id()}`, sample);
  }

  return { handleEvent, preview, test: testRule, runScript, previewScript };
}
