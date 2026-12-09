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

export { BudgetCapExceededError, createRunBudget } from "./budget";
export {
  createEventRuleRoutes,
  createWebhookIngressRoutes,
} from "./event-routes";
export type {
  DeliveryResult,
  EventEngineDeps,
  EventRule,
  EventRuleStore,
  Rule,
  RuleExecution,
  RuleGroup,
  RuleLeaf,
  RuleOperator,
  WebhookDelivery,
} from "./event-rule";
export { createEventEngine } from "./event-rule";
export {
  createAutomationExecutor,
  WorkflowNotFoundError,
} from "./executor";
export {
  createPgAutomationStore,
  createPgReceiptStore,
  updateRunOutput,
} from "./pg-store";
export type { PollerDeps, PollResult } from "./poller";
export { createPoller } from "./poller";
export { createWorkflowProjector } from "./projector";
export { classifyEffect, reconcileIntent, reconcileRun } from "./receipts";
export {
  AUTOMATION_WORK_KIND,
  type AutomationRuntime,
  type AutomationRuntimeDeps,
  createAutomationRuntime,
  type WorkflowStepRunner,
} from "./runtime";
export {
  createScriptEngine,
  type ScriptBudget,
  type ScriptEngine,
  type ScriptResult,
  type ScriptScope,
} from "./script-engine";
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
  ExpansionApproval,
  ExpansionVerdict,
  ExternalReceipt,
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
export { parseEventPayload, verifyWebhookDelivery } from "./webhook";
export {
  type CompileWorkflowResult,
  compileWorkflow,
  type WorkflowBuilder,
  WorkflowCompileError,
  type WorkflowNodeKind,
} from "./workflow-dsl";
