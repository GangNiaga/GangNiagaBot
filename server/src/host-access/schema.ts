export const HOST_ACCESS_DESKTOP_LEASE_MS = 15_000;

/** The request schema version the host utility service speaks. Bumped only additively; anything else is refused. */
export const HOST_ACCESS_REQUEST_VERSION = 1;

export type HostAccessRequestVersion = typeof HOST_ACCESS_REQUEST_VERSION;

/** One authenticated request to the local host utility service. `version` locks the schema the caller expects; `requestId` dedupes replays of the same run/request. */
export type HostAccessCallRequest = {
  version: HostAccessRequestVersion;
  requestId: string;
  kind:
    | "list_files"
    | "read_file"
    | "write_file"
    | "run_command"
    | "send_mail"
    | "read_call_history"
    | "read_sms_history"
    | "create_terminal"
    | "attach_terminal"
    | "resize_terminal"
    | "write_terminal"
    | "close_terminal"
    | "watch_files"
    | "search_files";
  botId: string;
  actorId: string;
  grantId: string;
  relativePath?: string;
  content?: string;
  command?: string;
  writable?: boolean;
  /** Mail send: recipient address. */
  to?: string;
  /** Mail send: message subject. */
  subject?: string;
  /** Mail send: message body text. */
  body?: string;
  /** Mail send: attachment grant-relative paths to include. */
  attachments?: string[];
  /** Terminal session being attached to, resized, written to, or closed. */
  terminalId?: string;
  /** Terminal viewport size, in rows and columns. */
  rows?: number;
  cols?: number;
  /** Input sent to a terminal session. */
  data?: string;
  /** Directory or glob a watch operation observes. */
  watch?: string;
  /** Pattern a search operation looks for inside the granted folder. */
  query?: string;
};

export type HostAccessOperationKind =
  | "choose_folder"
  | "list_files"
  | "read_file"
  | "write_file"
  | "run_command"
  | "send_mail"
  | "read_call_history"
  | "read_sms_history"
  | "create_terminal"
  | "attach_terminal"
  | "resize_terminal"
  | "write_terminal"
  | "close_terminal"
  | "watch_files"
  | "search_files"
  | "cancel"
  | "stop";

export type HostAccessGrant = {
  id: string;
  botId: string;
  actorId: string;
  displayName: string;
  revoked: boolean;
  /** The canonical approved root of this grant. Opaque to the server; the desktop owns the path. */
  root?: string;
  /** Whether this grant allows file writes and writable commands. Defaults to false. */
  writable?: boolean;
  /** Whether this grant allows terminal sessions. Defaults to false. */
  terminal?: boolean;
};

/** One live terminal session tracked by the broker, keyed by its own opaque id. */
export type HostAccessTerminal = {
  id: string;
  grantId: string;
  botId: string;
  actorId: string;
  rows: number;
  cols: number;
  status: "open" | "closed";
  createdAt: number;
  closedAt: number | null;
};

/** Maximum terminals one grant may hold open at once. */
export const HOST_ACCESS_MAX_TERMINALS = 4;

/** Default terminal viewport, in rows and columns. */
export const HOST_ACCESS_DEFAULT_ROWS = 24;
export const HOST_ACCESS_DEFAULT_COLS = 80;

/** How long a terminal session may stay open before the broker reclaims it. */
export const HOST_ACCESS_TERMINAL_TTL_MS = 10 * 60 * 1000;

/**
 * Validate a path relative to a granted folder before it is sent to the native host.
 *
 * Rejects absolute paths (they name outside the grant), null bytes (they can hide bytes from
 * native review), and `..` / `.` segments (they can escape the granted folder). Symlinks are
 * denied by the native host, which canonicalizes every path against the approved root before it
 * acts; this function rejects the shapes a symlink escape would have to take to reach the server.
 */
export function validateHostRelativePath(relativePath: unknown): string {
  if (typeof relativePath !== "string" || !relativePath) {
    throw new HostAccessRefusedError(
      "A path relative to the granted folder is required.",
    );
  }
  if (relativePath.includes("\0")) {
    throw new HostAccessRefusedError("A path must not contain null bytes.");
  }
  if (
    relativePath.startsWith("/") ||
    relativePath.startsWith("\\") ||
    /^[A-Za-z]:/.test(relativePath)
  ) {
    throw new HostAccessRefusedError(
      "A path must be relative to the granted folder, not absolute.",
    );
  }
  if (relativePath === ".") {
    return ".";
  }
  const segments = relativePath.split(/[/\\]+/);
  for (const segment of segments) {
    if (segment === ".." || segment === "") {
      throw new HostAccessRefusedError(
        "A path must not escape the granted folder.",
      );
    }
    if (segment === ".") {
      throw new HostAccessRefusedError(
        "A path must not name the current folder as a segment.",
      );
    }
  }
  return relativePath;
}

/** Refused by the host-access service before anything reaches the native host. */
export class HostAccessRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HostAccessRefusedError";
  }
}

export type HostAccessDesktopOperation = {
  operationId: string;
  targetOperationId?: string;
  kind: HostAccessOperationKind;
  botId: string;
  actorId: string;
  grantId?: string;
  botName?: string;
  relativePath?: string;
  content?: string;
  command?: string;
  writable?: boolean;
  /** For a command: the member's policy after the team cap, so the native dialog can say so. */
  commandPolicy?: "ask" | "allow" | "never";
  to?: string;
  subject?: string;
  body?: string;
  attachments?: string[];
  /** Terminal session being created, attached to, resized, written to, or closed. */
  terminalId?: string;
  /** Terminal viewport size, in rows and columns. */
  rows?: number;
  cols?: number;
  /** Input sent to a terminal session. */
  data?: string;
  /** Directory or glob a watch operation observes. */
  watch?: string;
  /** Pattern a search operation looks for inside the granted folder. */
  query?: string;
  expiresAt?: number;
};

export type HostAccessDesktopResult = {
  operationId: string;
  ok: boolean;
  result?: unknown;
  error?: string;
  grant?: {
    grantId: string;
    displayName: string;
  };
};

export type HostAccessDesktopPollResponse = {
  operations: HostAccessDesktopOperation[];
  leaseMs: number;
};

export type HostAccessStatus = {
  grants: HostAccessGrant[];
  pending: HostAccessDesktopOperation[];
  connected: boolean;
};

/** A device that has enrolled with this OpenBot, keyed by its own scoped device key. */
export type HostAccessDevice = {
  id: string;
  /** The person who enrolled this device. */
  actorId: string;
  /** The device's own opaque id, from the desktop app. */
  deviceId: string;
  /** The scoped key this device presents on each call. Never a vendor token. */
  key: string;
  enrolledAt: number;
  revokedAt: number | null;
};

/** What enrolling a device answers: the scoped key the device uses thereafter. */
export type HostAccessDeviceEnrollment = {
  device: HostAccessDevice;
  /** The scoped key, shown once. The device keeps it; the server only ever hashes it. */
  key: string;
};

/** What GET /api/host-access/devices answers for each enrolled device. */
export type HostAccessDeviceStatus = {
  id: string;
  deviceId: string;
  enrolledAt: number;
  revokedAt: number | null;
};

/**
 * What `GET /api/host-access` answers: the broker's status, and whether this OpenBot has a desktop
 * host at all. Only OpenBot Desktop gives the server one (`OPENBOT_DESKTOP_HOST_TOKEN`), so a server
 * started any other way can never reach a folder, and the page says so instead of waiting for it.
 */
export type HostAccessRouteStatus = HostAccessStatus & { desktop: boolean };

export function asHostAccessDesktopResult(
  value: unknown,
): HostAccessDesktopResult | null {
  if (!value || typeof value !== "object") return null;
  const result = value as Partial<HostAccessDesktopResult>;
  if (typeof result.operationId !== "string" || !result.operationId)
    return null;
  if (typeof result.ok !== "boolean") return null;
  if (!result.ok) {
    return {
      operationId: result.operationId,
      ok: false,
      error:
        typeof result.error === "string" && result.error.trim()
          ? result.error
          : "The native host operation failed.",
    };
  }
  const grant = result.grant;
  return {
    operationId: result.operationId,
    ok: true,
    ...("result" in result ? { result: result.result } : {}),
    ...(grant &&
    typeof grant === "object" &&
    typeof grant.grantId === "string" &&
    grant.grantId &&
    typeof grant.displayName === "string" &&
    grant.displayName
      ? {
          grant: {
            grantId: grant.grantId,
            displayName: grant.displayName,
          },
        }
      : {}),
  };
}
