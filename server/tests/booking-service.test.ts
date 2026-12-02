import { describe, expect, test } from "bun:test";
import {
  cancelBooking,
  createBookingDeps,
  decideBooking,
  getStatus,
  listAreas,
  listServices,
  listSlots,
  moveBooking,
  quote,
  requestBooking,
} from "../src/plugins/booking/service";
import {
  type BookingStore,
  createBookingStore,
} from "../src/plugins/booking/store";
import {
  BookingNotFoundError,
  type BookingOutcome,
  BookingRegionUnavailableError,
  BookingValidationError,
  type Service,
} from "../src/plugins/booking/types";

const SG_SERVICE: Service = {
  serviceId: "svc-sg-massage",
  providerId: "booking-sg",
  name: "SG Massage",
  description: "Relaxation massage in Singapore.",
  region: "SG",
  price: 12000,
  currency: "SGD",
  durationMinutes: 60,
};

const MY_SERVICE: Service = {
  serviceId: "svc-my-massage",
  providerId: "booking-my",
  name: "MY Massage",
  description: "Relaxation massage in Malaysia.",
  region: "MY",
  price: 8000,
  currency: "MYR",
  durationMinutes: 60,
};

function makeCatalog(services: readonly Service[]) {
  return { services };
}

function makeStore(): BookingStore {
  return createBookingStore();
}

function makeDeps(services: readonly Service[]) {
  return createBookingDeps(makeCatalog(services));
}

function bookingOf(outcome: BookingOutcome) {
  if (!("booking" in outcome)) {
    throw new Error(`Expected a booking, received ${outcome.kind}.`);
  }
  return outcome.booking;
}

function isCompleted(
  outcome: BookingOutcome,
): outcome is Extract<BookingOutcome, { kind: "completed" }> {
  return outcome.kind === "completed";
}

function isNeedsApproval(
  outcome: BookingOutcome,
): outcome is Extract<BookingOutcome, { kind: "needs_approval" }> {
  return outcome.kind === "needs_approval";
}

describe("F108 service booking connector — capability and region availability", () => {
  test("lists services served by ready providers per region", () => {
    const deps = makeDeps([SG_SERVICE, MY_SERVICE]);
    const sg = listServices(deps, { region: "SG" });
    expect(sg.map((s) => s.serviceId)).toEqual(["svc-sg-massage"]);

    const my = listServices(deps, { region: "MY" });
    expect(my.map((s) => s.serviceId)).toEqual(["svc-my-massage"]);
  });

  test("returns no services for a region with no authorized provider", () => {
    const deps = makeDeps([SG_SERVICE]);
    const unsupported = listServices(deps, { region: "ID" });
    expect(unsupported).toEqual([]);
  });

  test("lists areas with availability and serving providers", () => {
    const deps = makeDeps([SG_SERVICE, MY_SERVICE]);
    const areas = listAreas(deps);
    const sg = areas.find((a) => a.region === "SG");
    expect(sg?.available).toBe(true);
    expect(sg?.providers).toContain("booking-sg");

    const my = areas.find((a) => a.region === "MY");
    expect(my?.available).toBe(true);
    expect(my?.providers).toContain("booking-my");
    // Only SG and MY are known, authorized regions.
    expect(areas.map((a) => a.region).sort()).toEqual(["MY", "SG"]);
  });

  test("a Singapore provider does not implicitly serve Malaysia", () => {
    const deps = makeDeps([SG_SERVICE]);
    const myServices = listServices(deps, { region: "MY" });
    expect(myServices).toEqual([]);
  });
});

describe("F108 service booking connector — slots and quotes", () => {
  test("lists available slots for a service in its region", () => {
    const deps = makeDeps([SG_SERVICE]);
    const slots = listSlots(deps, {
      serviceId: "svc-sg-massage",
      region: "SG",
      date: "2026-12-01",
    });
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.every((s) => s.available)).toBe(true);
    expect(slots[0].serviceId).toBe("svc-sg-massage");
  });

  test("slots refuses a service not available in the region", () => {
    const deps = makeDeps([SG_SERVICE]);
    expect(() =>
      listSlots(deps, {
        serviceId: "svc-sg-massage",
        region: "MY",
        date: "2026-12-01",
      }),
    ).toThrow(BookingNotFoundError);
  });

  test("quote returns a price tied to the service and region", () => {
    const deps = makeDeps([SG_SERVICE]);
    const result = quote(deps, {
      serviceId: "svc-sg-massage",
      region: "SG",
    });
    expect(result.serviceId).toBe("svc-sg-massage");
    expect(result.region).toBe("SG");
    expect(result.total).toBe(12000);
    expect(result.currency).toBe("SGD");
    expect(result.validUntil.getTime()).toBeGreaterThan(Date.now());
  });

  test("quote refuses an unavailable region", () => {
    const deps = makeDeps([SG_SERVICE]);
    expect(() =>
      quote(deps, { serviceId: "svc-sg-massage", region: "ID" }),
    ).toThrow(BookingRegionUnavailableError);
  });
});

describe("F108 service booking connector — booking request (write, needs approval)", () => {
  test("request creates a pending booking and a needs_approval outcome", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    const outcome = requestBooking(deps, store, {
      serviceId: "svc-sg-massage",
      region: "SG",
      idempotencyKey: "key-1",
      companyId: "comp_1",
      actorId: "actor_1",
      requestId: "req_1",
    });

    expect(isNeedsApproval(outcome)).toBe(true);
    expect(bookingOf(outcome).status).toBe("pending");
    expect(bookingOf(outcome).companyId).toBe("comp_1");
    expect(bookingOf(outcome).actorId).toBe("actor_1");
    expect(bookingOf(outcome).providerId).toBe("booking-sg");

    const stored = store.getBooking(bookingOf(outcome).bookingId);
    expect(stored?.status).toBe("pending");
  });

  test("request refuses an unknown service", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    expect(() =>
      requestBooking(deps, store, {
        serviceId: "svc-unknown",
        region: "SG",
        idempotencyKey: "key-2",
        companyId: "comp_1",
        actorId: "actor_1",
        requestId: "req_2",
      }),
    ).toThrow(BookingNotFoundError);
  });

  test("request refuses a region the provider does not serve (no Singapore in Malaysia)", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    // The Singapore service is not offered in Malaysia's catalog.
    expect(() =>
      requestBooking(deps, store, {
        serviceId: "svc-sg-massage",
        region: "MY",
        idempotencyKey: "key-3",
        companyId: "comp_1",
        actorId: "actor_1",
        requestId: "req_3",
      }),
    ).toThrow(BookingNotFoundError);
    // A region with no authorized provider at all is unavailable.
    expect(() =>
      requestBooking(deps, store, {
        serviceId: "svc-sg-massage",
        region: "ID",
        idempotencyKey: "key-3b",
        companyId: "comp_1",
        actorId: "actor_1",
        requestId: "req_3b",
      }),
    ).toThrow(BookingRegionUnavailableError);
  });

  test("idempotency: reusing a key returns the same outcome, no duplicate booking", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    const first = requestBooking(deps, store, {
      serviceId: "svc-sg-massage",
      region: "SG",
      idempotencyKey: "key-idem",
      companyId: "comp_1",
      actorId: "actor_1",
      requestId: "req_idem",
    });
    const second = requestBooking(deps, store, {
      serviceId: "svc-sg-massage",
      region: "SG",
      idempotencyKey: "key-idem",
      companyId: "comp_1",
      actorId: "actor_1",
      requestId: "req_idem",
    });

    expect(second.kind).toBe(first.kind);
    expect(bookingOf(second).bookingId).toBe(bookingOf(first).bookingId);
    const all = store.listBookingsByCompany("comp_1");
    expect(all).toHaveLength(1);
  });

  test("request requires non-empty idempotency key, company, actor, request id", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    for (const bad of [
      { idempotencyKey: "" },
      { companyId: "" },
      { actorId: "" },
      { requestId: "" },
    ] as const) {
      expect(() =>
        requestBooking(deps, store, {
          serviceId: "svc-sg-massage",
          region: "SG",
          idempotencyKey: "key",
          companyId: "comp_1",
          actorId: "actor_1",
          requestId: "req",
          ...bad,
        }),
      ).toThrow(BookingValidationError);
    }
  });
});

describe("F108 service booking connector — cancel and move (write, needs approval)", () => {
  test("cancel a confirmed booking records a pending cancellation", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    const requested = requestBooking(deps, store, {
      serviceId: "svc-sg-massage",
      region: "SG",
      idempotencyKey: "key-req",
      companyId: "comp_1",
      actorId: "actor_1",
      requestId: "req-req",
    });
    expect(isNeedsApproval(requested)).toBe(true);
    decideBooking(deps, store, {
      approvalId: "key-req",
      decision: "approve",
      companyId: "comp_1",
      actorId: "actor_1",
    });

    const cancelled = cancelBooking(deps, store, {
      bookingId: bookingOf(requested).bookingId,
      idempotencyKey: "key-cancel",
      companyId: "comp_1",
      actorId: "actor_1",
    });
    expect(isNeedsApproval(cancelled)).toBe(true);
    expect(bookingOf(cancelled).status).toBe("confirmed");
  });

  test("cancel refuses a booking that is not confirmed", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    const requested = requestBooking(deps, store, {
      serviceId: "svc-sg-massage",
      region: "SG",
      idempotencyKey: "key-req2",
      companyId: "comp_1",
      actorId: "actor_1",
      requestId: "req-req2",
    });
    // status is "pending", not "confirmed"
    expect(() =>
      cancelBooking(deps, store, {
        bookingId: bookingOf(requested).bookingId,
        idempotencyKey: "key-cancel2",
        companyId: "comp_1",
        actorId: "actor_1",
      }),
    ).toThrow(BookingValidationError);
  });

  test("cancel refuses a booking in another company", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    const requested = requestBooking(deps, store, {
      serviceId: "svc-sg-massage",
      region: "SG",
      idempotencyKey: "key-req3",
      companyId: "comp_1",
      actorId: "actor_1",
      requestId: "req-req3",
    });
    expect(() =>
      cancelBooking(deps, store, {
        bookingId: bookingOf(requested).bookingId,
        idempotencyKey: "key-cancel3",
        companyId: "comp_other",
        actorId: "actor_1",
      }),
    ).toThrow(BookingNotFoundError);
  });

  test("move a confirmed booking records a pending move to a slot", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    const slots = listSlots(deps, {
      serviceId: "svc-sg-massage",
      region: "SG",
      date: "2026-12-01",
    });
    const targetSlot = slots[0].slotId;

    // First approve a request to make it confirmed
    const requested = requestBooking(deps, store, {
      serviceId: "svc-sg-massage",
      region: "SG",
      idempotencyKey: "key-req4",
      companyId: "comp_1",
      actorId: "actor_1",
      requestId: "req-req4",
    });
    decideBooking(deps, store, {
      approvalId: "key-req4",
      decision: "approve",
      companyId: "comp_1",
      actorId: "actor_1",
    });

    const moved = moveBooking(deps, store, {
      bookingId: bookingOf(requested).bookingId,
      slotId: targetSlot,
      idempotencyKey: "key-move",
      companyId: "comp_1",
      actorId: "actor_1",
    });
    expect(isNeedsApproval(moved)).toBe(true);
  });

  test("move refuses an unavailable slot", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    const requested = requestBooking(deps, store, {
      serviceId: "svc-sg-massage",
      region: "SG",
      idempotencyKey: "key-req5",
      companyId: "comp_1",
      actorId: "actor_1",
      requestId: "req-req5",
    });
    decideBooking(deps, store, {
      approvalId: "key-req5",
      decision: "approve",
      companyId: "comp_1",
      actorId: "actor_1",
    });
    expect(() =>
      moveBooking(deps, store, {
        bookingId: bookingOf(requested).bookingId,
        slotId: "slot-does-not-exist",
        idempotencyKey: "key-move2",
        companyId: "comp_1",
        actorId: "actor_1",
      }),
    ).toThrow(BookingNotFoundError);
  });
});

describe("F108 service booking connector — approval decision", () => {
  test("approve confirms a requested booking", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    const _requested = requestBooking(deps, store, {
      serviceId: "svc-sg-massage",
      region: "SG",
      idempotencyKey: "key-approve",
      companyId: "comp_1",
      actorId: "actor_1",
      requestId: "req-approve",
    });
    const outcome = decideBooking(deps, store, {
      approvalId: "key-approve",
      decision: "approve",
      companyId: "comp_1",
      actorId: "actor_1",
    });
    expect(isCompleted(outcome)).toBe(true);
    expect(bookingOf(outcome).status).toBe("confirmed");
  });

  test("deny cancels a requested booking", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    const _requested = requestBooking(deps, store, {
      serviceId: "svc-sg-massage",
      region: "SG",
      idempotencyKey: "key-deny",
      companyId: "comp_1",
      actorId: "actor_1",
      requestId: "req-deny",
    });
    const outcome = decideBooking(deps, store, {
      approvalId: "key-deny",
      decision: "deny",
      companyId: "comp_1",
      actorId: "actor_1",
    });
    expect(isCompleted(outcome)).toBe(true);
    expect(bookingOf(outcome).status).toBe("cancelled");
  });

  test("denying a cancellation or move leaves the booking unchanged", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    const requested = requestBooking(deps, store, {
      serviceId: "svc-sg-massage",
      region: "SG",
      idempotencyKey: "key-req6",
      companyId: "comp_1",
      actorId: "actor_1",
      requestId: "req-req6",
    });
    decideBooking(deps, store, {
      approvalId: "key-req6",
      decision: "approve",
      companyId: "comp_1",
      actorId: "actor_1",
    });

    const _cancelled = cancelBooking(deps, store, {
      bookingId: bookingOf(requested).bookingId,
      idempotencyKey: "key-cancel6",
      companyId: "comp_1",
      actorId: "actor_1",
    });
    const outcome = decideBooking(deps, store, {
      approvalId: "key-cancel6",
      decision: "deny",
      companyId: "comp_1",
      actorId: "actor_1",
    });
    expect(isCompleted(outcome)).toBe(true);
    expect(bookingOf(outcome).status).toBe("confirmed");
  });

  test("an approval id is single-use", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    const _requested = requestBooking(deps, store, {
      serviceId: "svc-sg-massage",
      region: "SG",
      idempotencyKey: "key-single",
      companyId: "comp_1",
      actorId: "actor_1",
      requestId: "req-single",
    });
    decideBooking(deps, store, {
      approvalId: "key-single",
      decision: "approve",
      companyId: "comp_1",
      actorId: "actor_1",
    });
    expect(() =>
      decideBooking(deps, store, {
        approvalId: "key-single",
        decision: "approve",
        companyId: "comp_1",
        actorId: "actor_1",
      }),
    ).toThrow(BookingNotFoundError);
  });

  test("status lookup is scoped to its company", () => {
    const store = makeStore();
    const deps = makeDeps([SG_SERVICE]);
    const requested = requestBooking(deps, store, {
      serviceId: "svc-sg-massage",
      region: "SG",
      idempotencyKey: "key-status",
      companyId: "comp_1",
      actorId: "actor_1",
      requestId: "req-status",
    });
    expect(
      getStatus(store, {
        bookingId: bookingOf(requested).bookingId,
        companyId: "comp_1",
      }),
    ).not.toBeNull();
    expect(
      getStatus(store, {
        bookingId: bookingOf(requested).bookingId,
        companyId: "comp_other",
      }),
    ).toBeNull();
  });

  test("status lookup returns null for an unknown booking", () => {
    const store = makeStore();
    expect(
      getStatus(store, { bookingId: "booking-unknown", companyId: "comp_1" }),
    ).toBeNull();
  });

  test("region unavailability states region has no provider", () => {
    const deps = makeDeps([SG_SERVICE]);
    expect(() =>
      listSlots(deps, {
        serviceId: "svc-sg-massage",
        region: "ID",
        date: "2026-12-01",
      }),
    ).toThrow(BookingRegionUnavailableError);
  });
});
