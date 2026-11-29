import { describe, expect, test } from "bun:test";
import type { AuditEventInput, AuditStore } from "../src/audit";
import type {
  ExpressionNode,
  ProgramNode,
  ScriptValue,
  StatementNode,
} from "../src/automation/script-engine";
import type { ComputerSeat } from "../src/computer/computer-key";
import { personSeat } from "../src/computer/computer-key";
import {
  ActionRefusedError,
  ComputerUnavailableError,
  createComputerGateway,
  ScriptBudgetExceededError,
  ScriptError,
} from "../src/computer/gateway";
import type { ComputerProvider } from "../src/computer/provider";
import type { RunCodeInput } from "../src/computer/schema";

const actor = {
  id: "user-1",
  email: "member@openbot.test",
  role: "user",
};

function seatOf(personId: string): ComputerSeat {
  return personSeat(personId, "bot-1");
}

function cell(value: ScriptValue): RunCodeInput["code"] {
  return {
    kind: "program",
    body: [{ kind: "return", expression: { kind: "literal", value } }],
  };
}

function assign(name: string, value: ScriptValue): StatementNode {
  return { kind: "assignment", name, expression: { kind: "literal", value } };
}

function kvSet(key: string, value: ScriptValue): StatementNode {
  return {
    kind: "expressionStatement",
    expression: {
      kind: "call",
      callee: {
        kind: "member",
        object: { kind: "identifier", name: "kv" },
        property: "set",
      },
      arguments: [
        { kind: "literal", value: key },
        { kind: "literal", value },
      ],
    },
  };
}

function kvGet(key: string): StatementNode {
  return {
    kind: "return",
    expression: {
      kind: "call",
      callee: {
        kind: "member",
        object: { kind: "identifier", name: "kv" },
        property: "get",
      },
      arguments: [{ kind: "literal", value: key }],
    },
  };
}

function program(...body: StatementNode[]): ProgramNode {
  return { kind: "program", body };
}

function callGlobal(name: string, ...args: ExpressionNode[]): ExpressionNode {
  return {
    kind: "call",
    callee: { kind: "identifier", name },
    arguments: args,
  };
}

function aGateway(policy: {
  mode: "enforce";
  deny: string[];
  allow: string[];
}) {
  const provider: ComputerProvider = {
    name: "test",
    isolation: "per-person",
    locate: async () => "http://127.0.0.1:1",
    status: async () => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: false }),
    reset: async () => ({ cleared: false }),
    list: async () => [],
  };
  const auditStore: AuditStore = {
    insert: async (_event: AuditEventInput) => undefined,
  };
  return createComputerGateway({
    provider,
    auditStore,
    policy: () => policy,
  });
}

describe("the code cell through the computer gateway", () => {
  test("a cell runs and returns its output", async () => {
    const gateway = aGateway({ mode: "enforce", deny: [], allow: ["true"] });
    const result = await gateway.runCode(seatOf("user-1"), actor, {
      code: cell(41),
    });

    expect(result.output).toBe(41);
    expect(result.steps).toBeGreaterThan(0);
    expect(result.writes).toEqual([]);
    expect(result.events).toEqual([]);
  });

  test("state survives across runs on one seat", async () => {
    const gateway = aGateway({ mode: "enforce", deny: [], allow: ["true"] });
    const seat = seatOf("user-1");

    await gateway.runCode(seat, actor, { code: program(kvSet("k", 1)) });
    const result = await gateway.runCode(seat, actor, {
      code: program(kvGet("k")),
    });

    expect(result.output).toBe(1);
  });

  test("another seat cannot read that state", async () => {
    const gateway = aGateway({ mode: "enforce", deny: [], allow: ["true"] });

    await gateway.runCode(seatOf("user-1"), actor, {
      code: program(kvSet("k", 1)),
    });
    const result = await gateway.runCode(seatOf("user-2"), actor, {
      code: program(kvGet("k")),
    });

    expect(result.output).toBeNull();
  });

  test("a cell cannot read: read is not a capability of the cell", async () => {
    const gateway = aGateway({ mode: "enforce", deny: [], allow: ["true"] });

    await expect(
      gateway.runCode(seatOf("user-1"), actor, {
        code: program({
          kind: "expressionStatement",
          expression: callGlobal("read", {
            kind: "literal",
            value: { url: "https://example.test" },
          }),
        }),
      }),
    ).rejects.toBeInstanceOf(ScriptError);
  });

  test("a cell cannot emit: emit is not a capability of the cell", async () => {
    const gateway = aGateway({ mode: "enforce", deny: [], allow: ["true"] });

    await expect(
      gateway.runCode(seatOf("user-1"), actor, {
        code: program({
          kind: "expressionStatement",
          expression: callGlobal("emit", {
            kind: "literal",
            value: { type: "deploy" },
          }),
        }),
      }),
    ).rejects.toBeInstanceOf(ScriptError);
  });

  test("a policy that denies run_code refuses before the cell runs", async () => {
    const gateway = aGateway({
      mode: "enforce",
      deny: ["intent == 'run_code'"],
      allow: [],
    });

    await expect(
      gateway.runCode(seatOf("user-1"), actor, { code: cell(1) }),
    ).rejects.toBeInstanceOf(ActionRefusedError);
  });

  test("a cell that breaches its step budget is refused", async () => {
    const gateway = aGateway({ mode: "enforce", deny: [], allow: ["true"] });

    await expect(
      gateway.runCode(seatOf("user-1"), actor, {
        code: program(assign("a", 1), assign("b", 2)),
        budget: { maxSteps: 1 },
      }),
    ).rejects.toBeInstanceOf(ScriptBudgetExceededError);
  });

  test("a navigation is refused when the located computer address is not permitted", async () => {
    const provider: ComputerProvider = {
      name: "test",
      isolation: "per-person",
      locate: async () => "http://169.254.169.254/latest/meta-data/",
      status: async () => ({ botId: "bot-1", state: "ready" }),
      stop: async () => ({ wasRunning: false }),
      reset: async () => ({ cleared: false }),
      list: async () => [],
    };
    const auditStore: AuditStore = {
      insert: async (_event: AuditEventInput) => undefined,
    };
    const gateway = createComputerGateway({
      provider,
      auditStore,
      policy: () => ({ mode: "enforce", deny: [], allow: ["true"] }),
    });

    await expect(
      gateway.navigate(seatOf("user-1"), actor, "http://example.test/"),
    ).rejects.toBeInstanceOf(ComputerUnavailableError);
  });
});
