/** Remote control is independently opted in: chat, dictation and voice credentials never enable it.
 *
 * The person explicitly chooses to let another session take over this machine, through an authorized
 * WebRTC control backend whose address and shared secret are configured here. Nothing defaults to a
 * public port and no takeover is hidden: the URL is required, must be encrypted (wss://, or ws:// only
 * on loopback), and carries no credentials, query, fragment, or path.
 */
export type RemoteControlConfig = {
  provider: "webrtc";
  /** The WebRTC control signaling address, exclusive of trailing slashes. */
  controlUrl: string;
  /** The bearer secret the control client sends to the signaling address. */
  sharedSecret: string;
};

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "[::1]"]);

export function remoteControlConfig(
  environment: Record<string, string | undefined>,
): RemoteControlConfig | undefined {
  const provider = environment.REMOTE_CONTROL_PROVIDER?.trim();
  const controlUrl = environment.REMOTE_CONTROL_URL?.trim();
  const sharedSecret = environment.REMOTE_CONTROL_SHARED_SECRET?.trim();
  if (!provider && !controlUrl && !sharedSecret) return undefined;
  if (provider !== "webrtc") {
    throw new Error("REMOTE_CONTROL_PROVIDER must be webrtc.");
  }
  if (!controlUrl || !sharedSecret) {
    throw new Error(
      "REMOTE_CONTROL_URL and REMOTE_CONTROL_SHARED_SECRET are required.",
    );
  }
  let url: URL;
  try {
    url = new URL(controlUrl);
  } catch {
    throw new Error("REMOTE_CONTROL_URL must be a web address.");
  }
  const secure = url.protocol === "wss:";
  if (
    !secure &&
    !(url.protocol === "ws:" && LOOPBACK_HOSTS.has(url.hostname))
  ) {
    throw new Error(
      "REMOTE_CONTROL_URL must use wss://, or ws:// only on loopback.",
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
      "REMOTE_CONTROL_URL must carry no credentials, query, fragment, or path.",
    );
  }
  return {
    provider: "webrtc",
    controlUrl: url.origin,
    sharedSecret,
  };
}
