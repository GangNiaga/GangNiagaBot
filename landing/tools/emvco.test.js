import { expect, test } from "bun:test";
import { createRequire } from "node:module";
import jsQR from "jsqr";
import QR from "./qr-entry.js";

const require = createRequire(import.meta.url);
const E = require("../assets/emvco.js");

test("crc16 matches CRC-16/CCITT-FALSE check value", () => {
  // Standard check value for "123456789" is 0x29B1.
  expect(E.crc16("123456789")).toBe("29B1");
});

test("old hardcoded payloads in index.html were invalid (regression guard)", () => {
  const old299 =
    "00020101021226580016my.duitnow.qr01189360000000000000025204599953034585406299.005802MY5911GangNiagaBot6007Puchong6304E8A2";
  expect(() => E.validate(old299)).toThrow(); // TLV broken
});

for (const amt of ["299.00", "2990.00"]) {
  test(`demo payload RM${amt}: TLV parses, CRC valid, amount tag correct`, () => {
    const p = E.buildDemo(amt);
    const v = E.validate(p);
    expect(v.ok).toBe(true);
    const f = Object.fromEntries(v.fields.map((x) => [x.tag, x.value]));
    expect(f["54"]).toBe(amt);
    expect(f["01"]).toBe("12");
    expect(f["53"]).toBe("458");
    expect(f["58"]).toBe("MY");
    expect(f["26"]).toContain("NOT-A-REAL-MERCHANT");
  });

  test(`QR for RM${amt} decodes back to the exact payload`, () => {
    const payload = E.buildDemo(amt);
    const m = QR.matrix(payload);
    const scale = 6,
      quiet = 4,
      n = (m.size + quiet * 2) * scale;
    const px = new Uint8ClampedArray(n * n * 4).fill(255);
    for (let y = 0; y < m.size; y++)
      for (let x = 0; x < m.size; x++) {
        if (!m.get(x, y)) continue;
        for (let dy = 0; dy < scale; dy++)
          for (let dx = 0; dx < scale; dx++) {
            const i =
              (((y + quiet) * scale + dy) * n + (x + quiet) * scale + dx) * 4;
            px[i] = px[i + 1] = px[i + 2] = 0;
          }
      }
    const decoded = jsQR(px, n, n);
    expect(decoded?.data).toBe(payload);
  });
}

test("buildDynamic converts a valid static payload and recomputes CRC", () => {
  // Stand-in for a bank-issued static payload: valid TLV + CRC, point of initiation 11.
  const staticP = E.buildDemo("1.00").replace("010212", "010211").slice(0, -4);
  const bankStatic = staticP + E.crc16(staticP);
  expect(E.validate(bankStatic).ok).toBe(true);
  const out = E.buildDynamic(bankStatic, "2990");
  expect(out.mode).toBe("live");
  const v = E.validate(out.payload);
  expect(v.ok).toBe(true);
  expect(v.fields.find((f) => f.tag === "01").value).toBe("12");
  expect(v.fields.find((f) => f.tag === "54").value).toBe("2990.00");
});

test("buildDynamic rejects tampered static payload", () => {
  const bad = E.buildDemo("1.00").slice(0, -1) + "0";
  expect(() => E.buildDynamic(bad, "299")).toThrow(/CRC|tidak sah/);
});

test("buildDynamic without bank payload stays in demo mode", () => {
  expect(E.buildDynamic(null, "299").mode).toBe("demo");
});
