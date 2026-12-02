import { describe, expect, test } from "bun:test";
import { Hono, type MiddlewareHandler } from "hono";
import type { AppVariables, AuthenticatedActor } from "../src/auth/guards";
import type { Database } from "../src/db/client";
import { createBookingRoutes } from "../src/plugins/booking/routes";
import { createBookingStore } from "../src/plugins/booking/store";

const SG_SERVICE = {
  serviceId: "svc-sg-massage",
  providerId: "booking-sg",
  name: "SG Massage",
  description: "Relaxation massage in Singapore.",
  region: "SG",
  price: 12000,
  currency: "SGD",
  durationMinutes: 60,
};
const MY_SERVICE = {
  serviceId: "svc-my-massage",
  providerId: "booking-my",
  name: "MY Massage",
  description: "Relaxation massage in Malaysia.",
  region: "MY",
  price: 8000,
  currency: "MYR",
  durationMinutes: 60,
};

const actor: AuthenticatedActor = {
  id: "user-1",
  email: "owner@company.test",
  role: "admin",
};

const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
  context,
  next,
) => {
  context.set("actor", actor);
  await next();
};

function createApp(store = createBookingStore()) {
  const app = new Hono<{ Variables: AppVariables }>();
  app.route(
    "/api/booking",
    createBookingRoutes({
      database: {} as Database,
      requireUser,
      accessContextDeps: {
        pinnedCompany: {
          companyId: "comp_1",
          authorityUrl: "https://org.example.test",
        },
        resolveAuthority: () => ({
          verified: true,
          authorityUrl: "https://org.example.test",
          email: actor.email,
          emailVerified: true,
          companyId: "comp_1",
          member: true,
        }),
      },
      store,
      catalog: { services: [SG_SERVICE, MY_SERVICE] },
    }),
  );
  return app;
}

const headers = {
  "x-openbot-company-id": "comp_1",
  "content-type": "application/json",
};

describe("F108 booking routes — access context guards", () => {
  test("rejects personal scope requests with 403", async () => {
    const app = createApp();
    const res = await app.fetch(
      new Request("http://localhost/api/booking/services?region=SG"),
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { reason?: string };
    expect(body.reason).toBe("company_scope_required");
  });

  test("rejects wrong company header with 403", async () => {
    const app = createApp();
    const res = await app.fetch(
      new Request("http://localhost/api/booking/services?region=SG", {
        headers: { "x-openbot-company-id": "comp_other" },
      }),
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { reason?: string };
    expect(body.reason).toBe("wrong_company");
  });
});

describe("F108 booking routes — reads", () => {
  test("GET /capability publishes the descriptor", async () => {
    const app = createApp();
    const res = await app.fetch(
      new Request("http://localhost/api/booking/capability", { headers }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { id: string; providers: unknown[] };
    expect(body.id).toBe("service-booking");
    expect(Array.isArray(body.providers)).toBe(true);
    expect(body.providers.length).toBe(2);
    const json = JSON.stringify(body);
    expect(json).not.toContain("secret");
  });

  test("GET /providers lists configured providers", async () => {
    const app = createApp();
    const res = await app.fetch(
      new Request("http://localhost/api/booking/providers", { headers }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { providers: Array<{ id: string }> };
    expect(body.providers.map((p) => p.id).sort()).toEqual([
      "booking-my",
      "booking-sg",
    ]);
  });

  test("GET /services lists services per region", async () => {
    const app = createApp();
    const sg = await app.fetch(
      new Request("http://localhost/api/booking/services?region=SG", {
        headers,
      }),
    );
    expect(sg.status).toBe(200);
    const sgBody = (await sg.json()) as {
      services: Array<{ serviceId: string }>;
    };
    expect(sgBody.services.map((s) => s.serviceId)).toEqual(["svc-sg-massage"]);

    const my = await app.fetch(
      new Request("http://localhost/api/booking/services?region=MY", {
        headers,
      }),
    );
    expect(my.status).toBe(200);
    const myBody = (await my.json()) as { services: unknown[] };
    expect(
      myBody.services.map((s) => (s as { serviceId: string }).serviceId),
    ).toEqual(["svc-my-massage"]);
  });

  test("GET /services returns none for an unsupported region", async () => {
    const app = createApp();
    const res = await app.fetch(
      new Request("http://localhost/api/booking/services?region=ID", {
        headers,
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { services: unknown[] };
    expect(body.services).toEqual([]);
  });

  test("GET /areas lists availability and serving providers", async () => {
    const app = createApp();
    const res = await app.fetch(
      new Request("http://localhost/api/booking/areas", { headers }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      areas: Array<{ region: string; available: boolean; providers: string[] }>;
    };
    const sg = body.areas.find((a) => a.region === "SG");
    expect(sg?.available).toBe(true);
    expect(sg?.providers).toContain("booking-sg");
    const my = body.areas.find((a) => a.region === "MY");
    expect(my?.available).toBe(true);
    expect(my?.providers).toContain("booking-my");
    // Only SG and MY are known, authorized regions.
    expect(body.areas.map((a) => a.region).sort()).toEqual(["MY", "SG"]);
  });

  test("GET /slots returns available slots for a service in its region", async () => {
    const app = createApp();
    const res = await app.fetch(
      new Request(
        "http://localhost/api/booking/slots?serviceId=svc-sg-massage&region=SG&date=2026-12-01",
        { headers },
      ),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      slots: Array<{ slotId: string; available: boolean }>;
    };
    expect(body.slots.length).toBeGreaterThan(0);
    expect(body.slots.every((s) => s.available)).toBe(true);
  });

  test("GET /slots refuses an unknown service", async () => {
    const app = createApp();
    const res = await app.fetch(
      new Request(
        "http://localhost/api/booking/slots?serviceId=svc-unknown&region=SG&date=2026-12-01",
        { headers },
      ),
    );
    expect(res.status).toBe(404);
  });

  test("GET /quote returns a price for a service in a region", async () => {
    const app = createApp();
    const res = await app.fetch(
      new Request(
        "http://localhost/api/booking/quote?serviceId=svc-sg-massage&region=SG",
        { headers },
      ),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      quote: { total: number; currency: string; region: string };
    };
    expect(body.quote.total).toBe(12000);
    expect(body.quote.currency).toBe("SGD");
    expect(body.quote.region).toBe("SG");
  });

  test("GET /status returns null for an unknown booking", async () => {
    const app = createApp();
    const res = await app.fetch(
      new Request("http://localhost/api/booking/status/booking-unknown", {
        headers,
      }),
    );
    expect(res.status).toBe(404);
  });
});

describe("F108 booking routes — writes (request, cancel, move, decide)", () => {
  test("POST /request creates a pending booking needing approval", async () => {
    const app = createApp();
    const res = await app.fetch(
      new Request("http://localhost/api/booking/request", {
        method: "POST",
        headers,
        body: JSON.stringify({
          serviceId: "svc-sg-massage",
          region: "SG",
          idempotencyKey: "key-route-1",
        }),
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      outcome: { kind: string; booking: { status: string; bookingId: string } };
    };
    expect(body.outcome.kind).toBe("needs_approval");
    expect(body.outcome.booking.status).toBe("pending");
    expect(body.outcome.booking.bookingId).toBeDefined();
  });

  test("POST /request requires idempotency key", async () => {
    const app = createApp();
    const res = await app.fetch(
      new Request("http://localhost/api/booking/request", {
        method: "POST",
        headers,
        body: JSON.stringify({
          serviceId: "svc-sg-massage",
          region: "SG",
        }),
      }),
    );
    expect(res.status).toBe(400);
  });

  test("idempotency: same key returns same outcome, no duplicate booking", async () => {
    const store = createBookingStore();
    const app = createApp(store);
    const body = JSON.stringify({
      serviceId: "svc-sg-massage",
      region: "SG",
      idempotencyKey: "key-route-idem",
    });
    const first = await app.fetch(
      new Request("http://localhost/api/booking/request", {
        method: "POST",
        headers,
        body,
      }),
    );
    const second = await app.fetch(
      new Request("http://localhost/api/booking/request", {
        method: "POST",
        headers,
        body,
      }),
    );
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const firstBody = (await first.json()) as {
      outcome: { booking: { bookingId: string } };
    };
    const secondBody = (await second.json()) as {
      outcome: { booking: { bookingId: string } };
    };
    expect(secondBody.outcome.booking.bookingId).toBe(
      firstBody.outcome.booking.bookingId,
    );
    expect(store.listBookingsByCompany("comp_1")).toHaveLength(1);
  });

  test("POST /cancel a confirmed booking records pending cancellation", async () => {
    const store = createBookingStore();
    const app = createApp(store);
    const reqRes = await app.fetch(
      new Request("http://localhost/api/booking/request", {
        method: "POST",
        headers,
        body: JSON.stringify({
          serviceId: "svc-sg-massage",
          region: "SG",
          idempotencyKey: "key-route-req",
        }),
      }),
    );
    const reqBody = (await reqRes.json()) as {
      outcome: { booking: { bookingId: string } };
    };
    const bookingId = reqBody.outcome.booking.bookingId;

    // approve the request first so it's confirmed
    await app.fetch(
      new Request("http://localhost/api/booking/decide", {
        method: "POST",
        headers,
        body: JSON.stringify({
          approvalId: "key-route-req",
          decision: "approve",
        }),
      }),
    );

    const cancelRes = await app.fetch(
      new Request("http://localhost/api/booking/cancel", {
        method: "POST",
        headers,
        body: JSON.stringify({
          bookingId,
          idempotencyKey: "key-route-cancel",
        }),
      }),
    );
    expect(cancelRes.status).toBe(200);
    const cancelBody = (await cancelRes.json()) as {
      outcome: { kind: string };
    };
    expect(cancelBody.outcome.kind).toBe("needs_approval");
  });

  test("POST /move records a pending move", async () => {
    const store = createBookingStore();
    const app = createApp(store);
    const reqRes = await app.fetch(
      new Request("http://localhost/api/booking/request", {
        method: "POST",
        headers,
        body: JSON.stringify({
          serviceId: "svc-sg-massage",
          region: "SG",
          idempotencyKey: "key-route-move-req",
        }),
      }),
    );
    const reqBody = (await reqRes.json()) as {
      outcome: { booking: { bookingId: string } };
    };
    const bookingId = reqBody.outcome.booking.bookingId;

    await app.fetch(
      new Request("http://localhost/api/booking/decide", {
        method: "POST",
        headers,
        body: JSON.stringify({
          approvalId: "key-route-move-req",
          decision: "approve",
        }),
      }),
    );

    const slotsRes = await app.fetch(
      new Request(
        "http://localhost/api/booking/slots?serviceId=svc-sg-massage&region=SG&date=2026-12-01",
        { headers },
      ),
    );
    const slotsBody = (await slotsRes.json()) as {
      slots: Array<{ slotId: string }>;
    };
    const slotId = slotsBody.slots[0].slotId;

    const moveRes = await app.fetch(
      new Request("http://localhost/api/booking/move", {
        method: "POST",
        headers,
        body: JSON.stringify({
          bookingId,
          slotId,
          idempotencyKey: "key-route-move",
        }),
      }),
    );
    expect(moveRes.status).toBe(200);
    const moveBody = (await moveRes.json()) as {
      outcome: { kind: string };
    };
    expect(moveBody.outcome.kind).toBe("needs_approval");
  });

  test("POST /decide approve confirms a requested booking", async () => {
    const app = createApp();
    const reqRes = await app.fetch(
      new Request("http://localhost/api/booking/request", {
        method: "POST",
        headers,
        body: JSON.stringify({
          serviceId: "svc-sg-massage",
          region: "SG",
          idempotencyKey: "key-route-decide",
        }),
      }),
    );
    const reqBody = (await reqRes.json()) as {
      outcome: { booking: { bookingId: string } };
    };
    const bookingId = reqBody.outcome.booking.bookingId;

    const decideRes = await app.fetch(
      new Request("http://localhost/api/booking/decide", {
        method: "POST",
        headers,
        body: JSON.stringify({
          approvalId: "key-route-decide",
          decision: "approve",
        }),
      }),
    );
    expect(decideRes.status).toBe(200);
    const decideBody = (await decideRes.json()) as {
      outcome: { kind: string; booking: { status: string } };
    };
    expect(decideBody.outcome.kind).toBe("completed");
    expect(decideBody.outcome.booking.status).toBe("confirmed");

    // verify status endpoint
    const statusRes = await app.fetch(
      new Request(`http://localhost/api/booking/status/${bookingId}`, {
        headers,
      }),
    );
    expect(statusRes.status).toBe(200);
    const statusBody = (await statusRes.json()) as {
      booking: { status: string };
    };
    expect(statusBody.booking.status).toBe("confirmed");
  });

  test("POST /decide deny cancels a requested booking", async () => {
    const app = createApp();
    const reqRes = await app.fetch(
      new Request("http://localhost/api/booking/request", {
        method: "POST",
        headers,
        body: JSON.stringify({
          serviceId: "svc-sg-massage",
          region: "SG",
          idempotencyKey: "key-route-deny",
        }),
      }),
    );
    const reqBody = (await reqRes.json()) as {
      outcome: { booking: { bookingId: string } };
    };
    const _bookingId = reqBody.outcome.booking.bookingId;

    const decideRes = await app.fetch(
      new Request("http://localhost/api/booking/decide", {
        method: "POST",
        headers,
        body: JSON.stringify({
          approvalId: "key-route-deny",
          decision: "deny",
        }),
      }),
    );
    expect(decideRes.status).toBe(200);
    const decideBody = (await decideRes.json()) as {
      outcome: { kind: string; booking: { status: string } };
    };
    expect(decideBody.outcome.kind).toBe("completed");
    expect(decideBody.outcome.booking.status).toBe("cancelled");
  });
});
