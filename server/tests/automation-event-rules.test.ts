import { describe, expect, test } from "bun:test";
import {
  createEventEngine,
  type EventRule,
  EventRuleNotFoundError,
  EventRuleRefusedError,
  matchesRule,
  type Rule,
  type RuleExecution,
  type RuleLeaf,
} from "../src/automation/event-rule";
import { verifyWebhookDelivery } from "../src/automation/webhook";

function leaf(
  field: string,
  operator: RuleLeaf["operator"],
  value: unknown,
): RuleLeaf {
  return { field, operator, value };
}

function group(kind: Rule["kind"], ...rules: Array<RuleLeaf | Rule>): Rule {
  return { kind, rules };
}

function makeRule(overrides: Partial<EventRule> = {}): EventRule {
  return {
    id: "rule_1",
    ownerUserId: "owner_1",
    workflowId: "wf_1",
    versionId: 1,
    rule: group("or", leaf("data.team", "equals", "ENG")),
    kind: "webhook",
    secret: `whsec_${Buffer.from("secret").toString("base64")}`,
    cursor: null,
    enabled: true,
    createdAt: new Date("2026-11-26T12:00:00Z"),
    updatedAt: new Date("2026-11-26T12:00:00Z"),
    ...overrides,
  };
}

function fakeStore(): {
  rules: Map<string, EventRule>;
  history: Map<
    string,
    Array<{ eventId: string; matched: boolean; runId: string | null }>
  >;
  list: (ownerUserId: string) => Promise<EventRule[]>;
  get: (ownerUserId: string, id: string) => Promise<EventRule | null>;
  create: (ownerUserId: string, input: unknown) => Promise<EventRule>;
  update: (
    ownerUserId: string,
    id: string,
    input: unknown,
  ) => Promise<EventRule>;
  setEnabled: (
    ownerUserId: string,
    id: string,
    enabled: boolean,
  ) => Promise<EventRule>;
  remove: (ownerUserId: string, id: string) => Promise<void>;
  setCursor: (id: string, cursor: string | null) => Promise<void>;
  listHistory: (
    ruleId: string,
    options?: { cursor?: string | null; limit?: number },
  ) => Promise<{ executions: RuleExecution[]; nextCursor: string | null }>;
  recordExecution: (input: {
    ruleId: string;
    eventId: string;
    matched: boolean;
    runId: string | null;
  }) => Promise<{
    id: string;
    ruleId: string;
    eventId: string;
    matched: boolean;
    runId: string | null;
    createdAt: Date;
  }>;
} {
  const rules = new Map<string, EventRule>();
  const history = new Map<
    string,
    Array<{ eventId: string; matched: boolean; runId: string | null }>
  >();
  let sequence = 0;
  return {
    rules,
    history,
    async list(ownerUserId) {
      return [...rules.values()].filter(
        (rule) => rule.ownerUserId === ownerUserId,
      );
    },
    async get(ownerUserId, id) {
      const rule = rules.get(id);
      if (!rule || rule.ownerUserId !== ownerUserId) return null;
      return rule;
    },
    async create(ownerUserId, input) {
      const rule: EventRule = {
        id: `rule-${++sequence}`,
        ownerUserId,
        workflowId: (input as { workflowId: string }).workflowId,
        versionId: (input as { versionId: number }).versionId,
        rule: (input as { rule: Rule }).rule,
        kind: (input as { kind: "webhook" | "poll" }).kind,
        secret: null,
        cursor: null,
        enabled: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      rules.set(rule.id, rule);
      return rule;
    },
    async update(ownerUserId, id, input) {
      const rule = rules.get(id);
      if (!rule || rule.ownerUserId !== ownerUserId)
        throw new EventRuleNotFoundError(id);
      const next: EventRule = {
        ...rule,
        ...((input as { rule?: Rule }).rule !== undefined
          ? { rule: (input as { rule: Rule }).rule }
          : {}),
        ...((input as { kind?: "webhook" | "poll" }).kind !== undefined
          ? { kind: (input as { kind: "webhook" | "poll" }).kind }
          : {}),
        updatedAt: new Date(),
      };
      rules.set(id, next);
      return next;
    },
    async setEnabled(ownerUserId, id, enabled) {
      const rule = rules.get(id);
      if (!rule || rule.ownerUserId !== ownerUserId)
        throw new EventRuleNotFoundError(id);
      const next = { ...rule, enabled, updatedAt: new Date() };
      rules.set(id, next);
      return next;
    },
    async remove(ownerUserId, id) {
      const rule = rules.get(id);
      if (!rule || rule.ownerUserId !== ownerUserId)
        throw new EventRuleNotFoundError(id);
      rules.delete(id);
      history.delete(id);
    },
    async setCursor() {},
    async listHistory(ruleId, options = {}) {
      const rows = (history.get(ruleId) ?? []).slice();
      const limit = options.limit ?? 50;
      const page = rows.slice(0, limit);
      return {
        executions: page.map((row) => ({
          id: `exec-${++sequence}`,
          ruleId,
          eventId: row.eventId,
          matched: row.matched,
          runId: row.runId,
          createdAt: new Date(),
        })),
        nextCursor: rows.length > limit ? "more" : null,
      };
    },
    async recordExecution(input) {
      const rows = history.get(input.ruleId) ?? [];
      rows.unshift({
        eventId: input.eventId,
        matched: input.matched,
        runId: input.runId,
      });
      history.set(input.ruleId, rows);
      return {
        id: `exec-${++sequence}`,
        ruleId: input.ruleId,
        eventId: input.eventId,
        matched: input.matched,
        runId: input.runId,
        createdAt: new Date(),
      };
    },
  };
}

function fakeExecutor() {
  const runs: Array<{ id: string; input: unknown }> = [];
  return {
    runs,
    async startWorkflow(input: { input: Record<string, unknown> }) {
      const id = `run-${runs.length + 1}`;
      runs.push({ id, input: input.input });
      return { runId: id };
    },
  };
}

describe("matchesRule - typed OR/AND rule groups", () => {
  test("a single equals leaf matches the field", () => {
    expect(
      matchesRule(group("and", leaf("data.team", "equals", "ENG")), {
        data: { team: "ENG" },
      }),
    ).toBe(true);
    expect(
      matchesRule(group("and", leaf("data.team", "equals", "ENG")), {
        data: { team: "sales" },
      }),
    ).toBe(false);
  });

  test("notExists matches a missing field", () => {
    expect(
      matchesRule(group("and", leaf("data.missing", "notExists", null)), {
        data: {},
      }),
    ).toBe(true);
    expect(
      matchesRule(group("and", leaf("data.team", "notExists", null)), {
        data: { team: "ENG" },
      }),
    ).toBe(false);
  });

  test("contains matches a substring, case-insensitive", () => {
    expect(
      matchesRule(group("and", leaf("data.title", "contains", "bug")), {
        data: { title: "Critical Bug" },
      }),
    ).toBe(true);
    expect(
      matchesRule(group("and", leaf("data.title", "contains", "feature")), {
        data: { title: "Critical Bug" },
      }),
    ).toBe(false);
  });

  test("greaterThan and lessThan compare numbers", () => {
    expect(
      matchesRule(group("and", leaf("data.severity", "greaterThan", 5)), {
        data: { severity: 9 },
      }),
    ).toBe(true);
    expect(
      matchesRule(group("and", leaf("data.severity", "greaterThan", 5)), {
        data: { severity: 3 },
      }),
    ).toBe(false);
    expect(
      matchesRule(group("and", leaf("data.severity", "lessThan", 5)), {
        data: { severity: 3 },
      }),
    ).toBe(true);
  });

  test("and requires every nested rule to match", () => {
    const rule = group(
      "and",
      leaf("data.team", "equals", "ENG"),
      leaf("data.severity", "greaterThan", 5),
    );
    expect(matchesRule(rule, { data: { team: "ENG", severity: 9 } })).toBe(
      true,
    );
    expect(matchesRule(rule, { data: { team: "ENG", severity: 3 } })).toBe(
      false,
    );
    expect(matchesRule(rule, { data: { team: "sales", severity: 9 } })).toBe(
      false,
    );
  });

  test("or matches when any nested rule matches", () => {
    const rule = group(
      "or",
      leaf("data.team", "equals", "ENG"),
      leaf("data.team", "equals", "sales"),
    );
    expect(matchesRule(rule, { data: { team: "ENG" } })).toBe(true);
    expect(matchesRule(rule, { data: { team: "sales" } })).toBe(true);
    expect(matchesRule(rule, { data: { team: "hr" } })).toBe(false);
  });

  test("groups nest to any depth: (a OR b) AND c", () => {
    const rule = group(
      "and",
      group(
        "or",
        leaf("data.team", "equals", "ENG"),
        leaf("data.team", "equals", "sales"),
      ),
      leaf("data.severity", "greaterThan", 5),
    );
    expect(matchesRule(rule, { data: { team: "ENG", severity: 9 } })).toBe(
      true,
    );
    expect(matchesRule(rule, { data: { team: "hr", severity: 9 } })).toBe(
      false,
    );
    expect(matchesRule(rule, { data: { team: "ENG", severity: 2 } })).toBe(
      false,
    );
  });
});

describe("createEventEngine - handleEvent", () => {
  test("a disabled rule is refused and starts no run", async () => {
    const store = fakeStore();
    const executor = fakeExecutor();
    const { handleEvent } = createEventEngine({ store, executor });
    const rule = makeRule({ enabled: false });
    const result = await handleEvent(rule, "ev_1", { data: { team: "ENG" } });
    expect(result.matched).toBe(false);
    expect(result.runId).toBeNull();
    expect(result.reason).toBe("disabled");
    expect(executor.runs).toHaveLength(0);
  });

  test("a matching event starts a run keyed by rule and event id", async () => {
    const store = fakeStore();
    const executor = fakeExecutor();
    const { handleEvent } = createEventEngine({ store, executor });
    const rule = makeRule();
    const result = await handleEvent(rule, "ev_1", { data: { team: "ENG" } });
    expect(result.matched).toBe(true);
    expect(result.runId).toBe("run-1");
    expect(executor.runs).toHaveLength(1);
    expect(executor.runs[0].input).toMatchObject({ eventId: "ev_1" });
  });

  test("a non-matching event records history and starts no run", async () => {
    const store = fakeStore();
    const executor = fakeExecutor();
    const { handleEvent } = createEventEngine({ store, executor });
    const rule = makeRule();
    const result = await handleEvent(rule, "ev_1", { data: { team: "hr" } });
    expect(result.matched).toBe(false);
    expect(result.runId).toBeNull();
    expect(result.reason).toBe("nomatch");
    expect(executor.runs).toHaveLength(0);
  });

  test("the same event id is deduplicated and never starts a second run", async () => {
    const store = fakeStore();
    const executor = fakeExecutor();
    const { handleEvent } = createEventEngine({ store, executor });
    const rule = makeRule();
    await handleEvent(rule, "ev_1", { data: { team: "ENG" } });
    const result = await handleEvent(rule, "ev_1", { data: { team: "ENG" } });
    expect(result.matched).toBe(false);
    expect(result.reason).toBe("duplicate");
    expect(executor.runs).toHaveLength(1);
  });

  test("a different event id for the same rule starts another run", async () => {
    const store = fakeStore();
    const executor = fakeExecutor();
    const { handleEvent } = createEventEngine({ store, executor });
    const rule = makeRule();
    await handleEvent(rule, "ev_1", { data: { team: "ENG" } });
    await handleEvent(rule, "ev_2", { data: { team: "ENG" } });
    expect(executor.runs).toHaveLength(2);
  });
});

describe("createEventEngine - preview and test", () => {
  test("preview is a dry run: matches but starts no run and records no history", async () => {
    const store = fakeStore();
    const executor = fakeExecutor();
    const { preview, handleEvent } = createEventEngine({ store, executor });
    const rule = makeRule();
    const result = await preview(rule, { data: { team: "ENG" } });
    expect(result.matched).toBe(true);
    expect(executor.runs).toHaveLength(0);
    // History untouched: a subsequent real delivery still sees the event as new.
    const real = await handleEvent(rule, "ev_1", { data: { team: "ENG" } });
    expect(real.reason).not.toBe("duplicate");
  });

  test("test runs end to end like a real delivery", async () => {
    const store = fakeStore();
    const executor = fakeExecutor();
    const { test } = createEventEngine({ store, executor });
    const rule = makeRule();
    const result = await test(rule, { data: { team: "ENG" } });
    expect(result.matched).toBe(true);
    expect(result.runId).toBe("run-1");
    expect(executor.runs).toHaveLength(1);
  });
});

describe("verifyWebhookDelivery - signed webhooks", () => {
  const secret = `whsec_${Buffer.from("test-secret").toString("base64")}`;

  test("a valid standard webhook signature passes", async () => {
    const id = "wh_1";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const body = JSON.stringify({
      type: "issue.opened",
      data: { team: "ENG" },
    });
    const crypto = await import("node:crypto");
    const key = Buffer.from(secret.slice(6), "base64");
    const signature = crypto
      .createHmac("sha256", key)
      .update(`${id}.${timestamp}.${body}`, "utf8")
      .digest("base64");
    const result = verifyWebhookDelivery(secret, body, {
      "webhook-id": id,
      "webhook-timestamp": timestamp,
      "webhook-signature": `v1,${signature}`,
    });
    expect(result.ok).toBe(true);
    expect(result.eventId).toBe(id);
  });

  test("a bearer authorization passes", () => {
    const result = verifyWebhookDelivery(secret, "{}", {
      authorization: `Bearer ${secret}`,
    });
    expect(result.ok).toBe(true);
  });

  test("no signature header is refused", () => {
    const result = verifyWebhookDelivery(secret, "{}", {});
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("No webhook-signature or Authorization header.");
  });

  test("a bad signature is refused", () => {
    const result = verifyWebhookDelivery(secret, "{}", {
      "webhook-id": "wh_1",
      "webhook-timestamp": String(Math.floor(Date.now() / 1000)),
      "webhook-signature": "v1,AAAA",
    });
    expect(result.ok).toBe(false);
    expect(result.reason).toBe("Invalid signature.");
  });

  test("a null secret is refused", () => {
    const result = verifyWebhookDelivery(null, "{}", {});
    expect(result.ok).toBe(false);
  });
});

describe("EventRuleRefusedError and EventRuleNotFoundError", () => {
  test("not found carries a 404-mappable name", () => {
    const error = new EventRuleNotFoundError("nope");
    expect(error.name).toBe("EventRuleNotFoundError");
  });
  test("refused carries a 400-mappable name", () => {
    const error = new EventRuleRefusedError("bad rule");
    expect(error.name).toBe("EventRuleRefusedError");
  });
});
