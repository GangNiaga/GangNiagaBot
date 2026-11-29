import { z } from "zod";

export const RESOURCE_REF_KINDS = [
  "attachment",
  "computer-file",
  "message",
  "group-message",
] as const;

export type ResourceRefKind = (typeof RESOURCE_REF_KINDS)[number];

export type AttachmentResourceRef = {
  kind: "attachment";
  attachmentId: string;
};

export type ComputerFileResourceRef = {
  kind: "computer-file";
  computerId: string;
  path: string;
};

export type MessageResourceRef = {
  kind: "message";
  channelId: string | null;
  threadId: string;
  messageId: string;
};

export type GroupMessageResourceRef = {
  kind: "group-message";
  channelId: string;
  messageId: string;
};

export type ResourceRef =
  | AttachmentResourceRef
  | ComputerFileResourceRef
  | MessageResourceRef
  | GroupMessageResourceRef;

const nonEmptyStringSchema = z
  .string()
  .refine(
    (value) => value.trim().length > 0 && !value.includes("\u0000"),
    "Identifier must be non-empty and must not contain NUL bytes.",
  );

const computerFilePathSchema = z
  .string()
  .refine(
    (value) => value.trim().length > 0 && !value.includes("\u0000"),
    "Computer file path must be non-empty and must not contain NUL bytes.",
  );

export const attachmentResourceRefSchema = z.strictObject({
  kind: z.literal("attachment"),
  attachmentId: nonEmptyStringSchema,
});

export const computerFileResourceRefSchema = z.strictObject({
  kind: z.literal("computer-file"),
  computerId: nonEmptyStringSchema,
  path: computerFilePathSchema,
});

export const messageResourceRefSchema = z.strictObject({
  kind: z.literal("message"),
  channelId: z.union([nonEmptyStringSchema, z.null()]),
  threadId: nonEmptyStringSchema,
  messageId: nonEmptyStringSchema,
});

export const groupMessageResourceRefSchema = z.strictObject({
  kind: z.literal("group-message"),
  channelId: nonEmptyStringSchema,
  messageId: nonEmptyStringSchema,
});

export const resourceRefSchema: z.ZodType<ResourceRef> = z.discriminatedUnion(
  "kind",
  [
    attachmentResourceRefSchema,
    computerFileResourceRefSchema,
    messageResourceRefSchema,
    groupMessageResourceRefSchema,
  ],
);

export function parseResourceRef(value: unknown): ResourceRef | null {
  const parsed = resourceRefSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function isResourceRef(value: unknown): value is ResourceRef {
  return resourceRefSchema.safeParse(value).success;
}

export function isAttachmentRef(
  ref: ResourceRef,
): ref is AttachmentResourceRef {
  return ref.kind === "attachment";
}

export function isComputerFileRef(
  ref: ResourceRef,
): ref is ComputerFileResourceRef {
  return ref.kind === "computer-file";
}

export function isMessageRef(ref: ResourceRef): ref is MessageResourceRef {
  return ref.kind === "message";
}

export function isGroupMessageRef(
  ref: ResourceRef,
): ref is GroupMessageResourceRef {
  return ref.kind === "group-message";
}

export function resourceRefKey(ref: ResourceRef): string {
  switch (ref.kind) {
    case "attachment":
      return JSON.stringify([ref.kind, ref.attachmentId]);
    case "computer-file":
      return JSON.stringify([ref.kind, ref.computerId, ref.path]);
    case "message":
      return JSON.stringify([
        ref.kind,
        ref.channelId,
        ref.threadId,
        ref.messageId,
      ]);
    case "group-message":
      return JSON.stringify([ref.kind, ref.channelId, ref.messageId]);
  }
}
