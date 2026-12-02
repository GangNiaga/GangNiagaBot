import { describe, expect, test } from "bun:test";
import {
  type AgentModelPolicy,
  chooseAllowedModel,
  type ModelChoice,
} from "../../server/src/routing/model-policy";

describe("Model Policy App Integration", () => {
  describe("ModelChoice and AgentModelPolicy contract", () => {
    test("supports typed primary, fallbacks, paid-fallback flag, and cost ceiling", () => {
      const primary: ModelChoice = { accountId: "acc-001", modelId: "gpt-4" };
      const policy: AgentModelPolicy = {
        primary,
        fallbacks: [{ accountId: "acc-001", modelId: "gpt-3.5" }],
        allowPaidFallback: true,
        maxRunCostMinor: 10000,
        currency: "USD",
      };

      expect(policy.primary).toEqual({
        accountId: "acc-001",
        modelId: "gpt-4",
      });
      expect(policy.fallbacks).toHaveLength(1);
      expect(policy.allowPaidFallback).toBe(true);
      expect(policy.maxRunCostMinor).toBe(10000);
      expect(policy.currency).toBe("USD");
    });
  });

  describe("chooseAllowedModel behavioral routing", () => {
    test("selects primary model when available", async () => {
      const policy: AgentModelPolicy = {
        primary: { accountId: "acc-001", modelId: "gpt-4" },
        fallbacks: [{ accountId: "acc-001", modelId: "gpt-3.5" }],
        allowPaidFallback: true,
        maxRunCostMinor: 10000,
        currency: "USD",
      };

      const selected = await chooseAllowedModel(undefined, policy, []);
      expect(selected).toEqual({ accountId: "acc-001", modelId: "gpt-4" });
    });

    test("selects first unfailed fallback when primary has failed", async () => {
      const policy: AgentModelPolicy = {
        primary: { accountId: "acc-001", modelId: "gpt-4" },
        fallbacks: [
          { accountId: "acc-001", modelId: "gpt-4-mini" },
          { accountId: "acc-002", modelId: "gpt-3.5" },
        ],
        allowPaidFallback: false,
        maxRunCostMinor: 10000,
        currency: "USD",
      };

      const selected = await chooseAllowedModel(undefined, policy, [
        { accountId: "acc-001", modelId: "gpt-4" },
        { accountId: "acc-001", modelId: "gpt-4-mini" },
      ]);
      expect(selected).toEqual({ accountId: "acc-002", modelId: "gpt-3.5" });
    });

    test("distinguishes accountId when checking failed choices", async () => {
      const policy: AgentModelPolicy = {
        primary: { accountId: "acc-001", modelId: "gpt-4" },
        fallbacks: [{ accountId: "acc-002", modelId: "gpt-4" }],
        allowPaidFallback: false,
        maxRunCostMinor: 10000,
        currency: "USD",
      };

      const selected = await chooseAllowedModel(undefined, policy, [
        { accountId: "acc-001", modelId: "gpt-4" },
      ]);
      expect(selected).toEqual({ accountId: "acc-002", modelId: "gpt-4" });
    });

    test("returns null when all models failed and paid fallback is disabled", async () => {
      const policy: AgentModelPolicy = {
        primary: { accountId: "acc-001", modelId: "gpt-4" },
        fallbacks: [{ accountId: "acc-001", modelId: "gpt-3.5" }],
        allowPaidFallback: false,
        maxRunCostMinor: 10000,
        currency: "USD",
      };

      const selected = await chooseAllowedModel(undefined, policy, [
        { accountId: "acc-001", modelId: "gpt-4" },
        { accountId: "acc-001", modelId: "gpt-3.5" },
      ]);
      expect(selected).toBeNull();
    });

    test("does not re-select an already-failed fallback even when allowPaidFallback is enabled", async () => {
      const policy: AgentModelPolicy = {
        primary: { accountId: "acc-001", modelId: "gpt-4" },
        fallbacks: [{ accountId: "acc-001", modelId: "gpt-3.5" }],
        allowPaidFallback: true,
        maxRunCostMinor: 10000,
        currency: "USD",
      };

      const selected = await chooseAllowedModel(undefined, policy, [
        { accountId: "acc-001", modelId: "gpt-4" },
        { accountId: "acc-001", modelId: "gpt-3.5" },
      ]);
      expect(selected).toBeNull();
    });
  });
});
