import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { EventType } from "@ag-ui/core";
import { eq } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import { createAcpAdapter } from "../src/agents/acp/adapter";
import { createAcpRoutes } from "../src/agents/acp/routes";
import { createActorAgentResolver } from "../src/agents/agent-resolver";
import { createBotLifecycleRoutes } from "../src/agents/lifecycle-routes";
import { createAgentProfileStore } from "../src/agents/profile-store";
import type { AgentActor } from "../src/agents/profile-types";
import {
  createRuntimeActivity,
  runtimeActivity,
} from "../src/agents/runtime-activity";
import type { AuditEventInput } from "../src/audit";
import type { AppVariables } from "../src/auth/guards";
import {
  ChannelNotFoundError,
  createChannelStore,
} from "../src/channels/routes";
import { createThreadIdentity } from "../src/channels/thread-identity";
import { standingRoleMessage } from "../src/copilot";
import { createDatabase } from "../src/db/client";
import {
  agentProfiles,
  agents,
  channels,
  intelligenceChannelMappings,
  users,
} from "../src/db/schema";
import { TEST_POOL, testDatabaseUrl } from "./support/database";

const databaseUrl = testDatabaseUrl();
const database = createDatabase(databaseUrl, TEST_POOL);
const profileStore = createAgentProfileStore(
  database,
  new URL("https://managed.example.test/ag-ui"),
);
const threadIdentity = createThreadIdentity("live-01-isolated");
const channelStore = createChannelStore(database, profileStore, threadIdentity);

const testPrefix = `live-01-${randomUUID()}`;
const createdUserIds: string[] = [];
const createdAgentIds: string[] = [];
const createdChannelIds: string[] = [];
const startedPids: number[] = [];

function sseFrame(event: Record<string, unknown>): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`);
}

function prepareAgent(
  agent: { threadId: string; messages: unknown[] },
  threadId: string,
  runId: string,
  text: string,
) {
  agent.threadId = threadId;
  agent.messages = [{ id: `msg-${runId}`, role: "user", content: text }];
}

// Task-owned isolated Hermes-compatible AG-UI SSE server bound to an ephemeral loopback port.
const streamControllers = new Map<
  string,
  {
    release: () => void;
    started: Promise<void>;
    aborted: boolean;
  }
>();

const mockHermesServer = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/ag-ui/fail") {
      const body = (await req.json()) as { threadId: string; runId: string };
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(
            sseFrame({
              type: EventType.RUN_STARTED,
              threadId: body.threadId,
              runId: body.runId,
            }),
          );
          controller.enqueue(
            sseFrame({
              type: EventType.RUN_ERROR,
              message: "Simulated isolated Hermes runtime failure",
              code: "HERMES_RUNTIME_ERROR",
            }),
          );
          controller.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { "content-type": "text/event-stream" },
      });
    }

    if (url.pathname === "/ag-ui/stream") {
      const body = (await req.json()) as { threadId: string; runId: string };
      let ctrl: ReadableStreamDefaultController<Uint8Array> | null = null;
      let closed = false;
      const closeSafe = () => {
        if (closed || !ctrl) return;
        closed = true;
        try {
          ctrl.close();
        } catch {
          // stream already closed by client disconnect
        }
      };

      let markStarted = () => {};
      const started = new Promise<void>((resolve) => {
        markStarted = resolve;
      });
      const entry = {
        release: () => {
          if (closed || !ctrl || entry.aborted || req.signal.aborted) {
            closeSafe();
            return;
          }
          const msgId = `reply-${body.runId}`;
          ctrl.enqueue(
            sseFrame({
              type: EventType.TEXT_MESSAGE_START,
              messageId: msgId,
              role: "assistant",
            }),
          );
          ctrl.enqueue(
            sseFrame({
              type: EventType.TEXT_MESSAGE_CONTENT,
              messageId: msgId,
              delta: `Hermes isolated reply for ${body.runId}`,
            }),
          );
          ctrl.enqueue(
            sseFrame({
              type: EventType.TEXT_MESSAGE_END,
              messageId: msgId,
            }),
          );
          ctrl.enqueue(
            sseFrame({
              type: EventType.RUN_FINISHED,
              threadId: body.threadId,
              runId: body.runId,
            }),
          );
          closeSafe();
        },
        started,
        aborted: false,
      };
      streamControllers.set(body.runId, entry);

      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          ctrl = controller;
          req.signal.addEventListener("abort", () => {
            entry.aborted = true;
            closeSafe();
          });
          controller.enqueue(
            sseFrame({
              type: EventType.RUN_STARTED,
              threadId: body.threadId,
              runId: body.runId,
            }),
          );
          markStarted();
        },
        cancel() {
          entry.aborted = true;
          closed = true;
        },
      });

      return new Response(stream, {
        status: 200,
        headers: { "content-type": "text/event-stream" },
      });
    }

    return new Response("Not Found", { status: 404 });
  },
});

const hermesBaseUrl = `http://127.0.0.1:${mockHermesServer.port}`;

async function createUser(
  role: "user" | "admin" = "user",
): Promise<AgentActor & { email: string }> {
  const id = `${testPrefix}-user-${randomUUID()}`;
  const email = `${id}@example.test`;
  await database.insert(users).values({
    id,
    email,
    name: `LIVE-01 ${role}`,
  });
  createdUserIds.push(id);
  return { id, email, role };
}

async function createPrivateBot(owner: AgentActor, name: string) {
  const profile = await profileStore.create(owner, {
    name,
    title: "Isolated Hermes Specialist",
    roleDescription: "Verify LIVE-01 lifecycle on gn_ci_test.",
    visibility: "private",
  });
  createdAgentIds.push(profile.id);
  return profile;
}

function createActivityApp(
  actor: AgentActor & { email: string },
  ownedBotIds: Set<string>,
) {
  const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
    c,
    next,
  ) => {
    c.set("actor", actor);
    await next();
  };
  const services = {
    lifecycle: {
      get: async (_owner: string, agentId: string) => ({
        agentId,
        paused: false,
        pausedAt: null,
        notify: "all",
      }),
      pause: async () => 0,
      resume: async () => {},
      setNotify: async () => {},
      pausedFor: async () => [],
      notifyFor: async () => ({}),
      routing: async () => ({
        progress: "all",
        decision: "all",
        question: "all",
      }),
      setRouting: async () => {},
    },
    reset: {
      plan: async () => ({ conversations: 0 }),
      execute: async () => ({ conversations: 0 }),
    },
    activity: {
      forBot: async () => ({ inProgress: [], scheduled: [], completed: [] }),
      stopHandoff: async () => null,
      attention: async () => [],
      lastPing: async () => null,
      waitingIn: async () => new Map<string, string>(),
    },
    tasks: { counts: async () => [] },
    wakeUps: { cancel: async () => false },
    profiles: {
      get: async (_a: AgentActor, id: string) =>
        ownedBotIds.has(id) ? { id, name: "Hermes Bot" } : null,
    },
    auditStore: { insert: async () => {} },
  } as never;

  return new Hono<{ Variables: AppVariables }>().route(
    "/api/bots",
    createBotLifecycleRoutes(services, requireUser),
  );
}

function buildRemoteResolver(endpoint: string, botId: string) {
  return createActorAgentResolver({
    loadAgents: async () => [
      {
        id: botId,
        name: "Isolated Hermes Bot",
        type: "remote_ag_ui" as const,
        endpoint,
        standingMessage: standingRoleMessage({
          id: botId,
          name: "Isolated Hermes Bot",
          roleDescription: "Verify LIVE-01 lifecycle on gn_ci_test.",
          title: "Isolated Hermes Specialist",
        }),
      },
    ],
    model: { provider: "openai", defaultModel: "unused" },
    resolveModelApiKey: async () => null,
    agentFetch: globalThis.fetch,
  });
}

afterEach(async () => {
  streamControllers.clear();
  for (const pid of startedPids.splice(0)) {
    try {
      process.kill(pid);
    } catch {
      // process already exited
    }
  }
  for (const channelId of createdChannelIds.splice(0)) {
    await database
      .delete(intelligenceChannelMappings)
      .where(eq(intelligenceChannelMappings.channelId, channelId));
    await database.delete(channels).where(eq(channels.id, channelId));
  }
  for (const agentId of createdAgentIds.splice(0)) {
    await database
      .delete(agentProfiles)
      .where(eq(agentProfiles.agentId, agentId));
    await database.delete(agents).where(eq(agents.id, agentId));
  }
  for (const userId of createdUserIds.splice(0)) {
    await database.delete(users).where(eq(users.id, userId));
  }
});

afterAll(async () => {
  mockHermesServer.stop(true);
  await database.$client.close();
});

describe("LIVE-01: Authenticated Hermes & ACP/AG-UI isolated lifecycle (gn_ci_test)", () => {
  test("start, actor-scoped localRuntimeActive, completion, transcript persistence/reopen, and second-actor denial", async () => {
    const actorA = await createUser("user");
    const actorB = await createUser("user");
    const botA = await createPrivateBot(actorA, "Hermes Actor A");
    const channelA = await channelStore.create(actorA, [botA.id]);
    createdChannelIds.push(channelA.id);

    const resolver = buildRemoteResolver(
      `${hermesBaseUrl}/ag-ui/stream`,
      botA.id,
    );
    const agent = await resolver.resolveAgentForActor(actorA, botA.id);
    const appA = createActivityApp(actorA, new Set([botA.id]));
    const appB = createActivityApp(actorB, new Set());
    const appBSharedBotView = createActivityApp(actorB, new Set([botA.id]));

    const runId = `run-${randomUUID()}`;
    const receivedText: string[] = [];

    prepareAgent(agent, channelA.id, runId, "Ping Hermes");
    const done = agent.runAgent(
      { runId },
      {
        onTextMessageContentEvent: ({ event }) => {
          receivedText.push(event.delta);
        },
      },
    );

    // Wait until Hermes SSE emits RUN_STARTED and middleware registers active run
    await new Promise<void>((resolve, reject) => {
      const deadline = Date.now() + 3000;
      const check = () => {
        if (runtimeActivity.hasActive(actorA.id, botA.id)) resolve();
        else if (Date.now() > deadline)
          reject(new Error("Timed out waiting for localRuntimeActive"));
        else setTimeout(check, 10);
      };
      check();
    });

    // Actor A sees positive localRuntimeActive evidence
    const activeA = await appA.request(`http://t/api/bots/${botA.id}/activity`);
    expect(activeA.status).toBe(200);
    expect((await activeA.json()).activity.localRuntimeActive).toBe(true);

    // Actor B cannot reach Actor A's private Bot (404), and even with shared visibility never sees Actor A's active run
    const deniedB = await appB.request(`http://t/api/bots/${botA.id}/activity`);
    expect(deniedB.status).toBe(404);
    const isolatedB = await appBSharedBotView.request(
      `http://t/api/bots/${botA.id}/activity`,
    );
    expect(isolatedB.status).toBe(200);
    expect(
      (await isolatedB.json()).activity.localRuntimeActive,
    ).toBeUndefined();

    // Release stream to finish cleanly
    streamControllers.get(runId)?.release();
    await done;
    expect(receivedText.join("")).toBe(`Hermes isolated reply for ${runId}`);

    // Completion clears localRuntimeActive immediately
    const afterA = await appA.request(`http://t/api/bots/${botA.id}/activity`);
    expect((await afterA.json()).activity.localRuntimeActive).toBeUndefined();

    // Persist transcript activity into gn_ci_test and verify reload via a fresh store instance (simulated reopen/restart)
    const replyAt = new Date();
    await channelStore.recordActivity(actorA, channelA.id, {
      agentId: botA.id,
      at: replyAt,
      text: receivedText.join(""),
    });

    const reopenedStore = createChannelStore(
      database,
      profileStore,
      threadIdentity,
    );
    const listedA = await reopenedStore.list(actorA);
    expect(listedA.channels).toHaveLength(1);
    expect(listedA.channels[0]?.id).toBe(channelA.id);
    expect(listedA.channels[0]?.lastMessage).toBe(
      `Hermes isolated reply for ${runId}`,
    );
    expect(listedA.channels[0]?.lastMessageAt?.getTime()).toBe(
      replyAt.getTime(),
    );
    expect(listedA.channels[0]?.lastMessageAgentId).toBe(botA.id);

    // Second actor is denied both listing and activity mutation on Actor A's channel
    expect((await reopenedStore.list(actorB)).channels).toEqual([]);
    await expect(
      reopenedStore.recordActivity(actorB, channelA.id, {
        agentId: botA.id,
        at: new Date(),
        text: "Unauthorized write",
      }),
    ).rejects.toBeInstanceOf(ChannelNotFoundError);

    // Fresh runtimeActivity after restart fails closed (no stale global online claim)
    const restartedRuntime = createRuntimeActivity();
    expect(restartedRuntime.hasActive(actorA.id, botA.id)).toBe(false);
  });

  test("concurrent runs across two actors and two threads stay isolated, and cancel/disconnect releases only the cancelled run", async () => {
    const actorA = await createUser("user");
    const actorB = await createUser("user");
    const botA = await createPrivateBot(actorA, "Hermes A");
    const botB = await createPrivateBot(actorB, "Hermes B");
    const chA = await channelStore.create(actorA, [botA.id]);
    const chB = await channelStore.create(actorB, [botB.id]);
    createdChannelIds.push(chA.id, chB.id);

    const resolverA = buildRemoteResolver(
      `${hermesBaseUrl}/ag-ui/stream`,
      botA.id,
    );
    const resolverB = buildRemoteResolver(
      `${hermesBaseUrl}/ag-ui/stream`,
      botB.id,
    );
    const agentA = await resolverA.resolveAgentForActor(actorA, botA.id);
    const agentB = await resolverB.resolveAgentForActor(actorB, botB.id);

    const runA = `run-a-${randomUUID()}`;
    const runB = `run-b-${randomUUID()}`;

    prepareAgent(agentA, chA.id, runA, "Run A");
    prepareAgent(agentB, chB.id, runB, "Run B");
    const doneA = agentA.runAgent({ runId: runA }).catch(() => undefined);
    const doneB = agentB.runAgent({ runId: runB });

    await new Promise<void>((resolve, reject) => {
      const deadline = Date.now() + 3000;
      const check = () => {
        if (
          runtimeActivity.hasActive(actorA.id, botA.id) &&
          runtimeActivity.hasActive(actorB.id, botB.id)
        ) {
          resolve();
        } else if (Date.now() > deadline) {
          reject(new Error("Timed out waiting for concurrent runs"));
        } else {
          setTimeout(check, 10);
        }
      };
      check();
    });

    expect(runtimeActivity.hasActive(actorA.id, botB.id)).toBe(false);
    expect(runtimeActivity.hasActive(actorB.id, botA.id)).toBe(false);

    // Cancel/disconnect Actor A mid-stream
    agentA.abortRun();
    await doneA;
    expect(runtimeActivity.hasActive(actorA.id, botA.id)).toBe(false);
    // Actor B's concurrent run remains active
    expect(runtimeActivity.hasActive(actorB.id, botB.id)).toBe(true);

    // Finish Actor B cleanly
    streamControllers.get(runB)?.release();
    await doneB;
    expect(runtimeActivity.hasActive(actorB.id, botB.id)).toBe(false);
  });

  test("Hermes RUN_ERROR and unreachable endpoint fail closed without leaving active state", async () => {
    const actor = await createUser("user");
    const bot = await createPrivateBot(actor, "Hermes Error Bot");

    // 1. RUN_ERROR clears runtimeActivity
    const failResolver = buildRemoteResolver(
      `${hermesBaseUrl}/ag-ui/fail`,
      bot.id,
    );
    const failAgent = await failResolver.resolveAgentForActor(actor, bot.id);
    let sawRunError = false;
    const failRunId = `run-fail-${randomUUID()}`;
    prepareAgent(failAgent, "thread-fail", failRunId, "Trigger error");
    await failAgent
      .runAgent(
        { runId: failRunId },
        {
          onRunErrorEvent: () => {
            sawRunError = true;
          },
        },
      )
      .catch(() => {
        sawRunError = true;
      });

    expect(sawRunError).toBe(true);
    expect(runtimeActivity.hasActive(actor.id, bot.id)).toBe(false);

    // 2. Unreachable Hermes endpoint triggers graceful unavailable fallback and stays inactive
    const ephemeralClosed = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: () => new Response("ok"),
    });
    const deadPort = ephemeralClosed.port;
    ephemeralClosed.stop(true);

    const deadResolver = buildRemoteResolver(
      `http://127.0.0.1:${deadPort}/ag-ui`,
      bot.id,
    );
    const deadAgent = await deadResolver.resolveAgentForActor(actor, bot.id);
    let errored = false;
    const deadRunId = `run-dead-${randomUUID()}`;
    prepareAgent(deadAgent, "thread-dead", deadRunId, "Hello?");
    await deadAgent.runAgent({ runId: deadRunId }).catch(() => {
      errored = true;
    });

    expect(runtimeActivity.hasActive(actor.id, bot.id)).toBe(false);
    expect(errored).toBe(true);
  });

  test("authenticated ACP inspect and start enforce admin authorization, audit events, and 404/502 error boundaries", async () => {
    const admin = await createUser("admin");
    const member = await createUser("user");
    const audits: AuditEventInput[] = [];

    const adapter = createAcpAdapter([
      {
        id: "hermes-acp-inspect",
        executablePath: process.execPath,
        args: [
          "-e",
          "console.log('hermes-acp 1.4.2 capabilities: stream cancel tools')",
        ],
        timeoutMs: 5000,
      },
      {
        id: "hermes-acp-session",
        executablePath: process.execPath,
        args: ["-e", "setTimeout(() => {}, 5000)"],
        timeoutMs: 5000,
      },
      {
        id: "hermes-acp-broken",
        executablePath: "nonexistent-binary-live01-xyz",
        args: [],
        timeoutMs: 2000,
      },
    ]);

    const mountFor = (actor: AgentActor & { email: string }) => {
      const requireUser: MiddlewareHandler<{
        Variables: AppVariables;
      }> = async (c, next) => {
        c.set("actor", actor);
        await next();
      };
      return new Hono<{ Variables: AppVariables }>().route(
        "/api/acp",
        createAcpRoutes({
          adapter,
          requireUser,
          auditStore: {
            insert: async (event: AuditEventInput) => {
              audits.push(event);
            },
          } as never,
        }),
      );
    };

    const adminApp = mountFor(admin);
    const memberApp = mountFor(member);

    // Non-admin denied on both inspect and start
    const memberInspect = await memberApp.request("http://t/api/acp/inspect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ runtimeId: "hermes-acp-inspect" }),
    });
    expect(memberInspect.status).toBe(403);

    const memberStart = await memberApp.request("http://t/api/acp/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        runtimeId: "hermes-acp-session",
        runId: "r-denied",
        threadId: "t-denied",
      }),
    });
    expect(memberStart.status).toBe(403);

    // Admin inspect returns parsed version and capabilities + audit
    const inspectRes = await adminApp.request("http://t/api/acp/inspect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ runtimeId: "hermes-acp-inspect" }),
    });
    expect(inspectRes.status).toBe(200);
    const inspectBody = (await inspectRes.json()) as {
      runtimeId: string;
      protocolVersion: string | null;
      advertised: string[];
    };
    expect(inspectBody.runtimeId).toBe("hermes-acp-inspect");
    expect(inspectBody.protocolVersion).toBe("1.4.2");
    expect(inspectBody.advertised).toEqual(["stream", "cancel", "tools"]);

    // Admin start spawns real session + audit
    const startRes = await adminApp.request("http://t/api/acp/start", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        runtimeId: "hermes-acp-session",
        runId: "run-acp-1",
        threadId: "thread-acp-1",
      }),
    });
    expect(startRes.status).toBe(200);
    const startBody = (await startRes.json()) as {
      sessionId: string;
      pid: number;
      runtimeId: string;
    };
    expect(startBody.sessionId.length).toBeGreaterThan(0);
    expect(startBody.pid).toBeGreaterThan(0);
    startedPids.push(startBody.pid);

    // Unconfigured runtime -> 404
    const missingRes = await adminApp.request("http://t/api/acp/inspect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ runtimeId: "not-configured" }),
    });
    expect(missingRes.status).toBe(404);

    // Failing binary -> 502
    const brokenRes = await adminApp.request("http://t/api/acp/inspect", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ runtimeId: "hermes-acp-broken" }),
    });
    expect(brokenRes.status).toBe(502);

    expect(audits.map((a) => a.eventType)).toEqual([
      "bot.acp_inspected",
      "bot.acp_started",
    ]);
  });
});
