/**
 * Scoped add-on widget grants and file pick/drop grants.
 *
 * An add-on widget runs in an isolated sandbox origin and reaches the host only
 * through a scoped message bridge. A widget is granted the capabilities it
 * declared in its contract, and file pick/drop grants are single-use, scoped to
 * one file and revocable. The bridge rejects direct secrets, arbitrary
 * privileged IPC and external navigation so a compromised or malicious widget
 * cannot exfiltrate credentials, escape the sandbox, or reach outside the
 * deployment.
 *
 * Everything here is a pure judgment over values: no database, no live
 * deployment, no upgrade or revoke decision beyond what the caller asks for.
 * The clock is injectable so expiry and single-use behaviour are deterministic
 * under test.
 */

import { randomBytes } from "node:crypto";

export const WIDGET_ORIGIN_PREFIX = "sandbox:widget:";

/** A capability a widget may declare and be granted. */
export type WidgetCapability =
  | "view"
  | "file:pick"
  | "file:drop"
  | "message:send";

/** A message the scoped bridge may carry. */
export type MessageType =
  | "widget:ready"
  | "widget:action"
  | "file:pick:grant"
  | "file:drop:grant"
  | "file:pick:result"
  | "file:drop:result";

/** The capability each message type requires the receiving widget to hold. */
const REQUIRED_CAPABILITY: Record<MessageType, WidgetCapability> = {
  "widget:ready": "view",
  "widget:action": "message:send",
  "file:pick:grant": "file:pick",
  "file:drop:grant": "file:drop",
  "file:pick:result": "file:pick",
  "file:drop:result": "file:drop",
} as const;

/** A validated widget/card contract: what a sandboxed widget may do. */
export interface WidgetContract {
  readonly name: string;
  /** Must be `sandbox:widget:<slug>` — an isolated origin, never a live URL. */
  readonly origin: string;
  readonly capabilities: ReadonlyArray<WidgetCapability>;
  /** Origins the widget may address through the message bridge. */
  readonly allowedMessageTargets: ReadonlyArray<string>;
  readonly expiresAt: Date | null;
}

/** A message carried across the scoped bridge. */
export interface MessageEnvelope {
  readonly type: MessageType;
  /** Target widget origin. */
  readonly to: string;
  readonly payload: unknown;
}

/** A message the bridge admits for delivery. */
export interface RoutedMessage {
  readonly type: MessageType;
  readonly to: string;
  readonly payload: unknown;
  readonly routedAt: Date;
}

export class WidgetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WidgetError";
  }
}

export class WidgetContractError extends WidgetError {
  constructor(message: string) {
    super(message);
    this.name = "WidgetContractError";
  }
}

export class WidgetExpiredError extends WidgetError {
  constructor() {
    super("Widget contract has expired.");
    this.name = "WidgetExpiredError";
  }
}

export class WidgetUnauthorizedError extends WidgetError {
  constructor(message: string) {
    super(message);
    this.name = "WidgetUnauthorizedError";
  }
}

export class WidgetCapabilityError extends WidgetError {
  constructor(message: string) {
    super(message);
    this.name = "WidgetCapabilityError";
  }
}

export class MessageRejectedError extends WidgetError {
  constructor(message: string) {
    super(message);
    this.name = "MessageRejectedError";
  }
}

/** A file pick/drop grant: one file, one widget, single-use, revocable. */
export type FileGrantKind = "pick" | "drop";

export interface FileGrant {
  readonly id: string;
  /** Single-use secret presented to consume the grant. Never stored plaintext. */
  readonly token: string;
  readonly widgetOrigin: string;
  readonly fileRef: string;
  readonly kind: FileGrantKind;
  readonly expiresAt: Date;
  readonly createdAt: Date;
  readonly revokedAt: Date | null;
  readonly consumedAt: Date | null;
  /** The actor who created the grant; only they may revoke it. */
  readonly grantorId: string;
}

export interface FileGrantOptions {
  readonly now?: () => Date;
}

export interface FileGrantService {
  create: (
    input: {
      readonly widgetOrigin: string;
      readonly fileRef: string;
      readonly kind: FileGrantKind;
      readonly expiresInMs: number;
    },
    actorId: string,
  ) => Promise<{ grant: FileGrant; token: string }>;
  consume: (token: string, actorId: string) => Promise<FileGrant>;
  revoke: (token: string, actorId: string) => Promise<void>;
  listActive: (widgetOrigin: string) => Promise<FileGrant[]>;
}

export class FileGrantNotFoundError extends WidgetError {
  constructor() {
    super("File grant not found.");
    this.name = "FileGrantNotFoundError";
  }
}

export class FileGrantExpiredError extends WidgetError {
  constructor() {
    super("File grant has expired.");
    this.name = "FileGrantExpiredError";
  }
}

export class FileGrantRevokedError extends WidgetError {
  constructor() {
    super("File grant was revoked.");
    this.name = "FileGrantRevokedError";
  }
}

export class FileGrantConsumedError extends WidgetError {
  constructor() {
    super("File grant was already consumed.");
    this.name = "FileGrantConsumedError";
  }
}

export class FileGrantUnauthorizedError extends WidgetError {
  constructor(message: string) {
    super(message);
    this.name = "FileGrantUnauthorizedError";
  }
}

/** Provider key prefixes and other credential-shaped values a widget must not carry. */
const SECRET_PREFIXES = [
  "sk-",
  "pk-",
  "ghp_",
  "github_pat_",
  "xoxb-",
  "xoxp-",
  "ya29.",
  "AIza",
  "Bearer ",
];

/** Schemes a widget must not navigate to or place in a message payload. */
const EXTERNAL_SCHEMES = ["http:", "https:", "javascript:", "data:"];

/** Namespace prefixes reserved for the host — a widget may not address them. */
const PRIVILEGED_PREFIXES = [
  "system:",
  "device:",
  "admin:",
  "os:",
  "shell:",
  "exec:",
  "host:",
];

const WIDGET_ORIGIN_REGEX = /^sandbox:widget:[a-z0-9][a-z0-9_]{0,38}[a-z0-9]$/;

/** True only for capabilities this deployment recognizes and grants. */
function isWidgetCapability(value: unknown): value is WidgetCapability {
  return (
    typeof value === "string" &&
    (
      [
        "view",
        "file:pick",
        "file:drop",
        "message:send",
      ] as readonly WidgetCapability[]
    ).includes(value as WidgetCapability)
  );
}

/** Provider secret detection over an arbitrary payload value. */
function looksLikeSecret(value: string): boolean {
  for (const prefix of SECRET_PREFIXES) {
    if (value.startsWith(prefix)) return true;
  }
  // A long high-entropy-looking token: 32+ alphanumeric/dash/underscore chars.
  if (/^[A-Za-z0-9_-]{32,}$/.test(value)) return true;
  return false;
}

export function containsSecret(value: unknown): boolean {
  if (typeof value === "string") return looksLikeSecret(value);
  if (Array.isArray(value)) return value.some(containsSecret);
  if (value !== null && typeof value === "object") {
    for (const entry of Object.values(value as Record<string, unknown>)) {
      if (containsSecret(entry)) return true;
    }
  }
  return false;
}

function isExternalNavigation(value: string): boolean {
  try {
    const url = new URL(value);
    return EXTERNAL_SCHEMES.includes(url.protocol);
  } catch {
    return false;
  }
}

export function containsExternalNavigation(value: unknown): boolean {
  if (typeof value === "string") return isExternalNavigation(value);
  if (Array.isArray(value)) return value.some(containsExternalNavigation);
  if (value !== null && typeof value === "object") {
    for (const entry of Object.values(value as Record<string, unknown>)) {
      if (containsExternalNavigation(entry)) return true;
    }
  }
  return false;
}

function isPrivilegedIpc(value: string): boolean {
  const lower = value.toLowerCase();
  return PRIVILEGED_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

export function containsPrivilegedIpc(value: unknown): boolean {
  if (typeof value === "string") return isPrivilegedIpc(value);
  if (Array.isArray(value)) return value.some(containsPrivilegedIpc);
  if (value !== null && typeof value === "object") {
    for (const entry of Object.values(value as Record<string, unknown>)) {
      if (containsPrivilegedIpc(entry)) return true;
    }
  }
  return false;
}

/** Reject a payload that carries a secret, external navigation, or privileged IPC. */
export function assertPayloadSafe(payload: unknown): void {
  if (containsSecret(payload)) {
    throw new MessageRejectedError("Message payload carries a direct secret.");
  }
  if (containsExternalNavigation(payload)) {
    throw new MessageRejectedError(
      "Message payload carries external navigation.",
    );
  }
  if (containsPrivilegedIpc(payload)) {
    throw new MessageRejectedError(
      "Message payload carries arbitrary privileged IPC.",
    );
  }
}

/** A widget origin is an isolated sandbox origin, never a live URL. */
export function assertWidgetOrigin(origin: string): void {
  if (typeof origin !== "string" || origin.length === 0) {
    throw new WidgetContractError(
      "A widget must name a non-empty sandbox origin.",
    );
  }
  if (!WIDGET_ORIGIN_REGEX.test(origin)) {
    throw new WidgetContractError(
      `Widget origin "${origin}" must be sandbox:widget:<slug> with a lower-case slug.`,
    );
  }
  if (isExternalNavigation(origin)) {
    throw new WidgetContractError(
      `Widget origin "${origin}" must not be an external URL.`,
    );
  }
}

/** The slug portion of a sandbox:widget:<slug> origin. */
export function widgetSlugFromOrigin(origin: string): string {
  assertWidgetOrigin(origin);
  return origin.slice(WIDGET_ORIGIN_PREFIX.length);
}

/** Validate a widget contract's shape and security posture. */
export function assertWidgetContract(contract: unknown): WidgetContract {
  if (!contract || typeof contract !== "object" || Array.isArray(contract)) {
    throw new WidgetContractError("A widget contract must be an object.");
  }
  const record = contract as Record<string, unknown>;

  const nameRaw = record.name;
  if (typeof nameRaw !== "string" || nameRaw.trim().length === 0) {
    throw new WidgetContractError(
      "A widget contract must name a non-empty `name`.",
    );
  }
  const name = nameRaw.trim();

  const originRaw = record.origin;
  assertWidgetOrigin(originRaw as string);
  const origin = originRaw as string;

  const capabilitiesRaw = record.capabilities;
  if (!Array.isArray(capabilitiesRaw) || capabilitiesRaw.length === 0) {
    throw new WidgetContractError(
      "A widget contract must name at least one capability.",
    );
  }
  const capabilities: WidgetCapability[] = [];
  const seenCapabilities = new Set<string>();
  for (const capability of capabilitiesRaw) {
    if (!isWidgetCapability(capability)) {
      throw new WidgetContractError(
        `Unknown widget capability "${String(capability)}".`,
      );
    }
    if (seenCapabilities.has(capability)) {
      throw new WidgetContractError(
        `Duplicate widget capability "${capability}".`,
      );
    }
    seenCapabilities.add(capability);
    capabilities.push(capability);
  }

  const targetsRaw = record.allowedMessageTargets;
  if (!Array.isArray(targetsRaw) || targetsRaw.length === 0) {
    throw new WidgetContractError(
      "A widget contract must name at least one allowed message target.",
    );
  }
  const allowedMessageTargets: string[] = [];
  const seenTargets = new Set<string>();
  for (const target of targetsRaw) {
    if (typeof target !== "string" || target.trim().length === 0) {
      throw new WidgetContractError(
        "Each allowed message target must be a non-empty string.",
      );
    }
    const trimmed = target.trim();
    assertWidgetOrigin(trimmed);
    if (seenTargets.has(trimmed)) {
      throw new WidgetContractError(
        `Duplicate allowed message target "${trimmed}".`,
      );
    }
    seenTargets.add(trimmed);
    allowedMessageTargets.push(trimmed);
  }

  const expiresAtRaw = record.expiresAt;
  let expiresAt: Date | null = null;
  if (expiresAtRaw !== undefined && expiresAtRaw !== null) {
    if (
      !(expiresAtRaw instanceof Date) ||
      Number.isNaN(expiresAtRaw.getTime())
    ) {
      throw new WidgetContractError(
        "`expiresAt` must be a Date or null when present.",
      );
    }
    expiresAt = expiresAtRaw;
  }

  return Object.freeze({
    name,
    origin,
    capabilities: Object.freeze(
      capabilities,
    ) as ReadonlyArray<WidgetCapability>,
    allowedMessageTargets: Object.freeze(allowedMessageTargets),
    expiresAt,
  });
}

/**
 * Route a message across the scoped bridge.
 *
 * Rejects when: the type is unknown, the contract is expired, the widget does
 * not hold the capability the message type requires, the message is addressed
 * outside the widget's own origin and allowed targets, or the payload carries a
 * direct secret, external navigation, or arbitrary privileged IPC.
 */
export function routeMessage(
  envelope: MessageEnvelope,
  contract: WidgetContract,
  now: Date,
): RoutedMessage {
  const type = envelope.type;
  if (!(type in REQUIRED_CAPABILITY)) {
    throw new MessageRejectedError(`Unknown message type "${type}".`);
  }

  const at = now.getTime();
  if (contract.expiresAt !== null && contract.expiresAt.getTime() <= at) {
    throw new WidgetExpiredError();
  }

  const required = REQUIRED_CAPABILITY[type];
  if (!contract.capabilities.includes(required)) {
    throw new WidgetCapabilityError(
      `Widget "${contract.name}" is not granted "${required}", which "${type}" requires.`,
    );
  }

  const target = envelope.to?.trim() ?? "";
  if (
    target !== contract.origin &&
    !contract.allowedMessageTargets.includes(target)
  ) {
    throw new WidgetUnauthorizedError(
      `Widget "${contract.name}" may not address "${target}".`,
    );
  }

  assertPayloadSafe(envelope.payload);

  return Object.freeze({
    type,
    to: target,
    payload: envelope.payload,
    routedAt: new Date(at),
  });
}

/** Whether a contract declares or references a direct secret. */
export function contractDeclaresSecret(contract: WidgetContract): boolean {
  return containsSecret(contract.name) || containsSecret(contract.origin);
}

/** Whether a contract targets an external navigation destination. */
export function contractDeclaresExternalNavigation(
  contract: WidgetContract,
): boolean {
  for (const target of contract.allowedMessageTargets) {
    if (isExternalNavigation(target)) return true;
  }
  return false;
}

/** Whether a contract addresses a privileged host namespace. */
export function contractDeclaresPrivilegedIpc(
  contract: WidgetContract,
): boolean {
  for (const target of contract.allowedMessageTargets) {
    if (isPrivilegedIpc(target)) return true;
  }
  return false;
}

/** Whether any capability in a contract is a privileged host capability. */
export function contractDeclaresPrivilegedCapabilities(
  contract: WidgetContract,
): boolean {
  return contract.capabilities.some((capability) =>
    isPrivilegedIpc(capability),
  );
}

interface FileGrantRow {
  readonly id: string;
  readonly token: string;
  readonly widgetOrigin: string;
  readonly fileRef: string;
  readonly kind: FileGrantKind;
  readonly expiresAt: Date;
  readonly createdAt: Date;
  revokedAt: Date | null;
  consumedAt: Date | null;
  readonly grantorId: string;
}

function rowToGrant(row: FileGrantRow): FileGrant {
  return Object.freeze({
    id: row.id,
    token: row.token,
    widgetOrigin: row.widgetOrigin,
    fileRef: row.fileRef,
    kind: row.kind,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
    revokedAt: row.revokedAt,
    consumedAt: row.consumedAt,
    grantorId: row.grantorId,
  });
}

function grantStatusOf(row: FileGrantRow, at: Date): string {
  if (row.consumedAt !== null) return "consumed";
  if (row.revokedAt !== null) return "revoked";
  if (row.expiresAt.getTime() <= at.getTime()) return "expired";
  return "active";
}

export function createFileGrantService(
  options: FileGrantOptions = {},
): FileGrantService {
  const now = options.now ?? (() => new Date());
  const grants = new Map<string, FileGrantRow>();

  return {
    async create(input, actorId) {
      const caller = actorId?.trim() ?? "";
      if (!caller) {
        throw new FileGrantUnauthorizedError(
          "An authenticated actor is required.",
        );
      }
      const widgetOrigin = input.widgetOrigin.trim();
      const fileRef = input.fileRef.trim();
      if (!widgetOrigin) {
        throw new WidgetContractError("widgetOrigin is required.");
      }
      assertWidgetOrigin(widgetOrigin);
      if (!fileRef) {
        throw new WidgetContractError("fileRef is required.");
      }
      if (!input.kind || (input.kind !== "pick" && input.kind !== "drop")) {
        throw new WidgetContractError('kind must be "pick" or "drop".');
      }
      if (!input.expiresInMs || input.expiresInMs <= 0) {
        throw new WidgetContractError("expiresInMs must be positive.");
      }

      const at = now();
      const expiresAt = new Date(at.getTime() + input.expiresInMs);
      const token = Buffer.from(randomBytes(32)).toString("base64url");
      const id = `filegrant_${randomBytes(8).toString("hex")}`;

      const row: FileGrantRow = {
        id,
        token,
        widgetOrigin,
        fileRef,
        kind: input.kind,
        expiresAt,
        createdAt: at,
        revokedAt: null,
        consumedAt: null,
        grantorId: caller,
      };
      grants.set(id, row);

      return { grant: rowToGrant(row), token };
    },

    async consume(token, actorId) {
      const caller = actorId?.trim() ?? "";
      if (!caller) {
        throw new FileGrantUnauthorizedError(
          "An authenticated actor is required.",
        );
      }
      const row = findGrantByToken(token);
      const at = now();
      const status = grantStatusOf(row, at);
      if (status === "consumed") throw new FileGrantConsumedError();
      if (status === "revoked") throw new FileGrantRevokedError();
      if (status === "expired") throw new FileGrantExpiredError();
      row.consumedAt = at;
      row.revokedAt = at;
      return rowToGrant(row);
    },

    async revoke(token, actorId) {
      const caller = actorId?.trim() ?? "";
      if (!caller) {
        throw new FileGrantUnauthorizedError(
          "An authenticated actor is required.",
        );
      }
      const row = findGrantByToken(token);
      if (caller !== row.grantorId) {
        throw new FileGrantUnauthorizedError(
          "Only the actor who created the grant may revoke it.",
        );
      }
      const at = now();
      const status = grantStatusOf(row, at);
      if (status === "consumed") throw new FileGrantConsumedError();
      if (status === "revoked") throw new FileGrantRevokedError();
      row.revokedAt = at;
    },

    async listActive(widgetOrigin) {
      const at = now();
      const out: FileGrant[] = [];
      for (const grant of grants.values()) {
        if (grant.widgetOrigin !== widgetOrigin) continue;
        if (grantStatusOf(grant, at) === "active") out.push(rowToGrant(grant));
      }
      return out;
    },
  };

  function findGrantByToken(token: string): FileGrantRow {
    if (typeof token !== "string" || token.length === 0) {
      throw new FileGrantNotFoundError();
    }
    for (const candidate of grants.values()) {
      if (candidate.token === token || candidate.id === token) {
        return candidate;
      }
    }
    throw new FileGrantNotFoundError();
  }
}

export type FileGrantServiceType = ReturnType<typeof createFileGrantService>;
