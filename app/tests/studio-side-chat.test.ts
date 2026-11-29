import { describe, expect, test } from "bun:test";
import {
  sideChatKey,
  sideChatOpening,
  validSideChannel,
} from "../src/components/studio/side-chat-state";

describe("Studio side chats", () => {
  test("keeps the association separate for every viewer, parent, Bot and pane", () => {
    const key = sideChatKey("user", "bot", "main", "pane");
    expect(
      new Set([
        key,
        sideChatKey("other", "bot", "main", "pane"),
        sideChatKey("user", "other", "main", "pane"),
        sideChatKey("user", "bot", "other", "pane"),
        sideChatKey("user", "bot", "main", "other"),
      ]).size,
    ).toBe(5);
    expect(sideChatKey("u", "b", undefined, "p")).not.toBe(
      sideChatKey("u", "b", "null", "p"),
    );
  });

  test("never opens the main conversation or a different Bot as the side chat", () => {
    const main = { id: "main", threadId: "thread-main", agentIds: ["bot"] };
    const side = { id: "side", threadId: "thread-side", agentIds: ["bot"] };
    expect(validSideChannel(side, "bot", "main", main.threadId)).toBe(true);
    expect(validSideChannel(main, "bot", "main", main.threadId)).toBe(false);
    expect(
      validSideChannel(
        { ...side, threadId: main.threadId },
        "bot",
        "main",
        main.threadId,
      ),
    ).toBe(false);
    expect(
      validSideChannel(
        { ...side, agentIds: ["other"] },
        "bot",
        "main",
        main.threadId,
      ),
    ).toBe(false);
    expect(
      validSideChannel(
        { ...side, agentIds: ["bot", "other"] },
        "bot",
        "main",
        main.threadId,
      ),
    ).toBe(false);
  });

  test("includes only the chosen context and keeps the question intact", () => {
    expect(sideChatOpening("  Explain this  ", "")).toBe("Explain this");
    expect(sideChatOpening("Why?", "  agreed estimate  ")).toBe(
      "From the main chat:\n\nagreed estimate\n\nSide question:\nWhy?",
    );
  });
});
