import { expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { decryptSecret, encryptSecret } from "../src/credentials";
import {
  applyLoginImport,
  cancelLoginImport,
  createSignInService,
  importLoginCsv,
  previewLoginImport,
} from "../src/passwords/service";
import { createMemoryPasswordStore } from "../src/passwords/store";

const KEY = Buffer.alloc(32, 1).toString("base64");

function makeService() {
  const store = createMemoryPasswordStore();
  const service = createSignInService({
    store,
    encryptionKey: KEY,
    gateway: {
      seatFor: async (botId) => ({ botId, key: { kind: "bot", botId } }),
      signIn: async () => ({
        submitted: true,
        passwordFieldVisible: false,
        codeRequested: false,
        url: "",
      }),
      signInCode: async () => {
        throw new Error("not used");
      },
      requestHelp: async () => {
        throw new Error("not used");
      },
    },
    passwordManagerEnabled: async () => true,
  });
  return { service, store };
}

const CSV_HEADER = "username,password,origin\n";

test("bounded parse: rejects CSV exceeding max 10 MiB", async () => {
  const { store } = makeService();
  const row = "a,b,c\n";
  const filler = row.repeat(Math.ceil((11 * 1024 * 1024) / row.length));
  const bigCsv = new Uint8Array(new TextEncoder().encode(CSV_HEADER + filler));
  expect(bigCsv.byteLength).toBeGreaterThan(10 * 1024 * 1024);
  let message = "";
  try {
    await importLoginCsv(bigCsv, "owner", KEY, store);
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  expect(message).toContain("10 MiB");
  expect(await store.logins("owner")).toHaveLength(0);
});

test("bounded parse: rejects rows exceeding max 10000", async () => {
  const { store } = makeService();
  const manyRows = CSV_HEADER + new Array(10002).join("a,b,c\n").slice(0, -1);
  const csv = new Uint8Array(new TextEncoder().encode(manyRows));
  let message = "";
  try {
    await importLoginCsv(csv, "owner", KEY, store);
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  expect(message).toContain("maximum row count");
  expect(await store.logins("owner")).toHaveLength(0);
});

test("formula injection: rejects cells starting with =", async () => {
  const { store } = makeService();
  const csv = new Uint8Array(
    new TextEncoder().encode(
      'username,password,origin\n="/etc/passwd",pass,https://example.com',
    ),
  );
  const result = await importLoginCsv(csv, "owner", KEY, store);
  expect(result.created).toBe(0);
  expect(result.errors.length).toBeGreaterThan(0);
  expect(result.errors[0]).toContain("formula-injection");
});

test("formula injection: rejects cells starting with +", async () => {
  const { store } = makeService();
  const csv = new Uint8Array(
    new TextEncoder().encode(
      'username,password,origin\n+"evil",pass,https://example.com',
    ),
  );
  const result = await importLoginCsv(csv, "owner", KEY, store);
  expect(result.created).toBe(0);
  expect(result.errors.length).toBeGreaterThan(0);
});

test("idempotency: re-import of same source does not duplicate rows", async () => {
  const { store } = makeService();
  const csv = new Uint8Array(
    new TextEncoder().encode(
      "username,password,origin\nalice,secretpass,https://example.com",
    ),
  );

  // First import
  const first = await importLoginCsv(csv, "owner", KEY, store);
  expect(first.created).toBe(1);
  expect(first.skipped).toBe(0);

  // Second import of same source - should be idempotent
  const second = await importLoginCsv(csv, "owner", KEY, store);
  expect(second.created).toBe(0); // 0 new created
  expect(second.skipped).toBe(1); // 1 conflict skipped
  expect(second.errors.length).toBe(0);
});

test("secret redaction: no plaintext password in logins response", async () => {
  const { service, store } = makeService();
  const csv = new Uint8Array(
    new TextEncoder().encode(
      "username,password,origin\nalice,Tr0ub4dor&3-never-show-me,https://example.com",
    ),
  );
  await importLoginCsv(csv, "owner", KEY, store);

  const logins = await store.logins("owner");
  expect(logins.length).toBe(1);
  expect(logins[0]?.username).toBe("alice");
  // encryptedPassword should not contain the raw password
  expect(logins[0]?.encryptedPassword).not.toContain(
    "Tr0ub4dor&3-never-show-me",
  );

  // The service view never exposes the password
  const view = await service.logins("owner");
  expect(view.logins).toHaveLength(1);
  expect(JSON.stringify(view)).not.toContain("Tr0ub4dor&3-never-show-me");
  expect(JSON.stringify(view)).not.toContain("encryptedPassword");
});

test("valid CSV import creates login with encrypted password", async () => {
  const { store } = makeService();
  const csv = new Uint8Array(
    new TextEncoder().encode(
      "username,password,origin\nalice,Tr0ub4dor&3,https://example.com",
    ),
  );
  const result = await importLoginCsv(csv, "owner", KEY, store);
  expect(result.created).toBe(1);
  expect(result.skipped).toBe(0);
  expect(result.errors.length).toBe(0);

  const logins = await store.logins("owner");
  expect(logins.length).toBe(1);
  expect(logins[0]?.username).toBe("alice");
  // Password is encrypted - should be an AES-GCM envelope
  const encrypted = logins[0].encryptedPassword;
  expect(encrypted).toMatch(/version.*1/);
});
test("a preview stages encrypted rows and writes nothing until they are applied", async () => {
  const { store } = makeService();
  const context = { store, ownerUserId: "owner", encryptionKey: KEY };
  const csv = new Uint8Array(
    new TextEncoder().encode(
      "username,password,origin\nalice,secretpass,https://example.com\nbob,otherpass,https://example.org",
    ),
  );

  const preview = await previewLoginImport(context, csv);
  expect(preview.rows).toHaveLength(2);
  expect(preview.rows[0]).toEqual({
    row: 2,
    origin: "https://example.com",
    username: "alice",
    action: "create",
  });
  expect(await store.logins("owner")).toHaveLength(0);

  const applied = await applyLoginImport(context, {
    previewId: preview.previewId,
    selectedRows: [2],
  });
  expect(applied.created).toBe(1);
  expect(applied.skipped).toBe(1);

  const logins = await store.logins("owner");
  expect(logins).toHaveLength(1);
  expect(logins[0]?.username).toBe("alice");
  expect(logins[0]?.encryptedPassword).not.toContain("secretpass");
});

test("a stage is deleted once it is applied, so it cannot be replayed", async () => {
  const { store } = makeService();
  const context = { store, ownerUserId: "owner", encryptionKey: KEY };
  const csv = new Uint8Array(
    new TextEncoder().encode(
      "username,password,origin\nalice,secretpass,https://example.com",
    ),
  );

  const preview = await previewLoginImport(context, csv);
  await applyLoginImport(context, {
    previewId: preview.previewId,
    selectedRows: [2],
  });

  await expect(
    applyLoginImport(context, {
      previewId: preview.previewId,
      selectedRows: [2],
    }),
  ).rejects.toThrow(/no longer available/);
  expect(await store.logins("owner")).toHaveLength(1);
});

test("a cancelled stage writes nothing and cannot be applied afterwards", async () => {
  const { store } = makeService();
  const context = { store, ownerUserId: "owner", encryptionKey: KEY };
  const csv = new Uint8Array(
    new TextEncoder().encode(
      "username,password,origin\nalice,secretpass,https://example.com",
    ),
  );

  const preview = await previewLoginImport(context, csv);
  expect(cancelLoginImport(context, preview.previewId)).toEqual({
    cancelled: true,
  });
  expect(await store.logins("owner")).toHaveLength(0);
  await expect(
    applyLoginImport(context, {
      previewId: preview.previewId,
      selectedRows: [2],
    }),
  ).rejects.toThrow(/no longer available/);
});

test("a stage expires after fifteen minutes", async () => {
  const { store } = makeService();
  let now = 1_700_000_000_000;
  const context = {
    store,
    ownerUserId: "owner",
    encryptionKey: KEY,
    now: () => now,
  };
  const csv = new Uint8Array(
    new TextEncoder().encode(
      "username,password,origin\nalice,secretpass,https://example.com",
    ),
  );

  const preview = await previewLoginImport(context, csv);
  now += 15 * 60 * 1000 + 1;

  await expect(
    applyLoginImport(context, {
      previewId: preview.previewId,
      selectedRows: [2],
    }),
  ).rejects.toThrow(/expired/);
  expect(await store.logins("owner")).toHaveLength(0);
});

test("a stage belongs to the owner who created it", async () => {
  const { store } = makeService();
  const owner = { store, ownerUserId: "owner", encryptionKey: KEY };
  const other = { store, ownerUserId: "someone-else", encryptionKey: KEY };
  const csv = new Uint8Array(
    new TextEncoder().encode(
      "username,password,origin\nalice,secretpass,https://example.com",
    ),
  );

  const preview = await previewLoginImport(owner, csv);
  await expect(
    applyLoginImport(other, {
      previewId: preview.previewId,
      selectedRows: [2],
    }),
  ).rejects.toThrow(/another user/);
});

test("a conflict is only overwritten when the reviewer selects that row", async () => {
  const { store } = makeService();
  const context = { store, ownerUserId: "owner", encryptionKey: KEY };
  const csv = new Uint8Array(
    new TextEncoder().encode(
      "username,password,origin\nalice,firstpass,https://example.com",
    ),
  );
  await importLoginCsv(csv, "owner", KEY, store);

  const conflicting = new Uint8Array(
    new TextEncoder().encode(
      "username,password,origin\nalice,secondpass,https://example.com",
    ),
  );
  const preview = await previewLoginImport(context, conflicting);
  expect(preview.rows[0]?.action).toBe("conflict");

  const untouched = await applyLoginImport(context, {
    previewId: preview.previewId,
    selectedRows: [],
  });
  expect(untouched.created).toBe(0);
  expect(untouched.skipped).toBe(1);

  const logins = await store.logins("owner");
  expect(logins).toHaveLength(1);
  expect(logins[0]?.encryptedPassword).not.toContain("firstpass");
  expect(await decryptSecret(KEY, logins[0]?.encryptedPassword ?? "")).toBe(
    "firstpass",
  );
});

test("a plain-http origin is invalid instead of being replaced by a placeholder", async () => {
  const { store } = makeService();
  const csv = new Uint8Array(
    new TextEncoder().encode(
      "username,password,origin\nalice,secretpass,http://example.com",
    ),
  );
  const result = await importLoginCsv(csv, "owner", KEY, store);
  expect(result.created).toBe(0);
  expect(result.errors.length).toBeGreaterThan(0);
});

test("a file that is not UTF-8 is refused", async () => {
  const { store } = makeService();
  const bytes = new Uint8Array([0xff, 0xfe, 0x00, 0x01]);
  await expect(importLoginCsv(bytes, "owner", KEY, store)).rejects.toThrow(
    /UTF-8/,
  );
});
