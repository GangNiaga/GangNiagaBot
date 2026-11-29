import { expect, test } from "bun:test";
import type { AuditStore } from "../src/audit";
import { createSandboxedStore } from "../src/components/sandboxed";
import type { Database } from "../src/db/client";
import type { sandboxedComponents } from "../src/db/schema";

type Row = typeof sandboxedComponents.$inferSelect;
const published: Row = {
  name: "custom_weather",
  title: "Weather",
  draftDescription: "Show weather.",
  draftHtml: "<p>Weather</p>",
  draftCss: "p { color: blue; }",
  draftJsFunctions: "render();",
  draftArgumentSchema: {
    type: "object",
    properties: { city: { type: "string" } },
  },
  publishedDescription: "Show weather.",
  publishedHtml: "<p>Weather</p>",
  publishedCss: "p { color: blue; }",
  publishedJsFunctions: "render();",
  publishedArgumentSchema: {
    type: "object",
    properties: { city: { type: "string" } },
  },
  sampleArguments: { city: "KL" },
  revision: 1,
  published: true,
  publishedAt: new Date(),
  authoredBy: "admin@test.invalid",
  createdAt: new Date(),
  updatedAt: new Date(),
};

async function listed(changes: Partial<Row> = {}) {
  // Exercise the public list projection without connecting to any application database.
  const database = {
    select: () => ({
      from: () => ({ orderBy: async () => [{ ...published, ...changes }] }),
    }),
  };
  const [record] = await createSandboxedStore(
    database as unknown as Database,
    {} as AuditStore,
  ).list();
  return record;
}

test.each([
  { draftDescription: "Show tomorrow's weather." },
  { draftHtml: "<p>Tomorrow</p>" },
  { draftCss: "p { color: red; }" },
  { draftJsFunctions: "renderTomorrow();" },
  { draftArgumentSchema: { type: "object", required: ["city"] } },
])("a change to a published field stays pending: %j", async (changes) => {
  expect((await listed(changes)).hasUnpublishedChanges).toBe(true);
});

test("unchanged publication and reordered JSON keys are not pending", async () => {
  expect((await listed()).hasUnpublishedChanges).toBe(false);
  expect(
    (
      await listed({
        draftArgumentSchema: {
          properties: { city: { type: "string" } },
          type: "object",
        },
      })
    ).hasUnpublishedChanges,
  ).toBe(false);
});

test("sample-only edits and unpublished drafts do not imply a changed publication", async () => {
  expect(
    (await listed({ sampleArguments: { city: "Penang" } }))
      .hasUnpublishedChanges,
  ).toBe(false);
  expect(
    (await listed({ published: false, draftDescription: "New draft" }))
      .hasUnpublishedChanges,
  ).toBe(false);
});
