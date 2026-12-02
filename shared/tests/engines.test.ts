import { expect, test } from "bun:test";
import { selectEngines, type EngineSelectorInput } from "../engines";

const builtIn = [
  { id: "knowledge", name: "Knowledge", credentialRef: "openai" },
];
const agUi = [
  { id: "risk", name: "Risk", endpoint: "https://risk.example/ag-ui" },
];

function input(
  overrides: Partial<EngineSelectorInput> = {},
): EngineSelectorInput {
  return {
    builtIn,
    agUi,
    activeCredentials: new Set(["openai"]),
    acpRuntimes: [],
    ...overrides,
  };
}

test("built-in engines are available when their credential is active", async () => {
  const engines = await selectEngines(input());
  const engine = engines.find((e) => e.kind === "built-in");
  expect(engine?.available).toBe(true);
  expect(engine?.target).toBe("openai");
  expect(engine?.reason).toBeUndefined();
});

test("built-in engines are unavailable without their credential", async () => {
  const engines = await selectEngines(input({ activeCredentials: new Set() }));
  const engine = engines.find((e) => e.kind === "built-in");
  expect(engine?.available).toBe(false);
  expect(engine?.reason).toBe("Model credential is not configured.");
  expect(engine?.target).toBe("openai");
});

test("ag-ui engines are available with a valid http(s) endpoint", async () => {
  const engines = await selectEngines(input());
  const engine = engines.find((e) => e.kind === "ag-ui");
  expect(engine?.available).toBe(true);
  expect(engine?.target).toBe("https://risk.example/ag-ui");
  expect(engine?.reason).toBeUndefined();
});

test("ag-ui engines are unavailable with an invalid endpoint", async () => {
  const engines = await selectEngines(
    input({
      agUi: [{ id: "risk", name: "Risk", endpoint: "ftp://risk.example" }],
    }),
  );
  const engine = engines.find((e) => e.kind === "ag-ui");
  expect(engine?.available).toBe(false);
  expect(engine?.reason).toBe("AG-UI endpoint is invalid.");
  expect(engine?.target).toBe("ftp://risk.example");
});

test("acp engines are available when the probe answers", async () => {
  const inspected: string[] = [];
  const engines = await selectEngines(
    input({
      acpRuntimes: ["claude-acp"],
      acpProbe: {
        inspect: async ({ runtimeId, signal }) => {
          inspected.push(runtimeId);
          expect(signal.aborted).toBe(false);
          return { runtimeId, protocolVersion: "1.0", advertised: ["stream"] };
        },
      },
    }),
  );
  const engine = engines.find((e) => e.kind === "acp");
  expect(engine?.available).toBe(true);
  expect(engine?.target).toBe("claude-acp");
  expect(engine?.reason).toBeUndefined();
  expect(inspected).toEqual(["claude-acp"]);
});

test("acp engines are unavailable when the probe fails", async () => {
  const engines = await selectEngines(
    input({
      acpRuntimes: ["claude-acp"],
      acpProbe: {
        inspect: async () => {
          throw new Error('No runtime adapter is configured as "claude-acp".');
        },
      },
    }),
  );
  const engine = engines.find((e) => e.kind === "acp");
  expect(engine?.available).toBe(false);
  expect(engine?.reason).toBe(
    'No runtime adapter is configured as "claude-acp".',
  );
  expect(engine?.target).toBe("claude-acp");
});

test("acp engines are reported as not configured without a probe", async () => {
  const engines = await selectEngines(input({ acpRuntimes: ["claude-acp"] }));
  const engine = engines.find((e) => e.kind === "acp");
  expect(engine?.available).toBe(false);
  expect(engine?.reason).toBe("No ACP runtime adapter is configured.");
  expect(engine?.target).toBe("claude-acp");
});

test("no acp runtimes means no acp engines", async () => {
  const engines = await selectEngines(input());
  expect(engines.some((e) => e.kind === "acp")).toBe(false);
});

test("is idempotent: same input yields the same output", async () => {
  const first = await selectEngines(input());
  const second = await selectEngines(input());
  expect(second).toEqual(first);
});

test("passes the cancellation signal to every acp inspect call", async () => {
  const signals: AbortSignal[] = [];
  const controller = new AbortController();
  await selectEngines(
    input({
      acpRuntimes: ["one", "two"],
      acpProbe: {
        inspect: async ({ signal }) => {
          signals.push(signal);
          return { runtimeId: "x", protocolVersion: null, advertised: [] };
        },
      },
      signal: controller.signal,
    }),
  );
  expect(signals).toHaveLength(2);
  for (const signal of signals) {
    expect(signal).toBe(controller.signal);
  }
});
