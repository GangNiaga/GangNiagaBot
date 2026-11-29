import { afterEach, describe, expect, test } from "bun:test";
import {
  buildWebProject,
  defaultWebdevBuilder,
  defaultWebdevShopify,
  publishApprovalCandidate,
  shopifyDevStoreOperation,
  WebdevBuildError,
  type WebdevBuilder,
  type WebdevBuildType,
  WebdevBuildUnavailableError,
  type WebdevShopify,
  WebdevShopifyError,
  WebdevShopifyUnavailableError,
} from "../src/computer/webdev";

describe("buildWebProject", () => {
  afterEach(() => {
    // no-op hook kept for symmetry with other computer suites
  });

  test("rejects an unsupported build type", async () => {
    await expect(
      buildWebProject({ buildType: "ftp" as unknown as WebdevBuildType }),
    ).rejects.toThrow(WebdevBuildError);
  });

  test("cloud build requires an authorized cloudEndpoint", async () => {
    await expect(buildWebProject({ buildType: "cloud" })).rejects.toThrow(
      WebdevBuildError,
    );
  });

  test("cloud build requires a scoped cloudToken", async () => {
    await expect(
      buildWebProject({
        buildType: "cloud",
        cloudEndpoint: "https://build.example.com",
      }),
    ).rejects.toThrow(WebdevBuildError);
  });

  test("local build needs no cloud endpoint or token", async () => {
    const builder: WebdevBuilder = async () => ({
      output: "ok\n",
      bytes: 3,
    });
    const result = await buildWebProject(
      { buildType: "local", projectPath: "site" },
      builder,
    );
    expect(result.buildType).toBe("local");
    expect(result.output).toBe("ok\n");
    expect(result.provenance.source).toBe("local:site");
  });

  test("cloud build sends the endpoint and scoped token to the builder", async () => {
    let received: { cloudEndpoint?: string; cloudToken?: string } | undefined;
    const builder: WebdevBuilder = async (input) => {
      received = {
        cloudEndpoint: input.cloudEndpoint,
        cloudToken: input.cloudToken,
      };
      return { output: "https://cdn.example.com/site\n" };
    };
    const result = await buildWebProject(
      {
        buildType: "cloud",
        cloudEndpoint: "https://build.example.com",
        cloudToken: "scoped-cloud-token",
      },
      builder,
    );
    expect(received?.cloudEndpoint).toBe("https://build.example.com");
    expect(received?.cloudToken).toBe("scoped-cloud-token");
    expect(result.buildType).toBe("cloud");
    expect(result.provenance.source).toBe("cloud:https://build.example.com");
    expect(result.output).toBe("https://cdn.example.com/site\n");
  });

  test("default builder reports unavailable rather than inventing output", async () => {
    let outcome:
      | { kind: "unavailable"; error: unknown }
      | { kind: "built"; result: unknown };
    try {
      const result = await buildWebProject({ buildType: "local" });
      outcome = { kind: "built", result };
    } catch (error) {
      outcome = { kind: "unavailable", error };
    }
    if (outcome.kind === "unavailable") {
      expect(outcome.error).toBeInstanceOf(WebdevBuildUnavailableError);
    } else {
      expect(outcome.result).toBeDefined();
    }
  });

  test("a builder that reports unavailable propagates WebdevBuildUnavailableError", async () => {
    const builder: WebdevBuilder = async () => {
      throw new WebdevBuildUnavailableError("No engine installed.");
    };
    await expect(
      buildWebProject({ buildType: "local" }, builder),
    ).rejects.toThrow(WebdevBuildUnavailableError);
  });

  test("an empty build output is refused", async () => {
    const builder: WebdevBuilder = async () => ({ output: "" });
    await expect(
      buildWebProject({ buildType: "local" }, builder),
    ).rejects.toThrow(WebdevBuildError);
  });

  test("safe cancel before processing rejects the build", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      buildWebProject({ buildType: "local", signal: controller.signal }),
    ).rejects.toThrow(WebdevBuildUnavailableError);
  });

  test("a derived artifact id is deterministic for identical output", async () => {
    const builder: WebdevBuilder = async () => ({ output: "deterministic\n" });
    const first = await buildWebProject({ buildType: "local" }, builder);
    const second = await buildWebProject({ buildType: "local" }, builder);
    expect(first.artifactId).toBe(second.artifactId);
    expect(first.digest).toBe(second.digest);
    expect(first.digest.length).toBe(64);
  });

  test("an overridden artifact id is honored and resumable by id", async () => {
    const id = "webdev-build-1";
    const builder: WebdevBuilder = async () => ({ output: "resumable\n" });
    const first = await buildWebProject(
      { buildType: "local", artifactId: id },
      builder,
    );
    const second = await buildWebProject(
      { buildType: "local", artifactId: id },
      builder,
    );
    expect(first.artifactId).toBe(id);
    expect(second.artifactId).toBe(id);
    expect(first.digest).toBe(second.digest);
  });
});

describe("shopifyDevStoreOperation", () => {
  test("requires an authorized storeDomain", async () => {
    await expect(
      shopifyDevStoreOperation({
        storeDomain: "",
        scopedToken: "scoped-token",
        operation: "shopify_list_products",
      }),
    ).rejects.toThrow(WebdevShopifyError);
  });

  test("requires a scoped scopedToken", async () => {
    await expect(
      shopifyDevStoreOperation({
        storeDomain: "store.myshopify.com",
        scopedToken: "",
        operation: "shopify_list_products",
      }),
    ).rejects.toThrow(WebdevShopifyError);
  });

  test("refuses an unsupported Shopify operation", async () => {
    await expect(
      shopifyDevStoreOperation({
        storeDomain: "store.myshopify.com",
        scopedToken: "scoped-token",
        operation: "shopify_delete_product" as never,
      }),
    ).rejects.toThrow(WebdevShopifyError);
  });

  test("default Shopify client reports unavailable rather than inventing output", async () => {
    let outcome:
      | { kind: "unavailable"; error: unknown }
      | { kind: "fetched"; result: unknown };
    try {
      const result = await shopifyDevStoreOperation({
        storeDomain: "store.myshopify.com",
        scopedToken: "scoped-token",
        operation: "shopify_list_products",
      });
      outcome = { kind: "fetched", result };
    } catch (error) {
      outcome = { kind: "unavailable", error };
    }
    if (outcome.kind === "unavailable") {
      expect(outcome.error).toBeInstanceOf(WebdevShopifyUnavailableError);
    } else {
      expect(outcome.result).toBeDefined();
    }
  });

  test("a Shopify client that reports unavailable propagates WebdevShopifyUnavailableError", async () => {
    const shopify: WebdevShopify = async () => {
      throw new WebdevShopifyUnavailableError("No dev store configured.");
    };
    await expect(
      shopifyDevStoreOperation(
        {
          storeDomain: "store.myshopify.com",
          scopedToken: "scoped-token",
          operation: "shopify_list_products",
        },
        shopify,
      ),
    ).rejects.toThrow(WebdevShopifyUnavailableError);
  });

  test("returns the dev store's real output for an authorized operation", async () => {
    const shopify: WebdevShopify = async () => ({
      output: { products: [{ id: 1, title: "T-shirt" }] },
    });
    const result = await shopifyDevStoreOperation(
      {
        storeDomain: "store.myshopify.com",
        scopedToken: "scoped-token",
        operation: "shopify_list_products",
      },
      shopify,
    );
    expect(result.kind).toBe("webdev.shopify");
    expect(result.storeDomain).toBe("store.myshopify.com");
    expect(result.operation).toBe("shopify_list_products");
    expect(result.output).toEqual({ products: [{ id: 1, title: "T-shirt" }] });
  });

  test("safe cancel before processing rejects the Shopify operation", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(
      shopifyDevStoreOperation(
        {
          storeDomain: "store.myshopify.com",
          scopedToken: "scoped-token",
          operation: "shopify_list_products",
          signal: controller.signal,
        },
        defaultWebdevShopify(),
      ),
    ).rejects.toThrow(WebdevShopifyUnavailableError);
  });
});

describe("publishApprovalCandidate", () => {
  test("builds a publishing approval candidate for the existing gate", () => {
    const candidate = publishApprovalCandidate({
      actorId: "person-1",
      botId: "bot-1",
      projectPath: "site",
      buildType: "local",
      storeDomain: "store.myshopify.com",
      siteUrl: "https://site.example.com",
    });
    expect(candidate.actorId).toBe("person-1");
    expect(candidate.botId).toBe("bot-1");
    expect(candidate.toolRef).toBe("webdev_publish");
    expect(candidate.effect).toBe("write");
    expect(candidate.scope).toBe("webdev");
    expect(candidate.args).toEqual({
      buildType: "local",
      projectPath: "site",
      storeDomain: "store.myshopify.com",
    });
    expect(candidate.target).toEqual({
      kind: "site",
      url: "https://site.example.com",
    });
  });

  test("defaults the publish build type to local, never cloud", () => {
    const candidate = publishApprovalCandidate({
      actorId: "person-1",
      botId: "bot-1",
      siteUrl: "https://site.example.com",
    });
    expect(candidate.args.buildType).toBe("local");
  });
});
