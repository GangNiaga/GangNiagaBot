import { cutAtCodeUnits } from "../channels/text";
import { type ListedTool, MAX_RESULT_CHARS, type McpCallResult } from "./mcp";

/**
 * First-party in-process transport for shopping and product comparison.
 *
 * Follows the exact same VendorTransport contract as `builtin-commerce.ts` and
 * `builtin-finance.ts`: no external MCP server is dialled, actor attribution
 * (`connection.actorId` & `connection.botId`) is required for every execution, and
 * every tool is read-only. Nothing here completes a purchase, writes a payment
 * ledger, or calls a private provider API. Real prices and availability flow in
 * from independent providers through the product data the tools operate on; this
 * transport only provides the shopping semantics (catalog, search, get, compare,
 * offers, checkout preview) on top of that data.
 */

export const listNeedsCredential = false;
export const listIsThisCode = true;

type Connection = {
  url: string;
  token?: string;
  actorId?: string;
  botId?: string;
  threadId?: string;
};

type Product = {
  id: string;
  name: string;
  price: number;
  currency: string;
  availability: "in_stock" | "out_of_stock" | "limited";
  source?: string;
  url?: string;
  description?: string;
  attributes?: Record<string, string>;
};

const MAX_PRODUCTS_PER_COMPARE = 5;
const MAX_SEARCH_RESULTS = 50;
const DEFAULT_SEARCH_LIMIT = 10;

export const SHOPPING_READ_TOOL_NAMES = Object.freeze([
  "shopping_search_catalog",
  "shopping_get_product",
  "shopping_compare",
  "shopping_show_offers",
  "shopping_prepare_checkout",
] as const);

const TOOLS = Object.freeze([
  {
    name: "shopping_search_catalog",
    description:
      "Search a product catalog for items matching a query. Returns structured results with price, currency, availability and source. Prices come from the product data supplied (independent providers); this tool does not invent prices.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Search query (product name, brand, SKU or keyword).",
        },
        products: {
          type: "array",
          description:
            "Product data to search within, as returned by independent providers. Each item needs id, name, price, currency and availability.",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              price: { type: "number" },
              currency: { type: "string" },
              availability: {
                type: "string",
                enum: ["in_stock", "out_of_stock", "limited"],
              },
              source: { type: "string" },
              url: { type: "string" },
              description: { type: "string" },
            },
            required: ["id", "name", "price", "currency", "availability"],
          },
        },
        limit: {
          type: "number",
          description: "Maximum results to return (default 10, max 50).",
        },
        currency: {
          type: "string",
          description: "Preferred ISO currency code (default MYR).",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "shopping_get_product",
    description:
      "Look up one product by id and return its price, currency, availability and attributes. Read-only: never places an order.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        productId: {
          type: "string",
          description: "Product identifier.",
        },
        products: {
          type: "array",
          description: "Product data to look within.",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              price: { type: "number" },
              currency: { type: "string" },
              availability: {
                type: "string",
                enum: ["in_stock", "out_of_stock", "limited"],
              },
              source: { type: "string" },
              url: { type: "string" },
              description: { type: "string" },
              attributes: { type: "object" },
            },
            required: ["id", "name", "price", "currency", "availability"],
          },
        },
      },
      required: ["productId"],
    },
  },
  {
    name: "shopping_compare",
    description:
      "Compare two to five products side by side on price, currency, availability and chosen attributes. Read-only comparison only.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        productIds: {
          type: "array",
          description: "Two to five product ids to compare.",
          items: { type: "string" },
          minItems: 2,
          maxItems: 5,
        },
        products: {
          type: "array",
          description: "Product data to compare within.",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              price: { type: "number" },
              currency: { type: "string" },
              availability: {
                type: "string",
                enum: ["in_stock", "out_of_stock", "limited"],
              },
              source: { type: "string" },
              url: { type: "string" },
              attributes: { type: "object" },
            },
            required: ["id", "name", "price", "currency", "availability"],
          },
        },
        attributes: {
          type: "array",
          description: "Attribute names to compare across products (optional).",
          items: { type: "string" },
        },
      },
      required: ["productIds"],
    },
  },
  {
    name: "shopping_show_offers",
    description:
      "List offers for a product: price, seller/source and availability from the supplied product data. Read-only, no purchase.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        productId: {
          type: "string",
          description: "Product identifier.",
        },
        products: {
          type: "array",
          description: "Product data to list offers within.",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              price: { type: "number" },
              currency: { type: "string" },
              availability: {
                type: "string",
                enum: ["in_stock", "out_of_stock", "limited"],
              },
              source: { type: "string" },
              url: { type: "string" },
            },
            required: ["id", "name", "price", "currency", "availability"],
          },
        },
        limit: {
          type: "number",
          description: "Maximum offers to return (default 10, max 50).",
        },
      },
      required: ["productId"],
    },
  },
  {
    name: "shopping_prepare_checkout",
    description:
      "Prepare a checkout preview for one product: line items, currency and total. Read-only preview only — nothing is charged, no order is placed, and no payment ledger is written. A purchase requires separate approval.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        productId: {
          type: "string",
          description: "Product identifier.",
        },
        quantity: {
          type: "number",
          description: "Quantity to preview (positive integer, default 1).",
        },
        products: {
          type: "array",
          description: "Product data to price the preview from.",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              price: { type: "number" },
              currency: { type: "string" },
              availability: {
                type: "string",
                enum: ["in_stock", "out_of_stock", "limited"],
              },
              source: { type: "string" },
              url: { type: "string" },
            },
            required: ["id", "name", "price", "currency", "availability"],
          },
        },
        shippingAddress: {
          type: "string",
          description: "Optional shipping address label for the preview.",
        },
      },
      required: ["productId"],
    },
  },
] satisfies readonly ListedTool[]);

export async function listTools(): Promise<ListedTool[]> {
  return TOOLS.map((tool) => ({ ...tool }));
}

function asResult(text: string): McpCallResult {
  if (text.length <= MAX_RESULT_CHARS) {
    return { text, isError: false, truncated: false };
  }
  return {
    text: `${cutAtCodeUnits(text, MAX_RESULT_CHARS)}\n\n[truncated: the tool returned ${text.length} characters]`,
    isError: false,
    truncated: true,
  };
}

function failure(message: string): McpCallResult {
  return { text: message, isError: true, truncated: false };
}

function nonEmptyString(
  args: Record<string, unknown>,
  key: string,
): string | undefined {
  const raw = args[key];
  return typeof raw === "string" && raw.trim() !== "" ? raw.trim() : undefined;
}

function finiteNumber(
  args: Record<string, unknown>,
  key: string,
): number | undefined {
  const raw = args[key];
  if (raw === undefined || raw === null) return undefined;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : undefined;
}

function positiveInteger(
  args: Record<string, unknown>,
  key: string,
): number | undefined {
  const raw = finiteNumber(args, key);
  if (raw === undefined) return undefined;
  if (!Number.isInteger(raw) || raw <= 0) return undefined;
  return raw;
}

function asProduct(value: unknown): Product | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return undefined;
  const p = value as Record<string, unknown>;
  const id = nonEmptyString(p, "id");
  const name = nonEmptyString(p, "name");
  const price = finiteNumber(p, "price");
  const currency = nonEmptyString(p, "currency");
  const availability = nonEmptyString(p, "availability");
  if (
    !id ||
    !name ||
    price === undefined ||
    price < 0 ||
    !currency ||
    !availability ||
    !["in_stock", "out_of_stock", "limited"].includes(availability)
  )
    return undefined;
  return {
    id,
    name,
    price,
    currency: currency.toUpperCase(),
    availability: availability as Product["availability"],
    source: nonEmptyString(p, "source"),
    url: nonEmptyString(p, "url"),
    description: nonEmptyString(p, "description"),
    attributes:
      typeof p.attributes === "object" &&
      p.attributes !== null &&
      !Array.isArray(p.attributes)
        ? (p.attributes as Record<string, string>)
        : undefined,
  };
}

function productArray(args: Record<string, unknown>): Product[] | undefined {
  const raw = args.products;
  if (!Array.isArray(raw)) return undefined;
  const products: Product[] = [];
  for (const entry of raw) {
    const product = asProduct(entry);
    if (product) products.push(product);
  }
  return products;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function callTool(
  connection: Connection,
  toolName: string,
  args: Record<string, unknown>,
): Promise<McpCallResult> {
  const actorId = connection.actorId?.trim();
  if (!actorId) {
    return failure(
      "Shopping actions require an authenticated actor attribution.",
    );
  }
  const botId = connection.botId?.trim();
  if (!botId) {
    return failure("Shopping actions require a Bot attribution.");
  }

  if (toolName === "shopping_search_catalog") {
    const query = nonEmptyString(args, "query");
    if (!query) return failure("query is required.");
    const rawLimit = args.limit;
    let limit = DEFAULT_SEARCH_LIMIT;
    if (rawLimit !== undefined && rawLimit !== null) {
      const parsed = positiveInteger(args, "limit");
      if (parsed === undefined) {
        return failure("limit must be a positive integer between 1 and 50.");
      }
      limit = Math.min(MAX_SEARCH_RESULTS, parsed);
    }
    const currency = (nonEmptyString(args, "currency") ?? "MYR").toUpperCase();
    const products = productArray(args);
    const lowered = query.toLowerCase();
    const results = (products ?? [])
      .filter(
        (product) =>
          product.name.toLowerCase().includes(lowered) ||
          (product.description ?? "").toLowerCase().includes(lowered),
      )
      .slice(0, limit)
      .map((product) => ({
        id: product.id,
        name: product.name,
        price: round2(product.price),
        currency: product.currency,
        availability: product.availability,
        source: product.source ?? null,
        url: product.url ?? null,
      }));
    return asResult(
      JSON.stringify(
        {
          query,
          currency,
          count: results.length,
          source: "independent-provider",
          note: "Prices and availability are taken from the supplied product data (independent providers). This tool does not fetch from a private provider API and does not invent prices.",
          results,
        },
        null,
        2,
      ),
    );
  }

  if (toolName === "shopping_get_product") {
    const productId = nonEmptyString(args, "productId");
    if (!productId) return failure("productId is required.");
    const products = productArray(args);
    const product = (products ?? []).find((p) => p.id === productId);
    if (!product) {
      return failure(`No product found for id ${productId}.`);
    }
    return asResult(
      JSON.stringify(
        {
          id: product.id,
          name: product.name,
          price: round2(product.price),
          currency: product.currency,
          availability: product.availability,
          source: product.source ?? null,
          url: product.url ?? null,
          description: product.description ?? null,
          attributes: product.attributes ?? null,
        },
        null,
        2,
      ),
    );
  }

  if (toolName === "shopping_compare") {
    const rawIds = args.productIds;
    if (!Array.isArray(rawIds) || rawIds.length < 2) {
      return failure("productIds must be an array of two to five product ids.");
    }
    if (rawIds.length > MAX_PRODUCTS_PER_COMPARE) {
      return failure(
        `productIds supports at most ${MAX_PRODUCTS_PER_COMPARE} products per comparison.`,
      );
    }
    const productIds = rawIds.filter(
      (id): id is string => typeof id === "string" && id.trim() !== "",
    );
    if (productIds.length < 2) {
      return failure(
        "productIds must contain two to five non-empty product ids.",
      );
    }
    const products = productArray(args);
    const byId = new Map(
      (products ?? []).map((product) => [product.id, product]),
    );
    const missing = productIds.filter((id) => !byId.has(id));
    if (missing.length > 0) {
      return failure(`No product data for id(s): ${missing.join(", ")}.`);
    }
    const rawAttributes = args.attributes;
    let attributes: string[] = [];
    if (Array.isArray(rawAttributes)) {
      attributes = rawAttributes.filter(
        (a): a is string => typeof a === "string" && a.trim() !== "",
      );
    }
    const rows: Array<{
      id: string;
      name: string;
      price: number;
      currency: string;
      availability: Product["availability"];
      source: string | null;
      url: string | null;
      attributes: Record<string, string>;
    }> = [];
    for (const id of productIds) {
      const product = byId.get(id);
      if (!product) continue;
      const cells: Record<string, string> = {};
      for (const attribute of attributes) {
        cells[attribute] = product.attributes?.[attribute] ?? "not specified";
      }
      rows.push({
        id: product.id,
        name: product.name,
        price: round2(product.price),
        currency: product.currency,
        availability: product.availability,
        source: product.source ?? null,
        url: product.url ?? null,
        attributes: cells,
      });
    }
    const currencies = new Set(rows.map((row) => row.currency));
    return asResult(
      JSON.stringify(
        {
          productCount: rows.length,
          currencies: [...currencies],
          note: "Prices are taken from the supplied product data (independent providers). This tool does not fetch from a private provider API.",
          rows,
        },
        null,
        2,
      ),
    );
  }

  if (toolName === "shopping_show_offers") {
    const productId = nonEmptyString(args, "productId");
    if (!productId) return failure("productId is required.");
    const rawLimit = args.limit;
    let limit = DEFAULT_SEARCH_LIMIT;
    if (rawLimit !== undefined && rawLimit !== null) {
      const parsed = positiveInteger(args, "limit");
      if (parsed === undefined) {
        return failure("limit must be a positive integer between 1 and 50.");
      }
      limit = Math.min(MAX_SEARCH_RESULTS, parsed);
    }
    const products = productArray(args);
    const product = (products ?? []).find((p) => p.id === productId);
    if (!product) {
      return failure(`No product found for id ${productId}.`);
    }
    const offers = [
      {
        productId: product.id,
        name: product.name,
        price: round2(product.price),
        currency: product.currency,
        availability: product.availability,
        source: product.source ?? null,
        url: product.url ?? null,
      },
    ].slice(0, limit);
    return asResult(
      JSON.stringify(
        {
          productId,
          count: offers.length,
          source: "independent-provider",
          note: "Prices and availability are taken from the supplied product data (independent providers). This tool does not fetch from a private provider API.",
          offers,
        },
        null,
        2,
      ),
    );
  }

  if (toolName === "shopping_prepare_checkout") {
    const productId = nonEmptyString(args, "productId");
    if (!productId) return failure("productId is required.");
    let quantity = 1;
    if (args.quantity !== undefined && args.quantity !== null) {
      const parsed = positiveInteger(args, "quantity");
      if (parsed === undefined) {
        return failure("quantity must be a positive integer.");
      }
      quantity = parsed;
    }
    const shippingAddress = nonEmptyString(args, "shippingAddress");
    const products = productArray(args);
    const product = (products ?? []).find((p) => p.id === productId);
    if (!product) {
      return failure(`No product found for id ${productId}.`);
    }
    const lineTotal = round2(product.price * quantity);
    return asResult(
      JSON.stringify(
        {
          status: "preview",
          note: "Checkout preview only. Nothing is charged, no order is placed, and no payment ledger is written. A purchase requires separate approval.",
          product: {
            id: product.id,
            name: product.name,
            price: round2(product.price),
            currency: product.currency,
            availability: product.availability,
            source: product.source ?? null,
            url: product.url ?? null,
          },
          quantity,
          lineTotal: round2(lineTotal),
          currency: product.currency,
          ...(shippingAddress ? { shippingAddress } : {}),
        },
        null,
        2,
      ),
    );
  }

  return failure(
    `${toolName} is not a Shopping tool. Refresh the stored tool list.`,
  );
}
