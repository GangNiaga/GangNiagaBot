/**
 * Strict URL parser and target guard for the isolated local preview database
 * (`postgresql://127.0.0.1:55439/gn_local_preview`).
 *
 * Substring checks (such as `url.includes("@127.0.0.1:55439/gn_local_preview")`) are unsafe because
 * URL fragments (`#@127.0.0.1:55439/gn_local_preview`), query parameters, credentials, or suffixed
 * database names (`gn_local_preview_other`) can spoof a substring match while connecting elsewhere.
 */

export const LOCAL_PREVIEW_DB_HOST = "127.0.0.1";
export const LOCAL_PREVIEW_DB_PORT = "55439";
export const LOCAL_PREVIEW_DB_NAME = "gn_local_preview";

export type LocalPreviewUrlValidation =
  | { ok: true; url: URL }
  | { ok: false; reason: string };

export function validateLocalPreviewDatabaseUrl(
  rawUrl: string | undefined | null,
): LocalPreviewUrlValidation {
  if (typeof rawUrl !== "string" || rawUrl.trim().length === 0) {
    return { ok: false, reason: "Database URL is empty or unset." };
  }
  if (rawUrl !== rawUrl.trim()) {
    return {
      ok: false,
      reason: "Database URL must not contain leading or trailing whitespace.",
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: "Database URL is not a valid URL." };
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    return {
      ok: false,
      reason: `Expected postgres: or postgresql: protocol, received "${parsed.protocol}".`,
    };
  }

  if (parsed.hash !== "") {
    return {
      ok: false,
      reason: "Database URL must not contain a URL fragment (#...).",
    };
  }

  if (parsed.hostname !== LOCAL_PREVIEW_DB_HOST) {
    return {
      ok: false,
      reason: `Expected hostname "${LOCAL_PREVIEW_DB_HOST}", received "${parsed.hostname}".`,
    };
  }

  if (parsed.port !== LOCAL_PREVIEW_DB_PORT) {
    return {
      ok: false,
      reason: `Expected port "${LOCAL_PREVIEW_DB_PORT}", received "${parsed.port || "(default)"}".`,
    };
  }

  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(parsed.pathname);
  } catch {
    return { ok: false, reason: "Database URL pathname could not be decoded." };
  }

  if (
    parsed.pathname !== `/${LOCAL_PREVIEW_DB_NAME}` ||
    decodedPath !== `/${LOCAL_PREVIEW_DB_NAME}`
  ) {
    return {
      ok: false,
      reason: `Expected exact database "/${LOCAL_PREVIEW_DB_NAME}", received "${parsed.pathname}".`,
    };
  }

  return { ok: true, url: parsed };
}

export function isStrictLocalPreviewDatabaseUrl(
  rawUrl: string | undefined | null,
): boolean {
  return validateLocalPreviewDatabaseUrl(rawUrl).ok;
}

export function assertLocalPreviewDatabaseUrl(
  rawUrl: string | undefined | null,
  sourceName = "LOCAL_PREVIEW_DATABASE_URL",
): URL {
  const checked = validateLocalPreviewDatabaseUrl(rawUrl);
  if (!checked.ok) {
    throw new Error(
      `Refusing local preview operation: ${sourceName} must strictly target postgresql://${LOCAL_PREVIEW_DB_HOST}:${LOCAL_PREVIEW_DB_PORT}/${LOCAL_PREVIEW_DB_NAME} (${checked.reason})`,
    );
  }
  return checked.url;
}
