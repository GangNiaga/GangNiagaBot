import { describe, expect, test } from "bun:test";
import type { MiddlewareHandler } from "hono";
import type { AuditEventInput, AuditStore } from "../src/audit";
import type { AppVariables, AuthenticatedActor } from "../src/auth/guards";
import { createComputerGateway } from "../src/computer/gateway";
import type { PolicyStore } from "../src/computer/policy-store";
import type { ComputerProvider } from "../src/computer/provider";
import { createComputerRoutes } from "../src/computer/routes";

function appFor(isolation: ComputerProvider["isolation"] = "per-person") {
  const provider: ComputerProvider = {
    name: "test",
    isolation,
    locate: async () => "http://computer",
    status: async (_seat) => ({ botId: "bot-1", state: "ready" }),
    stop: async () => ({ wasRunning: true }),
    reset: async () => ({ cleared: true }),
    list: async () => [],
  };
  const gateway = createComputerGateway({
    provider,
    auditStore: {
      insert: async (_event: AuditEventInput) => undefined,
    } as unknown as AuditStore,
    policy: () => ({ mode: "enforce", deny: [], allow: ["true"] }),
    token: "computer-token-for-this-test",
  });
  const actor: AuthenticatedActor = {
    id: "user-1",
    email: "member@openbot.test",
    role: "user",
  };
  const asActor: MiddlewareHandler<{ Variables: AppVariables }> = async (
    context,
    next,
  ) => {
    context.set("actor", actor);
    await next();
  };
  const app = createComputerRoutes(
    gateway,
    {} as PolicyStore,
    asActor,
    async () => true,
  );
  return { app };
}

describe("computer session configuration", () => {
  test("returns session context for a per-person computer", async () => {
    const { app } = appFor("per-person");
    const response = await app.request("/bot-1/session");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.botId).toBe("bot-1");
    expect(body.actorId).toBe("user-1");
    expect(body.seat).toMatchObject({ kind: "person", personId: "user-1" });
    expect(body.computer).toMatchObject({
      running: true,
      state: "ready",
    });
    expect(body.isolation).toBe("per-person");
  });

  test("returns session context for a shared computer", async () => {
    const { app } = appFor("shared");
    const response = await app.request("/bot-1/session");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.botId).toBe("bot-1");
    expect(body.isolation).toBe("shared");
  });

  test("refuses the session route for a Bot the caller cannot use", async () => {
    const provider: ComputerProvider = {
      name: "test",
      isolation: "per-person",
      locate: async () => "http://computer",
      status: async (_seat) => ({ botId: "bot-1", state: "ready" }),
      stop: async () => ({ wasRunning: true }),
      reset: async () => ({ cleared: true }),
      list: async () => [],
    };
    const gateway = createComputerGateway({
      provider,
      auditStore: {
        insert: async (_event: AuditEventInput) => undefined,
      } as unknown as AuditStore,
      policy: () => ({ mode: "enforce", deny: [], allow: ["true"] }),
      token: "computer-token-for-this-test",
    });
    const actor: AuthenticatedActor = {
      id: "user-1",
      email: "member@openbot.test",
      role: "user",
    };
    const asActor: MiddlewareHandler<{ Variables: AppVariables }> = async (
      context,
      next,
    ) => {
      context.set("actor", actor);
      await next();
    };
    const app = createComputerRoutes(
      gateway,
      {} as PolicyStore,
      asActor,
      async () => false,
    );
    const response = await app.request("/bot-1/session");
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: "There is no such Bot.",
    });
  });
});
