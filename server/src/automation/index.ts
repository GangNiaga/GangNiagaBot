/**
 * Public surface of the A02 automation execution, recovery and F80 event rule modules.
 *
 * `createAutomationExecutor` builds `startWorkflow` / `controlWorkflow` over injected persistence,
 * queue and receipt stores. `createWorkflowProjector` builds `projectWorkflowRun`, which derives an
 * immutable run view from the step ledger, receipts and approval waits.
 *
 * F80 event rules: `createEventEngine` builds `handleEvent` / `preview` / `test` over an
 * `EventRuleStore` and an automation executor. `matchesRule` evaluates a typed OR/AND rule group
 * against an event payload. `verifyWebhookDelivery` authenticates a signed webhook over raw bytes.
 */

export {
  createAutomationExecutor,
  WorkflowNotFoundError,
} from "./executor";
export { createWorkflowProjector } from "./projector";
export { createRunBudget, BudgetCapExceededError } from "./budget";
export { classifyEffect, reconcileIntent, reconcileRun } from "./receipts";
export {
  compileWorkflow,
  WorkflowCompileError,
  type CompileWorkflowResult,
  type WorkflowBuilder,
  type WorkflowNodeKind,
} from "./workflow-dsl";
export {
  createEventRuleRoutes,
  createWebhookIngressRoutes,
} from "./event-routes";
export { createEventEngine } from "./event-rule";
export { createPoller } from "./poller";
export {
  createScriptEngine,
  type ScriptBudget,
  type ScriptEngine,
  type ScriptResult,
  type ScriptScope,
} from "./script-engine";
export { verifyWebhookDelivery, parseEventPayload } from "./webhook";
export type {
  EventEngineDeps,
  EventRule,
  EventRuleStore,
  Rule,
  RuleExecution,
  RuleGroup,
  RuleLeaf,
  RuleOperator,
  DeliveryResult,
  WebhookDelivery,
} from "./event-rule";
export type { PollerDeps, PollResult } from "./poller";
export type {
  AutomationExecutorDeps,
  AutomationQueue,
  AutomationStore,
  BudgetCaps,
  BudgetConsumption,
  BudgetReservation,
  ControlAction,
  ControlWorkflowInput,
  ControlWorkflowResult,
  DispatchIntent,
  ExternalReceipt,
  ExpansionApproval,
  ExpansionVerdict,
  ReceiptStore,
  ReconciliationVerdict,
  RunRecord,
  RunStatus,
  RunView,
  StartWorkflowInput,
  StepEffect,
  StepRecord,
  StepStatus,
  StepView,
} from "./types";
