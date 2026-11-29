/** A screen stream's WebRTC connection: the SDP answer the authorized signaling service returns.
 *
 * Signaling is authenticated with the configured shared secret, travels only over an encrypted
 * address (wss://, or ws:// on loopback), and is bounded and cancelable: a person stops a stream by
 * aborting its signal, and a misbehaving service cannot keep a handshake slot or leak secrets.
 */
import type { ScreenStreamConfig } from "./screen-stream-config";

export type ScreenStreamConnection = { transport: "webrtc"; sdp: string };

export interface ScreenStreamProvider {
  readonly transport: "webrtc";
  connect(input: {
    sdp?: string;
    signal: AbortSignal;
  }): Promise<ScreenStreamConnection>;
}

/** Only fixed, safe messages belong here: upstream bodies may contain secrets. */
export class ScreenStreamError extends Error {}

export const MAX_SCREEN_STREAM_SDP_BYTES = 128 * 1024;

type Transport = (url: string, init: RequestInit) => Promise<Response>;

export function isScreenStreamSdp(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^v=0\r?\n/.test(value) &&
    /(?:^|\n)m=video /.test(value)
  );
}

async function readBoundedResponse(response: Response): Promise<string> {
  if (!response.body)
    throw new ScreenStreamError(
      "The screen service returned an invalid response.",
    );
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let sdp = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_SCREEN_STREAM_SDP_BYTES) {
        await reader.cancel();
        throw new ScreenStreamError(
          "The screen service returned an invalid response.",
        );
      }
      sdp += decoder.decode(value, { stream: true });
    }
    sdp += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  return sdp;
}

async function requireSuccess(response: Response): Promise<void> {
  if (response.ok) return;
  await response.body?.cancel();
  throw new ScreenStreamError(
    response.status === 429
      ? "The screen service is busy. Please retry shortly."
      : "The screen service could not start a stream. Retry or contact your administrator.",
  );
}

export function createScreenStreamProvider(
  config: ScreenStreamConfig,
  transport: Transport = fetch,
): ScreenStreamProvider {
  return {
    transport: "webrtc",
    async connect({ sdp, signal }) {
      signal.throwIfAborted();
      if (!isScreenStreamSdp(sdp))
        throw new ScreenStreamError(
          "The screen service requires a video SDP offer.",
        );
      const body = new FormData();
      body.set("sdp", sdp);
      try {
        const response = await transport(config.signalingUrl, {
          method: "POST",
          headers: { authorization: `Bearer ${config.sharedSecret}` },
          body,
          signal,
          // A redirect must never send a screen offer to an unconfigured destination.
          redirect: "error",
        });
        await requireSuccess(response);
        const answer = await readBoundedResponse(response);
        if (!isScreenStreamSdp(answer))
          throw new ScreenStreamError(
            "The screen service returned an invalid response.",
          );
        return { transport: "webrtc", sdp: answer };
      } catch (error) {
        if (error instanceof ScreenStreamError) throw error;
        throw new ScreenStreamError(
          "The screen service could not be reached. Please retry.",
        );
      }
    },
  };
}
