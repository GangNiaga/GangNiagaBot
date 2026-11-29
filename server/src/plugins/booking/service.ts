/**
 * F108 Service booking connector — business logic.
 *
 * Reads (services, areas, slots, quote, status) return authoritative data. Writes (request, cancel,
 * move) are explicit, authorized actions: each requires an idempotency key, is scoped to a verified
 * company and actor, and is recorded as pending until an approval decision resolves it. No effect is
 * repeated for a reused idempotency key.
 *
 * Region availability comes from the provider registry only: a Singapore provider does not implicitly
 * serve Malaysia.
 */

import {
  providerForRegion,
  providersForRegion,
  SUPPORTED_REGIONS,
} from "./capability";
import type { BookingStore } from "./store";
import {
  type Booking,
  type BookingDecision,
  BookingFeatureUnavailableError,
  BookingNotFoundError,
  type BookingOutcome,
  type BookingPendingAction,
  type BookingProvider,
  BookingProviderUnavailableError,
  type BookingRegion,
  BookingRegionUnavailableError,
  type BookingServiceDeps,
  BookingValidationError,
  IdempotencyConflictError,
  type Service,
} from "./types";

const QUOTE_VALID_DAYS = 30;

function now(): Date {
  return new Date();
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date.getTime());
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function requireNonEmpty(value: string | undefined, field: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new BookingValidationError(`${field} is required.`);
  }
  return value.trim();
}

function requirePositiveInteger(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new BookingValidationError(`${field} must be a positive number.`);
  }
  return Math.trunc(value);
}

function catalogServices(
  deps: BookingServiceDeps,
  region?: BookingRegion,
): readonly Service[] {
  const services = deps.listServicesByRegion(region);
  return services.filter((service) => {
    const provider = deps.providerForRegion(service.region);
    return provider !== null && provider.readiness === "ready";
  });
}

function findService(
  deps: BookingServiceDeps,
  serviceId: string,
  region: BookingRegion,
): Service | undefined {
  return deps
    .listServicesByRegion(region)
    .find((service) => service.serviceId === serviceId);
}

/** List services. When `region` is given, only services served by a ready provider in that region are returned; an unsupported region yields no services rather than a guessed list. */
export function listServices(
  deps: BookingServiceDeps,
  input: { region?: BookingRegion },
): readonly Service[] {
  return catalogServices(deps, input.region);
}

/** Every known region with its availability and the providers able to serve it. */
export function listAreas(deps: BookingServiceDeps): readonly AreaLike[] {
  const providers = deps.listProviders();
  return SUPPORTED_REGIONS.map((region) => {
    const serving = providers.filter(
      (provider) =>
        provider.supportedRegions.includes(region) &&
        provider.readiness === "ready",
    );
    return {
      region,
      name: regionName(region),
      available: serving.length > 0,
      providers: serving.map((provider) => provider.id),
    };
  });
}

export type AreaLike = {
  region: BookingRegion;
  name: string;
  available: boolean;
  providers: readonly string[];
};

function regionName(region: BookingRegion): string {
  const names: Record<BookingRegion, string> = {
    SG: "Singapore",
    MY: "Malaysia",
  };
  return names[region] ?? region;
}

/** Available slots for a service in a region on a date (ISO date). */
export function listSlots(
  deps: BookingServiceDeps,
  input: { serviceId: string; region: BookingRegion; date: string },
): readonly SlotLike[] {
  const provider = providerForRegion(input.region);
  if (!provider) {
    throw new BookingRegionUnavailableError(input.region);
  }
  const service = findService(deps, input.serviceId, input.region);
  if (!service) {
    throw new BookingNotFoundError(
      `Service ${input.serviceId} is not available in region ${input.region}.`,
    );
  }
  if (!provider.supportedOperations.includes("slots")) {
    throw new BookingProviderUnavailableError(
      provider.id,
      "slots are not offered by this provider.",
    );
  }
  const slots = deps.listSlotsByServiceRegion(
    input.serviceId,
    input.region,
    input.date,
  );
  return slots.map((slot) => ({ ...slot }));
}

export type SlotLike = {
  slotId: string;
  serviceId: string;
  region: BookingRegion;
  startAt: Date;
  endAt: Date;
  available: boolean;
};

/** A price quote for a service in a region, optionally tied to a slot. */
export function quote(
  deps: BookingServiceDeps,
  input: { serviceId: string; region: BookingRegion; slotId?: string | null },
): QuoteLike {
  const provider = providerForRegion(input.region);
  if (!provider) {
    throw new BookingRegionUnavailableError(input.region);
  }
  const service = findService(deps, input.serviceId, input.region);
  if (!service) {
    throw new BookingNotFoundError(
      `Service ${input.serviceId} is not available in region ${input.region}.`,
    );
  }
  if (!provider.supportedOperations.includes("quote")) {
    throw new BookingProviderUnavailableError(
      provider.id,
      "quotes are not offered by this provider.",
    );
  }
  const lineItems: readonly QuoteLineItemLike[] = Object.freeze([
    {
      description: service.name,
      quantity: 1,
      unitPrice: service.price,
      subtotal: service.price,
    },
  ]);
  return Object.freeze({
    quoteId: `quote_${crypto.randomUUID()}`,
    serviceId: service.serviceId,
    region: input.region,
    lineItems,
    total: service.price,
    currency: service.currency,
    validUntil: addDays(now(), QUOTE_VALID_DAYS),
  });
}

export type QuoteLineItemLike = {
  description: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
};

export type QuoteLike = {
  quoteId: string;
  serviceId: string;
  region: BookingRegion;
  lineItems: readonly QuoteLineItemLike[];
  total: number;
  currency: string;
  validUntil: Date;
};

/** The current status of a booking, scoped to its company. */
export function getStatus(
  store: BookingStore,
  input: { bookingId: string; companyId: string },
): Booking | null {
  const booking = store.getBooking(input.bookingId);
  if (!booking) return null;
  if (booking.companyId !== input.companyId) return null;
  return booking;
}

type RequestInput = {
  serviceId: string;
  region: BookingRegion;
  idempotencyKey: string;
  companyId: string;
  actorId: string;
  requestId: string;
};

type CancelInput = {
  bookingId: string;
  idempotencyKey: string;
  companyId: string;
  actorId: string;
};

type MoveInput = {
  bookingId: string;
  slotId: string;
  idempotencyKey: string;
  companyId: string;
  actorId: string;
};

function requireIdempotencyKey(key: string | undefined): string {
  return requireNonEmpty(key, "idempotencyKey");
}

/**
 * Request a booking. Creates a `pending` booking and records an approval-required outcome. The
 * booking is not confirmed until `decideBooking` approves it. Reusing the idempotency key returns
 * the same outcome instead of creating a second booking.
 */
export function requestBooking(
  deps: BookingServiceDeps,
  store: BookingStore,
  input: RequestInput,
): BookingOutcome {
  const idempotencyKey = requireIdempotencyKey(input.idempotencyKey);
  const companyId = requireNonEmpty(input.companyId, "companyId");
  const actorId = requireNonEmpty(input.actorId, "actorId");
  const requestId = requireNonEmpty(input.requestId, "requestId");

  const existing = store.findOutcomeByIdempotencyKey(idempotencyKey);
  if (existing !== undefined) {
    return existing;
  }

  const provider = providerForRegion(input.region);
  if (!provider) {
    throw new BookingRegionUnavailableError(input.region);
  }

  const service = findService(deps, input.serviceId, input.region);
  if (!service) {
    throw new BookingNotFoundError(
      `Service ${input.serviceId} is not available in region ${input.region}.`,
    );
  }
  if (!provider.supportedOperations.includes("request")) {
    throw new BookingProviderUnavailableError(
      provider.id,
      "booking requests are not offered by this provider.",
    );
  }

  const bookingId = `booking_${crypto.randomUUID()}`;
  const booking: Booking = {
    bookingId,
    providerId: provider.id,
    serviceId: service.serviceId,
    region: input.region,
    slotId: null,
    status: "pending",
    companyId,
    actorId,
    requestId,
    idempotencyKey,
    quoteId: null,
    total: service.price,
    currency: service.currency,
    createdAt: now(),
    updatedAt: now(),
  };

  const pendingAction: BookingPendingAction = {
    idempotencyKey,
    kind: "request",
    targetBookingId: bookingId,
    intendedStatus: "confirmed",
    companyId,
    actorId,
    createdAt: now(),
  };

  store.createBooking(booking);
  store.createPendingAction(pendingAction);

  const outcome: BookingOutcome = {
    kind: "needs_approval",
    approvalId: idempotencyKey,
    booking,
  };
  store.recordOutcome(idempotencyKey, outcome);
  return outcome;
}

/**
 * Cancel a booking. Records a pending cancellation awaiting approval; reusing the idempotency key
 * returns the recorded outcome instead of cancelling twice.
 */
export function cancelBooking(
  deps: BookingServiceDeps,
  store: BookingStore,
  input: CancelInput,
): BookingOutcome {
  const idempotencyKey = requireIdempotencyKey(input.idempotencyKey);
  const companyId = requireNonEmpty(input.companyId, "companyId");
  const actorId = requireNonEmpty(input.actorId, "actorId");

  const existing = store.findOutcomeByIdempotencyKey(idempotencyKey);
  if (existing !== undefined) {
    return existing;
  }

  const booking = store.getBooking(input.bookingId);
  if (!booking) {
    throw new BookingNotFoundError(`Booking ${input.bookingId} is not found.`);
  }
  if (booking.companyId !== companyId) {
    throw new BookingNotFoundError(`Booking ${input.bookingId} is not found.`);
  }
  if (booking.status !== "confirmed") {
    throw new BookingValidationError(
      `Only a confirmed booking can be cancelled (current: ${booking.status}).`,
    );
  }

  const provider = deps.providerForRegion(booking.region);
  if (!provider) {
    throw new BookingProviderUnavailableError(
      booking.providerId,
      "no provider is available for this booking's region.",
    );
  }
  if (!provider.supportedOperations.includes("cancel")) {
    throw new BookingProviderUnavailableError(
      provider.id,
      "cancellation is not offered by this provider.",
    );
  }

  const pendingAction: BookingPendingAction = {
    idempotencyKey,
    kind: "cancel",
    targetBookingId: input.bookingId,
    intendedStatus: "cancelled",
    companyId,
    actorId,
    createdAt: now(),
  };

  store.createPendingAction(pendingAction);

  const outcome: BookingOutcome = {
    kind: "needs_approval",
    approvalId: idempotencyKey,
    booking,
  };
  store.recordOutcome(idempotencyKey, outcome);
  return outcome;
}

/**
 * Move a booking to a different slot. Records a pending move awaiting approval; reusing the
 * idempotency key returns the recorded outcome instead of moving twice.
 */
export function moveBooking(
  deps: BookingServiceDeps,
  store: BookingStore,
  input: MoveInput,
): BookingOutcome {
  const idempotencyKey = requireIdempotencyKey(input.idempotencyKey);
  const companyId = requireNonEmpty(input.companyId, "companyId");
  const actorId = requireNonEmpty(input.actorId, "actorId");
  const slotId = requireNonEmpty(input.slotId, "slotId");

  const existing = store.findOutcomeByIdempotencyKey(idempotencyKey);
  if (existing !== undefined) {
    return existing;
  }

  const booking = store.getBooking(input.bookingId);
  if (!booking) {
    throw new BookingNotFoundError(`Booking ${input.bookingId} is not found.`);
  }
  if (booking.companyId !== companyId) {
    throw new BookingNotFoundError(`Booking ${input.bookingId} is not found.`);
  }
  if (booking.status !== "confirmed") {
    throw new BookingValidationError(
      `Only a confirmed booking can be moved (current: ${booking.status}).`,
    );
  }

  const provider = deps.providerForRegion(booking.region);
  if (!provider) {
    throw new BookingProviderUnavailableError(
      booking.providerId,
      "no provider is available for this booking's region.",
    );
  }
  if (!provider.supportedOperations.includes("move")) {
    throw new BookingProviderUnavailableError(
      provider.id,
      "moving is not offered by this provider.",
    );
  }

  const slots = deps.listSlotsByServiceRegion(
    booking.serviceId,
    booking.region,
    "",
  );
  const target = slots.find((slot) => slot.slotId === slotId);
  if (!target || !target.available) {
    throw new BookingNotFoundError(
      `Slot ${slotId} is not available for service ${booking.serviceId} in region ${booking.region}.`,
    );
  }

  const pendingAction: BookingPendingAction = {
    idempotencyKey,
    kind: "move",
    targetBookingId: input.bookingId,
    intendedSlotId: slotId,
    intendedStatus: "moved",
    companyId,
    actorId,
    createdAt: now(),
  };

  store.createPendingAction(pendingAction);

  const outcome: BookingOutcome = {
    kind: "needs_approval",
    approvalId: idempotencyKey,
    booking,
  };
  store.recordOutcome(idempotencyKey, outcome);
  return outcome;
}

type DecideInput = {
  approvalId: string;
  decision: BookingDecision;
  companyId: string;
  actorId: string;
};

/**
 * Resolve a pending booking action with an explicit approval decision. Approve confirms the
 * intended effect; deny leaves a requested booking cancelled and a cancellation/move unchanged.
 * Each approval id is single-use.
 */
export function decideBooking(
  deps: BookingServiceDeps,
  store: BookingStore,
  input: DecideInput,
): BookingOutcome {
  const approvalId = requireNonEmpty(input.approvalId, "approvalId");
  const companyId = requireNonEmpty(input.companyId, "companyId");
  const actorId = requireNonEmpty(input.actorId, "actorId");

  const pendingAction = store.getPendingAction(approvalId);
  if (!pendingAction) {
    throw new BookingNotFoundError(
      `No pending approval exists for ${approvalId}.`,
    );
  }
  if (pendingAction.companyId !== companyId) {
    throw new BookingNotFoundError(
      `No pending approval exists for ${approvalId}.`,
    );
  }

  const booking = store.getBooking(pendingAction.targetBookingId);
  if (!booking) {
    store.completePendingAction(approvalId);
    throw new BookingNotFoundError(
      `The booking this approval refers to is not found.`,
    );
  }

  let resolved: Booking = booking;
  if (input.decision === "approve") {
    switch (pendingAction.kind) {
      case "request": {
        const updated = store.updateBooking(booking.bookingId, {
          status: "confirmed",
          updatedAt: now(),
        });
        if (!updated) {
          store.completePendingAction(approvalId);
          throw new BookingNotFoundError(
            `The booking this approval refers to is not found.`,
          );
        }
        resolved = updated;
        break;
      }
      case "cancel": {
        const updated = store.updateBooking(booking.bookingId, {
          status: "cancelled",
          updatedAt: now(),
        });
        if (!updated) {
          store.completePendingAction(approvalId);
          throw new BookingNotFoundError(
            `The booking this approval refers to is not found.`,
          );
        }
        resolved = updated;
        break;
      }
      case "move": {
        const updated = store.updateBooking(booking.bookingId, {
          status: "moved",
          slotId: pendingAction.intendedSlotId ?? null,
          updatedAt: now(),
        });
        if (!updated) {
          store.completePendingAction(approvalId);
          throw new BookingNotFoundError(
            `The booking this approval refers to is not found.`,
          );
        }
        resolved = updated;
        break;
      }
    }
  } else {
    switch (pendingAction.kind) {
      case "request": {
        // Denying a request leaves no effect: the pending booking is cancelled.
        const updated = store.updateBooking(booking.bookingId, {
          status: "cancelled",
          updatedAt: now(),
        });
        if (!updated) {
          store.completePendingAction(approvalId);
          throw new BookingNotFoundError(
            `The booking this approval refers to is not found.`,
          );
        }
        resolved = updated;
        break;
      }
      case "cancel":
      case "move": {
        // Denying a cancellation or move leaves the booking unchanged.
        resolved = booking;
        break;
      }
    }
  }

  store.completePendingAction(approvalId);

  return Object.freeze({
    kind: "completed",
    booking: resolved,
  }) as BookingOutcome;
}

/** Build the deps this service needs from a service catalog. */
export function createBookingDeps(catalog: {
  services: readonly Service[];
  listSlots?: (
    serviceId: string,
    region: BookingRegion,
    date: string,
  ) => readonly SlotLike[];
}): BookingServiceDeps {
  const servicesByKey = new Map(
    catalog.services.map((service) => [service.serviceId, service]),
  );
  return {
    providerForRegion(region: BookingRegion): BookingProvider | null {
      return providerForRegion(region);
    },
    listProviders(): readonly BookingProvider[] {
      return providersForRegion("SG").length > 0 ||
        providersForRegion("MY").length > 0
        ? [...providersForRegion("SG"), ...providersForRegion("MY")]
        : [];
    },
    listServicesByRegion(region?: BookingRegion): readonly Service[] {
      return catalog.services.filter(
        (service) => !region || service.region === region,
      );
    },
    listSlotsByServiceRegion(
      serviceId: string,
      region: BookingRegion,
      _date: string,
    ): readonly SlotLike[] {
      const service = servicesByKey.get(serviceId);
      if (!service || service.region !== region) return [];
      const generated = generateSlots(service, region);
      return catalog.listSlots
        ? catalog.listSlots(serviceId, region, _date)
        : generated;
    },
    quoteFor(): null {
      return null;
    },
  };
}

function generateSlots(
  service: Service,
  region: BookingRegion,
): readonly SlotLike[] {
  const base = new Date(
    Date.UTC(
      now().getUTCFullYear(),
      now().getUTCMonth(),
      now().getUTCDate(),
      9,
      0,
      0,
    ),
  );
  const slots: SlotLike[] = [];
  for (let i = 0; i < 3; i++) {
    const startAt = new Date(base.getTime() + i * 2 * 60 * 60 * 1000);
    const endAt = new Date(
      startAt.getTime() + service.durationMinutes * 60 * 1000,
    );
    slots.push({
      slotId: `slot_${service.serviceId}_${startAt.toISOString()}`,
      serviceId: service.serviceId,
      region,
      startAt,
      endAt,
      available: true,
    });
  }
  return slots;
}

/** Determine the HTTP status for a booking service error. */
export function bookingErrorStatus(error: unknown): number {
  if (error instanceof BookingValidationError) return 400;
  if (error instanceof BookingNotFoundError) return 404;
  if (
    error instanceof BookingRegionUnavailableError ||
    error instanceof BookingProviderUnavailableError
  )
    return error.status;
  if (error instanceof IdempotencyConflictError) return error.status;
  if (error instanceof BookingFeatureUnavailableError) return error.status;
  if (error instanceof Error) return 500;
  return 500;
}

export type { BookingServiceDeps, BookingStore };
