/**
 * Sandboxed script execution for scheduled script triggers (F81).
 *
 * A scheduled script trigger runs a person's script on a cron schedule. The
 * script runs against a scoped surface: a key-value store, read-only fetch,
 * logging and event emission. Nothing in this file owns a database, a queue, a
 * clock or a network client: the host injects them, so every behavior is
 * deterministic under test.
 *
 * Security boundaries:
 *  - The script can only call the injected APIs. There is no module import, no
 *    file system, no process access, and no arbitrary evaluation beyond this
 *    interpreter.
 *  - Every step is counted against a hard budget (steps, wall time, payload
 *    bytes). A script that would breach a cap is refused before it runs further.
 *  - In dry-run, writes (`kv.set`, `emit`) are recorded but never applied, so a
 *    preview can never cause an external effect.
 *  - Event emission is an external effect: outside dry-run the host must treat
 *    it as needing explicit approval before it is acted on.
 *
 * The script language is a small, JSON-serializable AST: programs, blocks,
 * assignments, conditionals, returns, expressions (literals, identifiers,
 * unary/binary operators, calls, member access) and the built-in globals
 * `kv`, `read`, `log`, `emit`.
 */

/** A value the script can compute, limited to JSON-safe values. */
export type ScriptValue =
  | string
  | number
  | boolean
  | null
  | ScriptValue[]
  | ScriptObject;

export interface ScriptObject {
  readonly [key: string]: ScriptValue;
}

/** The scoped surface a script may touch. Writes are the only effects. */
export interface ScriptScope {
  kv: {
    /** Read a keyed value. Returns undefined when the key is absent. */
    get(key: string): ScriptValue | undefined;
    /** Write a keyed value. Returns the previous value, or undefined. */
    set(key: string, value: ScriptValue): ScriptValue | undefined;
  };
  /** Read-only fetch of JSON from a URL. Never a write. */
  read(input: { url: string }): Promise<ScriptValue>;
  /** Record an observation. Never a write. */
  log(message: string): void;
  /** Produce an event for the trigger to match against — an external effect. */
  emit(payload: Record<string, ScriptValue>): void;
}

/** Hard caps for one script execution. An unset cap is unbounded. */
export interface ScriptBudget {
  maxSteps?: number;
  maxTimeMs?: number;
  maxPayloadBytes?: number;
}

/** The result of running one script. */
export interface ScriptResult {
  /** Whether the script emitted at least one event the trigger should act on. */
  matched: boolean;
  /** Events the script emitted. Each is an external effect needing approval. */
  events: Array<{ id: string; payload: Record<string, ScriptValue> }>;
  /** Writes the script performed. Empty in dry-run. */
  writes: Array<{ key: string; value: ScriptValue }>;
  /** Observations the script logged. */
  logs: string[];
  /** Whether the run was a dry run (no writes applied). */
  dryRun: boolean;
  /** How many interpreter steps were consumed. */
  steps: number;
  /** The output of the script's final expression, if it returned one. */
  output?: ScriptValue;
}

/** A budget breach. Carries which cap was breached. */
export class ScriptBudgetExceededError extends Error {
  readonly breached: Array<"steps" | "time" | "payload">;
  constructor(breached: Array<"steps" | "time" | "payload">, message: string) {
    super(message);
    this.name = "ScriptBudgetExceededError";
    this.breached = breached;
  }
}

/** A script stopped by the person before it finished. */
export class ScriptCancelledError extends Error {
  constructor() {
    super("The script was cancelled.");
    this.name = "ScriptCancelledError";
  }
}

/** A script that could not be parsed or executed. */
export class ScriptError extends Error {
  constructor(
    message: string,
    public readonly at?: string,
  ) {
    super(message);
    this.name = "ScriptError";
  }
}

/* -------------------------------------------------------------------------- */
/* AST                                                                       */
/* -------------------------------------------------------------------------- */

export interface ProgramNode {
  kind: "program";
  body: StatementNode[];
}

export type StatementNode =
  | ExpressionStatementNode
  | AssignmentNode
  | IfNode
  | BlockNode
  | ReturnNode;

export interface ExpressionStatementNode {
  kind: "expressionStatement";
  expression: ExpressionNode;
}

export interface AssignmentNode {
  kind: "assignment";
  name: string;
  expression: ExpressionNode;
}

export interface IfNode {
  kind: "if";
  test: ExpressionNode;
  consequent: BlockNode;
  alternate?: BlockNode;
}

export interface BlockNode {
  kind: "block";
  body: StatementNode[];
}

export interface ReturnNode {
  kind: "return";
  expression?: ExpressionNode;
}

export type ExpressionNode =
  | LiteralNode
  | IdentifierNode
  | UnaryNode
  | BinaryNode
  | CallNode
  | MemberNode;

export interface LiteralNode {
  kind: "literal";
  value: ScriptValue;
}

export interface IdentifierNode {
  kind: "identifier";
  name: string;
}

export interface UnaryNode {
  kind: "unary";
  operator: "!" | "-";
  argument: ExpressionNode;
}

export interface BinaryNode {
  kind: "binary";
  operator:
    | "+"
    | "-"
    | "*"
    | "/"
    | "%"
    | "=="
    | "!="
    | "<"
    | ">"
    | "<="
    | ">="
    | "&&"
    | "||";
  left: ExpressionNode;
  right: ExpressionNode;
}

export interface CallNode {
  kind: "call";
  callee: ExpressionNode;
  arguments: ExpressionNode[];
}

export interface MemberNode {
  kind: "member";
  object: ExpressionNode;
  property: string;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                   */
/* -------------------------------------------------------------------------- */

function isTruthy(value: ScriptValue): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") return value.length > 0;
  return true;
}

function formatValue(value: ScriptValue): string {
  if (value === null) return "null";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "[object]";
    }
  }
  return String(value);
}

function binary(
  operator: BinaryNode["operator"],
  left: ScriptValue,
  right: ScriptValue,
): ScriptValue {
  switch (operator) {
    case "+":
      if (typeof left === "string" || typeof right === "string")
        return formatValue(left) + formatValue(right);
      if (typeof left === "number" && typeof right === "number")
        return left + right;
      throw new ScriptError(`cannot add ${typeof left} and ${typeof right}`);
    case "-":
      if (typeof left === "number" && typeof right === "number")
        return left - right;
      throw new ScriptError(
        `cannot subtract ${typeof left} and ${typeof right}`,
      );
    case "*":
      if (typeof left === "number" && typeof right === "number")
        return left * right;
      throw new ScriptError(
        `cannot multiply ${typeof left} and ${typeof right}`,
      );
    case "/":
      if (typeof left === "number" && typeof right === "number")
        return left / right;
      throw new ScriptError(`cannot divide ${typeof left} and ${typeof right}`);
    case "%":
      if (typeof left === "number" && typeof right === "number")
        return left % right;
      throw new ScriptError(`cannot modulo ${typeof left} and ${typeof right}`);
    case "==":
      return left === right;
    case "!=":
      return left !== right;
    case "<":
      if (typeof left === "number" && typeof right === "number")
        return left < right;
      if (typeof left === "string" && typeof right === "string")
        return left < right;
      throw new ScriptError(`cannot compare ${typeof left} < ${typeof right}`);
    case ">":
      if (typeof left === "number" && typeof right === "number")
        return left > right;
      if (typeof left === "string" && typeof right === "string")
        return left > right;
      throw new ScriptError(`cannot compare ${typeof left} > ${typeof right}`);
    case "<=":
      if (typeof left === "number" && typeof right === "number")
        return left <= right;
      if (typeof left === "string" && typeof right === "string")
        return left <= right;
      throw new ScriptError(`cannot compare ${typeof left} <= ${typeof right}`);
    case ">=":
      if (typeof left === "number" && typeof right === "number")
        return left >= right;
      if (typeof left === "string" && typeof right === "string")
        return left >= right;
      throw new ScriptError(`cannot compare ${typeof left} >= ${typeof right}`);
    case "&&":
      return isTruthy(left) ? right : left;
    case "||":
      return isTruthy(left) ? left : right;
  }
}

function unary(
  operator: UnaryNode["operator"],
  argument: ScriptValue,
): ScriptValue {
  switch (operator) {
    case "!":
      return !isTruthy(argument);
    case "-":
      if (typeof argument === "number") return -argument;
      throw new ScriptError(`cannot negate ${typeof argument}`);
  }
}

export interface ScriptEngineDeps {
  scope: ScriptScope;
  budget?: ScriptBudget;
  now?: () => Date;
  id?: () => string;
}

export function createScriptEngine(deps: ScriptEngineDeps) {
  const scope = deps.scope;
  const now = deps.now ?? (() => new Date());
  const id = deps.id ?? (() => crypto.randomUUID());

  const budget = deps.budget ?? {};
  const maxSteps = budget.maxSteps;
  const maxTimeMs = budget.maxTimeMs;
  const maxPayloadBytes = budget.maxPayloadBytes;

  const startTime = now().getTime();
  let steps = 0;
  let payloadBytes = 0;

  async function trackStep(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) {
      throw new ScriptCancelledError();
    }
    steps += 1;
    if (maxSteps !== undefined && steps > maxSteps) {
      throw new ScriptBudgetExceededError(
        ["steps"],
        `Script exceeded its step budget of ${maxSteps}.`,
      );
    }
    if (maxTimeMs !== undefined) {
      const elapsed = now().getTime() - startTime;
      if (elapsed > maxTimeMs) {
        throw new ScriptBudgetExceededError(
          ["time"],
          `Script exceeded its time budget of ${maxTimeMs}ms (ran ${elapsed}ms).`,
        );
      }
    }
    if (signal && steps % 8 === 0) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      if (signal.aborted) {
        throw new ScriptCancelledError();
      }
    }
  }

  function trackPayload(bytes: number): void {
    payloadBytes += bytes;
    if (maxPayloadBytes !== undefined && payloadBytes > maxPayloadBytes) {
      throw new ScriptBudgetExceededError(
        ["payload"],
        `Script exceeded its payload budget of ${maxPayloadBytes} bytes.`,
      );
    }
  }

  function sizeOf(value: ScriptValue): number {
    try {
      return new TextEncoder().encode(JSON.stringify(value)).byteLength;
    } catch {
      return 0;
    }
  }

  async function evaluate(
    node: ExpressionNode,
    env: Map<string, unknown>,
    dryRun: boolean,
    writes: ScriptResult["writes"],
    events: ScriptResult["events"],
    signal?: AbortSignal,
  ): Promise<ScriptValue> {
    await trackStep(signal);

    switch (node.kind) {
      case "literal":
        return node.value;

      case "identifier": {
        const value = env.get(node.name);
        if (value === undefined) {
          throw new ScriptError(`unknown name "${node.name}"`);
        }
        return value as ScriptValue;
      }

      case "unary":
        return unary(
          node.operator,
          await evaluate(node.argument, env, dryRun, writes, events, signal),
        );

      case "binary": {
        const left = await evaluate(
          node.left,
          env,
          dryRun,
          writes,
          events,
          signal,
        );
        const right = await evaluate(
          node.right,
          env,
          dryRun,
          writes,
          events,
          signal,
        );
        return binary(node.operator, left, right);
      }

      case "member": {
        const object = await evaluate(
          node.object,
          env,
          dryRun,
          writes,
          events,
          signal,
        );
        if (
          object === null ||
          object === undefined ||
          typeof object !== "object"
        )
          throw new ScriptError(`cannot read property on ${typeof object}`);
        if (!Object.hasOwn(object, node.property)) {
          return null;
        }
        const value = (object as ScriptObject)[node.property];
        return value === undefined ? null : value;
      }

      case "call": {
        const callee = await evaluate(
          node.callee,
          env,
          dryRun,
          writes,
          events,
          signal,
        );
        const args = await Promise.all(
          node.arguments.map((arg) =>
            evaluate(arg, env, dryRun, writes, events, signal),
          ),
        );
        return invoke(callee, args, dryRun, writes, events);
      }
      default:
        throw new ScriptError("Unknown expression.");
    }
  }

  async function invoke(
    callee: ScriptValue,
    args: ScriptValue[],
    dryRun: boolean,
    writes: ScriptResult["writes"],
    events: ScriptResult["events"],
  ): Promise<ScriptValue> {
    if (typeof callee !== "function") {
      throw new ScriptError(`"${formatValue(callee)}" is not a function`);
    }

    if (callee === scope.kv.get) {
      const [key] = args;
      if (typeof key !== "string")
        throw new ScriptError("kv.get expects a string key");
      trackPayload(sizeOf(key));
      return scope.kv.get(key) ?? null;
    }

    if (callee === scope.kv.set) {
      const [key, value] = args;
      if (typeof key !== "string")
        throw new ScriptError("kv.set expects a string key");
      trackPayload(sizeOf(key) + sizeOf(value));
      if (dryRun) {
        writes.push({ key, value: value as ScriptValue });
        return null;
      }
      const previous = scope.kv.set(key, value as ScriptValue);
      writes.push({ key, value: value as ScriptValue });
      return previous ?? null;
    }

    if (callee === scope.read) {
      const [input] = args;
      if (
        input === null ||
        input === undefined ||
        typeof input !== "object" ||
        Array.isArray(input)
      )
        throw new ScriptError("read expects { url: string }");
      const url = (input as { url?: unknown }).url;
      if (typeof url !== "string")
        throw new ScriptError("read expects { url: string }");
      const value = await scope.read({ url });
      trackPayload(sizeOf(value));
      return value;
    }

    if (callee === scope.log) {
      const [message] = args;
      scope.log(typeof message === "string" ? message : formatValue(message));
      return null;
    }

    if (callee === scope.emit) {
      const [payload] = args;
      if (
        payload === null ||
        payload === undefined ||
        typeof payload !== "object" ||
        Array.isArray(payload)
      )
        throw new ScriptError("emit expects an object payload");
      trackPayload(sizeOf(payload));
      const event = {
        id: id(),
        payload: payload as Record<string, ScriptValue>,
      };
      events.push(event);
      if (!dryRun) scope.emit(event.payload);
      return null;
    }

    throw new ScriptError(`cannot call "${formatValue(callee)}"`);
  }

  async function runStatement(
    node: StatementNode,
    env: Map<string, unknown>,
    dryRun: boolean,
    writes: ScriptResult["writes"],
    events: ScriptResult["events"],
    signal?: AbortSignal,
  ): Promise<{ returned?: ScriptValue }> {
    await trackStep(signal);

    switch (node.kind) {
      case "block": {
        let lastReturned: ScriptValue | undefined;
        for (const statement of node.body) {
          const result = await runStatement(
            statement,
            env,
            dryRun,
            writes,
            events,
            signal,
          );
          if (statement.kind === "return") return result;
          if (result.returned !== undefined) lastReturned = result.returned;
        }
        return { returned: lastReturned };
      }

      case "expressionStatement": {
        const value = await evaluate(
          node.expression,
          env,
          dryRun,
          writes,
          events,
          signal,
        );
        return { returned: value };
      }

      case "assignment": {
        const value = await evaluate(
          node.expression,
          env,
          dryRun,
          writes,
          events,
          signal,
        );
        env.set(node.name, value);
        return {};
      }

      case "if": {
        const test = await evaluate(
          node.test,
          env,
          dryRun,
          writes,
          events,
          signal,
        );
        const branch = isTruthy(test) ? node.consequent : node.alternate;
        if (!branch) return {};
        return runStatement(branch, env, dryRun, writes, events, signal);
      }

      case "return": {
        const value = node.expression
          ? await evaluate(node.expression, env, dryRun, writes, events, signal)
          : null;
        return { returned: value };
      }
      default:
        throw new ScriptError("Unknown statement.");
    }
  }

  /**
   * Run one script. In dry-run mode writes are recorded but never applied, so
   * a preview can never cause an external effect. Returns a structured result
   * the host can act on: whether the script matched, what events it emitted,
   * and what writes it attempted.
   */
  async function run(
    program: ProgramNode,
    providedEnv: Map<string, unknown>,
    options: { dryRun?: boolean; signal?: AbortSignal } = {},
  ): Promise<ScriptResult> {
    if (options.signal?.aborted) {
      throw new ScriptCancelledError();
    }
    const dryRun = options.dryRun ?? false;
    const writes: ScriptResult["writes"] = [];
    const events: ScriptResult["events"] = [];
    const logs: string[] = [];

    const originalLog = scope.log.bind(scope);
    scope.log = (message) => {
      logs.push(message);
      originalLog(message);
    };

    // The scoped globals `kv`, `read`, `log` and `emit` are always available to a
    // script; an explicitly provided environment can shadow them.
    const env = new Map<string, unknown>([
      ["kv", scope.kv],
      ["read", scope.read],
      ["log", scope.log],
      ["emit", scope.emit],
      ...providedEnv,
    ]);

    try {
      const result = await runStatement(
        { kind: "block", body: program.body },
        env,
        dryRun,
        writes,
        events,
        options.signal,
      );
      if (options.signal?.aborted) {
        throw new ScriptCancelledError();
      }
      return {
        matched: events.length > 0,
        events,
        writes,
        logs,
        dryRun,
        steps,
        output: result.returned,
      };
    } finally {
      scope.log = originalLog;
    }
  }

  return {
    run,
    budget: { maxSteps, maxTimeMs, maxPayloadBytes },
  };
}

export type ScriptEngine = ReturnType<typeof createScriptEngine>;
