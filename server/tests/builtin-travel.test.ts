import { describe, expect, test } from "bun:test";
import {
  callTool,
  listIsThisCode,
  listNeedsCredential,
  listTools,
  TRAVEL_READ_TOOL_NAMES,
} from "../src/plugins/builtin-travel";

const CONN = {
  url: "builtin://gangniaga-travel",
  actorId: "actor_travel_1",
  botId: "bot_travel_1",
};

const FLIGHTS = [
  {
    id: "fl_1",
    type: "flight" as const,
    title: "Kuala Lumpur to Singapore",
    provider: "AirAsia",
    price: 180.0,
    currency: "MYR",
    availability: "available" as const,
    source: "independent-provider",
    url: "https://example.test/book/fl_1",
    description: "Direct flight KUL to SIN",
    startTime: "2026-12-15T08:00:00Z",
    endTime: "2026-12-15T09:30:00Z",
    attributes: { airline: "AirAsia", flightNumber: "AK123" },
  },
  {
    id: "fl_2",
    type: "flight" as const,
    title: "Singapore to Kuala Lumpur",
    provider: "Malaysia Airlines",
    price: 210.0,
    currency: "MYR",
    availability: "limited" as const,
    source: "independent-provider",
    url: "https://example.test/book/fl_2",
    description: "Direct flight SIN to KUL",
    startTime: "2026-12-17T18:00:00Z",
    endTime: "2026-12-17T19:30:00Z",
    attributes: { airline: "Malaysia Airlines", flightNumber: "MH456" },
  },
  {
    id: "fl_3",
    type: "flight" as const,
    title: "Kuala Lumpur to Bangkok",
    provider: "Thai Airways",
    price: 320.0,
    currency: "MYR",
    availability: "unavailable" as const,
    source: "independent-provider",
    url: "https://example.test/book/fl_3",
    description: "Direct flight KUL to BKK",
    startTime: "2026-12-15T10:00:00Z",
    endTime: "2026-12-15T11:45:00Z",
    attributes: { airline: "Thai Airways", flightNumber: "TG789" },
  },
];

const HOTELS = [
  {
    id: "ht_1",
    type: "hotel" as const,
    title: "Hotel Sentral Kuala Lumpur",
    provider: "Agoda",
    price: 350.0,
    currency: "MYR",
    availability: "available" as const,
    source: "independent-provider",
    url: "https://example.test/book/ht_1",
    description: "Central Kuala Lumpur hotel",
    startTime: "2026-12-15",
    endTime: "2026-12-17",
    attributes: { stars: "4", city: "Kuala Lumpur" },
  },
  {
    id: "ht_2",
    type: "hotel" as const,
    title: "Marina Bay Sands Singapore",
    provider: "Booking.com",
    price: 680.0,
    currency: "SGD",
    availability: "limited" as const,
    source: "independent-provider",
    url: "https://example.test/book/ht_2",
    description: "Luxury hotel in Singapore",
    startTime: "2026-12-17",
    endTime: "2026-12-19",
    attributes: { stars: "5", city: "Singapore" },
  },
];

const ATTRACTIONS = [
  {
    id: "at_1",
    type: "attraction" as const,
    title: "Petronas Twin Towers",
    provider: "Klook",
    price: 45.0,
    currency: "MYR",
    availability: "available" as const,
    source: "independent-provider",
    url: "https://example.test/book/at_1",
    description: "Iconic Kuala Lumpur landmark",
    startTime: "2026-12-15T09:00:00Z",
    endTime: "2026-12-15T21:00:00Z",
    attributes: { city: "Kuala Lumpur", category: "landmark" },
  },
  {
    id: "at_2",
    type: "attraction" as const,
    title: "Gardens by the Bay",
    provider: "Klook",
    price: 28.0,
    currency: "SGD",
    availability: "limited" as const,
    source: "independent-provider",
    url: "https://example.test/book/at_2",
    description: "Nature park in Singapore",
    startTime: "2026-12-17T09:00:00Z",
    endTime: "2026-12-17T21:00:00Z",
    attributes: { city: "Singapore", category: "park" },
  },
];

const ALL_RESULTS = [...FLIGHTS, ...HOTELS, ...ATTRACTIONS];

describe("builtin-travel listing and metadata", () => {
  test("uses declaredRead: true on every tool and needs no credential", () => {
    expect(listNeedsCredential).toBe(false);
    expect(listIsThisCode).toBe(true);
  });

  test("lists exactly the five read-only travel tools", async () => {
    const tools = await listTools();
    expect(tools.length).toBe(TRAVEL_READ_TOOL_NAMES.length);
    expect(tools.map((t) => t.name)).toEqual([...TRAVEL_READ_TOOL_NAMES]);
    for (const tool of tools) {
      expect(tool.effect).toBe("read");
      expect(tool.declaredRead).toBe(true);
    }
  });
});

describe("travel_search_flights", () => {
  test("searches flights by origin, destination and date", async () => {
    const res = await callTool(CONN, "travel_search_flights", {
      origin: "Kuala Lumpur",
      destination: "Singapore",
      date: "2026-12-15",
      results: FLIGHTS,
      limit: 10,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.tool).toBe("travel_search_flights");
    expect(parsed.origin).toBe("Kuala Lumpur");
    expect(parsed.destination).toBe("Singapore");
    expect(parsed.date).toBe("2026-12-15");
    expect(parsed.currency).toBe("MYR");
    expect(parsed.count).toBe(1);
    expect(parsed.results[0].id).toBe("fl_1");
    expect(parsed.results[0].type).toBe("flight");
    expect(parsed.results[0].price).toBe(180);
    expect(parsed.results[0].currency).toBe("MYR");
    expect(parsed.results[0].availability).toBe("available");
    expect(parsed.results[0].startTime).toBe("2026-12-15T08:00:00Z");
    expect(parsed.results[0].endTime).toBe("2026-12-15T09:30:00Z");
    expect(parsed.source).toBe("independent-provider");
    expect(parsed.note).toContain("does not invent prices");
    expect(parsed.note).toContain("no booking is made");
  });

  test("searches case-insensitively across title", async () => {
    const res = await callTool(CONN, "travel_search_flights", {
      origin: "kuala lumpur",
      destination: "singapore",
      date: "2026-12-15",
      results: FLIGHTS,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.count).toBe(1);
    expect(parsed.results[0].id).toBe("fl_1");
  });

  test("respects limit and defaults currency to MYR", async () => {
    const res = await callTool(CONN, "travel_search_flights", {
      origin: "Kuala Lumpur",
      destination: "Singapore",
      date: "2026-12-15",
      results: FLIGHTS,
      limit: 1,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.count).toBe(1);
  });

  test("returns empty results with no flights supplied", async () => {
    const res = await callTool(CONN, "travel_search_flights", {
      origin: "Kuala Lumpur",
      destination: "Singapore",
      date: "2026-12-15",
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.count).toBe(0);
    expect(parsed.results).toEqual([]);
    expect(parsed.note).toContain("independent providers");
  });

  test("refuses a missing origin", async () => {
    const res = await callTool(CONN, "travel_search_flights", {
      destination: "Singapore",
      date: "2026-12-15",
      results: FLIGHTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("origin is required.");
  });

  test("refuses a missing destination", async () => {
    const res = await callTool(CONN, "travel_search_flights", {
      origin: "Kuala Lumpur",
      date: "2026-12-15",
      results: FLIGHTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("destination is required.");
  });

  test("refuses a missing date", async () => {
    const res = await callTool(CONN, "travel_search_flights", {
      origin: "Kuala Lumpur",
      destination: "Singapore",
      results: FLIGHTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("date is required.");
  });

  test("refuses an invalid limit", async () => {
    const res = await callTool(CONN, "travel_search_flights", {
      origin: "Kuala Lumpur",
      destination: "Singapore",
      date: "2026-12-15",
      results: FLIGHTS,
      limit: 0,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("limit must be a positive integer");
  });
});

describe("travel_search_hotels", () => {
  test("searches hotels by location and dates", async () => {
    const res = await callTool(CONN, "travel_search_hotels", {
      location: "Kuala Lumpur",
      checkIn: "2026-12-15",
      checkOut: "2026-12-17",
      results: HOTELS,
      limit: 10,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.tool).toBe("travel_search_hotels");
    expect(parsed.location).toBe("Kuala Lumpur");
    expect(parsed.checkIn).toBe("2026-12-15");
    expect(parsed.checkOut).toBe("2026-12-17");
    expect(parsed.currency).toBe("MYR");
    expect(parsed.count).toBe(1);
    expect(parsed.results[0].id).toBe("ht_1");
    expect(parsed.results[0].type).toBe("hotel");
    expect(parsed.results[0].price).toBe(350);
    expect(parsed.results[0].currency).toBe("MYR");
    expect(parsed.results[0].availability).toBe("available");
    expect(parsed.source).toBe("independent-provider");
    expect(parsed.note).toContain("does not invent prices");
    expect(parsed.note).toContain("no booking is made");
  });

  test("defaults currency to MYR", async () => {
    const res = await callTool(CONN, "travel_search_hotels", {
      location: "Singapore",
      checkIn: "2026-12-17",
      checkOut: "2026-12-19",
      results: HOTELS,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    // Marina Bay Sands is priced in SGD, kept as-is; currency param defaults MYR only labels output.
    expect(parsed.currency).toBe("MYR");
  });

  test("returns empty results with no hotels supplied", async () => {
    const res = await callTool(CONN, "travel_search_hotels", {
      location: "Kuala Lumpur",
      checkIn: "2026-12-15",
      checkOut: "2026-12-17",
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.count).toBe(0);
    expect(parsed.results).toEqual([]);
  });

  test("refuses a missing location", async () => {
    const res = await callTool(CONN, "travel_search_hotels", {
      checkIn: "2026-12-15",
      checkOut: "2026-12-17",
      results: HOTELS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("location is required.");
  });

  test("refuses a missing checkIn", async () => {
    const res = await callTool(CONN, "travel_search_hotels", {
      location: "Kuala Lumpur",
      checkOut: "2026-12-17",
      results: HOTELS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("checkIn is required.");
  });

  test("refuses a missing checkOut", async () => {
    const res = await callTool(CONN, "travel_search_hotels", {
      location: "Kuala Lumpur",
      checkIn: "2026-12-15",
      results: HOTELS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("checkOut is required.");
  });
});

describe("travel_search_attractions", () => {
  test("searches attractions by location and date", async () => {
    const res = await callTool(CONN, "travel_search_attractions", {
      location: "Kuala Lumpur",
      date: "2026-12-15",
      results: ATTRACTIONS,
      limit: 10,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.tool).toBe("travel_search_attractions");
    expect(parsed.location).toBe("Kuala Lumpur");
    expect(parsed.date).toBe("2026-12-15");
    expect(parsed.count).toBe(1);
    expect(parsed.results[0].id).toBe("at_1");
    expect(parsed.results[0].type).toBe("attraction");
    expect(parsed.results[0].price).toBe(45);
    expect(parsed.results[0].currency).toBe("MYR");
    expect(parsed.results[0].availability).toBe("available");
    expect(parsed.source).toBe("independent-provider");
    expect(parsed.note).toContain("does not invent prices");
    expect(parsed.note).toContain("no booking is made");
  });

  test("returns empty results with no attractions supplied", async () => {
    const res = await callTool(CONN, "travel_search_attractions", {
      location: "Kuala Lumpur",
      date: "2026-12-15",
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.count).toBe(0);
    expect(parsed.results).toEqual([]);
  });

  test("refuses a missing location", async () => {
    const res = await callTool(CONN, "travel_search_attractions", {
      date: "2026-12-15",
      results: ATTRACTIONS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("location is required.");
  });

  test("refuses a missing date", async () => {
    const res = await callTool(CONN, "travel_search_attractions", {
      location: "Kuala Lumpur",
      results: ATTRACTIONS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("date is required.");
  });
});

describe("travel_search_all", () => {
  test("combined search across flights, hotels and attractions", async () => {
    const res = await callTool(CONN, "travel_search_all", {
      query: "Kuala Lumpur",
      date: "2026-12-15",
      results: ALL_RESULTS,
      limit: 10,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.tool).toBe("travel_search_all");
    expect(parsed.query).toBe("Kuala Lumpur");
    expect(parsed.currency).toBe("MYR");
    expect(parsed.count).toBe(3);
    expect(parsed.results.map((r: { id: string }) => r.id)).toEqual([
      "fl_1",
      "ht_1",
      "at_1",
    ]);
    expect(parsed.source).toBe("independent-provider");
    expect(parsed.note).toContain("does not invent prices");
  });

  test("returns empty results when nothing matches", async () => {
    const res = await callTool(CONN, "travel_search_all", {
      query: "Nowhere",
      date: "2026-12-15",
      results: ALL_RESULTS,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.count).toBe(0);
    expect(parsed.results).toEqual([]);
  });

  test("refuses a missing query", async () => {
    const res = await callTool(CONN, "travel_search_all", {
      date: "2026-12-15",
      results: ALL_RESULTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("query is required.");
  });

  test("refuses an invalid limit", async () => {
    const res = await callTool(CONN, "travel_search_all", {
      query: "Kuala Lumpur",
      results: ALL_RESULTS,
      limit: -5,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("limit must be a positive integer");
  });
});

describe("travel_get_booking_link", () => {
  test("returns a read-only booking link with provider, price, currency and availability", async () => {
    const res = await callTool(CONN, "travel_get_booking_link", {
      itemId: "fl_1",
      results: FLIGHTS,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.tool).toBe("travel_get_booking_link");
    expect(parsed.itemId).toBe("fl_1");
    expect(parsed.type).toBe("flight");
    expect(parsed.title).toBe("Kuala Lumpur to Singapore");
    expect(parsed.provider).toBe("AirAsia");
    expect(parsed.price).toBe(180);
    expect(parsed.currency).toBe("MYR");
    expect(parsed.availability).toBe("available");
    expect(parsed.url).toBe("https://example.test/book/fl_1");
    expect(parsed.source).toBe("independent-provider");
    expect(parsed.note).toContain("Read-only booking link");
    expect(parsed.note).toContain("No purchase is made");
    expect(parsed.note).toContain("no payment ledger is written");
  });

  test("keeps provider-native currency without conversion", async () => {
    const res = await callTool(CONN, "travel_get_booking_link", {
      itemId: "ht_2",
      results: HOTELS,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.price).toBe(680);
    expect(parsed.currency).toBe("SGD");
  });

  test("refuses an unknown item id", async () => {
    const res = await callTool(CONN, "travel_get_booking_link", {
      itemId: "no-such-item",
      results: FLIGHTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("No travel result found for id");
  });

  test("refuses a missing itemId", async () => {
    const res = await callTool(CONN, "travel_get_booking_link", {
      results: FLIGHTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("itemId is required.");
  });
});

describe("actor and bot attribution", () => {
  test("refuses a call with no actor id", async () => {
    const res = await callTool(
      { url: CONN.url, botId: CONN.botId },
      "travel_search_flights",
      {
        origin: "Kuala Lumpur",
        destination: "Singapore",
        date: "2026-12-15",
        results: FLIGHTS,
      },
    );
    expect(res.isError).toBe(true);
    expect(res.text).toContain("actor attribution");
  });

  test("refuses a call with no bot id", async () => {
    const res = await callTool(
      { url: CONN.url, actorId: CONN.actorId },
      "travel_search_flights",
      {
        origin: "Kuala Lumpur",
        destination: "Singapore",
        date: "2026-12-15",
        results: FLIGHTS,
      },
    );
    expect(res.isError).toBe(true);
    expect(res.text).toContain("Bot attribution");
  });

  test("refuses an unknown tool", async () => {
    const res = await callTool(CONN, "travel_book_flight" as never, {
      itemId: "fl_1",
      results: FLIGHTS,
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("is not a Travel tool");
  });
});
