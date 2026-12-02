import { randomUUID } from "node:crypto";
import {
  type ApprovalGate,
  currentApprovalContext,
  type HostCommandPolicy,
} from "../approvals/types";
import {
  HOST_ACCESS_DEFAULT_COLS,
  HOST_ACCESS_DEFAULT_ROWS,
  HOST_ACCESS_DESKTOP_LEASE_MS,
  HOST_ACCESS_MAX_TERMINALS,
  HOST_ACCESS_REQUEST_VERSION,
  HOST_ACCESS_TERMINAL_TTL_MS,
  type HostAccessCallRequest,
  type HostAccessRequestVersion,
  type HostAccessDesktopOperation,
  type HostAccessDesktopPollResponse,
  type HostAccessDesktopResult,
  type HostAccessDevice,
  type HostAccessDeviceEnrollment,
  type HostAccessDeviceStatus,
  type HostAccessGrant,
  HostAccessRefusedError,
  type HostAccessStatus,
  type HostAccessTerminal,
  validateHostRelativePath,
} from "./schema";
export { HostAccessRefusedError } from "./schema";

type TimerHandle = ReturnType<typeof setTimeout>;

type OperationState = {
  operation: HostAccessDesktopOperation;
  actorId: string;
  botId: string;
  grantId?: string;
  leasedUntil: number | null;
  expiresAt: number | null;
  expiryTimer: TimerHandle | null;
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  settled: boolean;
};

type TerminalState = {
  id: string;
  grantId: string;
  botId: string;
  actorId: string;
  rows: number;
  cols: number;
  status: "open" | "closed";
  createdAt: number;
  closedAt: number | null;
  expiryTimer: TimerHandle | null;
};

type HostAccessBrokerOptions = {
  approvalGate?: ApprovalGate;
  /**
   * The member's command policy after the team cap (the stricter applies): ask every time, always
   * allow, or never. `never` is refused here before anything reaches the computer. `ask` and `allow`
   * are carried to the desktop with the operation; the server's gate (safety requirements, rules,
   * auto-review) still applies to both. Absent means ask.
   */
  commandPolicy?: (actorId: string) => Promise<HostCommandPolicy>;
  desktopLeaseMs?: number;
  operationTtlMs?: number;
};

export type HostAccessBroker = ReturnType<typeof createHostAccessBroker>;

export function createHostAccessBroker(
  now: () => number = Date.now,
  options: HostAccessBrokerOptions = {},
) {
  const desktopLeaseMs = options.desktopLeaseMs ?? HOST_ACCESS_DESKTOP_LEASE_MS;
  const operationTtlMs = options.operationTtlMs ?? 120_000;
  const grants = new Map<string, HostAccessGrant>();
  const operations = new Map<string, OperationState>();
  let desktopConnectedUntil: number | null = null;
  let desktopLeaseTimer: TimerHandle | null = null;
  const devices = new Map<string, HostAccessDevice>();
  const deviceKeys = new Map<string, string>();
  /** In-flight requests keyed by `requestId`, so a replay returns the same pending operation. */
  const inflight = new Map<string, Promise<unknown>>();
  /** Settled requests keyed by `requestId`, so a replay after completion returns its cached result. */
  const settled = new Map<
    string,
    { ok: boolean; value?: unknown; error?: Error }
  >();
  /** Live terminal sessions, keyed by the opaque id the server hands to callers. */
  const terminals = new Map<string, TerminalState>();

  function publicTerminal(state: TerminalState): HostAccessTerminal {
    return {
      id: state.id,
      grantId: state.grantId,
      botId: state.botId,
      actorId: state.actorId,
      rows: state.rows,
      cols: state.cols,
      status: state.status,
      createdAt: state.createdAt,
      closedAt: state.closedAt,
    };
  }

  function expireStaleTerminals() {
    const current = now();
    for (const state of terminals.values()) {
      if (
        state.status === "open" &&
        current - state.createdAt >= HOST_ACCESS_TERMINAL_TTL_MS
      ) {
        expireTerminal(state.id);
      }
    }
  }

  function openTerminalsForGrant(grantId: string): TerminalState[] {
    expireStaleTerminals();
    return [...terminals.values()].filter(
      (state) => state.grantId === grantId && state.status === "open",
    );
  }

  function terminalFor(terminalId: string): TerminalState | undefined {
    expireStaleTerminals();
    const state = terminals.get(terminalId);
    if (!state || state.status === "closed") return undefined;
    return state;
  }

  function scheduleTerminalExpiry(state: TerminalState) {
    state.expiryTimer = setTimeout(() => {
      expireTerminal(state.id);
    }, HOST_ACCESS_TERMINAL_TTL_MS);
    unrefTimer(state.expiryTimer);
  }

  /** Mark a terminal closed and stop its expiry timer. Pending operations fail on their own clock. */
  function expireTerminal(terminalId: string) {
    const state = terminals.get(terminalId);
    if (!state || state.status === "closed") return;
    state.status = "closed";
    state.closedAt = now();
    if (state.expiryTimer) {
      clearTimeout(state.expiryTimer);
      state.expiryTimer = null;
    }
  }

  function closeTerminalState(terminalId: string) {
    const state = terminals.get(terminalId);
    if (!state || state.status === "closed") return;
    state.status = "closed";
    state.closedAt = now();
    if (state.expiryTimer) {
      clearTimeout(state.expiryTimer);
      state.expiryTimer = null;
    }
  }

  function unrefTimer(timer: TimerHandle) {
    if (typeof timer === "object" && "unref" in timer) {
      (timer as { unref: () => void }).unref();
    }
  }

  function publicGrant(grant: HostAccessGrant): HostAccessGrant {
    return { ...grant };
  }

  function queueCancelFor(state: OperationState) {
    const cancelOperation: HostAccessDesktopOperation = {
      operationId: randomUUID(),
      targetOperationId: state.operation.operationId,
      kind: "cancel",
      botId: state.botId,
      actorId: state.actorId,
      ...(state.grantId ? { grantId: state.grantId } : {}),
    };
    const cancelState: OperationState = {
      operation: cancelOperation,
      actorId: state.actorId,
      botId: state.botId,
      grantId: state.grantId,
      leasedUntil: null,
      expiresAt: now() + operationTtlMs,
      expiryTimer: null,
      resolve: () => {},
      reject: () => {},
      settled: false,
    };
    // A cancel is addressed to a desktop that may never come back for it, and this map has no
    // other bound on it: nothing but `resolveDesktopOperation` ever removed one, so a worker that
    // did not return left the entry here for the life of the process, growing `operations` by one
    // per abandoned operation and leaving `statusFor` reporting it to the person as pending
    // forever. Expiring on the same clock as any other queued operation keeps the window open
    // long enough for a desktop that reconnects to still be told to stop, and gives up on one that
    // does not. Deleted rather than failed, because a cancel has nobody left to reject.
    cancelState.expiryTimer = setTimeout(() => {
      operations.delete(cancelOperation.operationId);
    }, operationTtlMs);
    unrefTimer(cancelState.expiryTimer);
    operations.set(cancelOperation.operationId, cancelState);
  }

  function queueStopFor(actorId: string) {
    const stopOperation: HostAccessDesktopOperation = {
      operationId: randomUUID(),
      kind: "stop",
      botId: "*",
      actorId,
    };
    const stopState: OperationState = {
      operation: stopOperation,
      actorId,
      botId: stopOperation.botId,
      leasedUntil: null,
      expiresAt: now() + operationTtlMs,
      expiryTimer: null,
      resolve: () => {},
      reject: () => {},
      settled: false,
    };
    // A stop is addressed to a desktop that may never come back for it, for the same reason a
    // cancel is: nothing but `resolveDesktopOperation` ever removed this entry, so a worker that
    // never polled left it here for the life of the process, growing `operations` by one per press
    // of Stop and leaving `statusFor` reporting it to the person as pending for ever. Deleted rather
    // than failed, because a stop has nobody left to reject: it used to be built by `enqueue` and
    // discarded with `void`, so it carried a promise nobody held, and a second Stop failed it
    // through that promise with no handler attached.
    stopState.expiryTimer = setTimeout(() => {
      operations.delete(stopOperation.operationId);
    }, operationTtlMs);
    unrefTimer(stopState.expiryTimer);
    operations.set(stopOperation.operationId, stopState);
  }

  function failOperation(state: OperationState, reason: string) {
    if (state.settled) return;
    state.settled = true;
    if (state.expiryTimer) clearTimeout(state.expiryTimer);
    operations.delete(state.operation.operationId);
    if (state.operation.kind !== "cancel" && state.operation.kind !== "stop") {
      queueCancelFor(state);
    }
    state.reject(new HostAccessRefusedError(reason));
  }

  function expireDesktopLeaseIfNeeded() {
    if (desktopConnectedUntil === null || desktopConnectedUntil > now()) return;
    if (desktopLeaseTimer) {
      clearTimeout(desktopLeaseTimer);
      desktopLeaseTimer = null;
    }
    desktopConnectedUntil = null;
    for (const grant of grants.values()) {
      grant.revoked = true;
    }
    const affected = [...operations.values()].filter(
      (state) =>
        state.operation.kind !== "cancel" && state.operation.kind !== "stop",
    );
    for (const state of affected) {
      failOperation(
        state,
        "The native host worker disconnected before the operation finished.",
      );
    }
  }

  function scheduleDesktopLeaseExpiry() {
    if (desktopLeaseTimer) clearTimeout(desktopLeaseTimer);
    desktopLeaseTimer = setTimeout(() => {
      expireDesktopLeaseIfNeeded();
    }, desktopLeaseMs);
    unrefTimer(desktopLeaseTimer);
  }

  function pendingOperations(actorId?: string): HostAccessDesktopOperation[] {
    return [...operations.values()]
      .filter((state) => !state.settled)
      .filter((state) => !actorId || state.actorId === actorId)
      .map((state) => ({ ...state.operation }));
  }

  function enqueue<T>(operation: HostAccessDesktopOperation): Promise<T> {
    const expiresAt =
      operation.kind === "cancel" || operation.kind === "stop"
        ? null
        : now() + operationTtlMs;
    const operationWithExpiry =
      expiresAt === null ? operation : { ...operation, expiresAt };
    return new Promise<T>((resolve, reject) => {
      const state: OperationState = {
        operation: operationWithExpiry,
        actorId: operation.actorId,
        botId: operation.botId,
        grantId: operation.grantId,
        leasedUntil: null,
        expiresAt,
        expiryTimer: null,
        resolve: resolve as (value: unknown) => void,
        reject,
        settled: false,
      };
      if (expiresAt !== null) {
        state.expiryTimer = setTimeout(() => {
          failOperation(
            state,
            "The native host approval expired before the operation finished.",
          );
        }, operationTtlMs);
        unrefTimer(state.expiryTimer);
      }
      operations.set(operation.operationId, state);
    });
  }

  function requireGrant(input: {
    grantId: string;
    botId: string;
    actorId: string;
  }) {
    const grant = grants.get(input.grantId);
    if (!grant || grant.revoked) {
      throw new HostAccessRefusedError(
        "That folder grant is no longer available.",
      );
    }
    if (grant.botId !== input.botId || grant.actorId !== input.actorId) {
      throw new HostAccessRefusedError(
        "That folder was not granted to this Bot and person.",
      );
    }
    return grant;
  }

  return {
    requestFolderGrant(input: {
      botId: string;
      botName: string;
      actorId: string;
      writable?: boolean;
    }): Promise<HostAccessGrant> {
      expireDesktopLeaseIfNeeded();
      return enqueue<HostAccessGrant>({
        operationId: randomUUID(),
        kind: "choose_folder",
        botId: input.botId,
        botName: input.botName,
        actorId: input.actorId,
        writable: input.writable === true,
      });
    },

    rememberGrant(grant: HostAccessGrant) {
      expireDesktopLeaseIfNeeded();
      grants.set(grant.id, publicGrant(grant));
    },

    async callHost(
      input: {
        kind: HostAccessCallRequest["kind"];
        botId: string;
        actorId: string;
        grantId: string;
        relativePath?: string;
        content?: string;
        command?: string;
        writable?: boolean;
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
        version?: HostAccessRequestVersion;
        requestId?: string;
        to?: string;
        subject?: string;
        body?: string;
        attachments?: string[];
      },
      hooks?: {
        /**
         * Called as the operation goes to the desktop, after every check here has passed and never
         * for one refused or answered from storage. The Bot's tools write the action's Activity row
         * here, so the row is on the trail before the desktop can act, as a computer's is.
         */
        onDispatch?: () => Promise<void>;
      },
    ): Promise<unknown> {
      expireDesktopLeaseIfNeeded();
      // Versioned request schema: refuse any schema this service does not speak.
      if (
        input.version !== undefined &&
        input.version !== HOST_ACCESS_REQUEST_VERSION
      ) {
        throw new HostAccessRefusedError(
          `Unsupported request schema version ${String(
            input.version,
          )}. This service speaks ${HOST_ACCESS_REQUEST_VERSION}.`,
        );
      }
      // Dedupe by run/request: a replay of an in-flight request returns the same pending operation,
      // and a replay of a settled request returns its cached result, without queuing a second
      // native operation for the same run/request.
      if (input.requestId) {
        const inFlight = inflight.get(input.requestId);
        if (inFlight) return inFlight;
        const before = settled.get(input.requestId);
        if (before) {
          if (before.ok) return before.value;
          throw before.error;
        }
      }
      requireGrant({
        grantId: input.grantId,
        botId: input.botId,
        actorId: input.actorId,
      });
      const grant = requireGrant(input);
      // Kind-specific required fields, refused here so nothing reaches the desktop without them.
      if (input.kind === "send_mail") {
        if (
          typeof input.to !== "string" ||
          !input.to.trim() ||
          typeof input.subject !== "string" ||
          !input.subject.trim() ||
          typeof input.body !== "string" ||
          !input.body.trim()
        ) {
          throw new HostAccessRefusedError(
            "A mail send needs a recipient, subject and body.",
          );
        }
      }
      // Every path sent to the native host is relative to the granted folder: reject traversal,
      // absolute paths and null bytes before anything is queued.
      if (input.relativePath !== undefined) {
        validateHostRelativePath(input.relativePath);
      }
      // When a grant explicitly marks the folder read-only (`writable: false`), writes and writable
      // commands are refused before reaching the desktop.
      if (
        (input.kind === "write_file" ||
          (input.kind === "run_command" && input.writable === true)) &&
        grant.writable === false
      ) {
        throw new HostAccessRefusedError(
          "This folder was not granted write access. Choose the folder again with write access allowed.",
        );
      }
      // No await unless something is configured: the operation is then queued synchronously, which
      // is what a desktop poll racing this call relies on.
      const commandPolicy =
        input.kind !== "run_command"
          ? undefined
          : options.commandPolicy
            ? await options.commandPolicy(input.actorId)
            : "ask";
      if (commandPolicy === "never")
        throw new HostAccessRefusedError(
          "Commands on your computer are set to never run, by you or by your team. Change it in Settings → Approvals if you want Bots to run commands here.",
        );
      // Safety requirements, rules and auto-review apply whatever the command policy is.
      const approval =
        options.approvalGate &&
        (await options.approvalGate({
          actorId: input.actorId,
          botId: input.botId,
          toolRef: `host/${input.kind}`,
          effect: [
            "write_file",
            "run_command",
            "send_mail",
            "write_terminal",
          ].includes(input.kind)
            ? "write"
            : "read",
          scope: input.grantId,
          args: input,
          target: {
            grantId: grant.id,
            displayName: grant.displayName,
            relativePath: input.relativePath ?? "",
            // What the card and the trail name a command by. See `targetSubject`.
            ...(input.command ? { command: input.command } : {}),
          },
          continuation: currentApprovalContext(),
        }));
      if (approval && "replay" in approval) return approval.replay;
      // The owner may revoke the grant while approval storage was being consulted.
      requireGrant(input);
      // Started before the operation is queued and awaited with it, so the queueing itself stays in
      // this tick (see above).
      const dispatched = hooks?.onDispatch?.();
      const queued = enqueue<unknown>({
        operationId: randomUUID(),
        kind: input.kind,
        botId: input.botId,
        actorId: input.actorId,
        grantId: input.grantId,
        ...(input.relativePath ? { relativePath: input.relativePath } : {}),
        ...(input.content !== undefined ? { content: input.content } : {}),
        ...(input.command ? { command: input.command } : {}),
        ...(input.writable === true ? { writable: true } : {}),
        ...(input.to ? { to: input.to } : {}),
        ...(input.subject ? { subject: input.subject } : {}),
        ...(input.body ? { body: input.body } : {}),
        ...(input.attachments ? { attachments: input.attachments } : {}),
        ...(input.terminalId ? { terminalId: input.terminalId } : {}),
        ...(input.rows !== undefined ? { rows: input.rows } : {}),
        ...(input.cols !== undefined ? { cols: input.cols } : {}),
        ...(input.data !== undefined ? { data: input.data } : {}),
        ...(input.watch !== undefined ? { watch: input.watch } : {}),
        ...(input.query !== undefined ? { query: input.query } : {}),
        ...(commandPolicy ? { commandPolicy } : {}),
      });
      const promise = (async () => {
        const [result] = await Promise.all([queued, dispatched]);
        await approval?.complete(result);
        return result;
      })();
      if (input.requestId) inflight.set(input.requestId, promise);
      try {
        const result = await promise;
        if (input.requestId)
          settled.set(input.requestId, { ok: true, value: result });
        return result;
      } catch (error) {
        if (input.requestId)
          settled.set(input.requestId, {
            ok: false,
            error: error instanceof Error ? error : new Error(String(error)),
          });
        throw error;
      } finally {
        if (input.requestId) inflight.delete(input.requestId);
      }
    },

    nextDesktopOperation(): HostAccessDesktopPollResponse | null {
      expireDesktopLeaseIfNeeded();
      const current = now();
      desktopConnectedUntil = current + desktopLeaseMs;
      scheduleDesktopLeaseExpiry();
      const available = [...operations.values()].find(
        (state) =>
          !state.settled &&
          (state.leasedUntil === null || state.leasedUntil <= current),
      );
      if (!available) return null;
      available.leasedUntil = current + desktopLeaseMs;
      return {
        leaseMs: desktopLeaseMs,
        operations: [{ ...available.operation }],
      };
    },

    resolveDesktopOperation(result: HostAccessDesktopResult) {
      expireDesktopLeaseIfNeeded();
      const state = operations.get(result.operationId);
      if (!state || state.settled) return;
      state.settled = true;
      if (state.expiryTimer) clearTimeout(state.expiryTimer);
      operations.delete(result.operationId);
      if (!result.ok) {
        state.reject(
          new HostAccessRefusedError(
            result.error ?? "The native host operation failed.",
          ),
        );
        return;
      }
      if (state.operation.kind === "choose_folder") {
        if (!result.grant) {
          state.reject(
            new HostAccessRefusedError(
              "The native host did not return a folder grant.",
            ),
          );
          return;
        }
        const grant: HostAccessGrant = {
          id: result.grant.grantId,
          botId: state.botId,
          actorId: state.actorId,
          displayName: result.grant.displayName,
          revoked: false,
        };
        grants.set(grant.id, grant);
        state.resolve(publicGrant(grant));
        return;
      }
      state.resolve(result.result ?? {});
    },

    /** Ends a folder grant, and answers with it, so the trail can name the Bot and the folder. */
    revokeGrant(grantId: string, actorId: string): HostAccessGrant {
      expireDesktopLeaseIfNeeded();
      const grant = grants.get(grantId);
      if (!grant || grant.actorId !== actorId) {
        throw new HostAccessRefusedError(
          "That folder grant is not available to revoke.",
        );
      }
      grant.revoked = true;
      const affected = [...operations.values()].filter(
        (state) =>
          state.grantId === grantId && state.operation.kind !== "cancel",
      );
      for (const state of affected) {
        failOperation(
          state,
          "That folder grant was revoked before the operation finished.",
        );
      }
      return publicGrant(grant);
    },

    stop(actorId: string) {
      expireDesktopLeaseIfNeeded();
      for (const grant of grants.values()) {
        if (grant.actorId === actorId) grant.revoked = true;
      }
      const affected = [...operations.values()].filter(
        (state) =>
          state.actorId === actorId &&
          state.operation.kind !== "cancel" &&
          state.operation.kind !== "stop",
      );
      for (const state of affected) {
        failOperation(state, "Host access was stopped.");
      }
      queueStopFor(actorId);
    },

    statusFor(actorId: string): HostAccessStatus {
      expireDesktopLeaseIfNeeded();
      return {
        grants: [...grants.values()]
          .filter((grant) => grant.actorId === actorId)
          .map(publicGrant),
        pending: pendingOperations(actorId),
        connected:
          desktopConnectedUntil !== null && desktopConnectedUntil > now(),
      };
    },

    /** Enroll a device and issue it a scoped key. The key is shown once. */
    enrollDevice(input: {
      actorId: string;
      deviceId: string;
    }): HostAccessDeviceEnrollment {
      expireDesktopLeaseIfNeeded();
      const id = randomUUID();
      const key = randomUUID();
      const device: HostAccessDevice = {
        id,
        actorId: input.actorId,
        deviceId: input.deviceId,
        key,
        enrolledAt: now(),
        revokedAt: null,
      };
      devices.set(id, device);
      deviceKeys.set(key, id);
      return { device: { ...device, key: "" }, key };
    },

    /** Look up an enrolled device by its scoped key, or undefined when unknown or revoked. */
    deviceForKey(key: string): HostAccessDevice | undefined {
      expireDesktopLeaseIfNeeded();
      const id = deviceKeys.get(key);
      if (!id) return undefined;
      const device = devices.get(id);
      if (!device || device.revokedAt !== null) return undefined;
      return { ...device };
    },

    /** Every enrolled device for one actor, without their secret keys. */
    devicesForActor(actorId: string): HostAccessDeviceStatus[] {
      expireDesktopLeaseIfNeeded();
      return [...devices.values()]
        .filter((device) => device.actorId === actorId)
        .map((device) => ({
          id: device.id,
          deviceId: device.deviceId,
          enrolledAt: device.enrolledAt,
          revokedAt: device.revokedAt,
        }));
    },

    /** Revoke a device: its key no longer works, and every grant it holds ends. */
    revokeDevice(deviceId: string, actorId: string): HostAccessDevice {
      expireDesktopLeaseIfNeeded();
      const device = [...devices.values()].find(
        (d) => d.id === deviceId && d.actorId === actorId,
      );
      if (!device) {
        throw new HostAccessRefusedError(
          "That device is not enrolled for this person.",
        );
      }
      device.revokedAt = now();
      deviceKeys.delete(device.key);
      for (const grant of grants.values()) {
        if (grant.actorId === actorId) grant.revoked = true;
      }
      const affected = [...operations.values()].filter(
        (state) =>
          state.actorId === actorId &&
          state.operation.kind !== "cancel" &&
          state.operation.kind !== "stop",
      );
      for (const state of affected) {
        failOperation(
          state,
          "That device was revoked before the operation finished.",
        );
      }
      return { ...device, key: "" };
    },

    /** Create a bounded terminal session inside a granted folder. Requires the terminal permission. */
    async createTerminal(input: {
      grantId: string;
      botId: string;
      actorId: string;
      cwd?: string;
      rows?: number;
      cols?: number;
    }): Promise<HostAccessTerminal> {
      expireDesktopLeaseIfNeeded();
      const grant = requireGrant({
        grantId: input.grantId,
        botId: input.botId,
        actorId: input.actorId,
      });
      if (grant.terminal !== true) {
        throw new HostAccessRefusedError(
          "This folder was not granted terminal access. Choose the folder again with terminal access allowed.",
        );
      }
      const cwd =
        input.cwd === undefined || input.cwd === ""
          ? "."
          : validateHostRelativePath(input.cwd);
      const rows = input.rows ?? HOST_ACCESS_DEFAULT_ROWS;
      const cols = input.cols ?? HOST_ACCESS_DEFAULT_COLS;
      if (
        openTerminalsForGrant(input.grantId).length >= HOST_ACCESS_MAX_TERMINALS
      ) {
        throw new HostAccessRefusedError(
          "This folder already has the maximum number of open terminals.",
        );
      }
      const id = randomUUID();
      const createdAt = now();
      const state: TerminalState = {
        id,
        grantId: input.grantId,
        botId: input.botId,
        actorId: input.actorId,
        rows,
        cols,
        status: "open",
        createdAt,
        closedAt: null,
        expiryTimer: null,
      };
      terminals.set(id, state);
      scheduleTerminalExpiry(state);
      const queued = enqueue<{ terminalId: string }>({
        operationId: randomUUID(),
        kind: "create_terminal",
        botId: input.botId,
        actorId: input.actorId,
        grantId: input.grantId,
        terminalId: id,
        ...(cwd !== "." ? { relativePath: cwd } : {}),
        rows,
        cols,
      });
      try {
        await queued;
      } catch (error) {
        // The desktop refused to create the session: retract it so nothing is left open.
        expireTerminal(id);
        throw error;
      }
      return publicTerminal(state);
    },

    /** Attach to an open terminal and receive its current output. */
    async attachTerminal(input: { terminalId: string }): Promise<{
      output?: string;
    }> {
      expireDesktopLeaseIfNeeded();
      const state = terminalFor(input.terminalId);
      if (!state) {
        throw new HostAccessRefusedError("That terminal session is not open.");
      }
      requireGrant({
        grantId: state.grantId,
        botId: state.botId,
        actorId: state.actorId,
      });
      return enqueue<{ output?: string }>({
        operationId: randomUUID(),
        kind: "attach_terminal",
        botId: state.botId,
        actorId: state.actorId,
        grantId: state.grantId,
        terminalId: state.id,
      });
    },

    /** Resize an open terminal's viewport, bounded to a sane maximum. */
    async resizeTerminal(input: {
      terminalId: string;
      rows?: number;
      cols?: number;
    }): Promise<void> {
      expireDesktopLeaseIfNeeded();
      const state = terminalFor(input.terminalId);
      if (!state) {
        throw new HostAccessRefusedError("That terminal session is not open.");
      }
      requireGrant({
        grantId: state.grantId,
        botId: state.botId,
        actorId: state.actorId,
      });
      const rows = Math.max(
        1,
        Math.min(input.rows ?? HOST_ACCESS_DEFAULT_ROWS, 200),
      );
      const cols = Math.max(
        1,
        Math.min(input.cols ?? HOST_ACCESS_DEFAULT_COLS, 400),
      );
      state.rows = rows;
      state.cols = cols;
      await enqueue<void>({
        operationId: randomUUID(),
        kind: "resize_terminal",
        botId: state.botId,
        actorId: state.actorId,
        grantId: state.grantId,
        terminalId: state.id,
        rows,
        cols,
      });
    },

    /** Send input to an open terminal. Requires the writable permission. */
    async writeTerminal(input: {
      terminalId: string;
      data: string;
    }): Promise<void> {
      expireDesktopLeaseIfNeeded();
      const state = terminalFor(input.terminalId);
      if (!state) {
        throw new HostAccessRefusedError("That terminal session is not open.");
      }
      const grant = requireGrant({
        grantId: state.grantId,
        botId: state.botId,
        actorId: state.actorId,
      });
      if (grant.writable !== true) {
        throw new HostAccessRefusedError(
          "This folder was not granted write access, so the terminal cannot send input.",
        );
      }
      if (typeof input.data !== "string" || input.data.length === 0) {
        throw new HostAccessRefusedError("Terminal input is required.");
      }
      await enqueue<void>({
        operationId: randomUUID(),
        kind: "write_terminal",
        botId: state.botId,
        actorId: state.actorId,
        grantId: state.grantId,
        terminalId: state.id,
        data: input.data,
      });
    },

    /** Close an open terminal session. */
    async closeTerminal(input: { terminalId: string }): Promise<void> {
      expireDesktopLeaseIfNeeded();
      const state = terminalFor(input.terminalId);
      if (!state) {
        throw new HostAccessRefusedError("That terminal session is not open.");
      }
      requireGrant({
        grantId: state.grantId,
        botId: state.botId,
        actorId: state.actorId,
      });
      await enqueue<void>({
        operationId: randomUUID(),
        kind: "close_terminal",
        botId: state.botId,
        actorId: state.actorId,
        grantId: state.grantId,
        terminalId: state.id,
      });
      closeTerminalState(state.id);
    },

    /** Every open terminal for one grant. */
    terminalsForGrant(grantId: string): HostAccessTerminal[] {
      expireDesktopLeaseIfNeeded();
      return openTerminalsForGrant(grantId).map(publicTerminal);
    },
  };
}
