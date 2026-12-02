import { describe, expect, test } from "bun:test";
import {
  createEventEngine,
  type EventRule,
  EventRuleNotFoundError,
  type EventRuleStore,
  type RuleExecution,
} from "../src/automation/event-rule";
import {
  type BinaryNode,
  type BlockNode,
  createScriptEngine,
  type ExpressionNode,
  type ProgramNode,
  type ScriptBudget,
  ScriptBudgetExceededError,
  ScriptError,
  type ScriptScope,
  type ScriptValue,
  type StatementNode,
} from "../src/automation/script-engine";
import {
  createTtlKvStore,
  ScriptCancelledError,
} from "../src/computer/gateway";

function lit(value: ScriptValue): ExpressionNode {
  return { kind: "literal", value };
}

function ident(name: string): ExpressionNode {
  return { kind: "identifier", name };
}

function assign(name: string, expression: ExpressionNode): StatementNode {
  return { kind: "assignment", name, expression };
}

function expr(expression: ExpressionNode): StatementNode {
  return { kind: "expressionStatement", expression };
}

function block(...statements: StatementNode[]): BlockNode {
  return { kind: "block", body: statements };
}

function iff(
  test: ExpressionNode,
  consequent: BlockNode,
  alternate?: BlockNode,
): StatementNode {
  return { kind: "if", test, consequent, ...(alternate ? { alternate } : {}) };
}

function ret(expression?: ExpressionNode): StatementNode {
  return { kind: "return", ...(expression ? { expression } : {}) };
}

function call(
  callee: ExpressionNode,
  ...arguments_: ExpressionNode[]
): ExpressionNode {
  return { kind: "call", callee, arguments: arguments_ };
}

function member(object: ExpressionNode, property: string): ExpressionNode {
  return { kind: "member", object, property };
}

function bin(
  left: ExpressionNode,
  operator: BinaryNode["operator"],
  right: ExpressionNode,
): ExpressionNode {
  return { kind: "binary", operator, left, right };
}

function unary(operator: "!" | "-", argument: ExpressionNode): ExpressionNode {
  return { kind: "unary", operator, argument };
}

function program(...statements: StatementNode[]): ProgramNode {
  return { kind: "program", body: statements };
}

function makeScope() {
  const kv = new Map<string, ScriptValue>();
  const logs: string[] = [];
  const emitted: Array<{ id: string; payload: Record<string, ScriptValue> }> =
    [];
  const scope: ScriptScope = {
    kv: {
      get: (key) => kv.get(key),
      set: (key, value) => {
        const previous = kv.get(key);
        kv.set(key, value);
        return previous;
      },
    },
    read: async ({ url }) => ({ url, fetched: true }),
    log: (message) => logs.push(message),
    emit: (payload) =>
      emitted.push({ id: `ev-${emitted.length + 1}`, payload }),
  };
  return { scope, kv, logs, emitted };
}

function engineWith(scope: ScriptScope, budget?: ScriptBudget) {
  return createScriptEngine({
    scope,
    budget,
    now: () => new Date("2026-11-27T00:00:00Z"),
    id: () => "id-1",
  });
}

describe("createScriptEngine - execution", () => {
  test("an explicit return is the script output", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    const result = await engine.run(program(ret(lit(7))), new Map());
    expect(result.output).toBe(7);
    expect(result.steps).toBeGreaterThan(0);
    expect(result.dryRun).toBe(false);
    expect(result.events).toEqual([]);
    expect(result.writes).toEqual([]);
  });

  test("assignment then returned reference", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    const result = await engine.run(
      program(assign("x", lit(10)), ret(ident("x"))),
      new Map(),
    );
    expect(result.output).toBe(10);
  });

  test("if runs the consequent when truthy", async () => {
    const { scope, emitted } = makeScope();
    const engine = engineWith(scope);
    const result = await engine.run(
      program(
        iff(
          bin(lit(1), "==", lit(1)),
          block(expr(call(ident("emit"), lit({ type: "deploy" })))),
        ),
      ),
      new Map([["emit", scope.emit]]),
    );
    expect(result.matched).toBe(true);
    expect(emitted).toHaveLength(1);
  });

  test("if skips the consequent when falsy", async () => {
    const { scope, emitted } = makeScope();
    const engine = engineWith(scope);
    const result = await engine.run(
      program(
        iff(
          bin(lit(1), "==", lit(2)),
          block(expr(call(ident("emit"), lit({})))),
        ),
      ),
      new Map([["emit", scope.emit]]),
    );
    expect(result.matched).toBe(false);
    expect(emitted).toHaveLength(0);
  });

  test("binary operators", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    expect(
      (await engine.run(program(ret(bin(lit(2), "+", lit(3)))), new Map()))
        .output,
    ).toBe(5);
    expect(
      (await engine.run(program(ret(bin(lit(10), "/", lit(4)))), new Map()))
        .output,
    ).toBe(2.5);
    expect(
      (await engine.run(program(ret(bin(lit(1), "<", lit(2)))), new Map()))
        .output,
    ).toBe(true);
    expect(
      (await engine.run(program(ret(bin(lit(1), "&&", lit(0)))), new Map()))
        .output,
    ).toBe(0);
    expect(
      (await engine.run(program(ret(bin(lit(1), "||", lit(0)))), new Map()))
        .output,
    ).toBe(1);
  });

  test("unary operators", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    expect(
      (await engine.run(program(ret(unary("!", lit(false)))), new Map()))
        .output,
    ).toBe(true);
    expect(
      (await engine.run(program(ret(unary("-", lit(5)))), new Map())).output,
    ).toBe(-5);
  });

  test("member access", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    const result = await engine.run(
      program(
        assign("obj", lit({ a: { b: 3 } } as ScriptValue)),
        ret(member(member(ident("obj"), "a"), "b")),
      ),
      new Map(),
    );
    expect(result.output).toBe(3);
  });
});

describe("createScriptEngine - scoped KV and read APIs", () => {
  test("kv.set then kv.get round-trips within one script", async () => {
    const { scope, kv } = makeScope();
    const engine = engineWith(scope);
    await engine.run(
      program(
        expr(call(member(ident("kv"), "set"), lit("key"), lit(42))),
        expr(call(member(ident("kv"), "get"), lit("key"))),
      ),
      new Map([["kv", scope.kv]]),
    );
    expect(kv.get("key")).toBe(42);
  });

  test("kv.get of an absent key returns null", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    const result = await engine.run(
      program(ret(call(member(ident("kv"), "get"), lit("missing")))),
      new Map([["kv", scope.kv]]),
    );
    expect(result.output).toBeNull();
  });

  test("read is read-only and returns the injected value", async () => {
    const readValues = new Map<string, unknown>([
      ["https://example.test/data", { ok: true }],
    ]);
    const scope: ScriptScope = {
      kv: { get: () => undefined, set: () => undefined },
      read: async ({ url }) =>
        (readValues.get(url) ?? null) as ScriptValue | null,
      log: () => {},
      emit: () => {},
    };
    const engine = engineWith(scope);
    const result = await engine.run(
      program(
        assign(
          "data",
          call(
            ident("read"),
            lit({ url: "https://example.test/data" } as ScriptValue),
          ),
        ),
        ret(ident("data")),
      ),
      new Map([["read", scope.read]]),
    );
    expect(result.output).toMatchObject({ ok: true });
  });
});

describe("createScriptEngine - emit is an external effect", () => {
  test("emit records an event and the script matches", async () => {
    const { scope, emitted } = makeScope();
    const engine = engineWith(scope);
    const result = await engine.run(
      program(expr(call(ident("emit"), lit({ type: "deploy" })))),
      new Map([["emit", scope.emit]]),
    );
    expect(result.matched).toBe(true);
    expect(result.events).toHaveLength(1);
    expect(result.events[0]!.payload).toMatchObject({ type: "deploy" });
    expect(emitted).toHaveLength(1);
  });
});

describe("createScriptEngine - dry run applies no writes", () => {
  test("kv.set is recorded but not applied in dry run", async () => {
    const { scope, kv } = makeScope();
    const engine = engineWith(scope);
    const result = await engine.run(
      program(expr(call(member(ident("kv"), "set"), lit("k"), lit(1)))),
      new Map([["kv", scope.kv]]),
      { dryRun: true },
    );
    expect(result.dryRun).toBe(true);
    expect(result.writes).toEqual([{ key: "k", value: 1 }]);
    expect(result.events).toEqual([]);
    expect(kv.get("k")).toBeUndefined();
  });

  test("emit is recorded but not performed in dry run", async () => {
    const { scope, emitted } = makeScope();
    const engine = engineWith(scope);
    const result = await engine.run(
      program(expr(call(ident("emit"), lit({ type: "x" })))),
      new Map([["emit", scope.emit]]),
      { dryRun: true },
    );
    expect(result.dryRun).toBe(true);
    expect(result.events).toHaveLength(1);
    expect(result.writes).toEqual([]);
    expect(emitted).toHaveLength(0);
  });
});

describe("createScriptEngine - budget bounds", () => {
  test("maxSteps refuses a script that runs too long", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope, { maxSteps: 1 });
    await expect(
      engine.run(program(assign("a", lit(1))), new Map()),
    ).rejects.toBeInstanceOf(ScriptBudgetExceededError);
  });

  test("a script within the step budget completes", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope, { maxSteps: 1000 });
    const result = await engine.run(
      program(assign("a", lit(1)), ret(ident("a"))),
      new Map(),
    );
    expect(result.output).toBe(1);
  });

  test("maxPayloadBytes refuses an oversized emit", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope, { maxPayloadBytes: 10 });
    const big = { data: "x".repeat(1000) } as ScriptValue;
    await expect(
      engine.run(
        program(expr(call(ident("emit"), lit(big)))),
        new Map([["emit", scope.emit]]),
      ),
    ).rejects.toBeInstanceOf(ScriptBudgetExceededError);
  });

  test("budget breach names the breached cap", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope, { maxSteps: 1 });
    try {
      await engine.run(program(assign("a", lit(1))), new Map());
    } catch (error) {
      expect(error).toBeInstanceOf(ScriptBudgetExceededError);
      const refused = error as ScriptBudgetExceededError;
      expect(refused.breached).toContain("steps");
      return;
    }
    throw new Error("expected ScriptBudgetExceededError");
  });
});

describe("createScriptEngine - errors", () => {
  test("referencing an unknown name is refused", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    await expect(
      engine.run(program(expr(ident("nope"))), new Map()),
    ).rejects.toBeInstanceOf(ScriptError);
  });

  test("calling a non-function is refused", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    await expect(
      engine.run(program(expr(call(lit(5)))), new Map()),
    ).rejects.toBeInstanceOf(ScriptError);
  });

  test("kv.get with a non-string key is refused", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    await expect(
      engine.run(
        program(expr(call(member(ident("kv"), "get"), lit(5)))),
        new Map([["kv", scope.kv]]),
      ),
    ).rejects.toBeInstanceOf(ScriptError);
  });

  test("emit with a non-object payload is refused", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    await expect(
      engine.run(
        program(expr(call(ident("emit"), lit(5)))),
        new Map([["emit", scope.emit]]),
      ),
    ).rejects.toBeInstanceOf(ScriptError);
  });

  test("a statement kind the interpreter does not know is refused", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    await expect(
      engine.run(
        program({ kind: "nope", body: [] } as unknown as StatementNode),
        new Map(),
      ),
    ).rejects.toBeInstanceOf(ScriptError);
  });

  test("an expression kind the interpreter does not know is refused", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    await expect(
      engine.run(
        program(expr({ kind: "nope" } as unknown as ExpressionNode)),
        new Map(),
      ),
    ).rejects.toBeInstanceOf(ScriptError);
  });
});

describe("createEventEngine - script triggers", () => {
  function makeRule(overrides: Partial<EventRule> = {}): EventRule {
    return {
      id: "rule_script",
      ownerUserId: "owner_1",
      workflowId: "wf_1",
      versionId: 1,
      rule: { kind: "and", rules: [] },
      kind: "script",
      secret: null,
      cursor: null,
      enabled: true,
      createdAt: new Date("2026-11-26T12:00:00Z"),
      updatedAt: new Date("2026-11-26T12:00:00Z"),
      ...overrides,
    };
  }

  function fakeStore(): EventRuleStore {
    const executions: RuleExecution[] = [];
    return {
      async list() {
        return [];
      },
      async get() {
        return null;
      },
      async create() {
        throw new EventRuleNotFoundError("rule");
      },
      async update() {
        throw new EventRuleNotFoundError("rule");
      },
      async setEnabled() {
        throw new EventRuleNotFoundError("rule");
      },
      async remove() {},
      async setCursor() {},
      async listHistory() {
        return { executions: [], nextCursor: null };
      },
      async recordExecution(input: {
        ruleId: string;
        eventId: string;
        matched: boolean;
        runId: string | null;
      }) {
        const execution: RuleExecution = {
          id: "exec-1",
          ...input,
          createdAt: new Date(),
        };
        executions.push(execution);
        return execution;
      },
    };
  }

  function fakeExecutor() {
    const runs: Array<{
      id: string;
      input: unknown;
      idempotencyKey: string;
    }> = [];
    return {
      runs,
      async startWorkflow(input: {
        input: Record<string, unknown>;
        idempotencyKey: string;
      }) {
        const id = `run-${runs.length + 1}`;
        runs.push({
          id,
          input: input.input,
          idempotencyKey: input.idempotencyKey,
        });
        return { runId: id };
      },
    };
  }

  test("preview dry-runs a script rule: matched, no run, no history", async () => {
    const store = fakeStore();
    const executor = fakeExecutor();
    const emitted: Array<{ payload: Record<string, unknown> }> = [];
    const scope: ScriptScope = {
      kv: { get: () => undefined, set: () => undefined },
      read: async () => ({}),
      log: () => {},
      emit: (payload) => emitted.push({ payload }),
    };
    const { preview } = createEventEngine({
      store,
      executor,
      scriptScope: scope,
    });
    const rule = makeRule({
      script: {
        source: program(expr(call(ident("emit"), lit({ type: "deploy" })))),
      },
    });
    const result = await preview(rule, {});
    expect(result.matched).toBe(true);
    expect(executor.runs).toHaveLength(0);
    // A real delivery still sees the event as new: preview records nothing.
    const { handleEvent } = createEventEngine({
      store,
      executor,
      scriptScope: scope,
    });
    const delivery = await handleEvent(rule, "ev_1", {});
    expect(delivery.reason).not.toBe("duplicate");
  });

  test("handleEvent runs the script and starts a run when an emission matches", async () => {
    const store = fakeStore();
    const executor = fakeExecutor();
    const scope: ScriptScope = {
      kv: { get: () => undefined, set: () => undefined },
      read: async () => ({}),
      log: () => {},
      emit: (_payload) => {},
    };
    const { handleEvent } = createEventEngine({
      store,
      executor,
      scriptScope: scope,
    });
    const rule = makeRule({
      script: {
        source: program(expr(call(ident("emit"), lit({ type: "deploy" })))),
      },
    });
    const result = await handleEvent(rule, "ev_1", {});
    expect(result.matched).toBe(true);
    expect(result.runId).toBe("run-1");
    expect(executor.runs[0]!.idempotencyKey).toBe("script-rule_script:ev_1");
  });

  test("handleEvent for a script rule returns nomatch when nothing emits or matches", async () => {
    const store = fakeStore();
    const executor = fakeExecutor();
    const scope: ScriptScope = {
      kv: { get: () => undefined, set: () => undefined },
      read: async () => ({}),
      log: () => {},
      emit: (_payload) => {},
    };
    const { handleEvent } = createEventEngine({
      store,
      executor,
      scriptScope: scope,
    });
    const rule = makeRule({
      script: { source: program(expr(lit(1))) },
    });
    const result = await handleEvent(rule, "ev_1", {});
    expect(result.matched).toBe(false);
    expect(result.runId).toBeNull();
    expect(result.reason).toBe("nomatch");
  });

  test("a disabled script rule is refused", async () => {
    const store = fakeStore();
    const executor = fakeExecutor();
    const scope: ScriptScope = {
      kv: { get: () => undefined, set: () => undefined },
      read: async () => ({}),
      log: () => {},
      emit: (_payload) => {},
    };
    const { handleEvent } = createEventEngine({
      store,
      executor,
      scriptScope: scope,
    });
    const rule = makeRule({ enabled: false });
    const result = await handleEvent(rule, "ev_1", {});
    expect(result.matched).toBe(false);
    expect(result.runId).toBeNull();
    expect(result.reason).toBe("disabled");
    expect(executor.runs).toHaveLength(0);
  });
});

describe("createScriptEngine - cancellation", () => {
  test("a signal already aborted before the run refuses to start", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    const controller = new AbortController();
    controller.abort();
    await expect(
      engine.run(program(ret(lit(1))), new Map(), {
        signal: controller.signal,
      }),
    ).rejects.toBeInstanceOf(ScriptCancelledError);
  });

  test("a stop mid-run cancels the script", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    const code = program(
      ...Array.from({ length: 50 }, (_unused, index) =>
        assign(`x${index}`, lit(index)),
      ),
      ret(ident("x49")),
    );
    const controller = new AbortController();
    const started = engine.run(code, new Map(), { signal: controller.signal });
    setTimeout(() => controller.abort(), 0);
    await expect(started).rejects.toBeInstanceOf(ScriptCancelledError);
  });

  test("a script that finishes before the stop lands is not cancelled", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    const controller = new AbortController();
    const result = await engine.run(program(ret(lit(7))), new Map(), {
      signal: controller.signal,
    });
    expect(result.output).toBe(7);
    controller.abort();
  });
});

describe("createTtlKvStore - scoped state TTL", () => {
  function clockStore(defaultTtlMs?: number) {
    let now = 0;
    return {
      store: createTtlKvStore({ now: () => now, defaultTtlMs }),
      tick: (ms: number) => {
        now += ms;
      },
    };
  }

  test("entries expire after their time-to-live and are evicted on get", () => {
    const { store, tick } = clockStore(100);
    store.set("a", 1);
    tick(50);
    expect(store.get("a")).toBe(1);
    tick(60);
    expect(store.get("a")).toBeUndefined();
  });

  test("an entry set with no ttl under a store with no default never expires", () => {
    const { store, tick } = clockStore();
    store.set("a", 1);
    tick(10_000);
    expect(store.get("a")).toBe(1);
  });

  test("an explicit ttlMs overrides the store default", () => {
    const { store, tick } = clockStore(1000);
    store.set("a", 1, { ttlMs: 50 });
    tick(100);
    expect(store.get("a")).toBeUndefined();
  });

  test("set returns the previous unexpired value, and undefined for an expired one", () => {
    const { store, tick } = clockStore(50);
    store.set("a", 1);
    expect(store.set("a", 2)).toBe(1);
    expect(store.get("a")).toBe(2);
    tick(100);
    expect(store.set("a", 3)).toBeUndefined();
    expect(store.get("a")).toBe(3);
  });

  test("a missing key returns undefined", () => {
    const { store } = clockStore();
    expect(store.get("missing")).toBeUndefined();
  });
});

describe("adversarial sandbox - no escape from the cell", () => {
  test("a script cannot reach require, process or globalThis", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    for (const name of [
      "require",
      "process",
      "globalThis",
      "Function",
      "eval",
    ]) {
      await expect(
        engine.run(program(expr(ident(name))), new Map()),
      ).rejects.toBeInstanceOf(ScriptError);
    }
  });

  test("a script cannot call a built-in it was not given", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    await expect(
      engine.run(program(expr(call(ident("setTimeout"), lit(1)))), new Map()),
    ).rejects.toBeInstanceOf(ScriptError);
  });

  test("member access on a plain object yields no callable constructor", async () => {
    const { scope } = makeScope();
    const engine = engineWith(scope);
    const result = await engine.run(
      program(ret(member(lit({ a: 1 } as ScriptValue), "constructor"))),
      new Map(),
    );
    expect(result.output).toBeNull();
  });
});
