import { describe, expect, test } from "bun:test";
import {
  isAttachmentRef,
  isComputerFileRef,
  isGroupMessageRef,
  isMessageRef,
  isResourceRef,
  parseResourceRef,
  RESOURCE_REF_KINDS,
  type ResourceRef,
  resourceRefKey,
  resourceRefSchema,
} from "./resource-ref";

describe("ResourceRef", () => {
  test("exports all four canonical resource ref kinds", () => {
    expect(RESOURCE_REF_KINDS).toEqual([
      "attachment",
      "computer-file",
      "message",
      "group-message",
    ]);
  });

  test("parses and guards each valid ResourceRef variant", () => {
    const attachment: ResourceRef = {
      kind: "attachment",
      attachmentId: "550e8400-e29b-41d4-a716-446655440000",
    };
    const computerFile: ResourceRef = {
      kind: "computer-file",
      computerId: "bot-1",
      path: "/workspace/reports/q4.pdf",
    };
    const directMessage: ResourceRef = {
      kind: "message",
      channelId: null,
      threadId: "thread-1",
      messageId: "msg-1",
    };
    const channelMessage: ResourceRef = {
      kind: "message",
      channelId: "chan-1",
      threadId: "thread-2",
      messageId: "msg-2",
    };
    const groupMessage: ResourceRef = {
      kind: "group-message",
      channelId: "group-1",
      messageId: "gmsg-1",
    };

    expect(parseResourceRef(attachment)).toEqual(attachment);
    expect(parseResourceRef(computerFile)).toEqual(computerFile);
    expect(parseResourceRef(directMessage)).toEqual(directMessage);
    expect(parseResourceRef(channelMessage)).toEqual(channelMessage);
    expect(parseResourceRef(groupMessage)).toEqual(groupMessage);

    expect(isResourceRef(attachment)).toBe(true);
    expect(isAttachmentRef(attachment)).toBe(true);
    expect(isComputerFileRef(attachment)).toBe(false);

    expect(isComputerFileRef(computerFile)).toBe(true);
    expect(isMessageRef(directMessage)).toBe(true);
    expect(isGroupMessageRef(groupMessage)).toBe(true);
  });

  test("rejects unknown kinds, empty/whitespace fields, NUL bytes, and extra keys", () => {
    const invalidCases: unknown[] = [
      null,
      undefined,
      "attachment",
      {},
      { kind: "unknown", id: "1" },
      { kind: "attachment", attachmentId: "" },
      { kind: "attachment", attachmentId: "   " },
      { kind: "attachment", attachmentId: "att-1", extra: true },
      { kind: "computer-file", computerId: "", path: "/a.txt" },
      { kind: "computer-file", computerId: "c1", path: "   " },
      { kind: "computer-file", computerId: "c1", path: "/tmp/a\u0000.txt" },
      { kind: "message", channelId: "", threadId: "t1", messageId: "m1" },
      { kind: "message", channelId: "   ", threadId: "t1", messageId: "m1" },
      { kind: "message", channelId: null, threadId: "", messageId: "m1" },
      { kind: "message", channelId: null, threadId: "t1", messageId: "" },
      { kind: "group-message", channelId: null, messageId: "m1" },
      { kind: "group-message", channelId: "", messageId: "m1" },
      { kind: "group-message", channelId: "c1", messageId: "  " },
    ];

    for (const candidate of invalidCases) {
      expect(resourceRefSchema.safeParse(candidate).success).toBe(false);
      expect(parseResourceRef(candidate)).toBeNull();
      expect(isResourceRef(candidate)).toBe(false);
    }
  });

  test("produces deterministic, collision-free resourceRefKey values", () => {
    const refA: ResourceRef = {
      kind: "computer-file",
      computerId: "a:b",
      path: "c",
    };
    const refB: ResourceRef = {
      kind: "computer-file",
      computerId: "a",
      path: "b:c",
    };
    const msgNullChannel: ResourceRef = {
      kind: "message",
      channelId: null,
      threadId: "t1",
      messageId: "m1",
    };
    const msgStringNullChannel: ResourceRef = {
      kind: "message",
      channelId: "null",
      threadId: "t1",
      messageId: "m1",
    };

    expect(resourceRefKey(refA)).toBe(resourceRefKey({ ...refA }));
    expect(resourceRefKey(refA)).not.toBe(resourceRefKey(refB));
    expect(resourceRefKey(msgNullChannel)).not.toBe(
      resourceRefKey(msgStringNullChannel),
    );
  });
});
