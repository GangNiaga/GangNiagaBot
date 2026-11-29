import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export type TotpAlgorithm = "sha1" | "sha256" | "sha512";
export type TotpDigits = 6 | 8;

export const TOTP_SUPPORTED_DIGITS: readonly TotpDigits[] = [6, 8];
export const TOTP_SUPPORTED_PERIODS: readonly number[] = [30, 60];
export const TOTP_SUPPORTED_ALGORITHMS: readonly TotpAlgorithm[] = [
  "sha1",
  "sha256",
  "sha512",
];

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export class TotpError extends Error {
  readonly code:
    | "unsupported_algorithm"
    | "unsupported_digits"
    | "unsupported_period"
    | "invalid_secret"
    | "invalid_code"
    | "origin_mismatch";

  constructor(code: TotpError["code"], message: string) {
    super(message);
    this.name = "TotpError";
    this.code = code;
  }
}

export type TotpParameters = {
  algorithm: TotpAlgorithm;
  digits: TotpDigits;
  period: number;
};

export const DEFAULT_TOTP_PARAMETERS: TotpParameters = {
  algorithm: "sha1",
  digits: 6,
  period: 30,
};

export function assertTotpParameters(
  parameters: Partial<TotpParameters>,
): TotpParameters {
  const algorithm = parameters.algorithm ?? DEFAULT_TOTP_PARAMETERS.algorithm;
  const digits = parameters.digits ?? DEFAULT_TOTP_PARAMETERS.digits;
  const period = parameters.period ?? DEFAULT_TOTP_PARAMETERS.period;

  if (!TOTP_SUPPORTED_ALGORITHMS.includes(algorithm)) {
    throw new TotpError(
      "unsupported_algorithm",
      `TOTP algorithm ${algorithm} is not supported.`,
    );
  }
  if (!TOTP_SUPPORTED_DIGITS.includes(digits)) {
    throw new TotpError(
      "unsupported_digits",
      `TOTP digits ${digits} is not supported.`,
    );
  }
  if (!TOTP_SUPPORTED_PERIODS.includes(period)) {
    throw new TotpError(
      "unsupported_period",
      `TOTP period ${period} is not supported.`,
    );
  }

  return { algorithm, digits, period };
}

export function generateTotpSecret(bytes = 20): string {
  if (!Number.isInteger(bytes) || bytes < 16 || bytes > 64) {
    throw new TotpError(
      "invalid_secret",
      "A TOTP seed must be between 16 and 64 bytes.",
    );
  }
  return encodeBase32(randomBytes(bytes));
}

export function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(secret: string): Buffer {
  const normalized = secret.replace(/[\s-]/g, "").toUpperCase();
  if (!normalized) {
    throw new TotpError("invalid_secret", "A TOTP seed must not be empty.");
  }

  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const character of normalized) {
    const index = BASE32_ALPHABET.indexOf(character);
    if (index === -1) {
      throw new TotpError(
        "invalid_secret",
        "A TOTP seed must be base32 encoded.",
      );
    }
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }

  if (bytes.length === 0) {
    throw new TotpError(
      "invalid_secret",
      "A TOTP seed must decode to at least one byte.",
    );
  }
  return Buffer.from(bytes);
}

function counterFor(timestampMs: number, periodSeconds: number): Buffer {
  const counter = Math.floor(timestampMs / (periodSeconds * 1000));
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(counter));
  return buffer;
}

/**
 * The code for a moment in time.
 *
 * `timestamp` is milliseconds since the epoch, matching JavaScript's Date, and
 * `period` is in seconds as every authenticator app states it.
 */
export function generateTotpCode(
  secret: string,
  timestamp: number,
  parameters: Partial<TotpParameters> = {},
): string {
  const { algorithm, digits, period } = assertTotpParameters(parameters);
  const key = decodeBase32(secret);
  const digest = createHmac(algorithm, key)
    .update(counterFor(timestamp, period))
    .digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff);
  return String(binary % 10 ** digits).padStart(digits, "0");
}

function codesMatch(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left, "utf8");
  const rightBuffer = Buffer.from(right, "utf8");
  if (leftBuffer.length !== rightBuffer.length) return false;
  return timingSafeEqual(leftBuffer, rightBuffer);
}

export type VerifyTotpInput = {
  code: string;
  secret: string;
  timestamp: number;
  parameters?: Partial<TotpParameters>;
  /** Number of periods before and after the current one that are still accepted. */
  window?: number;
};

export function verifyTotpCode({
  code,
  secret,
  timestamp,
  parameters,
  window = 0,
}: VerifyTotpInput): boolean {
  if (typeof code !== "string" || !/^\d{6,8}$/.test(code)) {
    throw new TotpError("invalid_code", "A TOTP code must be 6 or 8 digits.");
  }
  if (!Number.isInteger(window) || window < 0 || window > 5) {
    throw new TotpError(
      "invalid_code",
      "A TOTP verification window must be between 0 and 5 periods.",
    );
  }

  const { algorithm, digits, period } = assertTotpParameters(parameters ?? {});
  if (code.length !== digits) {
    throw new TotpError(
      "invalid_code",
      `A TOTP code for ${digits} digits must have ${digits} characters.`,
    );
  }

  const currentPeriod = Math.floor(timestamp / (period * 1000));
  for (let drift = -window; drift <= window; drift++) {
    const candidate = generateTotpCode(
      secret,
      (currentPeriod + drift) * period * 1000,
      { algorithm, digits, period },
    );
    if (codesMatch(candidate, code)) return true;
  }
  return false;
}

export function normalizeOrigin(origin: string): string {
  return new URL(origin).origin.toLowerCase();
}

/**
 * A code belongs to one site. A code generated for another origin is refused even
 * when the seed would produce it.
 */
export function verifyTotpCodeForOrigin(
  input: VerifyTotpInput & { expectedOrigin: string; actualOrigin: string },
): boolean {
  if (
    normalizeOrigin(input.expectedOrigin) !==
    normalizeOrigin(input.actualOrigin)
  ) {
    throw new TotpError(
      "origin_mismatch",
      "The TOTP code was offered to a different origin than the one it was issued for.",
    );
  }
  return verifyTotpCode(input);
}

export function buildOtpAuthUrl(input: {
  issuer: string;
  account: string;
  secret: string;
  parameters?: Partial<TotpParameters>;
}): string {
  const { algorithm, digits, period } = assertTotpParameters(
    input.parameters ?? {},
  );
  const label = `${encodeURIComponent(input.issuer)}:${encodeURIComponent(input.account)}`;
  const query = new URLSearchParams({
    secret: input.secret,
    issuer: input.issuer,
    algorithm: algorithm.toUpperCase(),
    digits: String(digits),
    period: String(period),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}
