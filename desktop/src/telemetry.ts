import { invoke } from "@tauri-apps/api/core";
import type { ModelChoice } from "./ProviderPicker";

export type SetupStep = "welcome" | "install" | "account" | "model" | "connect";

export type SetupStage =
  | "runtime"
  | "setup"
  | "connect"
  | "wait"
  | "start"
  | "provider"
  | "running";

export type SetupStageOutcome =
  | "started"
  | "ready"
  | "blocked"
  | "approved"
  | "declined";

export type SetupApprovalGate =
  | "eula"
  | "signin"
  | "runtime_action"
  | "provider_cost";

export type SetupApprovalDecision = "allowed" | "declined";

const HARNESSES = {
  crewai: "crewai",
  llamaindex: "llamaindex",
  agno: "agno",
  langgraph: "langgraph",
  "google-adk": "google_adk",
  "pydantic-ai": "pydantic_ai",
  "microsoft-agent-framework": "microsoft_agent_framework",
  "claude-agent-sdk": "claude_agent_sdk",
  strands: "strands",
  ag2: "ag2",
  langroid: "langroid",
  mastra: "mastra",
  "byo-url": "byo_url",
} as const;

type Harness = (typeof HARNESSES)[keyof typeof HARNESSES];

export type SetupEvent =
  | { kind: "step_viewed"; step: SetupStep }
  | { kind: "harness_chosen"; harness: Harness }
  | {
      kind: "model_chosen";
      provider:
        | "openai"
        | "anthropic"
        | "google"
        | "xai"
        | "compatible"
        | "none";
      credential_path: "subscription" | "api_key" | "oauth" | "none";
      custom_base_url: boolean;
    }
  | {
      kind: "stage_updated";
      stage: SetupStage;
      outcome: SetupStageOutcome;
    }
  | {
      kind: "approval_gate_decided";
      gate: SetupApprovalGate;
      decision: SetupApprovalDecision;
    };

const VALID_STAGES = new Set<string>([
  "runtime",
  "setup",
  "connect",
  "wait",
  "start",
  "provider",
  "running",
]);
const VALID_STAGE_OUTCOMES = new Set<string>([
  "started",
  "ready",
  "blocked",
  "approved",
  "declined",
]);
const VALID_APPROVAL_GATES = new Set<string>([
  "eula",
  "signin",
  "runtime_action",
  "provider_cost",
]);
const VALID_APPROVAL_DECISIONS = new Set<string>(["allowed", "declined"]);

export function stageEvent(
  stage: string,
  outcome: string,
): SetupEvent | null {
  if (!VALID_STAGES.has(stage) || !VALID_STAGE_OUTCOMES.has(outcome)) {
    return null;
  }
  return {
    kind: "stage_updated",
    stage: stage as SetupStage,
    outcome: outcome as SetupStageOutcome,
  };
}

export function approvalGateEvent(
  gate: string,
  decision: string,
): SetupEvent | null {
  if (
    !VALID_APPROVAL_GATES.has(gate) ||
    !VALID_APPROVAL_DECISIONS.has(decision)
  ) {
    return null;
  }
  return {
    kind: "approval_gate_decided",
    gate: gate as SetupApprovalGate,
    decision: decision as SetupApprovalDecision,
  };
}

export function harnessChoiceEvent(id: string): SetupEvent | null {
  // Match values rather than indexing with an arbitrary string, including prototype keys.
  for (const [known, harness] of Object.entries(HARNESSES)) {
    if (id === known) return { kind: "harness_chosen", harness };
  }
  return null;
}

export function modelChoiceEvent(
  choice: ModelChoice | null,
): SetupEvent | null {
  if (choice === null) {
    return {
      kind: "model_chosen",
      provider: "none",
      credential_path: "none",
      custom_base_url: false,
    };
  }
  const { provider, login } = choice;
  if (
    (provider === "openai" || provider === "anthropic") &&
    (login === "plan" || login === "api-key")
  ) {
    return {
      kind: "model_chosen",
      provider,
      credential_path: login === "plan" ? "subscription" : "api_key",
      custom_base_url: Boolean(choice.baseUrl?.trim()),
    };
  }
  if ((provider === "google" || provider === "xai") && login === "oauth") {
    return {
      kind: "model_chosen",
      provider,
      credential_path: "oauth",
      custom_base_url: Boolean(choice.baseUrl?.trim()),
    };
  }
  if (provider === "openai-compatible" && login === "endpoint") {
    return {
      kind: "model_chosen",
      provider: "compatible",
      credential_path:
        choice.apiKey?.trim() || choice.saved === true ? "api_key" : "none",
      custom_base_url: Boolean(choice.baseUrl?.trim()),
    };
  }
  return null;
}

export function recordSetupEvent(event: SetupEvent | null): void {
  if (event === null) return;
  // Native code owns validation, opt-out, and delivery. Analytics never gate setup.
  void invoke<void>("record_setup_event", { event }).catch(() => undefined);
}
