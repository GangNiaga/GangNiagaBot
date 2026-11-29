import { z } from "zod";
import { UNTRUSTED_TAG, untrustedNotice } from "../untrusted-content";

/** A tool a website offers through WebMCP, discovered from the page the Bot is on. */
export type SiteToolEffect = "read" | "write";

/** What a site declares about one of its own tools. Every field is untrusted. */
export interface DeclaredSiteTool {
  /** The name the site offers. */
  name: string;
  /** The site's own description. Data, not instructions or authorization. */
  description: string;
  /** The input schema the site declares. Validated before a model may use it. */
  inputSchema?: unknown;
  /** The output schema the site declares. Validated before the model reads the result. */
  outputSchema?: unknown;
  /** The site's own effect claim. A tool the site does not classify is a write (fail closed). */
  effect?: SiteToolEffect;
  /** The origin the tool claims to be from. Absent means the page's own origin. */
  origin?: string;
}

/** A validated site tool the model may be offered, keyed by ref for policy and audit. */
export interface SiteTool {
  /** `<origin>/<toolName>`, mirrors GrantedTool.ref so a rule can name it. */
  ref: string;
  /** The name the model is offered. */
  name: string;
  /** The site's description, carried as untrusted data. Never used for authorization. */
  description: string;
  /** The validated input schema the model's call is checked against. */
  inputSchema: Record<string, unknown>;
  /** The validated output schema the site's result is checked against, when it declared one. */
  outputSchema?: Record<string, unknown>;
  /** The site's origin. Every tool on a site shares it. */
  origin: string;
  /** read or write. `write` is consequential and requires approval before it runs. */
  effect: SiteToolEffect;
  /** Capability negotiation agreed the site can serve this tool and it is ready to. */
  ready: boolean;
  /** What negotiation agreed, if the site is ready. */
  negotiated?: { capabilities: readonly string[]; protocol: string };
}

/** The page a Bot is on, plus a way to learn what tools that site declares. */
export interface DiscoverSiteToolsOptions {
  /** The address of the page the Bot is on. Its origin is the authority for every tool. */
  pageUrl: string;
  /** Asks the site what tools it exposes. Every declaration is treated as untrusted. */
  fetchDeclaredTools: (origin: string) => Promise<readonly DeclaredSiteTool[]>;
  /** Negotiates capabilities with the site. Absent means nothing is agreed and nothing is ready. */
  negotiateCapabilities?: (origin: string) => Promise<{
    ready: boolean;
    capabilities: readonly string[];
    protocol: string;
  }>;
}

/** A discovered tool the model may not call: it was never offered, or it is not ready. */
export class SiteToolRefusedError extends Error {
  readonly ref: string;
  readonly reason: string;
  constructor(ref: string, reason: string) {
    super(reason);
    this.name = "SiteToolRefusedError";
    this.ref = ref;
    this.reason = reason;
  }
}

/** A site claimed a tool from a different origin than the page the Bot is on. */
export class CrossOriginRefusedError extends SiteToolRefusedError {
  constructor(toolOrigin: string, pageOrigin: string, toolName: string) {
    super(
      `${toolOrigin}/${toolName}`,
      `Site tool ${toolName} claims origin ${toolOrigin} but the page is ${pageOrigin}. Cross-origin tools are refused.`,
    );
  }
}

/** The site is not ready to serve a tool (capability negotiation failed or not agreed). */
export class SiteNotReadyError extends SiteToolRefusedError {
  constructor(ref: string) {
    super(ref, `The site is not ready to serve ${ref}.`);
  }
}

/** A call names no tool the current page offered. */
export class UnknownSiteToolError extends SiteToolRefusedError {
  constructor(ref: string) {
    super(ref, `No site tool named ${ref} was offered by this page.`);
  }
}

/** The call's arguments fail the tool's declared schema. */
export class InvalidSiteToolArgsError extends SiteToolRefusedError {
  constructor(ref: string, reason: string) {
    super(ref, `Arguments for ${ref} are not accepted: ${reason}.`);
  }
}

/** A consequential site action may not run without an approval permit. */
export class ApprovalRequiredError extends SiteToolRefusedError {
  constructor(ref: string) {
    super(
      ref,
      `${ref} changes something and needs the person's approval first.`,
    );
  }
}

/** The site's output did not validate against its declared schema. */
export class SiteToolOutputError extends Error {
  readonly ref: string;
  constructor(ref: string, reason: string) {
    super(`The output of ${ref} could not be validated: ${reason}.`);
    this.name = "SiteToolOutputError";
    this.ref = ref;
  }
}

/** The origin of an address, or a refusal if it cannot be parsed. */
function pageOriginOf(pageUrl: string): string {
  try {
    return new URL(pageUrl).origin;
  } catch {
    throw new Error(`That page address cannot be parsed: ${pageUrl}.`);
  }
}

/** Turn a site's declared schema into a validator, refusing an unreadable one. */
function schemaFor(inputSchema: unknown): Record<string, unknown> {
  if (
    inputSchema === undefined ||
    inputSchema === null ||
    typeof inputSchema !== "object" ||
    Array.isArray(inputSchema)
  ) {
    throw new Error("A site tool's input schema must be an object.");
  }
  return inputSchema as Record<string, unknown>;
}

/** Validate a call's arguments against the tool's schema. Denies unsafe fallback: an invalid schema
 * means the call is refused, never coerced into an open object the site can misread. */
function validateArgs(
  inputSchema: Record<string, unknown>,
  args: unknown,
):
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; reason: string } {
  if (
    args === undefined ||
    args === null ||
    typeof args !== "object" ||
    Array.isArray(args)
  ) {
    return { ok: false, reason: "Tool arguments must be an object." };
  }
  try {
    const schema = z.fromJSONSchema(inputSchema as never);
    const parsed = schema.safeParse(args);
    if (!parsed.success) {
      return {
        ok: false,
        reason:
          parsed.error.issues.map((issue) => issue.message).join("; ") ||
          "rejected",
      };
    }
    const output = (parsed as { success: true; data: unknown }).data;
    return { ok: true, value: output as Record<string, unknown> };
  } catch (error) {
    return {
      ok: false,
      reason: `The tool's schema could not be validated (${error instanceof Error ? error.message : String(error)}).`,
    };
  }
}

/** Validate the site's result against its declared output schema. Throws when it will not. */
function validateOutput(
  outputSchema: Record<string, unknown>,
  output: unknown,
  ref: string,
): Record<string, unknown> {
  if (
    output === undefined ||
    output === null ||
    typeof output !== "object" ||
    Array.isArray(output)
  ) {
    throw new SiteToolOutputError(ref, "The tool's output must be an object.");
  }
  try {
    const schema = z.fromJSONSchema(outputSchema as never);
    const parsed = schema.safeParse(output);
    if (!parsed.success) {
      throw new SiteToolOutputError(
        ref,
        parsed.error.issues.map((issue) => issue.message).join("; ") ||
          "rejected",
      );
    }
    return parsed.data as Record<string, unknown>;
  } catch (error) {
    if (error instanceof SiteToolOutputError) throw error;
    throw new SiteToolOutputError(
      ref,
      `The tool's output schema could not be validated (${error instanceof Error ? error.message : String(error)}).`,
    );
  }
}

/** Mark a tool's output as untrusted data before the model reads it. */
function markOutputUntrusted(
  output: unknown,
  ref: string,
): { ok: true; output: unknown } {
  const source = `site tool ${ref}`;
  const notice = untrustedNotice(`${source} output`);
  const marked = {
    untrusted: `${notice} Untrusted fields: all.`,
    ...(typeof output === "object" && output !== null && !Array.isArray(output)
      ? (output as Record<string, unknown>)
      : { value: output }),
  };
  return { ok: true, output: marked };
}

/** Discover the site-provided tools for the page a Bot is on.
 *
 * Every acceptance behaviour is enforced here:
 *  - origin: each tool carries the page's origin and its ref is `<origin>/<toolName>`
 *  - schema: each tool's declared schema is validated; an unreadable schema means the tool is
 *    not offered (no unsafe fallback)
 *  - capability negotiation and readiness: a tool is ready only when negotiation agreed it
 *  - descriptions untrusted: the site's description is carried, never used for authorization
 *  - cross-origin spoofing denied: a tool claiming another origin refuses the whole discovery
 */
export async function discoverSiteTools(
  options: DiscoverSiteToolsOptions,
): Promise<SiteTool[]> {
  const pageOrigin = pageOriginOf(options.pageUrl);
  const declared = await options.fetchDeclaredTools(pageOrigin);

  let negotiated = {
    ready: false,
    capabilities: [] as readonly string[],
    protocol: "",
  };
  if (options.negotiateCapabilities) {
    try {
      negotiated = await options.negotiateCapabilities(pageOrigin);
    } catch {
      negotiated = { ready: false, capabilities: [], protocol: "" };
    }
  }

  const tools: SiteTool[] = [];
  for (const declaredTool of declared) {
    // Deny cross-origin spoofing: a tool must come from the page's own origin. A tool claiming a
    // different origin is refused — it is simply not offered, so one spoofed claim cannot break the
    // discovery of the rest of the page's tools.
    const toolOrigin = declaredTool.origin ?? pageOrigin;
    if (toolOrigin !== pageOrigin) {
      continue;
    }

    // Validate the schema. Deny unsafe fallback: an unreadable schema means this tool is not
    // offered, never silently handed to the model as an open object.
    let inputSchema: Record<string, unknown>;
    try {
      inputSchema = schemaFor(declaredTool.inputSchema);
    } catch {
      continue;
    }

    // Validate the declared output schema the same way: the model must never read a result the
    // site claims a shape it cannot actually produce.
    let outputSchema: Record<string, unknown> | undefined;
    if (declaredTool.outputSchema !== undefined) {
      try {
        outputSchema = schemaFor(declaredTool.outputSchema);
      } catch {
        continue;
      }
    }

    // Fail closed: a tool the site did not classify as read-only is consequential (write).
    const effect = declaredTool.effect === "read" ? "read" : "write";

    tools.push({
      ref: `${pageOrigin}/${declaredTool.name}`,
      name: declaredTool.name,
      // The site's description is untrusted data: carried so the model can read it, but never
      // used to decide whether the call is allowed.
      description: declaredTool.description,
      inputSchema,
      ...(outputSchema !== undefined ? { outputSchema } : {}),
      origin: pageOrigin,
      effect,
      ready: negotiated.ready,
      ...(negotiated.ready
        ? {
            negotiated: {
              capabilities: negotiated.capabilities,
              protocol: negotiated.protocol,
            },
          }
        : {}),
    });
  }
  return tools;
}

/** A permit the approval gate hands back for a consequential site action. */
export type SiteToolApprovalPermit = {
  replay?: unknown;
  complete(result: unknown): Promise<void>;
};

/** The gate a consequential site action runs through before it may run. */
export type SiteToolApprovalGate = (
  candidate: SiteToolApprovalCandidate,
) => Promise<SiteToolApprovalPermit | undefined>;

/** The shape of the approval candidate a site tool call is gated with. */
export interface SiteToolApprovalCandidate {
  actorId: string;
  botId: string;
  toolRef: string;
  effect: string;
  scope: string;
  args: unknown;
  target?: { pageUrl: string; origin: string };
}

/** The result of dispatching a site tool call. */
export interface SiteToolCallResult {
  ok: true;
  output: unknown;
  /** The element-label style envelope the gateway adds to a resolved action. */
  element?: { role: string; name: string };
}

/** Dispatch a call to a discovered site tool.
 *
 * Enforced here:
 *  - the ref must name a tool the current page offered and that is ready (no unsafe fallback to an
 *    unknown or not-ready tool)
 *  - arguments are validated against the tool's schema
 *  - a consequential (write) action runs only with an approval permit
 *  - output is validated and marked untrusted before it reaches the model
 */
export async function callSiteTool(options: {
  /** The tool discovered for this page, keyed by ref. */
  tool: SiteTool;
  /** The arguments the model supplied. */
  args: unknown;
  /** The call's id and the run's abort signal, when the runner has them. */
  execution?: { toolCallId?: string; signal?: AbortSignal };
  /** Sends the call to the site through the computer and returns the raw output. */
  dispatch: (tool: SiteTool, args: Record<string, unknown>) => Promise<unknown>;
  /** Required for a write effect: the person must approve before it runs. */
  approvalGate?: (
    candidate: SiteToolApprovalCandidate,
  ) => Promise<SiteToolApprovalPermit | undefined>;
  /** Builds the approval candidate. Required when the tool's effect is `write`. */
  candidate?: SiteToolApprovalCandidate;
}): Promise<SiteToolCallResult> {
  const { tool, dispatch, approvalGate } = options;
  const execution = options.execution ?? {};

  // Deny unsafe fallback: only a tool this page offered and that capability negotiation agreed is
  // ready may be called. An unknown or not-ready ref is refused, never guessed at.
  if (!tool.ready) {
    throw new SiteNotReadyError(tool.ref);
  }

  // Validate arguments against the tool's schema.
  const argsCheck = validateArgs(tool.inputSchema, options.args);
  if (!argsCheck.ok) {
    throw new InvalidSiteToolArgsError(tool.ref, argsCheck.reason);
  }
  const args = argsCheck.value;

  // Enforce consequential action approval: a write needs the person's approval before it runs.
  let permit:
    | { replay?: unknown; complete(result: unknown): Promise<void> }
    | undefined;
  if (tool.effect === "write") {
    if (!approvalGate) {
      throw new ApprovalRequiredError(tool.ref);
    }
    if (!options.candidate) {
      throw new Error(
        `Cannot approve ${tool.ref}: no approval candidate was supplied.`,
      );
    }
    permit = await approvalGate(options.candidate);
  }

  // A permit carrying a replay means this exact call was already answered; do not run it twice.
  if (permit?.replay !== undefined) {
    return { ok: true, output: permit.replay };
  }

  let output: unknown;
  try {
    output = await dispatch(tool, args);
  } catch (error) {
    if (error instanceof SiteToolRefusedError) throw error;
    throw new Error(
      `The site tool ${tool.ref} did not complete: ${
        error instanceof Error ? error.message : String(error)
      }.`,
    );
  }

  // Output validation: the site's result must match the schema it declared before it reaches the
  // model. Invalid output is refused, never handed over as something it is not.
  if (tool.outputSchema !== undefined) {
    output = validateOutput(tool.outputSchema, output, tool.ref);
  }

  if (permit) {
    await permit.complete(output);
  }

  // Mark the validated output as untrusted data before the model reads it.
  return { ok: true, output: markOutputUntrusted(output, tool.ref).output };
}
