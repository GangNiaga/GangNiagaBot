import { describe, expect, test } from "bun:test";
import type { ResourceRef } from "@openbot/shared/resource-ref";
import type { AccessContext } from "../src/access/context";
import type { ComputerGateway } from "../src/computer/gateway";
import type { Database } from "../src/db/client";
import {
  type OpenLibraryResourceDeps,
  openLibraryResource,
} from "../src/library/service";

const accessContext: AccessContext = {
  actor: { id: "user-1", email: "u1@example.com", role: "user" },
  scope: { kind: "personal", ownerUserId: "user-1" },
  requestId: "req-1",
};

const otherActorContext: AccessContext = {
  actor: { id: "user-2", email: "u2@example.com", role: "user" },
  scope: { kind: "personal", ownerUserId: "user-2" },
  requestId: "req-2",
};

function fakeGateway(readFileText = "file contents"): ComputerGateway {
  return {
    seatFor: (async () => ({}) as never) as ComputerGateway["seatFor"],
    readFile: (async (
      _seat: unknown,
      _actor: unknown,
      input: { path: string },
    ) => {
      return {
        untrusted: undefined,
        path: input.path,
        text: readFileText,
        truncated: false,
        bytes: new TextEncoder().encode(readFileText).length,
      };
    }) as ComputerGateway["readFile"],
    downloadFile: (async () => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode("file bytes"));
          controller.close();
        },
      });
      return { body: stream, bytes: 10, name: "notes.txt" };
    }) as unknown as ComputerGateway["downloadFile"],
  } as unknown as ComputerGateway;
}

function attachmentReader(
  result: { name: string; mimeType: string; bytes: Uint8Array } | null,
) {
  return async (
    _database: Database,
    _actorId: string,
    _attachmentId: string,
  ): Promise<{ name: string; mimeType: string; bytes: Uint8Array } | null> =>
    result;
}

function depsWith(
  overrides: Partial<OpenLibraryResourceDeps> = {},
): OpenLibraryResourceDeps {
  return {
    accessContext,
    database: {} as Database,
    ...overrides,
  };
}

async function bodyBytes(response: Response): Promise<Uint8Array> {
  return new Uint8Array(await response.arrayBuffer());
}

describe("openLibraryResource — attachment delegation", () => {
  test("valid user opens attachment and receives actual bytes, not a fake response", async () => {
    const expected = new Uint8Array([1, 2, 3, 4]);
    const readAttachment = attachmentReader({
      name: "receipt.pdf",
      mimeType: "application/pdf",
      bytes: expected,
    });

    const response = await openLibraryResource(
      depsWith({ readAttachmentForActor: readAttachment }),
      { kind: "attachment", attachmentId: "att-1" },
      "read",
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await bodyBytes(response)).toEqual(expected);
  });

  test("revoked or other actor is denied attachment access", async () => {
    const readAttachment = attachmentReader(null);

    const response = await openLibraryResource(
      depsWith({
        accessContext: otherActorContext,
        readAttachmentForActor: readAttachment,
      }),
      { kind: "attachment", attachmentId: "att-1" },
      "read",
    );

    expect(response.status).toBe(404);
  });

  test("attachment without a configured reader returns 503", async () => {
    const response = await openLibraryResource(
      depsWith({}),
      { kind: "attachment", attachmentId: "att-1" },
      "read",
    );

    expect(response.status).toBe(503);
  });
});

describe("openLibraryResource — computer-file delegation", () => {
  test("valid user opens computer-file for read through computer gateway", async () => {
    const gateway = fakeGateway();
    const response = await openLibraryResource(
      depsWith({ computerGateway: gateway }),
      {
        kind: "computer-file",
        computerId: "computer-1",
        path: "/workspace/notes.txt",
      },
      "read",
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json");
    const body = (await response.json()) as { text: string; path: string };
    expect(body.text).toBe("file contents");
    expect(body.path).toBe("/workspace/notes.txt");
  });

  test("valid user downloads computer-file through computer gateway", async () => {
    const gateway = fakeGateway();
    const response = await openLibraryResource(
      depsWith({ computerGateway: gateway }),
      {
        kind: "computer-file",
        computerId: "computer-1",
        path: "/workspace/notes.txt",
      },
      "download",
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(
      "application/octet-stream",
    );
    expect(response.headers.get("content-disposition")).toContain(
      'filename="notes.txt"',
    );
  });

  test("computer-file without a configured gateway returns 503", async () => {
    const response = await openLibraryResource(
      depsWith({}),
      {
        kind: "computer-file",
        computerId: "computer-1",
        path: "/workspace/notes.txt",
      },
      "read",
    );

    expect(response.status).toBe(503);
  });
});

describe("openLibraryResource — denied resource kinds", () => {
  test.each([
    {
      kind: "message",
      channelId: null,
      threadId: "thread-1",
      messageId: "msg-1",
    },
    {
      kind: "group-message",
      channelId: "channel-1",
      messageId: "msg-1",
    },
  ])("message and group-message are refused with 403", async (ref) => {
    const response = await openLibraryResource(
      depsWith({}),
      ref as ResourceRef,
      "read",
    );

    expect(response.status).toBe(403);
  });

  test("unknown resource kind is refused with 403", async () => {
    const response = await openLibraryResource(
      depsWith({}),
      {
        kind: "message",
        channelId: null,
        threadId: "t",
        messageId: "m",
      } as unknown as ResourceRef,
      "read",
    );

    expect(response.status).toBe(403);
  });
});
