/*
 * EMVCo Merchant-Presented QR helper (format sahaja — bukan pengeluar QR bank).
 *
 * - crc16: CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF), dikira atas seluruh
 *   payload termasuk "6304", seperti yang dikehendaki EMVCo MPM.
 * - buildDynamic: jika ada payload STATIK yang dikeluarkan oleh bank/acquirer
 *   DuitNow anda, fungsi ini menukarnya kepada payload DINAMIK (01=12) dengan
 *   amaun (tag 54) dan mengira semula CRC. Tanpa payload bank, ia menghasilkan
 *   payload DEMO yang sengaja tidak boleh dibayar.
 */
((root) => {
  function crc16(str) {
    let crc = 0xffff;
    const bytes = new TextEncoder().encode(str);
    for (const b of bytes) {
      crc ^= b << 8;
      for (let i = 0; i < 8; i++) {
        crc =
          crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, "0");
  }

  function tlv(tag, value) {
    const v = String(value);
    if (v.length > 99)
      throw new Error("EMVCo: nilai tag " + tag + " melebihi 99 aksara");
    return tag + String(v.length).padStart(2, "0") + v;
  }

  function parse(payload) {
    const out = [];
    let i = 0;
    while (i < payload.length) {
      const tag = payload.slice(i, i + 2);
      const len = Number(payload.slice(i + 2, i + 4));
      if (
        !/^\d{2}$/.test(tag) ||
        !Number.isInteger(len) ||
        i + 4 + len > payload.length
      ) {
        throw new Error("EMVCo: TLV rosak pada kedudukan " + i);
      }
      out.push({ tag, value: payload.slice(i + 4, i + 4 + len) });
      i += 4 + len;
    }
    return out;
  }

  function validate(payload) {
    const fields = parse(payload);
    const last = fields[fields.length - 1];
    if (last?.tag !== "63" || last.value.length !== 4)
      return { ok: false, reason: "Tiada tag 63 (CRC)" };
    const expected = crc16(payload.slice(0, -4));
    if (expected !== last.value.toUpperCase())
      return {
        ok: false,
        reason: "CRC tidak sepadan",
        expected,
        actual: last.value,
      };
    return { ok: true, crc: expected, fields };
  }

  function formatAmount(amount) {
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0)
      throw new Error("EMVCo: amaun tidak sah");
    return n.toFixed(2);
  }

  function finalize(fields) {
    const body =
      fields
        .filter((f) => f.tag !== "63")
        .sort((a, b) => Number(a.tag) - Number(b.tag))
        .map((f) => tlv(f.tag, f.value))
        .join("") + "6304";
    return body + crc16(body);
  }

  // Payload DEMO: struktur EMVCo sah, tetapi akaun pedagang ialah placeholder
  // yang tidak wujud dalam rangkaian DuitNow — aplikasi bank akan menolaknya.
  function buildDemo(amount) {
    return finalize([
      { tag: "00", value: "01" },
      { tag: "01", value: "12" },
      {
        tag: "26",
        value:
          tlv("00", "DEMO.GANGNIAGA.MY") + tlv("01", "NOT-A-REAL-MERCHANT"),
      },
      { tag: "52", value: "5999" },
      { tag: "53", value: "458" },
      { tag: "54", value: formatAmount(amount) },
      { tag: "58", value: "MY" },
      { tag: "59", value: "GangNiagaBot DEMO" },
      { tag: "60", value: "Puchong" },
      { tag: "62", value: tlv("05", "DEMO-ONLY") },
    ]);
  }

  // staticPayload: rentetan QR statik sebenar daripada bank/acquirer anda.
  function buildDynamic(staticPayload, amount) {
    if (!staticPayload) return { mode: "demo", payload: buildDemo(amount) };
    const check = validate(staticPayload);
    if (!check.ok)
      throw new Error("Payload statik bank tidak sah: " + check.reason);
    const fields = check.fields.filter((f) => f.tag !== "54" && f.tag !== "01");
    fields.push(
      { tag: "01", value: "12" },
      { tag: "54", value: formatAmount(amount) },
    );
    return { mode: "live", payload: finalize(fields) };
  }

  const api = {
    crc16,
    tlv,
    parse,
    validate,
    buildDemo,
    buildDynamic,
    formatAmount,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.GNEmvco = api;
})(typeof window !== "undefined" ? window : globalThis);
