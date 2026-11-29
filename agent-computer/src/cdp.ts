import type { CDPSession } from "playwright";

/**
 * The CDP methods this computer may send to Chrome. Every other method is refused before it is
 * sent, so nothing here can invoke a Chrome capability the surface never asks for.
 *
 * These are the methods actually used: screencast frames and input (screencast.ts), network
 * interception and user-agent override (page-network.ts), the Recorder's worker
 * (recorder-launcher.ts), and the tab list (browser-tabs.ts).
 */
export const ALLOWED_CDP_METHODS: ReadonlySet<string> = new Set([
  // Page domain: the live screen
  "Page.startScreencast",
  "Page.stopScreencast",
  "Page.screencastFrameAck",
  // Input domain: a person's mouse, keyboard and paste while they hold the wheel
  "Input.dispatchMouseEvent",
  "Input.dispatchKeyEvent",
  "Input.insertText",
  // Fetch domain: signing and origin enforcement for every request the browser sends
  "Fetch.enable",
  "Fetch.disable",
  "Fetch.failRequest",
  "Fetch.continueRequest",
  // Browser domain: identifying a headless browser so it says Chrome
  "Browser.getVersion",
  // Network domain: user-agent override so pages see Chrome, not HeadlessChrome
  "Network.setUserAgentOverride",
  // Runtime domain: reading what a page's scripts report about themselves
  "Runtime.evaluate",
  // Target domain: attaching to workers, frames and the Recorder
  "Target.attachToTarget",
  "Target.detachFromTarget",
  "Target.getTargetInfo",
  "Target.getTargets",
  "Target.sendMessageToTarget",
  "Target.setAutoAttach",
  // ServiceWorker domain: waking the Recorder's worker
  "ServiceWorker.enable",
  "ServiceWorker.startWorker",
  // Debugger domain: reading the Recorder's script source
  "Debugger.enable",
  "Debugger.disable",
  "Debugger.getScriptSource",
  // Letting a worker that stopped at its debugger line run on
  "Runtime.runIfWaitingForDebugger",
]);

/** A CDP method this computer is not allowed to send. */
export class CdpMethodRefusedError extends Error {
  constructor(readonly method: string) {
    super(`CDP method ${method} is not on the allowlist.`);
    this.name = "CdpMethodRefusedError";
  }
}

/** A CDPSession that refuses any method not on the allowlist. */
export function restrict(session: CDPSession): CDPSession {
  const originalSend = session.send.bind(session);
  return new Proxy(session, {
    get(target: CDPSession, prop: string | symbol, receiver: unknown) {
      const value = Reflect.get(target, prop, receiver);
      if (prop === "send") {
        return ((method: string, params?: unknown) => {
          if (!ALLOWED_CDP_METHODS.has(method)) {
            throw new CdpMethodRefusedError(method);
          }
          return originalSend(method as never, params as never);
        }) as unknown as CDPSession["send"];
      }
      return value;
    },
  });
}

/**
 * Diagnostics errors for CDP-driven actions. Each one is a distinct condition a caller can act on,
 * rather than a generic "the browser failed" that leaves a Bot retrying the same thing for ever.
 */

/** The ref names nothing on the page, or the element it named has left it. */
export class MissingElementError extends Error {
  constructor(readonly ref: string) {
    super(`Nothing on this page has the ref ${ref}.`);
    this.name = "MissingElementError";
  }
}

/** More than one element matches a description, so the Bot must narrow it. */
export class AmbiguousTargetError extends Error {
  constructor(readonly description: string) {
    super(`More than one element matches ${description}.`);
    this.name = "AmbiguousTargetError";
  }
}

/** The page's content has moved on past the revision the caller is acting on. */
export class ChangedContentError extends Error {
  constructor(
    readonly seenRevision: number,
    readonly currentRevision: number,
  ) {
    super(
      `The page is at content revision ${currentRevision}, but this acts on revision ${seenRevision}.`,
    );
    this.name = "ChangedContentError";
  }
}

/** The action landed but its effect on the page cannot be determined. */
export class UnknownEffectError extends Error {
  constructor(readonly action: string) {
    super(`The effect of ${action} cannot be determined from the page.`);
    this.name = "UnknownEffectError";
  }
}
