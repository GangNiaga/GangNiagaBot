import { expect, test } from "bun:test";
import type Docker from "dockerode";
import { ensureOwnedVolume, NameHeldError } from "../src/docker";
import { namesFor } from "../src/names";

const found = namesFor("bot", "ownership-test");
if (!found.ok) throw new Error(found.reason);
const names = found.names;

function engine(foreign: boolean, conflict = false) {
  let inspected = 0;
  let labels: Record<string, string> = {};
  const api = {
    createVolume: async (options: { Labels: Record<string, string> }) => {
      labels = foreign ? {} : options.Labels;
      if (conflict)
        throw Object.assign(new Error("exists"), { statusCode: 409 });
      return {};
    },
    getVolume: () => ({
      inspect: async () => {
        inspected++;
        return { Labels: labels };
      },
    }),
  } as unknown as Pick<Docker, "createVolume" | "getVolume">;
  return { api, inspections: () => inspected };
}

test("successful Docker create does not authorize a foreign same-name volume", async () => {
  const fixture = engine(true);
  await expect(
    ensureOwnedVolume(fixture.api, names, names.profileVolume),
  ).rejects.toBeInstanceOf(NameHeldError);
  expect(fixture.inspections()).toBe(1);
});
test("owned volumes can be reused after success or conflict", async () => {
  for (const conflict of [false, true]) {
    const fixture = engine(false, conflict);
    await ensureOwnedVolume(fixture.api, names, names.workspaceVolume);
    expect(fixture.inspections()).toBe(1);
  }
});
test("foreign volume with conflict is also rejected", async () => {
  const fixture = engine(true, true);
  await expect(
    ensureOwnedVolume(fixture.api, names, names.profileVolume),
  ).rejects.toBeInstanceOf(NameHeldError);
});
