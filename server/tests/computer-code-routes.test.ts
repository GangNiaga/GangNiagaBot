import { afterEach, describe, expect, test } from "bun:test";
import type { MiddlewareHandler } from "hono";
import type { AppVariables, AuthenticatedActor } from "../src/auth/guards";
import type { ProgramNode } from "../src/automation/script-engine";
import { personSeat } from "../src/computer/computer-key";
import type { ComputerGateway } from "../src/computer/gateway";
import {
  ActionRefusedError,
  ScriptBudgetExceededError,
  ScriptCancelledError,
} from "../src/computer/gateway";
import type { PolicyStore } from "../src/computer/policy-store";
import { createComputerRoutes } from "../src/computer/routes";
import type { RunCodeInput, RunCodeResult } from "../src/computer/schema";

const member: AuthenticatedActor = {
  id: "user-1",
  email: "member@openbot.test",
  role: "user",
};

function asActor(): MiddlewareHandler<{ Variables: AppVariables }> {
  return async (context, next) => {
    context.set("actor", member);
    await next();
  };
}

function appFor(
  gateway: ComputerGateway,
  canUseBot: (
    actor: AuthenticatedActor,
    botId: string,
  ) => Promise<boolean> = async () => true,
) {
  return createComputerRoutes(gateway, {} as PolicyStore, asActor(), canUseBot);
}

function gatewayWith(
  runCode: (input: {
    code: unknown;
    budget?: unknown;
  }) => Promise<RunCodeResult>,
): ComputerGateway {
  const gateway = {
    seatFor: async (_botId: string, _personId: string) =>
      personSeat("user-1", "bot-1"),
    runCode: (
      _seat: unknown,
      _actor: unknown,
      input: { code: unknown; budget?: unknown },
    ) => runCode(input),
  } as unknown as ComputerGateway;
  return gateway;
}

function cell(value: unknown): ProgramNode {
  return {
    kind: "program",
    body: [{ kind: "return", expression: { kind: "literal", value } }],
  };
}

const okCell: RunCodeResult = {
  output: 7,
  steps: 3,
  matched: false,
  events: [],
  writes: [],
  logs: [],
  dryRun: false,
  elapsedMs: 2,
};

describe("the computer code-as-action route", () => {
  test("runs a bounded code cell and returns its output", async () => {
    const seen: Array<RunCodeInput> = [];
    const gateway = gatewayWith(async (input) => {
      seen.push(input);
      return okCell;
    });
    const code = cell(41);
    const response = await appFor(gateway).request(
      "http://openbot.test/bot-1/code",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code, budget: { maxSteps: 100 } }),
      },
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as RunCodeResult;
    expect(body.output).toBe(7);
    expect(body.elapsedMs).toBe(2);
    expect(seen).toEqual([{ code, budget: { maxSteps: 100 } }]);
  });

  test("refuses a request with no code cell", async () => {
    const gateway = gatewayWith(async () => {
      throw new Error("the route must not reach the gateway");
    });
    const response = await appFor(gateway).request(
      "http://openbot.test/bot-1/code",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      },
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "A code cell is required.",
    });
  });

  test("refuses a body whose code is not a cell", async () => {
    const gateway = gatewayWith(async () => {
      throw new Error("the route must not reach the gateway");
    });
    const response = await appFor(gateway).request(
      "http://openbot.test/bot-1/code",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: { kind: "bogus" } }),
      },
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "A code cell is required.",
    });
  });

  test("refuses an array or a string as the code cell", async () => {
    const gateway = gatewayWith(async () => {
      throw new Error("the route must not reach the gateway");
    });
    const response = await appFor(gateway).request(
      "http://openbot.test/bot-1/code",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: [1, 2, 3] }),
      },
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      error: "A code cell is required.",
    });
  });

  test("refuses a budget whose cap is not a finite number", async () => {
    const gateway = gatewayWith(async () => {
      throw new Error("the route must not reach the gateway");
    });
    const response = await appFor(gateway).request(
      "http://openbot.test/bot-1/code",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          code: cell(1),
          budget: { maxSteps: "ten" },
        }),
      },
    );

    expect(response.status).toBe(400);
  });

  test("refuses a code cell the policy denies", async () => {
    const gateway = gatewayWith(async () => {
      throw new ActionRefusedError(
        "Blocked by policy.",
        "intent == 'run_code'",
      );
    });
    const response = await appFor(gateway).request(
      "http://openbot.test/bot-1/code",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: cell(1) }),
      },
    );

    expect(response.status).toBe(403);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      error: "Blocked by policy.",
      rule: "intent == 'run_code'",
    });
  });

  test("a cell that breaches its budget is a bad request", async () => {
    const gateway = gatewayWith(async () => {
      throw new ScriptBudgetExceededError(
        ["steps"],
        "The script exceeded its step budget of 1.",
      );
    });
    const response = await appFor(gateway).request(
      "http://openbot.test/bot-1/code",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: cell(1) }),
      },
    );

    expect(response.status).toBe(400);
  });

  test("a cell stopped by the person reports a stop, not a failure", async () => {
    const gateway = gatewayWith(async () => {
      throw new ScriptCancelledError();
    });
    const response = await appFor(gateway).request(
      "http://openbot.test/bot-1/code",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: cell(1) }),
      },
    );

    expect(response.status).toBe(409);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.stopped).toBe(true);
    expect(body.notPerformed).toBe(true);
  });

  test("cannot run code on another person's Bot", async () => {
    const gateway = gatewayWith(async () => okCell);
    const response = await appFor(gateway, async () => false).request(
      "http://openbot.test/somebody-elses-bot/code",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: cell(1) }),
      },
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: "There is no such Bot.",
    });
  });
});
