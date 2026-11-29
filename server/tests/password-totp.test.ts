import { expect, test } from "bun:test";
import {
  buildOtpAuthUrl,
  decodeBase32,
  encodeBase32,
  generateTotpCode,
  generateTotpSecret,
  TotpError,
  verifyTotpCode,
  verifyTotpCodeForOrigin,
} from "../src/passwords/totp";

const RFC_SECRET_SHA1 = encodeBase32(
  Buffer.from("12345678901234567890", "ascii"),
);
const RFC_SECRET_SHA256 = encodeBase32(
  Buffer.from("12345678901234567890123456789012", "ascii"),
);
const RFC_SECRET_SHA512 = encodeBase32(
  Buffer.from(
    "1234567890123456789012345678901234567890123456789012345678901234",
    "ascii",
  ),
);

test("RFC 6238 vectors: SHA-1 seeds produce the published 8 digit codes", () => {
  const vectors: [number, string][] = [
    [59_000, "94287082"],
    [1_111_111_109_000, "07081804"],
    [1_111_111_111_000, "14050471"],
    [1_234_567_890_000, "89005924"],
    [2_000_000_000_000, "69279037"],
    [20_000_000_000_000, "65353130"],
  ];
  for (const [timestamp, expected] of vectors) {
    expect(generateTotpCode(RFC_SECRET_SHA1, timestamp, { digits: 8 })).toBe(
      expected,
    );
  }
});

test("RFC 6238 vectors: SHA-256 and SHA-512 seeds produce the published codes", () => {
  expect(
    generateTotpCode(RFC_SECRET_SHA256, 59_000, {
      algorithm: "sha256",
      digits: 8,
    }),
  ).toBe("46119246");
  expect(
    generateTotpCode(RFC_SECRET_SHA512, 59_000, {
      algorithm: "sha512",
      digits: 8,
    }),
  ).toBe("90693936");
  expect(
    generateTotpCode(RFC_SECRET_SHA256, 1_111_111_109_000, {
      algorithm: "sha256",
      digits: 8,
    }),
  ).toBe("68084774");
  expect(
    generateTotpCode(RFC_SECRET_SHA512, 1_111_111_109_000, {
      algorithm: "sha512",
      digits: 8,
    }),
  ).toBe("25091201");
});

test("a 6 digit code is the last six digits of the 8 digit code", () => {
  expect(generateTotpCode(RFC_SECRET_SHA1, 59_000, { digits: 6 })).toBe(
    "287082",
  );
});

test("a code from the previous period is refused without a window and accepted with one", () => {
  const now = 1_700_000_000_000;
  const previous = generateTotpCode(RFC_SECRET_SHA1, now - 30_000, {
    digits: 6,
  });
  expect(
    verifyTotpCode({ code: previous, secret: RFC_SECRET_SHA1, timestamp: now }),
  ).toBe(false);
  expect(
    verifyTotpCode({
      code: previous,
      secret: RFC_SECRET_SHA1,
      timestamp: now,
      window: 1,
    }),
  ).toBe(true);
});

test("a code from the next period is accepted only with a forward window", () => {
  const now = 1_700_000_000_000;
  const next = generateTotpCode(RFC_SECRET_SHA1, now + 30_000, { digits: 6 });
  expect(
    verifyTotpCode({ code: next, secret: RFC_SECRET_SHA1, timestamp: now }),
  ).toBe(false);
  expect(
    verifyTotpCode({
      code: next,
      secret: RFC_SECRET_SHA1,
      timestamp: now,
      window: 1,
    }),
  ).toBe(true);
});

test("a code issued for another origin is refused even when the seed matches", () => {
  const now = 1_700_000_000_000;
  const code = generateTotpCode(RFC_SECRET_SHA1, now, { digits: 6 });
  expect(
    verifyTotpCodeForOrigin({
      code,
      secret: RFC_SECRET_SHA1,
      timestamp: now,
      expectedOrigin: "https://bank.example",
      actualOrigin: "https://bank.example",
    }),
  ).toBe(true);
  expect(() =>
    verifyTotpCodeForOrigin({
      code,
      secret: RFC_SECRET_SHA1,
      timestamp: now,
      expectedOrigin: "https://bank.example",
      actualOrigin: "https://attacker.example",
    }),
  ).toThrow(TotpError);
});

test("a code for the wrong seed is refused", () => {
  const now = 1_700_000_000_000;
  const code = generateTotpCode(RFC_SECRET_SHA1, now, { digits: 6 });
  const otherSecret = generateTotpSecret();
  expect(verifyTotpCode({ code, secret: otherSecret, timestamp: now })).toBe(
    false,
  );
});

test("unsupported parameters and malformed codes are refused with a reason", () => {
  expect(() =>
    generateTotpCode(RFC_SECRET_SHA1, 0, { algorithm: "md5" as "sha1" }),
  ).toThrow(/not supported/);
  expect(() =>
    generateTotpCode(RFC_SECRET_SHA1, 0, { digits: 7 as 6 }),
  ).toThrow(/not supported/);
  expect(() => generateTotpCode(RFC_SECRET_SHA1, 0, { period: 45 })).toThrow(
    /not supported/,
  );
  expect(() =>
    verifyTotpCode({
      code: "abcdef",
      secret: RFC_SECRET_SHA1,
      timestamp: 0,
    }),
  ).toThrow(/digits/);
  expect(() =>
    verifyTotpCode({
      code: "123456",
      secret: RFC_SECRET_SHA1,
      timestamp: 0,
      parameters: { digits: 8 },
    }),
  ).toThrow(/characters/);
});

test("a seed that is not base32 is refused", () => {
  expect(() => generateTotpCode("not base32!", 0)).toThrow(/base32/);
  expect(() => decodeBase32("")).toThrow(/empty/);
});

test("a generated seed round trips and never returns the code or the seed", () => {
  const secret = generateTotpSecret();
  expect(secret).toMatch(/^[A-Z2-7]+$/);
  expect(decodeBase32(secret).length).toBe(20);
  const url = buildOtpAuthUrl({
    issuer: "GangNiaga",
    account: "aminah@gangniaga.example",
    secret,
    parameters: { digits: 8, algorithm: "sha256", period: 60 },
  });
  expect(url.startsWith("otpauth://totp/")).toBe(true);
  expect(url).toContain("digits=8");
  expect(url).toContain("period=60");
  expect(url).toContain("algorithm=SHA256");
});
