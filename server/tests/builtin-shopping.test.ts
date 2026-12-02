import { describe, expect, test } from "bun:test";
import {
  callTool,
  listIsThisCode,
  listNeedsCredential,
  listTools,
  SHOPPING_READ_TOOL_NAMES,
} from "../src/plugins/builtin-shopping";

const CONN = {
  url: "builtin://gangniaga-shopping",
  actorId: "actor_shopping_1",
  botId: "bot_shopping_1",
};

const PRODUCTS = [
  {
    id: "sku_1",
    name: "Wireless Mouse",
    price: 45.0,
    currency: "MYR",
    availability: "in_stock" as const,
    source: "provider-a",
    url: "https://example.test/mouse",
    description: "Bluetooth wireless mouse",
    attributes: { brand: "Acme", connectivity: "bluetooth" },
  },
  {
    id: "sku_2",
    name: "Mechanical Keyboard",
    price: 120.0,
    currency: "MYR",
    availability: "in_stock" as const,
    source: "provider-b",
    url: "https://example.test/keyboard",
    description: "Mechanical keyboard with blue switches",
    attributes: { brand: "TypeCo", switches: "blue" },
  },
  {
    id: "sku_3",
    name: "USB-C Hub",
    price: 79.0,
    currency: "MYR",
    availability: "limited" as const,
    source: "provider-a",
    url: "https://example.test/hub",
    description: "7-in-1 USB-C hub",
    attributes: { brand: "Acme", ports: "7" },
  },
];

describe("builtin-shopping listing and metadata", () => {
  test("uses declaredRead: true on every tool and needs no credential", () => {
    expect(listNeedsCredential).toBe(false);
    expect(listIsThisCode).toBe(true);
  });

  test("lists exactly the five read-only shopping tools", async () => {
    const tools = await listTools();
    expect(tools.length).toBe(SHOPPING_READ_TOOL_NAMES.length);
    expect(tools.map((t) => t.name)).toEqual([...SHOPPING_READ_TOOL_NAMES]);
    for (const tool of tools) {
      expect(tool.effect).toBe("read");
      expect(tool.declaredRead).toBe(true);
      expect("readOnly" in tool).toBe(false);
    }
  });
});

describe("shopping_search_catalog", () => {
  test("searches products by query and returns structured results", async () => {
    const res = await callTool(CONN, "shopping_search_catalog", {
      query: "mouse",
      products: PRODUCTS,
      limit: 10,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.query).toBe("mouse");
    expect(parsed.currency).toBe("MYR");
    expect(parsed.count).toBe(1);
    expect(parsed.results[0].id).toBe("sku_1");
    expect(parsed.results[0].name).toBe("Wireless Mouse");
    expect(parsed.results[0].price).toBe(45);
    expect(parsed.results[0].availability).toBe("in_stock");
    expect(parsed.source).toBe("independent-provider");
    expect(parsed.note).toContain("does not invent prices");
  });

  test("searches case-insensitively across name and description", async () => {
    const res = await callTool(CONN, "shopping_search_catalog", {
      query: "BLUETOOTH",
      products: PRODUCTS,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.count).toBe(1);
    expect(parsed.results[0].id).toBe("sku_1");
  });

  test("respects limit and defaults currency to MYR", async () => {
    const res = await callTool(CONN, "shopping_search_catalog", {
      query: "",
      products: PRODUCTS,
    });
    expect(res.isError).toBe(true);
  });

  test("returns empty results with no products supplied and no fabricated prices", async () => {
    const res = await callTool(CONN, "shopping_search_catalog", {
      query: "mouse",
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.count).toBe(0);
    expect(parsed.results).toEqual([]);
    expect(parsed.note).toContain("independent providers");
  });

  test("refuses a missing query", async () => {
    const res = await callTool(CONN, "shopping_search_catalog", {
      products: PRODUCTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("query is required");
  });

  test("refuses an invalid limit", async () => {
    const res = await callTool(CONN, "shopping_search_catalog", {
      query: "mouse",
      products: PRODUCTS,
      limit: 0,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("limit must be a positive integer");
  });
});

describe("shopping_get_product", () => {
  test("returns a product's price, currency and availability", async () => {
    const res = await callTool(CONN, "shopping_get_product", {
      productId: "sku_2",
      products: PRODUCTS,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.id).toBe("sku_2");
    expect(parsed.name).toBe("Mechanical Keyboard");
    expect(parsed.price).toBe(120);
    expect(parsed.currency).toBe("MYR");
    expect(parsed.availability).toBe("in_stock");
    expect(parsed.attributes).toEqual({ brand: "TypeCo", switches: "blue" });
  });

  test("refuses an unknown product id", async () => {
    const res = await callTool(CONN, "shopping_get_product", {
      productId: "sku_missing",
      products: PRODUCTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("No product found");
  });

  test("refuses a missing productId", async () => {
    const res = await callTool(CONN, "shopping_get_product", {
      products: PRODUCTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("productId is required");
  });
});

describe("shopping_compare", () => {
  test("compares products side by side on price and attributes", async () => {
    const res = await callTool(CONN, "shopping_compare", {
      productIds: ["sku_1", "sku_3"],
      products: PRODUCTS,
      attributes: ["brand", "connectivity"],
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.productCount).toBe(2);
    expect(parsed.rows.map((row: { id: string }) => row.id)).toEqual([
      "sku_1",
      "sku_3",
    ]);
    expect(parsed.rows[0].price).toBe(45);
    expect(parsed.rows[1].price).toBe(79);
    expect(parsed.rows[0].attributes.brand).toBe("Acme");
    expect(parsed.rows[0].attributes.connectivity).toBe("bluetooth");
    expect(parsed.rows[1].attributes.connectivity).toBe("not specified");
    expect(parsed.note).toContain("independent providers");
  });

  test("refuses fewer than two product ids", async () => {
    const res = await callTool(CONN, "shopping_compare", {
      productIds: ["sku_1"],
      products: PRODUCTS,
    });
    expect(res.isError).toBe(true);
  });

  test("refuses more than five product ids", async () => {
    const res = await callTool(CONN, "shopping_compare", {
      productIds: ["sku_1", "sku_2", "sku_3", "sku_1", "sku_2", "sku_3"],
      products: PRODUCTS,
    });
    expect(res.isError).toBe(true);
  });

  test("refuses missing product data for a requested id", async () => {
    const res = await callTool(CONN, "shopping_compare", {
      productIds: ["sku_1", "sku_missing"],
      products: PRODUCTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("No product data for id(s)");
  });
});

describe("shopping_show_offers", () => {
  test("returns offers for a product with price and availability", async () => {
    const res = await callTool(CONN, "shopping_show_offers", {
      productId: "sku_1",
      products: PRODUCTS,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.productId).toBe("sku_1");
    expect(parsed.count).toBe(1);
    expect(parsed.offers[0].price).toBe(45);
    expect(parsed.offers[0].availability).toBe("in_stock");
    expect(parsed.source).toBe("independent-provider");
  });

  test("refuses an unknown product id", async () => {
    const res = await callTool(CONN, "shopping_show_offers", {
      productId: "sku_missing",
      products: PRODUCTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("No product found");
  });

  test("refuses a missing productId", async () => {
    const res = await callTool(CONN, "shopping_show_offers", {
      products: PRODUCTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("productId is required");
  });
});

describe("shopping_prepare_checkout", () => {
  test("returns a read-only checkout preview with line total and no purchase", async () => {
    const res = await callTool(CONN, "shopping_prepare_checkout", {
      productId: "sku_2",
      quantity: 2,
      products: PRODUCTS,
      shippingAddress: "Kuala Lumpur",
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.status).toBe("preview");
    expect(parsed.product.id).toBe("sku_2");
    expect(parsed.quantity).toBe(2);
    expect(parsed.lineTotal).toBe(240);
    expect(parsed.currency).toBe("MYR");
    expect(parsed.shippingAddress).toBe("Kuala Lumpur");
    expect(parsed.note).toContain("Nothing is charged");
    expect(parsed.note).toContain("no order is placed");
    expect(parsed.note).toContain("no payment ledger");
    expect(parsed.note).toContain("separate approval");
  });

  test("defaults quantity to 1", async () => {
    const res = await callTool(CONN, "shopping_prepare_checkout", {
      productId: "sku_1",
      products: PRODUCTS,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.quantity).toBe(1);
    expect(parsed.lineTotal).toBe(45);
  });

  test("refuses a non-positive quantity", async () => {
    const res = await callTool(CONN, "shopping_prepare_checkout", {
      productId: "sku_1",
      quantity: 0,
      products: PRODUCTS,
    });
    expect(res.isError).toBe(true);
  });

  test("refuses a missing product id", async () => {
    const res = await callTool(CONN, "shopping_prepare_checkout", {
      quantity: 1,
      products: PRODUCTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("productId is required");
  });

  test("refuses an unknown product id", async () => {
    const res = await callTool(CONN, "shopping_prepare_checkout", {
      productId: "sku_missing",
      products: PRODUCTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("No product found");
  });
});

describe("actor and bot attribution", () => {
  test("refuses a call with no actor id", async () => {
    const res = await callTool(
      { url: CONN.url, botId: CONN.botId },
      "shopping_get_product",
      { productId: "sku_1", products: PRODUCTS },
    );
    expect(res.isError).toBe(true);
    expect(res.text).toContain("actor attribution");
  });

  test("refuses a call with no bot id", async () => {
    const res = await callTool(
      { url: CONN.url, actorId: CONN.actorId },
      "shopping_get_product",
      { productId: "sku_1", products: PRODUCTS },
    );
    expect(res.isError).toBe(true);
    expect(res.text).toContain("Bot attribution");
  });
});
