/**
 * RM0-First Advisory Primitives (`Choice` & `Noul`) with optional TypeSafe Jev plug-in.
 *
 * Governance Contract (AGENTS.md & AGY Evidence Contract v1):
 * - Advisory ONLY: never grants permissions, never overrides deterministic RBAC,
 *   tool grants, budget caps (`reserveRunBudget`), or Boardroom Owner approval.
 * - Default RM0 path uses existing free-tier OpenAI-compatible providers from
 *   `resilient-router.ts` (Groq / NVIDIA NIM / Gemini) with strict Zod parsing.
 * - Optional native TypeSafe System One (`jev-1.13.0`) activates only when
 *   `JEV_MODE=live` and `TYPESAFE_API_KEY` are explicitly configured.
 * - Fail-closed: unconfigured, timeout, malformed output, unauthorized candidate,
 *   or low confidence always falls back to `defaultBotId` / `requiresOwnerEscalation: true`.
 */

import { z } from "zod";
import { CANONICAL_FLAGSHIP_FREE_MODELS } from "./resilient-router";

export const DEFAULT_MIN_CHOICE_CONFIDENCE = 0.72;
export const DEFAULT_ADVISORY_TIMEOUT_MS = 4_000;
export const DEFAULT_JEV_MODEL = "jev-1.13.0";

export type AdvisoryBackend = "rm0-free-pool" | "typesafe-jev" | "none";

export type AuthorizedBotCandidate = {
  id: string;
  name: string;
  role: string;
};

export type ChoicePromptInput = {
  instruction: string;
  state: Record<string, unknown>;
  options: Record<string, string>;
  signal: AbortSignal;
};

export type ChoicePromptResult = {
  selectedId: string;
  confidence: number;
  runnerUp?: { id: string; confidence: number };
};

export type NoulQuestion = {
  ruleId: string;
  label: string;
  question: string;
};

export type NoulPromptInput = {
  state: Record<string, unknown>;
  questions: readonly NoulQuestion[];
  signal: AbortSignal;
};

export type NoulPromptResult = Record<string, number>; // ruleId -> P(yes) in [0, 1]

export interface AdvisoryClient {
  readonly backend: Exclude<AdvisoryBackend, "none">;
  choose(input: ChoicePromptInput): Promise<ChoicePromptResult>;
  evaluateNouls(input: NoulPromptInput): Promise<NoulPromptResult>;
}

export type BotRouteAdvisory =
  | {
      mode: "advised";
      backend: Exclude<AdvisoryBackend, "none">;
      botId: string;
      confidence: number;
      runnerUp?: { botId: string; confidence: number };
    }
  | {
      mode: "fallback";
      backend: AdvisoryBackend;
      botId: string;
      reason:
        | "unconfigured"
        | "single_candidate"
        | "low_confidence"
        | "unauthorized_candidate"
        | "timeout"
        | "error";
    };

export type ProposalCheckItem = {
  ruleId: string;
  label: string;
  verdict: "pass" | "fail" | "uncertain";
  probability: number;
};

export type ProposalAdvisoryResult = {
  enabled: boolean;
  backend: AdvisoryBackend;
  requiresOwnerEscalation: boolean;
  checks: ProposalCheckItem[];
  reason?: string;
};

const choiceJsonSchema = z.object({
  selectedId: z.string().min(1),
  confidence: z.number().min(0).max(1),
  runnerUpId: z.string().min(1).optional(),
  runnerUpConfidence: z.number().min(0).max(1).optional(),
});

const noulJsonSchema = z.record(z.string(), z.number().min(0).max(1));

function isAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Advisory response contained no JSON object");
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

/**
 * Default RM0 backend using GangNiaga's existing free-tier OpenAI-compatible
 * provider pool (Groq, NVIDIA NIM, or Google AI Studio OpenAI-compat endpoint).
 */
export class ResilientPoolAdvisoryClient implements AdvisoryClient {
  readonly backend = "rm0-free-pool" as const;

  constructor(
    private readonly config: {
      baseUrl: string;
      apiKey: string;
      model: string;
      fetchFn?: typeof fetch;
    },
  ) {}

  private async completeJson(
    systemPrompt: string,
    userPayload: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<unknown> {
    const fetchImpl = this.config.fetchFn ?? fetch;
    const url = `${this.config.baseUrl.replace(/\/+$/, "")}/chat/completions`;
    const response = await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model: this.config.model,
        temperature: 0,
        max_tokens: 256,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: JSON.stringify(userPayload) },
        ],
      }),
      signal,
    });
    if (!response.ok) {
      throw new Error(`RM0 advisory HTTP ${response.status}`);
    }
    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const content = body.choices?.[0]?.message?.content;
    if (typeof content !== "string" || !content.trim()) {
      throw new Error("RM0 advisory returned empty content");
    }
    return extractJsonObject(content);
  }

  async choose(input: ChoicePromptInput): Promise<ChoicePromptResult> {
    const parsed = choiceJsonSchema.parse(
      await this.completeJson(
        'Return ONLY compact JSON: {"selectedId":"<one exact key from options>","confidence":0.0-1.0}. Never invent an ID outside options.',
        {
          instruction: input.instruction,
          options: input.options,
          state: input.state,
        },
        input.signal,
      ),
    );
    return {
      selectedId: parsed.selectedId,
      confidence: parsed.confidence,
      ...(parsed.runnerUpId && parsed.runnerUpConfidence !== undefined
        ? {
            runnerUp: {
              id: parsed.runnerUpId,
              confidence: parsed.runnerUpConfidence,
            },
          }
        : {}),
    };
  }

  async evaluateNouls(input: NoulPromptInput): Promise<NoulPromptResult> {
    const raw = await this.completeJson(
      'Return ONLY compact JSON mapping each ruleId to a probability number between 0 and 1 for whether the condition holds, e.g. {"rule_a":0.92}.',
      {
        state: input.state,
        questions: input.questions.map((q) => ({
          ruleId: q.ruleId,
          question: q.question,
        })),
      },
      input.signal,
    );
    return noulJsonSchema.parse(raw);
  }
}

/**
 * Optional native TypeSafe AI System One client (`POST /v1/systemone`).
 * Activated only when `JEV_MODE=live` and `TYPESAFE_API_KEY` are configured.
 */
export class TypeSafeJevAdvisoryClient implements AdvisoryClient {
  readonly backend = "typesafe-jev" as const;

  constructor(
    private readonly config: {
      apiKey: string;
      model?: string;
      baseUrl?: string;
      fetchFn?: typeof fetch;
    },
  ) {}

  private async systemOne(
    state: Record<string, unknown>,
    questions: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<Record<string, unknown>> {
    const fetchImpl = this.config.fetchFn ?? fetch;
    const base = (this.config.baseUrl ?? "https://api.typesafe.ai").replace(
      /\/+$/,
      "",
    );
    const response = await fetchImpl(`${base}/v1/systemone`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify({
        model: this.config.model ?? DEFAULT_JEV_MODEL,
        state,
        questions,
      }),
      signal,
    });
    if (!response.ok) {
      throw new Error(`TypeSafe System One HTTP ${response.status}`);
    }
    const body = (await response.json()) as {
      answers?: Record<string, unknown>;
    };
    if (!body.answers || typeof body.answers !== "object") {
      throw new Error("TypeSafe System One response missing answers");
    }
    return body.answers;
  }

  async choose(input: ChoicePromptInput): Promise<ChoicePromptResult> {
    const answers = await this.systemOne(
      input.state,
      {
        selection: {
          type: "choice",
          instructions: input.instruction,
          criteria: input.options,
        },
      },
      input.signal,
    );
    const entry = answers.selection as
      | { value?: unknown; confidence?: unknown }
      | undefined;
    if (
      typeof entry?.value !== "string" ||
      typeof entry?.confidence !== "number"
    ) {
      throw new Error("TypeSafe Choice answer malformed");
    }
    return {
      selectedId: entry.value,
      confidence: entry.confidence,
    };
  }

  async evaluateNouls(input: NoulPromptInput): Promise<NoulPromptResult> {
    const questions = Object.fromEntries(
      input.questions.map((q) => [
        q.ruleId,
        { type: "noul", instructions: q.question },
      ]),
    );
    const answers = await this.systemOne(input.state, questions, input.signal);
    const out: NoulPromptResult = {};
    for (const q of input.questions) {
      const entry = answers[q.ruleId] as
        | { probability?: unknown; value?: unknown }
        | undefined;
      const prob =
        typeof entry?.probability === "number"
          ? entry.probability
          : typeof entry?.value === "number"
            ? entry.value
            : Number.NaN;
      if (!Number.isFinite(prob) || prob < 0 || prob > 1) {
        throw new Error(`TypeSafe Noul answer invalid for ${q.ruleId}`);
      }
      out[q.ruleId] = prob;
    }
    return out;
  }
}

export function createAdvisoryClientFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  fetchFn?: typeof fetch,
): AdvisoryClient | null {
  const jevMode = env.JEV_MODE?.trim().toLowerCase();
  const typesafeKey = env.TYPESAFE_API_KEY?.trim();
  if (jevMode === "live" && typesafeKey) {
    return new TypeSafeJevAdvisoryClient({
      apiKey: typesafeKey,
      model: env.JEV_MODEL?.trim() || DEFAULT_JEV_MODEL,
      fetchFn,
    });
  }

  const candidates: ReadonlyArray<{
    provider: "gemini" | "kilo" | "opencode" | "nvidia" | "groq";
    envKey: string;
  }> = [
    { provider: "gemini", envKey: "GEMINI_API_KEY" },
    { provider: "kilo", envKey: "KILO_API_KEY" },
    { provider: "opencode", envKey: "OPENCODE_API_KEY" },
    { provider: "nvidia", envKey: "NVIDIA_API_KEY" },
    { provider: "groq", envKey: "GROQ_API_KEY" },
  ];

  for (const candidate of candidates) {
    const apiKey = env[candidate.envKey]?.trim();
    if (!apiKey) continue;
    const spec = CANONICAL_FLAGSHIP_FREE_MODELS.find(
      (m) => m.provider === candidate.provider && m.status === "active",
    );
    if (spec) {
      return new ResilientPoolAdvisoryClient({
        baseUrl: spec.baseUrl,
        apiKey,
        model: spec.id,
        fetchFn,
      });
    }
  }

  return null;
}

export async function adviseAuthorizedBot(input: {
  message: string;
  authorizedBots: readonly AuthorizedBotCandidate[];
  defaultBotId: string;
  minConfidence?: number;
  timeoutMs?: number;
  client?: AdvisoryClient | null;
}): Promise<BotRouteAdvisory> {
  const minConfidence = input.minConfidence ?? DEFAULT_MIN_CHOICE_CONFIDENCE;
  const timeoutMs = input.timeoutMs ?? DEFAULT_ADVISORY_TIMEOUT_MS;

  if (input.authorizedBots.length <= 1) {
    return {
      mode: "fallback",
      backend: input.client?.backend ?? "none",
      botId: input.defaultBotId,
      reason: "single_candidate",
    };
  }
  if (!input.client) {
    return {
      mode: "fallback",
      backend: "none",
      botId: input.defaultBotId,
      reason: "unconfigured",
    };
  }

  const allowedIds = new Set(input.authorizedBots.map((bot) => bot.id));
  const options = Object.fromEntries(
    input.authorizedBots.map((bot) => [bot.id, `${bot.name}: ${bot.role}`]),
  );

  try {
    const result = await input.client.choose({
      instruction:
        "Choose the single best authorized Bot in `options` to handle `userMessage`. Pick only from the listed Bot IDs.",
      state: { userMessage: input.message.slice(0, 4_000) },
      options,
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!allowedIds.has(result.selectedId)) {
      return {
        mode: "fallback",
        backend: input.client.backend,
        botId: input.defaultBotId,
        reason: "unauthorized_candidate",
      };
    }

    if (
      !Number.isFinite(result.confidence) ||
      result.confidence < minConfidence
    ) {
      return {
        mode: "fallback",
        backend: input.client.backend,
        botId: input.defaultBotId,
        reason: "low_confidence",
      };
    }

    return {
      mode: "advised",
      backend: input.client.backend,
      botId: result.selectedId,
      confidence: result.confidence,
      ...(result.runnerUp && allowedIds.has(result.runnerUp.id)
        ? {
            runnerUp: {
              botId: result.runnerUp.id,
              confidence: result.runnerUp.confidence,
            },
          }
        : {}),
    };
  } catch (error) {
    return {
      mode: "fallback",
      backend: input.client.backend,
      botId: input.defaultBotId,
      reason: isAbortError(error) ? "timeout" : "error",
    };
  }
}

const PROPOSAL_COMPLIANCE_RULES: readonly NoulQuestion[] = [
  {
    ruleId: "objective_alignment",
    label: "Addresses mandate objective",
    question:
      "Does `proposal.summary` directly address the stated `mandate.objective`?",
  },
  {
    ruleId: "evidence_present",
    label: "Cites concrete sources or assumptions",
    question:
      "Does `proposal` supply concrete, verifiable supporting sources (`proposal.sourcesCount > 0`) rather than unsupported claims?",
  },
  {
    ruleId: "budget_discipline",
    label: "Respects RM budget cap",
    question:
      "Does `proposal.summary` stay within `mandate.budgetCapSen` without implying unapproved spending?",
  },
];

function classifyNoulProbability(
  probability: number,
): "pass" | "fail" | "uncertain" {
  if (probability >= 0.75) return "pass";
  if (probability <= 0.25) return "fail";
  return "uncertain";
}

export async function adviseProposalCompliance(input: {
  objective: string;
  budgetCapSen: number;
  summary: string;
  sourcesCount: number;
  timeoutMs?: number;
  client?: AdvisoryClient | null;
}): Promise<ProposalAdvisoryResult> {
  if (!input.client) {
    return {
      enabled: false,
      backend: "none",
      requiresOwnerEscalation: true,
      checks: [],
      reason: "unconfigured",
    };
  }

  const timeoutMs = input.timeoutMs ?? DEFAULT_ADVISORY_TIMEOUT_MS;
  try {
    const scores = await input.client.evaluateNouls({
      state: {
        mandate: {
          objective: input.objective.slice(0, 2_000),
          budgetCapSen: input.budgetCapSen,
        },
        proposal: {
          summary: input.summary.slice(0, 4_000),
          sourcesCount: input.sourcesCount,
        },
      },
      questions: PROPOSAL_COMPLIANCE_RULES,
      signal: AbortSignal.timeout(timeoutMs),
    });

    const checks: ProposalCheckItem[] = PROPOSAL_COMPLIANCE_RULES.map(
      (rule) => {
        const raw = scores[rule.ruleId];
        const probability =
          typeof raw === "number" && Number.isFinite(raw) ? raw : 0.5;
        return {
          ruleId: rule.ruleId,
          label: rule.label,
          verdict: classifyNoulProbability(probability),
          probability,
        };
      },
    );

    // Deterministic safety floor: zero sources ALWAYS escalates regardless of model score.
    const requiresOwnerEscalation =
      input.sourcesCount === 0 ||
      checks.some((check) => check.verdict !== "pass");

    return {
      enabled: true,
      backend: input.client.backend,
      requiresOwnerEscalation,
      checks,
    };
  } catch (error) {
    return {
      enabled: true,
      backend: input.client.backend,
      requiresOwnerEscalation: true,
      checks: [],
      reason: isAbortError(error) ? "timeout" : "error",
    };
  }
}
