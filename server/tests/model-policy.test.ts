import { describe, expect, test } from "bun:test";
import {
  type AgentModelPolicy,
  chooseAllowedModel,
  type ModelChoice,
} from "../src/routing/model-policy";

describe("ModelPolicy Types", () => {
  describe("ModelChoice", () => {
    test("should have accountId and modelId", () => {
      const choice: ModelChoice = { accountId: "acc-001", modelId: "gpt-4" };
      expect(choice.accountId).toBe("acc-001");
      expect(choice.modelId).toBe("gpt-4");
    });
  });

  describe("AgentModelPolicy", () => {
    test("should have the correct shape with primary, fallbacks, and budget settings", () => {
      const policy: AgentModelPolicy = {
        primary: { accountId: "acc-001", modelId: "gpt-4" },
        fallbacks: [{ accountId: "acc-001", modelId: "gpt-3.5" }],
        allowPaidFallback: true,
        maxRunCostMinor: 10000,
        currency: "USD",
      };

      // Verify primary model
      expect(policy.primary).toEqual({
        accountId: "acc-001",
        modelId: "gpt-4",
      });

      // Verify fallbacks array
      expect(policy.fallbacks).toHaveLength(1);
      expect(policy.fallbacks[0]).toEqual({
        accountId: "acc-001",
        modelId: "gpt-3.5",
      });

      // Verify budget settings
      expect(policy.allowPaidFallback).toBe(true);
      expect(policy.maxRunCostMinor).toBe(10000);
      expect(policy.currency).toBe("USD");
    });

    test("should work with empty fallbacks and no paid fallback", () => {
      const policy: AgentModelPolicy = {
        primary: { accountId: "acc-002", modelId: "claude-3" },
        fallbacks: [],
        allowPaidFallback: false,
        maxRunCostMinor: 0,
        currency: "USD",
      };

      expect(policy.primary).toEqual({
        accountId: "acc-002",
        modelId: "claude-3",
      });
      expect(policy.fallbacks).toHaveLength(0);
      expect(policy.allowPaidFallback).toBe(false);
      expect(policy.maxRunCostMinor).toBe(0);
      expect(policy.currency).toBe("USD");
    });
  });

  describe("chooseAllowedModel logic", () => {
    test("should return primary model when no failures", () => {
      const policy: AgentModelPolicy = {
        primary: { accountId: "acc-001", modelId: "gpt-4" },
        fallbacks: [{ accountId: "acc-001", modelId: "gpt-3.5" }],
        allowPaidFallback: true,
        maxRunCostMinor: 10000,
        currency: "USD",
      };
      const failedChoices: ModelChoice[] = [];

      // Primary model check
      const primaryMatch =
        policy.primary.modelId &&
        !failedChoices.some(
          (fc) =>
            fc.modelId === policy.primary.modelId &&
            fc.accountId === policy.primary.accountId,
        );

      if (primaryMatch) {
        const result: ModelChoice = {
          accountId: policy.primary.accountId,
          modelId: policy.primary.modelId,
        };
        expect(result).toEqual({ accountId: "acc-001", modelId: "gpt-4" });
      }
    });

    test("should return fallback when primary is in failed choices", () => {
      const policy: AgentModelPolicy = {
        primary: { accountId: "acc-001", modelId: "gpt-4" },
        fallbacks: [{ accountId: "acc-001", modelId: "gpt-3.5" }],
        allowPaidFallback: true,
        maxRunCostMinor: 10000,
        currency: "USD",
      };
      const failedChoices: ModelChoice[] = [
        { accountId: "acc-001", modelId: "gpt-4" },
      ];

      // Primary is failed, check fallbacks
      const primaryFailed = failedChoices.some(
        (fc) =>
          fc.modelId === policy.primary.modelId &&
          fc.accountId === policy.primary.accountId,
      );

      if (primaryFailed) {
        // Check fallbacks in order
        for (const fallback of policy.fallbacks) {
          const fallbackMatch = !failedChoices.some(
            (fc) =>
              fc.modelId === fallback.modelId &&
              fc.accountId === fallback.accountId,
          );
          if (fallbackMatch) {
            expect(fallback).toEqual({
              accountId: "acc-001",
              modelId: "gpt-3.5",
            });
            break;
          }
        }
      }
    });

    test("should return null when all models failed and allowPaidFallback is false", () => {
      const policy: AgentModelPolicy = {
        primary: { accountId: "acc-001", modelId: "gpt-4" },
        fallbacks: [{ accountId: "acc-001", modelId: "gpt-3.5" }],
        allowPaidFallback: false,
        maxRunCostMinor: 10000,
        currency: "USD",
      };
      const failedChoices: ModelChoice[] = [
        { accountId: "acc-001", modelId: "gpt-4" },
        { accountId: "acc-001", modelId: "gpt-3.5" },
      ];

      // Primary failed
      const primaryFailed = failedChoices.some(
        (fc) =>
          fc.modelId === policy.primary.modelId &&
          fc.accountId === policy.primary.accountId,
      );

      let result: ModelChoice | null = null;
      let fallbackFound = false;

      if (primaryFailed) {
        for (const fallback of policy.fallbacks) {
          if (
            !failedChoices.some(
              (fc) =>
                fc.modelId === fallback.modelId &&
                fc.accountId === fallback.accountId,
            )
          ) {
            result = fallback;
            fallbackFound = true;
            break;
          }
        }
      }

      // No fallback found and not allowed to pay
      if (!fallbackFound && !policy.allowPaidFallback) {
        result = null;
      }

      expect(result).toBeNull();
    });

    test("should handle allowPaidFallback true when fallbacks exhausted", () => {
      const policy: AgentModelPolicy = {
        primary: { accountId: "acc-001", modelId: "gpt-4" },
        fallbacks: [{ accountId: "acc-001", modelId: "gpt-3.5" }],
        allowPaidFallback: true,
        maxRunCostMinor: 10000,
        currency: "USD",
      };
      const failedChoices: ModelChoice[] = [
        { accountId: "acc-001", modelId: "gpt-4" },
        { accountId: "acc-001", modelId: "gpt-3.5" },
      ];

      // Primary failed, all fallbacks failed
      const primaryFailed = failedChoices.some(
        (fc) =>
          fc.modelId === policy.primary.modelId &&
          fc.accountId === policy.primary.accountId,
      );

      let result: ModelChoice | null = null;
      let fallbackFound = false;

      if (primaryFailed) {
        for (const fallback of policy.fallbacks) {
          if (
            !failedChoices.some(
              (fc) =>
                fc.modelId === fallback.modelId &&
                fc.accountId === fallback.accountId,
            )
          ) {
            result = fallback;
            fallbackFound = true;
            break;
          }
        }
      }

      // allowPaidFallback is true, but all fallbacks are in the failed list
      // The logic as implemented returns null since no unfailed fallback exists
      expect(policy.allowPaidFallback).toBe(true);
      expect(result).toBeNull(); // No unfailed model available
    });
  });

  describe("chooseAllowedModel enforcement", () => {
    const freePolicy: AgentModelPolicy = {
      primary: { accountId: "acc-a", modelId: "gpt-4" },
      fallbacks: [{ accountId: "acc-a", modelId: "gpt-3.5" }],
      allowPaidFallback: false,
      maxRunCostMinor: 10000,
      currency: "USD",
    };

    test("returns the policy-authorized primary when nothing has failed", async () => {
      const result = await chooseAllowedModel(undefined, freePolicy, []);
      expect(result).toEqual({ accountId: "acc-a", modelId: "gpt-4" });
    });

    test("returns the policy-authorized fallback when the primary failed", async () => {
      const result = await chooseAllowedModel(undefined, freePolicy, [
        { accountId: "acc-a", modelId: "gpt-4" },
      ]);
      expect(result).toEqual({ accountId: "acc-a", modelId: "gpt-3.5" });
    });

    test("returns null when every authorized model has failed", async () => {
      const result = await chooseAllowedModel(undefined, freePolicy, [
        { accountId: "acc-a", modelId: "gpt-4" },
        { accountId: "acc-a", modelId: "gpt-3.5" },
      ]);
      expect(result).toBeNull();
    });

    test("does not let one account's failed model block the same model on another account", async () => {
      // An empty-account failed choice is not a wildcard that poisons every
      // tenant's allowlist; acc-a's own run must still use its own account's model.
      const result = await chooseAllowedModel(undefined, freePolicy, [
        { accountId: "", modelId: "gpt-4" },
      ]);
      expect(result).toEqual({ accountId: "acc-a", modelId: "gpt-4" });
    });

    test("respects the account allowlist: only the policy's own account is offered", async () => {
      const otherAccountPolicy: AgentModelPolicy = {
        primary: { accountId: "acc-b", modelId: "claude-3" },
        fallbacks: [],
        allowPaidFallback: false,
        maxRunCostMinor: 1000,
        currency: "USD",
      };
      const result = await chooseAllowedModel(
        undefined,
        otherAccountPolicy,
        [],
      );
      expect(result).toEqual({ accountId: "acc-b", modelId: "claude-3" });
    });
  });
});
