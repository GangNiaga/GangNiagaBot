import { expect, test } from "bun:test";
import {
  type AdvisoryClient,
  adviseAuthorizedBot,
  adviseProposalCompliance,
  createAdvisoryClientFromEnv,
  ResilientPoolAdvisoryClient,
  TypeSafeJevAdvisoryClient,
} from "../src/routing/typesafe-advisor";

const AUTHORIZED_BOTS = [
  { id: "ceo", name: "THE BOSS", role: "Mandates and coordination" },
  {
    id: "operator",
    name: "THE OPERATOR",
    role: "Weekly sales and ops reports",
  },
  {
    id: "engineer",
    name: "THE ENGINEER",
    role: "Code and automation debugging",
  },
] as const;

test("adviseAuthorizedBot returns authorized bot on confident RM0-pool choice and rejects unauthorized IDs", async () => {
  const rm0Client = new ResilientPoolAdvisoryClient({
    baseUrl: "https://api.groq.com/openai/v1",
    apiKey: "synthetic-rm0-key",
    model: "llama-3.3-70b-versatile",
    fetchFn: async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  selectedId: "operator",
                  confidence: 0.91,
                  runnerUpId: "ceo",
                  runnerUpConfidence: 0.09,
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
  });

  const ok = await adviseAuthorizedBot({
    message: "Siapkan laporan jualan mingguan RM0",
    authorizedBots: AUTHORIZED_BOTS,
    defaultBotId: "ceo",
    client: rm0Client,
  });
  expect(ok).toEqual({
    mode: "advised",
    backend: "rm0-free-pool",
    botId: "operator",
    confidence: 0.91,
    runnerUp: { botId: "ceo", confidence: 0.09 },
  });

  // Security invariant: never route to an unauthorized Bot ID even if model outputs one.
  const rogueClient: AdvisoryClient = {
    backend: "rm0-free-pool",
    async choose() {
      return { selectedId: "admin-root-bot", confidence: 0.99 };
    },
    async evaluateNouls() {
      return {};
    },
  };
  const rejected = await adviseAuthorizedBot({
    message: "Run admin command",
    authorizedBots: AUTHORIZED_BOTS,
    defaultBotId: "ceo",
    client: rogueClient,
  });
  expect(rejected).toEqual({
    mode: "fallback",
    backend: "rm0-free-pool",
    botId: "ceo",
    reason: "unauthorized_candidate",
  });
});

test("adviseAuthorizedBot falls back cleanly on low confidence, timeout, or unconfigured client", async () => {
  expect(
    await adviseAuthorizedBot({
      message: "Hello",
      authorizedBots: AUTHORIZED_BOTS,
      defaultBotId: "ceo",
      client: null,
    }),
  ).toEqual({
    mode: "fallback",
    backend: "none",
    botId: "ceo",
    reason: "unconfigured",
  });

  const lowConfidence: AdvisoryClient = {
    backend: "rm0-free-pool",
    async choose() {
      return { selectedId: "engineer", confidence: 0.51 };
    },
    async evaluateNouls() {
      return {};
    },
  };
  expect(
    await adviseAuthorizedBot({
      message: "Maybe check something",
      authorizedBots: AUTHORIZED_BOTS,
      defaultBotId: "ceo",
      client: lowConfidence,
    }),
  ).toEqual({
    mode: "fallback",
    backend: "rm0-free-pool",
    botId: "ceo",
    reason: "low_confidence",
  });

  const timeoutClient: AdvisoryClient = {
    backend: "typesafe-jev",
    async choose() {
      const err = new Error("timed out");
      err.name = "TimeoutError";
      throw err;
    },
    async evaluateNouls() {
      return {};
    },
  };
  expect(
    await adviseAuthorizedBot({
      message: "Slow call",
      authorizedBots: AUTHORIZED_BOTS,
      defaultBotId: "ceo",
      client: timeoutClient,
    }),
  ).toEqual({
    mode: "fallback",
    backend: "typesafe-jev",
    botId: "ceo",
    reason: "timeout",
  });
});

test("adviseProposalCompliance supports optional native TypeSafe Jev plug-in and fails closed on uncertainty or zero sources", async () => {
  // Unconfigured -> fail closed
  const unconfigured = await adviseProposalCompliance({
    objective: "Weekly RM0 sales report",
    budgetCapSen: 0,
    summary: "Total RM500 across 3 days",
    sourcesCount: 1,
    client: null,
  });
  expect(unconfigured.enabled).toBe(false);
  expect(unconfigured.requiresOwnerEscalation).toBe(true);

  const jevClient = new TypeSafeJevAdvisoryClient({
    apiKey: "synthetic-jev-key",
    fetchFn: async (url, init) => {
      expect(String(url)).toBe("https://api.typesafe.ai/v1/systemone");
      const payload = JSON.parse(String(init?.body)) as { model: string };
      expect(payload.model).toBe("jev-1.13.0");
      return new Response(
        JSON.stringify({
          answers: {
            objective_alignment: { probability: 0.94 },
            evidence_present: { probability: 0.88 },
            budget_discipline: { probability: 0.91 },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    },
  });

  const passed = await adviseProposalCompliance({
    objective: "Weekly RM0 sales report",
    budgetCapSen: 0,
    summary: "Total RM500 across 3 days with Wednesday highest RM250",
    sourcesCount: 2,
    client: jevClient,
  });
  expect(passed.enabled).toBe(true);
  expect(passed.backend).toBe("typesafe-jev");
  expect(passed.requiresOwnerEscalation).toBe(false);
  expect(passed.checks.every((c) => c.verdict === "pass")).toBe(true);

  // Deterministic floor: zero sources ALWAYS escalates even if model returns high scores.
  const zeroSources = await adviseProposalCompliance({
    objective: "Weekly RM0 sales report",
    budgetCapSen: 0,
    summary: "Unverified claim",
    sourcesCount: 0,
    client: jevClient,
  });
  expect(zeroSources.requiresOwnerEscalation).toBe(true);
});

test("createAdvisoryClientFromEnv defaults to RM0 free pool and activates TypeSafe Jev only when JEV_MODE=live", () => {
  const none = createAdvisoryClientFromEnv({});
  expect(none).toBeNull();

  const rm0 = createAdvisoryClientFromEnv({
    GEMINI_API_KEY: "synthetic-gemini",
  });
  expect(rm0?.backend).toBe("rm0-free-pool");

  const jev = createAdvisoryClientFromEnv({
    JEV_MODE: "live",
    TYPESAFE_API_KEY: "synthetic-ts",
    GEMINI_API_KEY: "synthetic-gemini",
  });
  expect(jev?.backend).toBe("typesafe-jev");
});
