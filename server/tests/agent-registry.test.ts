import { expect, test } from "bun:test";
import {
  createAgentRegistry,
  createEngineSelector,
} from "../src/agents/registry";

test("reports built-in and remote agent availability without secrets", () => {
  expect(
    createAgentRegistry(
      [
        {
          id: "knowledge",
          name: "Knowledge",
          type: "built_in",
          credentialRef: "openai",
        },
        {
          id: "risk",
          name: "Risk",
          type: "remote_ag_ui",
          endpoint: "https://risk.example/ag-ui",
        },
      ],
      new Set(["openai"]),
    ),
  ).toEqual([
    { id: "knowledge", name: "Knowledge", type: "built_in", available: true },
    { id: "risk", name: "Risk", type: "remote_ag_ui", available: true },
  ]);
});

test("marks unavailable agents with safe reasons", () => {
  expect(
    createAgentRegistry(
      [
        {
          id: "knowledge",
          name: "Knowledge",
          type: "built_in",
          credentialRef: "openai",
        },
        {
          id: "risk",
          name: "Risk",
          type: "remote_ag_ui",
          endpoint: "ftp://risk.example",
        },
      ],
      new Set(),
    ),
  ).toEqual([
    {
      id: "knowledge",
      name: "Knowledge",
      type: "built_in",
      available: false,
      reason: "Model credential is not configured.",
    },
    {
      id: "risk",
      name: "Risk",
      type: "remote_ag_ui",
      available: false,
      reason: "AG-UI endpoint is invalid.",
    },
  ]);
});

test("createEngineSelector reports built-in, ag-ui and acp engines from real readiness", async () => {
  const engines = await createEngineSelector(
    [
      {
        id: "knowledge",
        name: "Knowledge",
        type: "built_in",
        credentialRef: "openai",
      },
      {
        id: "risk",
        name: "Risk",
        type: "remote_ag_ui",
        endpoint: "https://risk.example/ag-ui",
      },
    ],
    new Set(["openai"]),
    {
      acpRuntimes: ["claude-acp"],
      acpProbe: {
        inspect: async ({
          runtimeId,
        }: {
          runtimeId: string;
          signal: AbortSignal;
        }) => ({
          runtimeId,
          protocolVersion: "1.0",
          advertised: ["stream"],
        }),
      },
    },
  );
  expect(engines).toEqual([
    {
      id: "knowledge",
      name: "Knowledge",
      kind: "built-in",
      available: true,
      target: "openai",
    },
    {
      id: "risk",
      name: "Risk",
      kind: "ag-ui",
      available: true,
      target: "https://risk.example/ag-ui",
    },
    {
      id: "claude-acp",
      name: "claude-acp",
      kind: "acp",
      available: true,
      target: "claude-acp",
    },
  ]);
});

test("createEngineSelector marks an acp runtime unavailable when inspection fails", async () => {
  const engines = await createEngineSelector(
    [
      {
        id: "knowledge",
        name: "Knowledge",
        type: "built_in",
        credentialRef: "openai",
      },
    ],
    new Set(["openai"]),
    {
      acpRuntimes: ["claude-acp"],
      acpProbe: {
        inspect: async () => {
          throw new Error("boom");
        },
      },
    },
  );
  const acp = engines.find((engine) => engine.kind === "acp");
  expect(acp?.available).toBe(false);
  expect(acp?.reason).toBe("boom");
  expect(acp?.target).toBe("claude-acp");
});

test("createEngineSelector reports acp runtimes as not configured without a probe", async () => {
  const engines = await createEngineSelector(
    [
      {
        id: "knowledge",
        name: "Knowledge",
        type: "built_in",
        credentialRef: "openai",
      },
    ],
    new Set(["openai"]),
    { acpRuntimes: ["claude-acp"] },
  );
  const acp = engines.find((engine) => engine.kind === "acp");
  expect(acp?.available).toBe(false);
  expect(acp?.reason).toBe("No ACP runtime adapter is configured.");
  expect(acp?.target).toBe("claude-acp");
});

test("createEngineSelector is idempotent: same input yields the same output", async () => {
  const options = {
    acpRuntimes: ["claude-acp"],
    acpProbe: {
      inspect: async ({
        runtimeId,
      }: {
        runtimeId: string;
        signal: AbortSignal;
      }) => ({
        runtimeId,
        protocolVersion: "1.0",
        advertised: ["stream"],
      }),
    },
  };
  const first = await createEngineSelector(
    [
      {
        id: "knowledge",
        name: "Knowledge",
        type: "built_in",
        credentialRef: "openai",
      },
    ],
    new Set(["openai"]),
    options,
  );
  const second = await createEngineSelector(
    [
      {
        id: "knowledge",
        name: "Knowledge",
        type: "built_in",
        credentialRef: "openai",
      },
    ],
    new Set(["openai"]),
    options,
  );
  expect(second).toEqual(first);
});

test("createEngineSelector passes the cancellation signal to acp inspect", async () => {
  const controller = new AbortController();
  const seen: AbortSignal[] = [];
  await createEngineSelector([], new Set(), {
    acpRuntimes: ["one"],
    acpProbe: {
      inspect: async ({ signal }) => {
        seen.push(signal);
        return { runtimeId: "one", protocolVersion: null, advertised: [] };
      },
    },
    signal: controller.signal,
  });
  expect(seen).toHaveLength(1);
  expect(seen[0]).toBe(controller.signal);
});
