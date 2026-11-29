/** Screen streaming is independently opted in: chat, dictation and voice credentials never enable it.
 *
 * The person explicitly chooses to share their screen, through an authorized WebRTC backend whose
 * signaling address and shared secret are configured here. Nothing defaults to a public port and no
 * capture is hidden: the URL is required, must be encrypted (wss://, or ws:// only on loopback), and
 * carries no credentials, query, fragment, or path.
 */
export type ScreenStreamConfig = {
  provider: "webrtc";
  /** The WebRTC signaling address, exclusive of trailing slashes. */
  signalingUrl: string;
  /** The bearer secret the screen client sends to the signaling address. */
  sharedSecret: string;
};

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "[::1]"]);

export function screenStreamConfig(
  environment: Record<string, string | undefined>,
): ScreenStreamConfig | undefined {
  const provider = environment.SCREEN_STREAM_PROVIDER?.trim();
  const signalingUrl = environment.SCREEN_STREAM_SIGNALING_URL?.trim();
  const sharedSecret = environment.SCREEN_STREAM_SHARED_SECRET?.trim();
  if (!provider && !signalingUrl && !sharedSecret) return undefined;
  if (provider !== "webrtc") {
    throw new Error("SCREEN_STREAM_PROVIDER must be webrtc.");
  }
  if (!signalingUrl || !sharedSecret) {
    throw new Error(
      "SCREEN_STREAM_SIGNALING_URL and SCREEN_STREAM_SHARED_SECRET are required.",
    );
  }
  let url: URL;
  try {
    url = new URL(signalingUrl);
  } catch {
    throw new Error("SCREEN_STREAM_SIGNALING_URL must be a web address.");
  }
  const secure = url.protocol === "wss:";
  if (
    !secure &&
    !(url.protocol === "ws:" && LOOPBACK_HOSTS.has(url.hostname))
  ) {
    throw new Error(
      "SCREEN_STREAM_SIGNALING_URL must use wss://, or ws:// only on loopback.",
    );
  }
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  ) {
    throw new Error(
      "SCREEN_STREAM_SIGNALING_URL must carry no credentials, query, fragment, or path.",
    );
  }
  return {
    provider: "webrtc",
    signalingUrl: url.origin,
    sharedSecret,
  };
}
