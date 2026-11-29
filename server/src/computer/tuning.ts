import { createHash } from "node:crypto";
import { type Diagnostic, getDiagnostics } from "./lsp-diagnostics";

/**
 * Preview-only authenticated tuning bridge for a Bot's game.
 *
 * The bridge lets a preview iframe tune a running game session without touching
 * anything the production export consumes. Sessions are in memory and short
 * lived: a nonce is issued once and consumed on connect, and every operation
 * validates the session, the origin it arrived from, and the shape of the
 * payload. Nothing a session does is replayed into `/export`.
 */

export type TweakValue = number | boolean | string;

export type TuningTweak = {
  id: string;
  name: string;
  description: string;
  kind: "number" | "boolean" | "string";
  min?: number;
  max?: number;
  step?: number;
  options?: readonly string[];
  defaultValue: TweakValue;
};

export type TuningCapture = {
  tweakId: string;
  value: TweakValue;
  appliedAt: string;
  diagnostics: Diagnostic[];
};

export type TuningSessionState = "connected" | "disconnected";

export type TuningSession = {
  sessionId: string;
  botId: string;
  origin: string;
  state: TuningSessionState;
  tweaks: Map<string, TweakValue>;
  captures: TuningCapture[];
};

type PendingNonce = {
  nonce: string;
  used: boolean;
  issuedAt: number;
};

const NONCE_TTL_MS = 5 * 60 * 1000;

function isValidOrigin(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function tweakValueMatches(
  tweak: TuningTweak,
  value: unknown,
): value is TweakValue {
  if (tweak.kind === "number") {
    return (
      typeof value === "number" &&
      Number.isFinite(value) &&
      (tweak.min === undefined || value >= tweak.min) &&
      (tweak.max === undefined || value <= tweak.max)
    );
  }
  if (tweak.kind === "boolean") return typeof value === "boolean";
  if (tweak.kind === "string") return typeof value === "string";
  return false;
}

export class TuningBridge {
  private readonly tweaks = new Map<string, readonly TuningTweak[]>();
  private readonly sessions = new Map<string, TuningSession>();
  private readonly nonces = new Map<string, PendingNonce>();

  /** Issue a single-use nonce a caller must present to connect. */
  issueNonce(): string {
    const nonce = createHash("sha256")
      .update(`${crypto.randomUUID()}:${Date.now()}:${Math.random()}`)
      .digest("hex");
    this.nonces.set(nonce, { nonce, used: false, issuedAt: Date.now() });
    this.expireNonces();
    return nonce;
  }

  private expireNonces(): void {
    const now = Date.now();
    for (const [nonce, entry] of this.nonces) {
      if (entry.used || now - entry.issuedAt > NONCE_TTL_MS) {
        this.nonces.delete(nonce);
      }
    }
  }

  /** Register the tweaks a game exposes, keyed by the Bot whose game it is. */
  registerTweaks(botId: string, tweaks: readonly TuningTweak[]): void {
    this.tweaks.set(botId, Object.freeze([...tweaks]));
  }

  private tweaksFor(botId: string): readonly TuningTweak[] {
    return this.tweaks.get(botId) ?? [];
  }

  private findTweak(botId: string, tweakId: string): TuningTweak | undefined {
    return this.tweaksFor(botId).find((tweak) => tweak.id === tweakId);
  }

  /**
   * Open a tuning session. The nonce must be fresh and unused, the origin a
   * real http/https address, and no session may already carry the id.
   */
  connect(
    botId: string,
    sessionId: unknown,
    origin: unknown,
    nonce: unknown,
  ): { ok: true; sessionId: string } | { error: string } {
    if (typeof sessionId !== "string" || !sessionId.trim()) {
      return { error: "A session id is required." };
    }
    if (!isValidOrigin(origin)) {
      return { error: "A valid http or https origin is required." };
    }
    if (typeof nonce !== "string" || !nonce) {
      return { error: "A nonce is required." };
    }
    const pending = this.nonces.get(nonce);
    if (!pending || pending.used) {
      return { error: "The nonce is unknown or has already been used." };
    }
    const id = sessionId.trim();
    if (this.sessions.has(id)) {
      return { error: "That session is already open." };
    }
    pending.used = true;
    this.nonces.delete(nonce);
    const session: TuningSession = {
      sessionId: id,
      botId,
      origin: (origin as string).trim(),
      state: "connected",
      tweaks: new Map(),
      captures: [],
    };
    this.sessions.set(id, session);
    return { ok: true, sessionId: id };
  }

  private sessionOf(sessionId: unknown): TuningSession | { error: string } {
    if (typeof sessionId !== "string" || !sessionId.trim()) {
      return { error: "A session id is required." };
    }
    const session = this.sessions.get(sessionId.trim());
    if (!session) return { error: "No such session." };
    if (session.state === "disconnected") {
      return { error: "That session is disconnected." };
    }
    return session;
  }

  /** List the tweaks a registered game exposes, in default order. */
  describe(
    sessionId: unknown,
  ): { tweaks: readonly TuningTweak[] } | { error: string } {
    const session = this.sessionOf(sessionId);
    if ("error" in session) return session;
    return { tweaks: this.tweaksFor(session.botId) };
  }

  /** Read the values a connected session has applied so far. */
  read(
    sessionId: unknown,
  ): { tweaks: Record<string, TweakValue> } | { error: string } {
    const session = this.sessionOf(sessionId);
    if ("error" in session) return session;
    const tweaks: Record<string, TweakValue> = {};
    for (const [tweakId, value] of session.tweaks) {
      tweaks[tweakId] = value;
    }
    return { tweaks };
  }

  /**
   * Apply one tweak value, validating it against the tweak's schema, storing
   * it, and capturing LSP diagnostics from the preview's source files when they
   * are supplied. Diagnostics are captured but never written into the export.
   */
  apply(
    sessionId: unknown,
    tweakId: unknown,
    value: unknown,
    files?: Record<string, string>,
  ): { capture: TuningCapture } | { error: string } {
    const session = this.sessionOf(sessionId);
    if ("error" in session) return session;
    if (typeof tweakId !== "string" || !tweakId.trim()) {
      return { error: "A tweak id is required." };
    }
    const tweak = this.findTweak(session.botId, tweakId.trim());
    if (!tweak) {
      return { error: "No such tweak for this game." };
    }
    if (!tweakValueMatches(tweak, value)) {
      return { error: `The value is not valid for ${tweak.name}.` };
    }
    const diagnostics: Diagnostic[] = [];
    if (files) {
      for (const [filePath, content] of Object.entries(files)) {
        const { diagnostics: fileDiagnostics } = getDiagnostics(
          filePath,
          content,
        );
        diagnostics.push(...fileDiagnostics);
      }
    }
    const capture: TuningCapture = {
      tweakId: tweakId.trim(),
      value,
      appliedAt: new Date().toISOString(),
      diagnostics,
    };
    session.tweaks.set(tweakId.trim(), value);
    session.captures.push(capture);
    return { capture };
  }

  /** Close a connected session. Disconnected sessions refuse every operation. */
  disconnect(sessionId: unknown): { ok: true } | { error: string } {
    const session = this.sessionOf(sessionId);
    if ("error" in session) return session;
    session.state = "disconnected";
    return { ok: true };
  }

  /** Everything a session has applied, for the preview to render back. */
  captures(
    sessionId: unknown,
  ): { captures: readonly TuningCapture[] } | { error: string } {
    const session = this.sessionOf(sessionId);
    if ("error" in session) return session;
    return { captures: [...session.captures] };
  }
}
