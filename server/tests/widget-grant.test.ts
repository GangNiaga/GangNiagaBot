import { describe, expect, test } from "bun:test";
import {
  assertPayloadSafe,
  assertWidgetContract,
  assertWidgetOrigin,
  containsExternalNavigation,
  containsPrivilegedIpc,
  containsSecret,
  contractDeclaresExternalNavigation,
  contractDeclaresPrivilegedCapabilities,
  contractDeclaresPrivilegedIpc,
  contractDeclaresSecret,
  createFileGrantService,
  FileGrantConsumedError,
  FileGrantExpiredError,
  FileGrantNotFoundError,
  FileGrantRevokedError,
  type FileGrantService,
  FileGrantUnauthorizedError,
  MessageRejectedError,
  type MessageType,
  routeMessage,
  WIDGET_ORIGIN_PREFIX,
  type WidgetCapability,
  WidgetCapabilityError,
  type WidgetContract,
  WidgetContractError,
  WidgetExpiredError,
  WidgetUnauthorizedError,
  widgetSlugFromOrigin,
} from "../src/plugins/widget-grant";

function nowAt(value: string) {
  return new Date(value);
}

function advance(nowValue: Date, ms: number) {
  nowValue.setTime(nowValue.getTime() + ms);
}

const ORIGIN = "sandbox:widget:report_card";
const OTHER_ORIGIN = "sandbox:widget:other_card";
const ACTOR = "admin-1";

function validContract(
  overrides: Partial<WidgetContract> = {},
): WidgetContract {
  return Object.freeze({
    name: "Report Card",
    origin: ORIGIN,
    capabilities: [
      "view",
      "file:pick",
      "message:send",
    ] as ReadonlyArray<WidgetCapability>,
    allowedMessageTargets: [ORIGIN, OTHER_ORIGIN],
    expiresAt: null,
    ...overrides,
  }) as WidgetContract;
}

function message(
  overrides: Partial<{ type: MessageType; to: string; payload: unknown }> = {},
) {
  return Object.freeze({
    type: "widget:ready",
    to: ORIGIN,
    payload: { action: "render" },
    ...overrides,
  }) as { type: MessageType; to: string; payload: unknown };
}

describe("widget origin", () => {
  test("accepts a sandbox widget origin", () => {
    expect(() => assertWidgetOrigin("sandbox:widget:my_widget")).not.toThrow();
    expect(() => assertWidgetOrigin("sandbox:widget:a1_b2")).not.toThrow();
  });

  test("rejects empty and non-string origins", () => {
    for (const bad of ["", "   ", null, undefined, 42, true]) {
      expect(() => assertWidgetOrigin(bad as unknown as string)).toThrow(
        WidgetContractError,
      );
    }
  });

  test("rejects slugs that are not lower-case letters, numbers and underscores", () => {
    for (const bad of [
      "sandbox:widget:MyWidget",
      "sandbox:widget:_start",
      "sandbox:widget:end_",
      "sandbox:widget:a",
      "sandbox:widget:a b",
      "sandbox:widget:a.b",
      "sandbox:widget:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    ]) {
      expect(() => assertWidgetOrigin(bad)).toThrow(WidgetContractError);
    }
  });

  test("rejects origins that are external URLs", () => {
    for (const bad of [
      "https://evil.example.com",
      "http://localhost:3000",
      "javascript:alert(1)",
      "data:text/html,<script>",
    ]) {
      expect(() => assertWidgetOrigin(bad)).toThrow(WidgetContractError);
    }
  });

  test("widgetSlugFromOrigin extracts the slug", () => {
    expect(widgetSlugFromOrigin("sandbox:widget:report_card")).toBe(
      "report_card",
    );
    expect(() => widgetSlugFromOrigin("https://evil.com")).toThrow(
      WidgetContractError,
    );
  });

  test("WIDGET_ORIGIN_PREFIX is the sandbox prefix", () => {
    expect(WIDGET_ORIGIN_PREFIX).toBe("sandbox:widget:");
  });
});

describe("widget contract", () => {
  test("accepts a complete, well-formed contract and freezes it", () => {
    const contract = assertWidgetContract({
      name: "Report Card",
      origin: ORIGIN,
      capabilities: ["view", "file:pick"],
      allowedMessageTargets: [ORIGIN],
      expiresAt: null,
    });
    expect(contract.name).toBe("Report Card");
    expect(contract.origin).toBe(ORIGIN);
    expect(contract.capabilities).toEqual(["view", "file:pick"]);
    expect(Object.isFrozen(contract)).toBe(true);
    expect(Object.isFrozen(contract.capabilities)).toBe(true);
  });

  test("accepts a contract with a future expiry", () => {
    const contract = assertWidgetContract({
      name: "Card",
      origin: ORIGIN,
      capabilities: ["view"],
      allowedMessageTargets: [ORIGIN],
      expiresAt: new Date("2099-01-01T00:00:00Z"),
    });
    expect(contract.expiresAt?.getFullYear()).toBe(2099);
  });

  test("rejects a non-object contract", () => {
    for (const bad of [null, undefined, "string", 42, true, []]) {
      expect(() => assertWidgetContract(bad)).toThrow(WidgetContractError);
    }
  });

  test("rejects empty name and unknown / duplicate capabilities", () => {
    expect(() =>
      assertWidgetContract({
        ...validContract(),
        name: "",
      }),
    ).toThrow(WidgetContractError);
    expect(() =>
      assertWidgetContract({
        ...validContract(),
        capabilities: ["system:exec"] as unknown as WidgetCapability[],
      }),
    ).toThrow(WidgetContractError);
    expect(() =>
      assertWidgetContract({
        ...validContract(),
        capabilities: ["view", "view"],
      }),
    ).toThrow(WidgetContractError);
  });

  test("requires at least one allowed message target and rejects invalid / duplicate targets", () => {
    expect(() =>
      assertWidgetContract({
        ...validContract(),
        allowedMessageTargets: [],
      }),
    ).toThrow(WidgetContractError);
    expect(() =>
      assertWidgetContract({
        ...validContract(),
        allowedMessageTargets: ["https://evil.com"],
      }),
    ).toThrow(WidgetContractError);
    expect(() =>
      assertWidgetContract({
        ...validContract(),
        allowedMessageTargets: [ORIGIN, ORIGIN],
      }),
    ).toThrow(WidgetContractError);
  });

  test("rejects an invalid expiresAt", () => {
    expect(() =>
      assertWidgetContract({
        ...validContract(),
        expiresAt: "not-a-date" as unknown as Date,
      }),
    ).toThrow(WidgetContractError);
  });
});

describe("security predicates", () => {
  test("containsSecret finds provider prefixes and long tokens", () => {
    expect(containsSecret("sk-1234567890abcdef")).toBe(true);
    expect(containsSecret("Bearer token-here")).toBe(true);
    expect(containsSecret("aB3xK9mP2qR7vW8nZ1cL4tY6uI8oP0aS")).toBe(true);
    expect(containsSecret("not-a-secret")).toBe(false);
    expect(containsSecret({ nested: { key: "ghp_abc123" } })).toBe(true);
    expect(containsSecret(["ok", "xoxb-123"])).toBe(true);
    expect(containsSecret(null)).toBe(false);
    expect(containsSecret(42)).toBe(false);
  });

  test("containsExternalNavigation finds external schemes", () => {
    expect(containsExternalNavigation("https://evil.com")).toBe(true);
    expect(containsExternalNavigation("javascript:alert(1)")).toBe(true);
    expect(containsExternalNavigation("data:text/html,<x>")).toBe(true);
    expect(containsExternalNavigation("sandbox:widget:card")).toBe(false);
    expect(containsExternalNavigation({ link: "http://internal" })).toBe(true);
  });

  test("containsPrivilegedIpc finds host namespaces", () => {
    expect(containsPrivilegedIpc("system:exec")).toBe(true);
    expect(containsPrivilegedIpc("device:camera")).toBe(true);
    expect(containsPrivilegedIpc("admin:delete")).toBe(true);
    expect(containsPrivilegedIpc("message:send")).toBe(false);
    expect(containsPrivilegedIpc({ op: "os:shutdown" })).toBe(true);
  });

  test("contractDeclaresSecret scans name and origin", () => {
    expect(contractDeclaresSecret(validContract())).toBe(false);
    expect(
      contractDeclaresSecret(validContract({ name: "sk-1234567890abcdef" })),
    ).toBe(true);
  });

  test("contractDeclaresExternalNavigation scans targets", () => {
    expect(contractDeclaresExternalNavigation(validContract())).toBe(false);
    expect(
      contractDeclaresExternalNavigation(
        validContract({ allowedMessageTargets: ["https://evil.com"] }),
      ),
    ).toBe(true);
  });

  test("contractDeclaresPrivilegedIpc scans targets", () => {
    expect(contractDeclaresPrivilegedIpc(validContract())).toBe(false);
    expect(
      contractDeclaresPrivilegedIpc(
        validContract({ allowedMessageTargets: ["system:exec"] }),
      ),
    ).toBe(true);
  });

  test("contractDeclaresPrivilegedCapabilities scans capabilities", () => {
    expect(contractDeclaresPrivilegedCapabilities(validContract())).toBe(false);
    expect(
      contractDeclaresPrivilegedCapabilities(
        validContract({
          capabilities: ["system:exec"] as unknown as WidgetCapability[],
        }),
      ),
    ).toBe(true);
  });
});

describe("assertPayloadSafe", () => {
  test("passes a safe payload", () => {
    expect(() =>
      assertPayloadSafe({ action: "render", value: 1 }),
    ).not.toThrow();
    expect(() => assertPayloadSafe(null)).not.toThrow();
    expect(() => assertPayloadSafe("plain text")).not.toThrow();
  });

  test("rejects a payload carrying a secret", () => {
    for (const bad of [
      { key: "sk-1234567890abcdef" },
      { token: "Bearer abc" },
      { nested: { secret: "xoxb-123" } },
      ["ok", "ghp_abc123"],
    ]) {
      expect(() => assertPayloadSafe(bad)).toThrow(MessageRejectedError);
    }
  });

  test("rejects a payload carrying external navigation", () => {
    for (const bad of [
      { url: "https://evil.com" },
      { link: "javascript:alert(1)" },
      { data: "data:text/html,<x>" },
    ]) {
      expect(() => assertPayloadSafe(bad)).toThrow(MessageRejectedError);
    }
  });

  test("rejects a payload carrying privileged IPC", () => {
    for (const bad of [
      { op: "system:exec" },
      { target: "device:camera" },
      { cmd: "os:shutdown" },
    ]) {
      expect(() => assertPayloadSafe(bad)).toThrow(MessageRejectedError);
    }
  });
});

describe("routeMessage", () => {
  const nowValue = nowAt("2026-01-01T00:00:00Z");

  test("routes a message the widget is granted to send", () => {
    const routed = routeMessage(message(), validContract(), nowValue);
    expect(routed.type).toBe("widget:ready");
    expect(routed.to).toBe(ORIGIN);
    expect(Object.isFrozen(routed)).toBe(true);
    expect(routed.routedAt.getTime()).toBe(nowValue.getTime());
  });

  test("routes to the widget's own origin or an allowed target", () => {
    const routed = routeMessage(
      message({ to: OTHER_ORIGIN }),
      validContract(),
      nowValue,
    );
    expect(routed.to).toBe(OTHER_ORIGIN);
  });

  test("rejects an unknown message type", () => {
    expect(() =>
      routeMessage(
        { ...message(), type: "system:shutdown" as unknown as MessageType },
        validContract(),
        nowValue,
      ),
    ).toThrow(MessageRejectedError);
  });

  test("rejects an expired contract", () => {
    const expired = validContract({
      expiresAt: new Date("2020-01-01T00:00:00Z"),
    });
    expect(() => routeMessage(message(), expired, nowValue)).toThrow(
      WidgetExpiredError,
    );
  });

  test("rejects a message requiring a capability the widget lacks", () => {
    const noPick = validContract({
      capabilities: ["view"] as ReadonlyArray<WidgetCapability>,
    });
    expect(() =>
      routeMessage(message({ type: "file:pick:grant" }), noPick, nowValue),
    ).toThrow(WidgetCapabilityError);
  });

  test("rejects a message addressed outside allowed targets", () => {
    const stranger = "sandbox:widget:stranger";
    expect(() =>
      routeMessage(message({ to: stranger }), validContract(), nowValue),
    ).toThrow(WidgetUnauthorizedError);
  });

  test("rejects a payload carrying a secret", () => {
    expect(() =>
      routeMessage(
        message({ payload: { key: "sk-1234567890abcdef" } }),
        validContract(),
        nowValue,
      ),
    ).toThrow(MessageRejectedError);
  });

  test("rejects a payload carrying external navigation", () => {
    expect(() =>
      routeMessage(
        message({ payload: { url: "https://evil.com" } }),
        validContract(),
        nowValue,
      ),
    ).toThrow(MessageRejectedError);
  });

  test("rejects a payload carrying privileged IPC", () => {
    expect(() =>
      routeMessage(
        message({ payload: { op: "system:exec" } }),
        validContract(),
        nowValue,
      ),
    ).toThrow(MessageRejectedError);
  });
});

describe("file grant service", () => {
  const nowValue = nowAt("2026-01-01T00:00:00Z");

  function service(options?: Parameters<typeof createFileGrantService>[0]) {
    return createFileGrantService({
      now: () => new Date(nowValue.getTime()),
      ...options,
    }) as FileGrantService;
  }

  async function createGrant(svc: FileGrantService) {
    return svc.create(
      {
        widgetOrigin: ORIGIN,
        fileRef: "file_abc123",
        kind: "pick",
        expiresInMs: 5 * 60_000,
      },
      ACTOR,
    );
  }

  test("create returns a grant and token with no plaintext or secret stored", async () => {
    const svc = service();
    const { grant, token } = await createGrant(svc);

    expect(typeof token).toBe("string");
    expect(token.length).toBeGreaterThan(0);
    expect(grant.widgetOrigin).toBe(ORIGIN);
    expect(grant.fileRef).toBe("file_abc123");
    expect(grant.kind).toBe("pick");
    expect(grant.revokedAt).toBeNull();
    expect(grant.consumedAt).toBeNull();
    expect((grant as { secret?: unknown }).secret).toBeUndefined();
    expect(grant.expiresAt.getTime()).toBe(nowValue.getTime() + 5 * 60_000);
    expect(Object.isFrozen(grant)).toBe(true);
  });

  test("create refuses an unauthenticated actor", async () => {
    const svc = service();
    await expect(
      svc.create(
        {
          widgetOrigin: ORIGIN,
          fileRef: "file_abc123",
          kind: "pick",
          expiresInMs: 60_000,
        },
        "",
      ),
    ).rejects.toBeInstanceOf(FileGrantUnauthorizedError);
  });

  test("create rejects invalid input", async () => {
    const svc = service();
    const base = {
      widgetOrigin: ORIGIN,
      fileRef: "file_abc123",
      kind: "pick" as const,
      expiresInMs: 60_000,
    };
    await expect(
      svc.create({ ...base, widgetOrigin: "" }, ACTOR),
    ).rejects.toBeInstanceOf(WidgetContractError);
    await expect(
      svc.create({ ...base, widgetOrigin: "https://evil.com" }, ACTOR),
    ).rejects.toBeInstanceOf(WidgetContractError);
    await expect(
      svc.create({ ...base, fileRef: "" }, ACTOR),
    ).rejects.toBeInstanceOf(WidgetContractError);
    await expect(
      svc.create({ ...base, kind: "move" as unknown as "pick" }, ACTOR),
    ).rejects.toBeInstanceOf(WidgetContractError);
    await expect(
      svc.create({ ...base, expiresInMs: 0 }, ACTOR),
    ).rejects.toBeInstanceOf(WidgetContractError);
  });

  test("consume returns the grant and marks it consumed and revoked", async () => {
    const svc = service();
    const { grant, token } = await createGrant(svc);

    const consumed = await svc.consume(token, ACTOR);
    expect(consumed.id).toBe(grant.id);
    expect(consumed.consumedAt).not.toBeNull();
    expect(consumed.revokedAt).not.toBeNull();
  });

  test("consume is single-use: a second consume is refused", async () => {
    const svc = service();
    const { token } = await createGrant(svc);
    await svc.consume(token, ACTOR);
    await expect(svc.consume(token, ACTOR)).rejects.toBeInstanceOf(
      FileGrantConsumedError,
    );
  });

  test("consume is bearer: any actor with a live token consumes", async () => {
    const svc = service();
    const { token } = await createGrant(svc);
    await expect(svc.consume(token, "someone-else")).resolves.toBeDefined();
  });

  test("consume rejects expired, revoked and missing grants", async () => {
    const svc = service();
    const { token } = await createGrant(svc);
    advance(nowValue, 10 * 60_000);
    await expect(svc.consume(token, ACTOR)).rejects.toBeInstanceOf(
      FileGrantExpiredError,
    );

    const svc2 = service();
    const { token: token2 } = await createGrant(svc2);
    await svc2.revoke(token2, ACTOR);
    await expect(svc2.consume(token2, ACTOR)).rejects.toBeInstanceOf(
      FileGrantRevokedError,
    );

    await expect(
      svc.consume("filegrant_does_not_exist", ACTOR),
    ).rejects.toBeInstanceOf(FileGrantNotFoundError);
    await expect(svc.consume("", ACTOR)).rejects.toBeInstanceOf(
      FileGrantNotFoundError,
    );
  });

  test("revoke lets the creator revoke a live grant", async () => {
    const svc = service();
    const { token } = await createGrant(svc);
    await svc.revoke(token, ACTOR);
    await expect(svc.consume(token, ACTOR)).rejects.toBeInstanceOf(
      FileGrantRevokedError,
    );
  });

  test("revoke refuses anyone but the creator and already terminal grants", async () => {
    const svc = service();
    const { token } = await createGrant(svc);
    await expect(svc.revoke(token, "someone-else")).rejects.toBeInstanceOf(
      FileGrantUnauthorizedError,
    );
    await svc.consume(token, ACTOR);
    await expect(svc.revoke(token, ACTOR)).rejects.toBeInstanceOf(
      FileGrantConsumedError,
    );
    await expect(svc.revoke("", ACTOR)).rejects.toBeInstanceOf(
      FileGrantNotFoundError,
    );
  });

  test("listActive counts only active grants", async () => {
    const svc = service();
    expect(await svc.listActive(ORIGIN)).toEqual([]);
    const { token } = await createGrant(svc);
    expect((await svc.listActive(ORIGIN)).length).toBe(1);
    await svc.revoke(token, ACTOR);
    expect((await svc.listActive(ORIGIN)).length).toBe(0);
    // Another widget's grants are independent.
    await svc.create(
      {
        widgetOrigin: OTHER_ORIGIN,
        fileRef: "file_other",
        kind: "drop",
        expiresInMs: 60_000,
      },
      ACTOR,
    );
    expect((await svc.listActive(OTHER_ORIGIN)).length).toBe(1);
    expect((await svc.listActive(ORIGIN)).length).toBe(0);
  });
});
