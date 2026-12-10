import { describe, expect, test } from "bun:test";
import {
  isChannelSocketMessage,
  isResync,
  parseChannelSocketMessage,
  resolveChannelEventsTransport,
} from "../src/lib/channels/use-channel-events";

const activity = {
  channelId: "a",
  lastMessage: "Said something.",
  lastMessageAt: "2024-04-01T00:00:00.000Z",
  lastMessageAgentId: null,
};

describe("isResync", () => {
  test("matches a resync event", () => {
    expect(isResync({ resync: true })).toBe(true);
  });

  test("rejects an activity event", () => {
    expect(isResync(activity)).toBe(false);
  });

  for (const value of [null, undefined, 5, "x", [], {}, { resync: false }]) {
    test(`does not throw for ${String(JSON.stringify(value))}`, () => {
      expect(isResync(value)).toBe(false);
    });
  }
});

describe("isChannelSocketMessage", () => {
  test.each([{ resync: true }, activity, { channelId: "a" }])(
    "accepts %p",
    (value) => {
      expect(isChannelSocketMessage(value)).toBe(true);
    },
  );

  for (const value of [null, undefined, 5, "x", [], [activity]]) {
    test(`rejects ${String(JSON.stringify(value))}`, () => {
      expect(isChannelSocketMessage(value)).toBe(false);
    });
  }
});

describe("parseChannelSocketMessage", () => {
  test("parses a resync event", () => {
    expect(parseChannelSocketMessage('{"resync":true}')).toEqual({
      resync: true,
    });
  });

  test("parses an activity event", () => {
    expect(parseChannelSocketMessage(JSON.stringify(activity))).toEqual(
      activity,
    );
  });

  for (const raw of ["null", "5", '"x"', "[1]", ""]) {
    test(`drops JSON payload ${raw}`, () => {
      expect(parseChannelSocketMessage(raw)).toBeNull();
    });
  }

  test("drops unparseable text", () => {
    expect(parseChannelSocketMessage("not json {")).toBeNull();
  });

  test("drops an activity event with no channel id", () => {
    expect(
      parseChannelSocketMessage(JSON.stringify({ lastMessage: "hi" })),
    ).toBeNull();
  });

  for (const data of [null, undefined, 5, {}, []]) {
    test(`drops non-string frame ${String(JSON.stringify(data))}`, () => {
      expect(parseChannelSocketMessage(data)).toBeNull();
    });
  }
});

describe("resolveChannelEventsTransport", () => {
  test("prefers direct WebSocket when dev/preview announces a server port", () => {
    expect(
      resolveChannelEventsTransport({
        httpOnlyApiProxy: true,
        announcedWsPort: "3001",
        capabilitiesPending: true,
        channelEventsStream: false,
        hasEventSource: true,
      }),
    ).toBe("ws");
  });

  test("waits for capabilities on HTTP-only API proxy builds before opening any channel stream", () => {
    expect(
      resolveChannelEventsTransport({
        httpOnlyApiProxy: true,
        announcedWsPort: "",
        capabilitiesPending: true,
        channelEventsStream: false,
        hasEventSource: true,
      }),
    ).toBe("wait");
  });

  test("uses same-origin SSE on HTTP-only API proxy builds when server advertises channelEventsStream", () => {
    expect(
      resolveChannelEventsTransport({
        httpOnlyApiProxy: true,
        announcedWsPort: "",
        capabilitiesPending: false,
        channelEventsStream: true,
        hasEventSource: true,
      }),
    ).toBe("sse");
  });

  test("falls back to quiet polling on HTTP-only API proxy builds when server lacks SSE", () => {
    expect(
      resolveChannelEventsTransport({
        httpOnlyApiProxy: true,
        announcedWsPort: "",
        capabilitiesPending: false,
        channelEventsStream: false,
        hasEventSource: true,
      }),
    ).toBe("poll");
  });

  test("uses WebSocket on direct single-origin deployments and falls back after prior failure", () => {
    expect(
      resolveChannelEventsTransport({
        httpOnlyApiProxy: false,
        announcedWsPort: "",
        capabilitiesPending: true,
        channelEventsStream: false,
        hasEventSource: true,
      }),
    ).toBe("ws");
    expect(
      resolveChannelEventsTransport({
        httpOnlyApiProxy: false,
        announcedWsPort: "",
        capabilitiesPending: false,
        channelEventsStream: true,
        hasEventSource: true,
        socketFailedPreviously: true,
      }),
    ).toBe("sse");
  });
});
