/**
 * The shared type surface for A02 queue-backed execution and per-step recovery.
 *
 * These types describe the ledger a run builds: what was dispatched (dispatch intent), what the
 * provider reported back (external receipt), and what the person decided (approval wait). Nothing
 * here is mutable task status; status is projected from the queue, receipts and approval waits by
 * `projectWorkflowRun`.
 */

export type RunStatus =
  | "pending"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled";

export type StepStatus =
  | "pending"
  | "running"
  | "paused"
  | "completed"
  | "failed"
  | "cancelled"
  | "waiting";

/**
 * How safe it is to retry a step after a failure, classified once per node kind/config.
 *
 * `read_only` never changes anything outside this deployment, so a retry is always safe.
 * `idempotent` changes the outside world but the provider keys it so repeating the same key is
 * harmless, so a retry is safe when the same idempotency key is reused.
 * `unknown_mutation` may have already taken effect before the failure became visible, so it must
 * not be retried blind: it requires reconciliation first.
 */
export type StepEffect = "read_only" | "idempotent" | "unknown_mutation";

export type ControlAction =
  | "cancel"
  | "retry"
  | "reconcile"
  | "resume"
  | "pause"
  | "continue";

export type ReconciliationVerdict = "safe" | "needs_review" | "conflict";

/** How a run treats a step failure. */
export type ExecutionMode = "collect" | "fail-fast";

/**
 * Execution configuration for a run, fixed at start and applied by the executor.
 *
 * `concurrency` caps how many steps may be non-terminal at once (pending/running/waiting).
 * Zero or unset means no executor-level cap beyond the queue's own.
 * `mode` decides whether one failure stops the run (fail-fast) or every step still runs (collect).
 * `isolated` is the safe default: a step sees only the run's input, never a sibling's output.
 * `budget` sets hard caps on calls, tokens, concurrency and cost. Reservations are atomic: a
 * step that would breach any cap is refused before it runs, and raising a cap requires approval.
 */
export interface RunExecutionConfig {
  concurrency?: number;
  mode?: ExecutionMode;
  isolated?: boolean;
  budget?: BudgetCaps;
}

/**
 * Hard caps for one run. Every cap is optional; an unset cap is unbounded. Caps are measured in
 * the units the runner reports: calls = step executions, tokens = model/token usage reported per
 * step, concurrency = steps in flight at once, cost = minor currency units (e.g. cents).
 */
export interface BudgetCaps {
  maxCalls?: number;
  maxTokens?: number;
  maxConcurrency?: number;
  maxCost?: number;
}

/** The result of reserving budget before a step runs. Opaque to the runner; settled afterwards. */
export interface BudgetReservation {
  readonly reservationId: string;
  readonly calls: number;
  readonly tokens: number;
  readonly cost: number;
  readonly concurrency: number;
}

/** What a run's budget has actually consumed, reported back to settle a reservation. */
export interface BudgetConsumption {
  calls: number;
  tokens: number;
  cost: number;
}

/** What expansion beyond a hard cap requires before it may be granted. */
export interface ExpansionVerdict {
  allowed: boolean;
  /** True when the ask exceeds a current cap and an approver must grant it first. */
  requiresApproval: boolean;
  /** Which caps the ask breaches, named so an approver can see what is being asked for. */
  breached: Array<"calls" | "tokens" | "concurrency" | "cost">;
}

/**
 * Approval-gated expansion of a hard cap. `approver` is the person or policy that authorised the
 * expansion. Expansion is atomic: either every named cap is raised or none is.
 */
export interface ExpansionApproval {
  approver: string;
  /** The caps to raise, keyed by cap name to the new value. */
  caps: Partial<BudgetCaps>;
}

/** The outcome of executing one step, reported back to the executor. */
export type StepOutcome =
  | { kind: "completed"; output?: Record<string, unknown> }
  | { kind: "failed"; error: string };

/** What `stepCompleted` reports: which children it queued, and whether the run is terminal. */
export interface StepCompletedResult {
  queued: string[];
  runTerminal: boolean;
  runStatus: RunStatus;
  runOutput?: Record<string, unknown>;
}

export interface StepRecord {
  stepId: string;
  runId: string;
  kind: string;
  effect: StepEffect;
  status: StepStatus;
  attempts: number;
  providerId?: string;
  idempotencyKey?: string;
  lastError?: string;
  output?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface RunRecord {
  runId: string;
  workflowId: string;
  versionId: number;
  status: RunStatus;
  input: Record<string, unknown>;
  idempotencyKey: string;
  output?: Record<string, unknown>;
  startedAt?: Date;
  finishedAt?: Date;
}

export interface StepView {
  stepId: string;
  kind: string;
  effect: StepEffect;
  status: StepStatus;
  attempts: number;
  providerId?: string;
  idempotencyKey?: string;
  lastError?: string;
  output?: Record<string, unknown>;
  waitingFor?: string;
}

export interface RunView {
  runId: string;
  workflowId: string;
  versionId: number;
  status: RunStatus;
  steps: StepView[];
  output?: Record<string, unknown>;
  startedAt?: Date;
  finishedAt?: Date;
}

export interface StartWorkflowInput {
  workflowId: string;
  versionId: number;
  input: Record<string, unknown>;
  idempotencyKey: string;
  /** Execution configuration for this run. Defaults are safe: collect mode, isolated steps, no extra concurrency cap. */
  config?: RunExecutionConfig;
}

export interface ControlWorkflowInput {
  runId: string;
  stepId?: string;
  action: ControlAction;
}

export interface ControlWorkflowResult {
  accepted: boolean;
  reason?: string;
}

/**
 * What the persistence layer must provide. Kept as an interface so the executor never owns a
 * database and can be tested with an in-memory fake. A future card wires these to the real tables.
 */
export interface AutomationStore {
  /** Create a run. `exists` is true when an idempotent re-start found an existing run. */
  createRun(input: {
    idempotencyKey: string;
    workflowId: string;
    versionId: number;
    input: Record<string, unknown>;
  }): Promise<{ runId: string; exists: boolean }>;
  getRun(runId: string): Promise<RunRecord | null>;
  /** Create the entry steps of a run, returning their ids. */
  createSteps(input: {
    runId: string;
    steps: Array<{
      stepId: string;
      kind: string;
      effect: StepEffect;
      config?: Record<string, unknown>;
    }>;
  }): Promise<void>;
  getGraph(input: { workflowId: string; versionId: number }): Promise<{
    nodes: Array<{
      id: string;
      kind: string;
      config?: Record<string, unknown>;
    }>;
    edges: Array<{ from: string; to: string; branch?: string }>;
  } | null>;
  getStep(runId: string, stepId: string): Promise<StepRecord | null>;
  listSteps(runId: string): Promise<StepRecord[]>;
  updateStep(
    runId: string,
    stepId: string,
    patch: Partial<StepRecord>,
  ): Promise<void>;
  updateRunStatus(runId: string, status: RunStatus): Promise<void>;
}

/**
 * What the work queue must provide. Mirrors the existing `work_items` contract: idempotent offer
 * on `(kind, key)`, claim/finish/release with leases.
 */
export interface AutomationQueue {
  /** Offer step work, idempotent on `runId:stepId`. */
  offerStep(input: {
    runId: string;
    stepId: string;
    payload?: Record<string, unknown>;
  }): Promise<"queued" | "already">;
}

/**
 * Receipts are what a provider reported back after a dispatch. The receipt store keeps dispatch
 * intents (written before the external call) and external receipts (written when the call returns),
 * so reconciliation can tell whether an unknown mutation actually happened.
 */
export interface DispatchIntent {
  runId: string;
  stepId: string;
  attempt: number;
  idempotencyKey: string;
  effect: StepEffect;
  providerId?: string;
  payload?: Record<string, unknown>;
}

export interface ExternalReceipt {
  runId: string;
  stepId: string;
  attempt: number;
  idempotencyKey: string;
  providerId?: string;
  status: "succeeded" | "failed" | "rejected";
  output?: Record<string, unknown>;
  error?: string;
}

export interface ReceiptStore {
  recordIntent(intent: DispatchIntent): Promise<void>;
  recordReceipt(receipt: ExternalReceipt): Promise<void>;
  listIntents(runId: string): Promise<DispatchIntent[]>;
  listReceipts(runId: string): Promise<ExternalReceipt[]>;
  /** Intents with no matching receipt, or receipts that disagree with their intent. */
  unreconciled(
    runId: string,
  ): Promise<Array<{ intent: DispatchIntent; receipt?: ExternalReceipt }>>;
}

/** Dependencies injected into the executor, so it owns no database and no queue directly. */
export interface AutomationExecutorDeps {
  store: AutomationStore;
  queue: AutomationQueue;
  receipts: ReceiptStore;
  /** Classify a node's effect; defaults to `unknown_mutation` for tools. */
  classifyEffect?: (node: {
    kind: string;
    config?: Record<string, unknown>;
  }) => StepEffect;
  /** Now, defaulting to `() => new Date()`. */
  now?: () => Date;
  /**
   * Validate a step's declared input before it runs. Throwing fails the step with a schema error.
   * Receives the step's config and the input it would run with. Default: no validation.
   */
  validateInput?: (step: {
    config?: Record<string, unknown>;
    input: Record<string, unknown>;
  }) => Promise<void>;
  /**
   * Validate a step's declared output when it completes. Throwing fails the step with a schema error.
   * Receives the step's config and the output it produced. Default: no validation.
   */
  validateOutput?: (step: {
    config?: Record<string, unknown>;
    output: Record<string, unknown>;
  }) => Promise<void>;
}
