import { cutAtCodeUnits } from "../channels/text";
import { type ListedTool, MAX_RESULT_CHARS, type McpCallResult } from "./mcp";

/**
 * First-party in-process transport for travel search and result presentation.
 *
 * Follows the exact same VendorTransport contract as `builtin-shopping.ts` and
 * `builtin-commerce.ts`: no external provider API is dialled, actor attribution
 * (`connection.actorId` & `connection.botId`) is required for every execution, and
 * every tool is read-only. Nothing here books, purchases, writes a payment ledger,
 * or calls a private provider API. Real availability, price, currency and time flow
 * in from independent providers through the travel data the tools operate on; this
 * transport only provides the travel semantics (flight, hotel and attraction search,
 * combined search, and a read-only booking link) on top of that data.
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

type TravelAvailability = "available" | "limited" | "unavailable";

type TravelResult = {
  id: string;
  type: "flight" | "hotel" | "attraction";
  title: string;
  provider?: string;
  price?: number;
  currency?: string;
  availability: TravelAvailability;
  source?: string;
  url?: string;
  description?: string;
  attributes?: Record<string, string>;
  startTime?: string;
  endTime?: string;
};

const MAX_RESULTS_PER_SEARCH = 50;
const DEFAULT_SEARCH_LIMIT = 10;

export const TRAVEL_READ_TOOL_NAMES = Object.freeze([
  "travel_search_flights",
  "travel_search_hotels",
  "travel_search_attractions",
  "travel_search_all",
  "travel_get_booking_link",
] as const);

const TOOLS = Object.freeze([
  {
    name: "travel_search_flights",
    description:
      "Search flights matching origin, destination and date. Returns structured results with provider/source, price, currency, availability, departure and arrival times, and a booking link. Read-only: no purchase is made and no payment ledger is written.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        origin: {
          type: "string",
          description:
            "Departure airport code or city (e.g. KUL, Kuala Lumpur).",
        },
        destination: {
          type: "string",
          description: "Arrival airport code or city (e.g. SIN, Singapore).",
        },
        date: {
          type: "string",
          description: "Travel date (ISO date, e.g. 2026-12-15).",
        },
        results: {
          type: "array",
          description:
            "Flight data to search within, as returned by independent providers.",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              type: { type: "string", enum: ["flight"] },
              title: { type: "string" },
              provider: { type: "string" },
              price: { type: "number" },
              currency: { type: "string" },
              availability: {
                type: "string",
                enum: ["available", "limited", "unavailable"],
              },
              source: { type: "string" },
              url: { type: "string" },
              description: { type: "string" },
              startTime: { type: "string" },
              endTime: { type: "string" },
              attributes: { type: "object" },
            },
            required: ["id", "title", "availability"],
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
      required: ["origin", "destination", "date"],
    },
  },
  {
    name: "travel_search_hotels",
    description:
      "Search hotels matching location and dates. Returns structured results with provider/source, price, currency, availability, check-in/check-out times and a booking link. Read-only: no booking is made and no payment ledger is written.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        location: {
          type: "string",
          description: "Hotel location or city (e.g. Kuala Lumpur, Malaysia).",
        },
        checkIn: {
          type: "string",
          description: "Check-in date (ISO date, e.g. 2026-12-15).",
        },
        checkOut: {
          type: "string",
          description: "Check-out date (ISO date, e.g. 2026-12-17).",
        },
        results: {
          type: "array",
          description:
            "Hotel data to search within, as returned by independent providers.",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              type: { type: "string", enum: ["hotel"] },
              title: { type: "string" },
              provider: { type: "string" },
              price: { type: "number" },
              currency: { type: "string" },
              availability: {
                type: "string",
                enum: ["available", "limited", "unavailable"],
              },
              source: { type: "string" },
              url: { type: "string" },
              description: { type: "string" },
              startTime: { type: "string" },
              endTime: { type: "string" },
              attributes: { type: "object" },
            },
            required: ["id", "title", "availability"],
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
      required: ["location", "checkIn", "checkOut"],
    },
  },
  {
    name: "travel_search_attractions",
    description:
      "Search attractions matching location and date. Returns structured results with provider/source, price, currency, availability, opening time and a booking link. Read-only: no booking is made and no payment ledger is written.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        location: {
          type: "string",
          description:
            "Attraction location or city (e.g. Kuala Lumpur, Malaysia).",
        },
        date: {
          type: "string",
          description: "Visit date (ISO date, e.g. 2026-12-15).",
        },
        results: {
          type: "array",
          description:
            "Attraction data to search within, as returned by independent providers.",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              type: { type: "string", enum: ["attraction"] },
              title: { type: "string" },
              provider: { type: "string" },
              price: { type: "number" },
              currency: { type: "string" },
              availability: {
                type: "string",
                enum: ["available", "limited", "unavailable"],
              },
              source: { type: "string" },
              url: { type: "string" },
              description: { type: "string" },
              startTime: { type: "string" },
              endTime: { type: "string" },
              attributes: { type: "object" },
            },
            required: ["id", "title", "availability"],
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
      required: ["location", "date"],
    },
  },
  {
    name: "travel_search_all",
    description:
      "Combined travel search across flights, hotels and attractions matching a query. Returns structured results with type, provider/source, price, currency, availability, time and a booking link. Read-only: nothing is purchased and no payment ledger is written.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description:
            "Search query (destination, hotel name, attraction or keyword).",
        },
        date: {
          type: "string",
          description: "Travel or visit date (ISO date, e.g. 2026-12-15).",
        },
        results: {
          type: "array",
          description:
            "Travel data to search within, as returned by independent providers.",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              type: {
                type: "string",
                enum: ["flight", "hotel", "attraction"],
              },
              title: { type: "string" },
              provider: { type: "string" },
              price: { type: "number" },
              currency: { type: "string" },
              availability: {
                type: "string",
                enum: ["available", "limited", "unavailable"],
              },
              source: { type: "string" },
              url: { type: "string" },
              description: { type: "string" },
              startTime: { type: "string" },
              endTime: { type: "string" },
              attributes: { type: "object" },
            },
            required: ["id", "type", "title", "availability"],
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
    name: "travel_get_booking_link",
    description:
      "Return the read-only booking link for a travel result, with provider/source, price, currency and availability. Read-only: opens the supported booking page, no purchase is made and no payment ledger is written.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        itemId: {
          type: "string",
          description: "Travel result identifier.",
        },
        results: {
          type: "array",
          description:
            "Travel data to look within, as returned by independent providers.",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              type: { type: "string" },
              title: { type: "string" },
              provider: { type: "string" },
              price: { type: "number" },
              currency: { type: "string" },
              availability: {
                type: "string",
                enum: ["available", "limited", "unavailable"],
              },
              source: { type: "string" },
              url: { type: "string" },
              description: { type: "string" },
              startTime: { type: "string" },
              endTime: { type: "string" },
              attributes: { type: "object" },
            },
            required: ["id", "availability"],
          },
        },
      },
      required: ["itemId"],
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

function asTravelResult(value: unknown): TravelResult | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return undefined;
  const p = value as Record<string, unknown>;
  const id = nonEmptyString(p, "id");
  const type = nonEmptyString(p, "type");
  const title = nonEmptyString(p, "title");
  const availability = nonEmptyString(p, "availability");
  if (
    !id ||
    !title ||
    !availability ||
    !["available", "limited", "unavailable"].includes(availability)
  )
    return undefined;
  const price = finiteNumber(p, "price");
  if (price !== undefined && price < 0) return undefined;
  return {
    id,
    type: (type as TravelResult["type"]) ?? "attraction",
    title,
    provider: nonEmptyString(p, "provider"),
    price,
    currency: nonEmptyString(p, "currency")?.toUpperCase(),
    availability: availability as TravelAvailability,
    source: nonEmptyString(p, "source"),
    url: nonEmptyString(p, "url"),
    description: nonEmptyString(p, "description"),
    startTime: nonEmptyString(p, "startTime"),
    endTime: nonEmptyString(p, "endTime"),
    attributes:
      typeof p.attributes === "object" &&
      p.attributes !== null &&
      !Array.isArray(p.attributes)
        ? (p.attributes as Record<string, string>)
        : undefined,
  };
}

function travelResultArray(
  args: Record<string, unknown>,
): TravelResult[] | undefined {
  const raw = args.results;
  if (!Array.isArray(raw)) return undefined;
  const results: TravelResult[] = [];
  for (const entry of raw) {
    const result = asTravelResult(entry);
    if (result) results.push(result);
  }
  return results;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function matchesQuery(result: TravelResult, query: string): boolean {
  const lowered = query.toLowerCase();
  return (
    result.title.toLowerCase().includes(lowered) ||
    (result.description ?? "").toLowerCase().includes(lowered) ||
    (result.provider ?? "").toLowerCase().includes(lowered) ||
    (result.source ?? "").toLowerCase().includes(lowered)
  );
}

/** Search results never surface inventory a provider marked unavailable. */
function isBookable(result: TravelResult): boolean {
  return result.availability !== "unavailable";
}

/** A result falls on the requested date when its start time begins with it. */
function resultStartsOnDate(result: TravelResult, date: string): boolean {
  return (
    typeof result.startTime === "string" && result.startTime.startsWith(date)
  );
}

function matchesLocation(result: TravelResult, location: string): boolean {
  const lowered = location.toLowerCase();
  return (
    result.title.toLowerCase().includes(lowered) ||
    (result.description ?? "").toLowerCase().includes(lowered) ||
    (result.attributes?.city ?? "").toLowerCase().includes(lowered)
  );
}

export async function callTool(
  connection: Connection,
  toolName: string,
  args: Record<string, unknown>,
): Promise<McpCallResult> {
  const actorId = connection.actorId?.trim();
  if (!actorId) {
    return failure(
      "Travel actions require an authenticated actor attribution.",
    );
  }
  const botId = connection.botId?.trim();
  if (!botId) {
    return failure("Travel actions require a Bot attribution.");
  }

  if (toolName === "travel_search_flights") {
    const origin = nonEmptyString(args, "origin");
    if (!origin) return failure("origin is required.");
    const destination = nonEmptyString(args, "destination");
    if (!destination) return failure("destination is required.");
    const date = nonEmptyString(args, "date");
    if (!date) return failure("date is required.");
    const rawLimit = args.limit;
    let limit = DEFAULT_SEARCH_LIMIT;
    if (rawLimit !== undefined && rawLimit !== null) {
      const parsed = positiveInteger(args, "limit");
      if (parsed === undefined) {
        return failure("limit must be a positive integer between 1 and 50.");
      }
      limit = Math.min(MAX_RESULTS_PER_SEARCH, parsed);
    }
    const currency = (nonEmptyString(args, "currency") ?? "MYR").toUpperCase();
    const results = travelResultArray(args);
    const loweredOrigin = origin.toLowerCase();
    const loweredDestination = destination.toLowerCase();
    const matched = (results ?? [])
      .filter(
        (result) =>
          result.type === "flight" &&
          isBookable(result) &&
          resultStartsOnDate(result, date) &&
          result.title.toLowerCase().includes(loweredOrigin) &&
          result.title.toLowerCase().includes(loweredDestination),
      )
      .slice(0, limit)
      .map((result) => travelResultView(result, currency));
    return asResult(
      JSON.stringify(
        {
          tool: "travel_search_flights",
          origin,
          destination,
          date,
          currency,
          count: matched.length,
          source: "independent-provider",
          note: "Availability, price, currency and time are taken from the supplied travel data (independent providers). This tool does not fetch from a private provider API and does not invent prices. Results are read-only and no booking is made.",
          results: matched,
        },
        null,
        2,
      ),
    );
  }

  if (toolName === "travel_search_hotels") {
    const location = nonEmptyString(args, "location");
    if (!location) return failure("location is required.");
    const checkIn = nonEmptyString(args, "checkIn");
    if (!checkIn) return failure("checkIn is required.");
    const checkOut = nonEmptyString(args, "checkOut");
    if (!checkOut) return failure("checkOut is required.");
    const rawLimit = args.limit;
    let limit = DEFAULT_SEARCH_LIMIT;
    if (rawLimit !== undefined && rawLimit !== null) {
      const parsed = positiveInteger(args, "limit");
      if (parsed === undefined) {
        return failure("limit must be a positive integer between 1 and 50.");
      }
      limit = Math.min(MAX_RESULTS_PER_SEARCH, parsed);
    }
    const currency = (nonEmptyString(args, "currency") ?? "MYR").toUpperCase();
    const results = travelResultArray(args);
    const loweredLocation = location.toLowerCase();
    const matched = (results ?? [])
      .filter(
        (result) =>
          result.type === "hotel" &&
          isBookable(result) &&
          result.title.toLowerCase().includes(loweredLocation),
      )
      .slice(0, limit)
      .map((result) => travelResultView(result, currency));
    return asResult(
      JSON.stringify(
        {
          tool: "travel_search_hotels",
          location,
          checkIn,
          checkOut,
          currency,
          count: matched.length,
          source: "independent-provider",
          note: "Availability, price, currency and time are taken from the supplied travel data (independent providers). This tool does not fetch from a private provider API and does not invent prices. Results are read-only and no booking is made.",
          results: matched,
        },
        null,
        2,
      ),
    );
  }

  if (toolName === "travel_search_attractions") {
    const location = nonEmptyString(args, "location");
    if (!location) return failure("location is required.");
    const date = nonEmptyString(args, "date");
    if (!date) return failure("date is required.");
    const rawLimit = args.limit;
    let limit = DEFAULT_SEARCH_LIMIT;
    if (rawLimit !== undefined && rawLimit !== null) {
      const parsed = positiveInteger(args, "limit");
      if (parsed === undefined) {
        return failure("limit must be a positive integer between 1 and 50.");
      }
      limit = Math.min(MAX_RESULTS_PER_SEARCH, parsed);
    }
    const currency = (nonEmptyString(args, "currency") ?? "MYR").toUpperCase();
    const results = travelResultArray(args);
    const matched = (results ?? [])
      .filter(
        (result) =>
          result.type === "attraction" &&
          isBookable(result) &&
          resultStartsOnDate(result, date) &&
          matchesLocation(result, location),
      )
      .slice(0, limit)
      .map((result) => travelResultView(result, currency));
    return asResult(
      JSON.stringify(
        {
          tool: "travel_search_attractions",
          location,
          date,
          currency,
          count: matched.length,
          source: "independent-provider",
          note: "Availability, price, currency and time are taken from the supplied travel data (independent providers). This tool does not fetch from a private provider API and does not invent prices. Results are read-only and no booking is made.",
          results: matched,
        },
        null,
        2,
      ),
    );
  }

  if (toolName === "travel_search_all") {
    const query = nonEmptyString(args, "query");
    if (!query) return failure("query is required.");
    const date = nonEmptyString(args, "date");
    const rawLimit = args.limit;
    let limit = DEFAULT_SEARCH_LIMIT;
    if (rawLimit !== undefined && rawLimit !== null) {
      const parsed = positiveInteger(args, "limit");
      if (parsed === undefined) {
        return failure("limit must be a positive integer between 1 and 50.");
      }
      limit = Math.min(MAX_RESULTS_PER_SEARCH, parsed);
    }
    const currency = (nonEmptyString(args, "currency") ?? "MYR").toUpperCase();
    const results = travelResultArray(args);
    const matched = (results ?? [])
      .filter(
        (result) =>
          isBookable(result) &&
          (!date || resultStartsOnDate(result, date)) &&
          matchesQuery(result, query),
      )
      .slice(0, limit)
      .map((result) => travelResultView(result, currency));
    return asResult(
      JSON.stringify(
        {
          tool: "travel_search_all",
          query,
          currency,
          count: matched.length,
          source: "independent-provider",
          note: "Availability, price, currency and time are taken from the supplied travel data (independent providers). This tool does not fetch from a private provider API and does not invent prices. Results are read-only and no booking is made.",
          results: matched,
        },
        null,
        2,
      ),
    );
  }

  if (toolName === "travel_get_booking_link") {
    const itemId = nonEmptyString(args, "itemId");
    if (!itemId) return failure("itemId is required.");
    const results = travelResultArray(args);
    const result = (results ?? []).find((r) => r.id === itemId);
    if (!result) {
      return failure(`No travel result found for id ${itemId}.`);
    }
    return asResult(
      JSON.stringify(
        {
          tool: "travel_get_booking_link",
          itemId: result.id,
          type: result.type,
          title: result.title,
          provider: result.provider ?? null,
          price: result.price !== undefined ? round2(result.price) : null,
          currency: result.currency ?? null,
          availability: result.availability,
          url: result.url ?? null,
          source: result.source ?? null,
          note: "Read-only booking link: opens the supported booking page. No purchase is made and no payment ledger is written.",
        },
        null,
        2,
      ),
    );
  }

  return failure(
    `${toolName} is not a Travel tool. Refresh the stored tool list.`,
  );
}

function travelResultView(
  result: TravelResult,
  currency: string,
): {
  id: string;
  type: TravelResult["type"];
  title: string;
  provider: string | null;
  price: number | null;
  currency: string;
  availability: TravelAvailability;
  source: string | null;
  url: string | null;
  description: string | null;
  startTime: string | null;
  endTime: string | null;
  attributes: Record<string, string> | null;
} {
  return {
    id: result.id,
    type: result.type,
    title: result.title,
    provider: result.provider ?? null,
    price: result.price !== undefined ? round2(result.price) : null,
    currency: result.currency ?? currency,
    availability: result.availability,
    source: result.source ?? null,
    url: result.url ?? null,
    description: result.description ?? null,
    startTime: result.startTime ?? null,
    endTime: result.endTime ?? null,
    attributes: result.attributes ?? null,
  };
}
