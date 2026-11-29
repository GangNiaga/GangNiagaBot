import { createHash } from "node:crypto";

/** A build's destination: local (no transfer) or an authorized cloud endpoint. */
export type WebdevBuildType = "local" | "cloud";

/** Refused build input: the build type was not one of the two explicit choices. */
export class WebdevBuildError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebdevBuildError";
  }
}

/** The default build engine is not configured: reports unavailable rather than inventing output. */
export class WebdevBuildUnavailableError extends WebdevBuildError {
  constructor(message: string) {
    super(message);
    this.name = "WebdevBuildUnavailableError";
  }
}

/** Refused Shopify input: the dev-store call could not be authorized or validated. */
export class WebdevShopifyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebdevShopifyError";
  }
}

/** No authorized Shopify dev-store or scoped token is configured: reports unavailable. */
export class WebdevShopifyUnavailableError extends WebdevShopifyError {
  constructor(message: string) {
    super(message);
    this.name = "WebdevShopifyUnavailableError";
  }
}

/** The Shopify operations the deployment is authorized to run against a dev store. */
export type WebdevShopifyOperation =
  | "shopify_list_products"
  | "shopify_get_product";

/** Input to a web project build. `buildType` is explicit and required: nothing defaults to cloud. */
export type WebdevBuildInput = {
  /** "local" builds in place with no transfer; "cloud" sends to an authorized cloud endpoint. */
  buildType: WebdevBuildType;
  /** The project directory to build, relative to the workspace. */
  projectPath?: string;
  /** Required when `buildType === "cloud"`: the deployment's authorized cloud build endpoint. */
  cloudEndpoint?: string;
  /** Required when `buildType === "cloud"`: a scoped cloud build token, not full credentials. */
  cloudToken?: string;
  /** Aborts the build before it produces output. */
  signal?: AbortSignal;
  /** Explicit artifact id the build is stored under; honors resumable re-opening by id. */
  artifactId?: string;
};

/** A real build result: validated output, never fabricated. */
export type WebdevBuildResult = {
  kind: "webdev.build";
  buildType: WebdevBuildType;
  /** The build's real output (log, artifact list, or URL). Empty output is refused. */
  output: string;
  /** Byte count of the real output. */
  bytes: number;
  /** Digest of the real output, for resumable re-opening by id. */
  digest: string;
  /** Artifact id the build is stored under, when a durable record is kept. */
  artifactId?: string;
  provenance: {
    source: string;
    builtAt: number;
  };
};

/** A pluggable build engine. The default reports unavailable; a host injects an authorized one. */
export type WebdevBuilder = (input: {
  buildType: WebdevBuildType;
  projectPath?: string;
  cloudEndpoint?: string;
  cloudToken?: string;
  signal?: AbortSignal;
}) => Promise<{ output: string; bytes?: number; artifactId?: string }>;

function defaultBuildSource(input: WebdevBuildInput): string {
  if (input.buildType === "cloud") {
    return `cloud:${input.cloudEndpoint ?? ""}`;
  }
  return `local:${input.projectPath ?? "."}`;
}

export function defaultWebdevBuilder(): WebdevBuilder {
  return async ({ signal }) => {
    if (signal?.aborted) {
      throw new WebdevBuildUnavailableError("The build was canceled.");
    }
    throw new WebdevBuildUnavailableError(
      "No local build engine is installed. Authorized cloud build must be configured.",
    );
  };
}

/**
 * Build a web project with an explicit local vs authorized cloud choice.
 *
 * Enforced here:
 *  - `buildType` is required and must be "local" or "cloud" (no forced transfer, no default to cloud)
 *  - cloud build requires an authorized `cloudEndpoint` and a scoped `cloudToken`
 *  - the default engine reports unavailable rather than inventing output
 *  - output must be real and non-empty; an aborted signal reports unavailable
 */
export async function buildWebProject(
  input: WebdevBuildInput,
  builder: WebdevBuilder = defaultWebdevBuilder(),
): Promise<WebdevBuildResult> {
  const buildType = input.buildType;
  if (buildType !== "local" && buildType !== "cloud") {
    throw new WebdevBuildError(
      `Unsupported build type "${String(buildType)}". Use "local" or "cloud".`,
    );
  }

  if (buildType === "cloud") {
    if (!input.cloudEndpoint || typeof input.cloudEndpoint !== "string") {
      throw new WebdevBuildError(
        "Cloud build requires an authorized cloudEndpoint.",
      );
    }
    if (!input.cloudToken || typeof input.cloudToken !== "string") {
      throw new WebdevBuildError("Cloud build requires a scoped cloudToken.");
    }
  }

  if (input.signal?.aborted) {
    throw new WebdevBuildUnavailableError(
      "The build was canceled before processing.",
    );
  }

  let built: { output: string; bytes?: number; artifactId?: string };
  try {
    built = await builder({
      buildType,
      projectPath: input.projectPath,
      cloudEndpoint: input.cloudEndpoint,
      cloudToken: input.cloudToken,
      signal: input.signal,
    });
  } catch (error) {
    if (error instanceof WebdevBuildError) throw error;
    throw new WebdevBuildError(
      `The build did not complete: ${
        error instanceof Error ? error.message : String(error)
      }.`,
    );
  }

  if (input.signal?.aborted) {
    throw new WebdevBuildUnavailableError(
      "The build was canceled during processing.",
    );
  }

  const output = typeof built.output === "string" ? built.output : "";
  if (output.length === 0) {
    throw new WebdevBuildError("The build returned no real output.");
  }

  const builtAt = Date.now();
  const outputBytes = Buffer.from(output, "utf8");
  const digest = createHash("sha256").update(outputBytes).digest("hex");
  const artifactId =
    input.artifactId ??
    built.artifactId ??
    createHash("sha256")
      .update(`${digest}:${outputBytes.byteLength}:${buildType}`)
      .digest("hex")
      .slice(0, 24);

  return {
    kind: "webdev.build",
    buildType,
    output,
    bytes: built.bytes ?? outputBytes.byteLength,
    digest,
    ...(artifactId !== undefined ? { artifactId } : {}),
    provenance: {
      source: defaultBuildSource(input),
      builtAt,
    },
  };
}

/** Input to an authorized Shopify dev-store operation. */
export type WebdevShopifyInput = {
  /** The authorized Shopify dev store, by the address the person knows it by (e.g. store.myshopify.com). */
  storeDomain: string;
  /** A scoped token for this dev store, not full shop credentials. */
  scopedToken: string;
  /** One of the operations the deployment is authorized to run against the dev store. */
  operation: WebdevShopifyOperation;
  /** The operation's arguments, validated by the Shopify adapter before it runs. */
  args?: Record<string, unknown>;
  /** Aborts the operation before it produces output. */
  signal?: AbortSignal;
};

/** A real Shopify result: validated output, never fabricated. */
export type WebdevShopifyResult = {
  kind: "webdev.shopify";
  storeDomain: string;
  operation: WebdevShopifyOperation;
  /** The dev store's real output. */
  output: unknown;
};

/** A pluggable Shopify client for a dev store. The default reports unavailable. */
export type WebdevShopify = (input: WebdevShopifyInput) => Promise<{
  output: unknown;
}>;

export function defaultWebdevShopify(): WebdevShopify {
  return async ({ signal }) => {
    if (signal?.aborted) {
      throw new WebdevShopifyUnavailableError(
        "The Shopify operation was canceled.",
      );
    }
    throw new WebdevShopifyUnavailableError(
      "No authorized Shopify dev store is configured. Set a scoped dev-store token and authorized store domain.",
    );
  };
}

/**
 * Run an authorized Shopify dev-store operation.
 *
 * Enforced here:
 *  - `storeDomain` and `scopedToken` are required (authorized dev-store, scoped token)
 *  - the default client reports unavailable rather than inventing output
 *  - output must be real; an aborted signal reports unavailable
 */
export async function shopifyDevStoreOperation(
  input: WebdevShopifyInput,
  shopify: WebdevShopify = defaultWebdevShopify(),
): Promise<WebdevShopifyResult> {
  if (!input.storeDomain || typeof input.storeDomain !== "string") {
    throw new WebdevShopifyError(
      "A Shopify dev-store operation requires an authorized storeDomain.",
    );
  }
  if (!input.scopedToken || typeof input.scopedToken !== "string") {
    throw new WebdevShopifyError(
      "A Shopify dev-store operation requires a scoped scopedToken.",
    );
  }
  if (
    input.operation !== "shopify_list_products" &&
    input.operation !== "shopify_get_product"
  ) {
    throw new WebdevShopifyError(
      `Unsupported Shopify operation "${String(input.operation)}". Use shopify_list_products or shopify_get_product.`,
    );
  }

  if (input.signal?.aborted) {
    throw new WebdevShopifyUnavailableError(
      "The Shopify operation was canceled before processing.",
    );
  }

  let fetched: { output: unknown };
  try {
    fetched = await shopify({
      storeDomain: input.storeDomain,
      scopedToken: input.scopedToken,
      operation: input.operation,
      args: input.args,
      signal: input.signal,
    });
  } catch (error) {
    if (error instanceof WebdevShopifyError) throw error;
    throw new WebdevShopifyError(
      `The Shopify operation did not complete: ${
        error instanceof Error ? error.message : String(error)
      }.`,
    );
  }

  if (input.signal?.aborted) {
    throw new WebdevShopifyUnavailableError(
      "The Shopify operation was canceled during processing.",
    );
  }

  const output =
    fetched.output === undefined || fetched.output === null
      ? {}
      : fetched.output;

  return {
    kind: "webdev.shopify",
    storeDomain: input.storeDomain,
    operation: input.operation,
    output,
  };
}

/** A publish candidate handed to the existing approvals gate (`service.gate`). */
export type WebdevPublishCandidate = {
  actorId: string;
  botId: string;
  toolRef: string;
  effect: "write";
  scope: string;
  args: {
    buildType?: WebdevBuildType;
    projectPath?: string;
    storeDomain?: string;
  };
  target: {
    kind: "site";
    url: string;
  };
};

/** Build the approval candidate for publishing a built site (a "publishing" action that asks first). */
export function publishApprovalCandidate(input: {
  actorId: string;
  botId: string;
  projectPath?: string;
  buildType?: WebdevBuildType;
  storeDomain?: string;
  siteUrl: string;
}): WebdevPublishCandidate {
  const { actorId, botId, siteUrl } = input;
  return {
    actorId,
    botId,
    toolRef: "webdev_publish",
    effect: "write",
    scope: "webdev",
    args: {
      buildType: input.buildType ?? "local",
      projectPath: input.projectPath,
      ...(input.storeDomain ? { storeDomain: input.storeDomain } : {}),
    },
    target: { kind: "site", url: siteUrl },
  };
}
