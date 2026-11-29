/** A remote control session's WebRTC connection: the SDP answer the authorized control signaling
 * service returns.
 *
 * Signaling is authenticated with the configured shared secret, travels only over an encrypted
 * address (wss://, or ws:// on loopback), and is bounded and cancelable: a person ends a session by
 * aborting its signal, and a misbehaving service cannot keep a handshake slot or leak secrets.
 *
 * Only fixed, safe messages belong here: upstream bodies may contain secrets.
 */
import type { RemoteControlConfig } from "./remote-control-config";

export type RemoteControlCapabilities = {
  pointer: boolean;
  keyboard: boolean;
  clipboard: boolean;
};

export type RemoteControlSession = {
  transport: "webrtc";
  sessionId: string;
  controlUrl: string;
};

export interface RemoteControlProvider {
  readonly transport: "webrtc";
  connect(input: {
    capabilities: RemoteControlCapabilities;
    target: string;
    signal: AbortSignal;
  }): Promise<RemoteControlSession>;
}

/** A target install id is a non-empty, space-free identifier of the machine to take over. */
export function isRemoteControlTarget(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 128 &&
    !/\s/.test(value)
  );
}

/** At least one of pointer, keyboard, clipboard must be opted in: a takeover with no control is not a session. */
export function isRemoteControlCapabilities(
  value: unknown,
): value is RemoteControlCapabilities {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as RemoteControlCapabilities).pointer === "boolean" &&
    typeof (value as RemoteControlCapabilities).keyboard === "boolean" &&
    typeof (value as RemoteControlCapabilities).clipboard === "boolean" &&
    ((value as RemoteControlCapabilities).pointer ||
      (value as RemoteControlCapabilities).keyboard ||
      (value as RemoteControlCapabilities).clipboard)
  );
}

export class RemoteControlError extends Error {}

export const MAX_REMOTE_CONTROL_SESSION_BYTES = 128 * 1024;

type Transport = (url: string, init: RequestInit) => Promise<Response>;

async function readBoundedResponse(response: Response): Promise<string> {
  if (!response.body)
    throw new RemoteControlError(
      "The control service returned an invalid response.",
    );
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_REMOTE_CONTROL_SESSION_BYTES) {
        await reader.cancel();
        throw new RemoteControlError(
          "The control service returned an invalid response.",
        );
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  return body;
}

async function requireSuccess(response: Response): Promise<void> {
  if (response.ok) return;
  await response.body?.cancel();
  throw new RemoteControlError(
    response.status === 429
      ? "The control service is busy. Please retry shortly."
      : "The control service could not start a session. Retry or contact your administrator.",
  );
}

function isRemoteControlSessionAnswer(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 128;
}

export function createRemoteControlProvider(
  config: RemoteControlConfig,
  transport: Transport = fetch,
): RemoteControlProvider {
  return {
    transport: "webrtc",
    async connect({ capabilities, target, signal }) {
      signal.throwIfAborted();
      if (!isRemoteControlCapabilities(capabilities)) {
        throw new RemoteControlError(
          "A remote control session must opt in to pointer, keyboard, or clipboard.",
        );
      }
      if (!isRemoteControlTarget(target)) {
        throw new RemoteControlError(
          "The takeover target is not a valid machine identifier.",
        );
      }
      const body = new FormData();
      body.set("capabilities", JSON.stringify(capabilities));
      body.set("target", target);
      try {
        const response = await transport(config.controlUrl, {
          method: "POST",
          headers: { authorization: `Bearer ${config.sharedSecret}` },
          body,
          signal,
          // A redirect must never send a takeover request to an unconfigured destination.
          redirect: "error",
        });
        await requireSuccess(response);
        const answer = await readBoundedResponse(response);
        if (!isRemoteControlSessionAnswer(answer)) {
          throw new RemoteControlError(
            "The control service returned an invalid response.",
          );
        }
        const [sessionId, controlUrl] = answer.split("\n", 2);
        if (!sessionId || !controlUrl) {
          throw new RemoteControlError(
            "The control service returned an invalid response.",
          );
        }
        return { transport: "webrtc", sessionId, controlUrl };
      } catch (error) {
        if (error instanceof RemoteControlError) throw error;
        throw new RemoteControlError(
          "The control service could not be reached. Please retry.",
        );
      }
    },
  };
}
