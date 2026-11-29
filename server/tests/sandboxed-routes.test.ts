import { describe, expect, test } from "bun:test";
import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { AppVariables } from "../src/auth/guards";
import {
  SandboxedNotFoundError,
  SandboxedPublicationRefusedError,
  type SandboxedStore,
} from "../src/components/sandboxed";
import { createSandboxedRoutes } from "../src/components/sandboxed-routes";

/**
 * A component's title is what a person picks it out of the grid by, and what a Bot is told the
 * component is called. A title of spaces leaves both with nothing to read, and the slug's own
 * pattern check cannot catch it: the two are separate fields.
 *
 * The sibling endpoints already refuse one. `POST /api/servers/custom` and `POST /api/skills` both
 * take the trimmed value or answer 400; this route was the third of that shape.
 */

const ADMIN = {
  id: "u1",
  email: "admin@openbot.test",
  role: "admin",
} as const;

function app(role: "admin" | "user" = "admin") {
  const saved: Array<{ slug: string; title: string }> = [];

  const store = {
    list: async () => [],
    published: async () => [],
    save: async (input: { slug: string; title: string }) => {
      saved.push({ slug: input.slug, title: input.title });
      return { name: input.slug, title: input.title };
    },
  } as never;

  const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
    context,
    next,
  ) => {
    context.set("actor", { ...ADMIN, role });
    await next();
  };

  return {
    saved,
    hono: new Hono().route(
      "/api/sandboxed",
      createSandboxedRoutes(store, requireUser),
    ),
  };
}

const post = (body: Record<string, unknown>) => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

describe("publishing a playground component", () => {
  function publication(error: Error, role: "admin" | "user" = "admin") {
    let calls = 0;
    const store: Partial<SandboxedStore> = {
      publish: async () => {
        calls++;
        throw error;
      },
    };
    const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
      context,
      next,
    ) => {
      context.set("actor", { ...ADMIN, role });
      await next();
    };
    // Only the publish path is exercised; all implemented methods retain their store signatures.
    const hono = createSandboxedRoutes(store as SandboxedStore, requireUser);
    hono.onError(() => new Response("Unexpected failure", { status: 500 }));
    return { hono, calls: () => calls };
  }

  test.each([
    "custom_weather needs a description before it can be published.",
    "custom_weather needs rendered HTML before it can be published.",
    "custom_weather has no stored playground source to publish.",
  ])("returns an actionable refusal: %s", async (message) => {
    const { hono } = publication(new SandboxedPublicationRefusedError(message));
    const response = await hono.request("/custom_weather/publish", {
      method: "POST",
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: message });
  });

  test("keeps not-found and unexpected failure semantics", async () => {
    const missing = publication(new SandboxedNotFoundError("custom_missing"));
    expect(
      (
        await missing.hono.request("/custom_missing/publish", {
          method: "POST",
        })
      ).status,
    ).toBe(404);
    const broken = publication(
      new Error("database credential must never be exposed"),
    );
    const response = await broken.hono.request("/custom_weather/publish", {
      method: "POST",
    });
    expect(response.status).toBe(500);
    expect(await response.text()).toBe("Unexpected failure");
  });

  test("rejects non-admin publication before invoking the store", async () => {
    const { hono, calls } = publication(
      new SandboxedPublicationRefusedError("refused"),
      "user",
    );
    expect(
      (await hono.request("/custom_weather/publish", { method: "POST" }))
        .status,
    ).toBe(403);
    expect(calls()).toBe(0);
  });
});

describe("saving a sandboxed component", () => {
  test("refuses a title that is only whitespace", async () => {
    const { saved, hono } = app();

    const response = await hono.request(
      "http://t/api/sandboxed",
      post({ slug: "weather_card", title: "   " }),
    );

    expect(response.status).toBe(400);
    expect(saved).toHaveLength(0);
  });

  test("refuses a missing title, as it always did", async () => {
    const { saved, hono } = app();

    const response = await hono.request(
      "http://t/api/sandboxed",
      post({ slug: "weather_card" }),
    );

    expect(response.status).toBe(400);
    expect(saved).toHaveLength(0);
  });

  test("stores a padded title without its padding", async () => {
    const { saved, hono } = app();

    const response = await hono.request(
      "http://t/api/sandboxed",
      post({ slug: "weather_card", title: "  Weather card  " }),
    );

    expect(response.status).toBe(200);
    expect(saved).toEqual([{ slug: "weather_card", title: "Weather card" }]);
  });

  test("leaves an ordinary title alone", async () => {
    const { saved, hono } = app();

    await hono.request(
      "http://t/api/sandboxed",
      post({ slug: "weather_card", title: "Weather card" }),
    );

    expect(saved).toEqual([{ slug: "weather_card", title: "Weather card" }]);
  });
});
