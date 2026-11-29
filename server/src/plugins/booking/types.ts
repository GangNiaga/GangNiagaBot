/**
 * F108 Service booking connector — shared types.
 *
 * A connector to supported service providers. Reads (services, areas, slots, quote, status) are
 * authoritative lookups; writes (request, cancel, move) are explicit, authorized actions keyed by
 * an idempotency key and resolved through an approval step before any effect is recorded.
 *
 * Region availability is a property of the provider, never inferred: a Singapore provider does not
 * implicitly serve Malaysia.
 */

export type BookingRegion = string; // e.g. "SG", "MY", "TH"

export type BookingProviderKind = "singapore" | "malaysia" | "regional";

export type BookingReadiness = "ready" | "degraded" | "unavailable";

export type BookingCostTier = "free" | "standard" | "premium";

export type BookingOperation =
  | "services"
  | "areas"
  | "slots"
  | "quote"
  | "request"
  | "cancel"
  | "move"
  | "status";

/**
 * A configured, authorized booking provider. The registry lists only these; capability discovery is
 * not authorization, and each entry states the regions it is genuinely available in.
 */
export type BookingProvider = {
  /** Stable, reviewed id. Never derived from caller input. */
  id: string;
  name: string;
  platform: string;
  kind: BookingProviderKind;
  /** Regions this provider genuinely serves. A region absent here is unavailable for this provider. */
  supportedRegions: readonly BookingRegion[];
  /** Operations this provider is authorized to perform. */
  supportedOperations: readonly BookingOperation[];
  readiness: BookingReadiness;
  /** Data residency: the regions whose provider may hold data for this deployment. */
  dataResidency: readonly BookingRegion[];
  costTier: BookingCostTier;
};

export type Service = {
  serviceId: string;
  providerId: string;
  name: string;
  description: string;
  region: BookingRegion;
  /** Price in minor currency units (e.g. cents). */
  price: number;
  currency: string;
  durationMinutes: number;
};

export type Area = {
  region: BookingRegion;
  name: string;
  /** Whether any authorized provider can serve this region right now. */
  available: boolean;
  /** Provider ids able to serve this region. */
  providers: readonly string[];
};

export type Slot = {
  slotId: string;
  serviceId: string;
  region: BookingRegion;
  startAt: Date;
  endAt: Date;
  available: boolean;
};

export type QuoteLineItem = {
  description: string;
  quantity: number;
  /** Minor currency units. */
  unitPrice: number;
  /** Minor currency units. */
  subtotal: number;
};

export type Quote = {
  quoteId: string;
  serviceId: string;
  region: BookingRegion;
  lineItems: readonly QuoteLineItem[];
  /** Minor currency units. */
  total: number;
  currency: string;
  validUntil: Date;
};

export type BookingStatus = "pending" | "confirmed" | "cancelled" | "moved";

export type Booking = {
  bookingId: string;
  providerId: string;
  serviceId: string;
  region: BookingRegion;
  slotId: string | null;
  status: BookingStatus;
  companyId: string;
  actorId: string;
  requestId: string;
  idempotencyKey: string | null;
  quoteId: string | null;
  /** Minor currency units. */
  total: number;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
};

export type BookingDecision = "approve" | "deny";

export type BookingPendingActionKind = "request" | "cancel" | "move";

export type BookingPendingAction = {
  idempotencyKey: string;
  kind: BookingPendingActionKind;
  targetBookingId: string;
  /** Status to transition the target to when approved ("request" only). */
  intendedStatus?: BookingStatus;
  /** New slot when moving ("move" only). */
  intendedSlotId?: string | null;
  companyId: string;
  actorId: string;
  createdAt: Date;
};

/**
 * Structured outcomes, mirroring the adapter contract (completed, failed, needs_approval,
 * unavailable, cancelled, unknown_effect).
 */
export type BookingOutcome =
  | { kind: "completed"; booking: Booking }
  | {
      kind: "needs_approval";
      approvalId: string;
      booking: Booking;
    }
  | { kind: "unavailable"; reason: string }
  | { kind: "failed"; reason: string }
  | { kind: "cancelled"; booking: Booking }
  | { kind: "unknown_effect"; reason: string };

export type BookingOutcomeKind = BookingOutcome["kind"];

export function isCompleted(
  outcome: BookingOutcome,
): outcome is Extract<BookingOutcome, { kind: "completed" }> {
  return outcome.kind === "completed";
}

export function isNeedsApproval(
  outcome: BookingOutcome,
): outcome is Extract<BookingOutcome, { kind: "needs_approval" }> {
  return outcome.kind === "needs_approval";
}

export function isUnavailable(
  outcome: BookingOutcome,
): outcome is Extract<BookingOutcome, { kind: "unavailable" }> {
  return outcome.kind === "unavailable";
}

export function isCancelled(
  outcome: BookingOutcome,
): outcome is Extract<BookingOutcome, { kind: "cancelled" }> {
  return outcome.kind === "cancelled";
}

/**
 * The capability descriptor published for discovery. Discovery is not authorization.
 */
export type BookingCapabilityDescriptor = {
  id: string;
  kind: "service-booking";
  version: string;
  platform: string;
  supportedOperations: readonly BookingOperation[];
  requiredGrants: readonly string[];
  readiness: BookingReadiness;
  dataResidency: readonly BookingRegion[];
  costTier: BookingCostTier;
  providers: readonly BookingProvider[];
};

/** Errors raised by the service layer. */
export class BookingError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number = 500,
  ) {
    super(message);
    this.name = "BookingError";
  }
}

export class BookingNotFoundError extends BookingError {
  constructor(message: string) {
    super(message, "booking_not_found", 404);
  }
}

export class BookingValidationError extends BookingError {
  constructor(message: string) {
    super(message, "booking_validation_error", 400);
  }
}

export class BookingRegionUnavailableError extends BookingError {
  constructor(region: BookingRegion, providerId?: string) {
    super(
      providerId
        ? `Region ${region} is not served by provider ${providerId}.`
        : `Region ${region} has no authorized provider available.`,
      "booking_region_unavailable",
      409,
    );
  }
}

export class BookingProviderUnavailableError extends BookingError {
  constructor(providerId: string, reason: string) {
    super(
      `Provider ${providerId} is unavailable: ${reason}.`,
      "booking_provider_unavailable",
      503,
    );
  }
}

export class IdempotencyConflictError extends BookingError {
  constructor(key: string) {
    super(
      `Idempotency key ${key} was already used with a different request.`,
      "idempotency_conflict",
      409,
    );
  }
}

export class BookingFeatureUnavailableError extends BookingError {
  constructor(message: string) {
    super(message, "booking_feature_unavailable", 501);
  }
}

export type BookingServiceDeps = {
  providerForRegion(region: BookingRegion): BookingProvider | null;
  listProviders(): readonly BookingProvider[];
  listServicesByRegion(region?: BookingRegion): readonly Service[];
  listSlotsByServiceRegion(
    serviceId: string,
    region: BookingRegion,
    date: string,
  ): readonly Slot[];
  quoteFor(serviceId: string, region: BookingRegion): Quote | null;
};
