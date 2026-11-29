/**
 * F108 Service booking connector — persistence store.
 *
 * The store holds bookings and idempotency/pending-action records. It is an in-memory, company-scoped
 * implementation here so the connector is testable without database migration work; the interface is
 * deliberately narrow so a durable implementation (PostgreSQL via the shared `Database`) can replace it
 * without changing the service layer.
 *
 * Writes are keyed by idempotency key: repeating the same key returns the recorded outcome instead of
 * executing a second effect.
 */

import type { Booking, BookingOutcome, BookingPendingAction } from "./types";

/** The persistent-facing store contract used by the service layer. */
type BookingStore = {
  /** Return the recorded outcome for an idempotency key, if any was already processed. */
  findOutcomeByIdempotencyKey(key: string): BookingOutcome | undefined;
  /** Record the outcome produced for an idempotency key (write-once per key). */
  recordOutcome(key: string, outcome: BookingOutcome): void;
  /** Create a new booking row. */
  createBooking(booking: Booking): void;
  /** Read a booking by id. */
  getBooking(bookingId: string): Booking | undefined;
  /** List bookings for a company, most recent first. */
  listBookingsByCompany(companyId: string): readonly Booking[];
  /** Partially update a booking; undefined when absent. */
  updateBooking(
    bookingId: string,
    patch: Partial<Omit<Booking, "bookingId" | "createdAt">>,
  ): Booking | undefined;
  /** Read a pending action recorded against an idempotency key. */
  getPendingAction(key: string): BookingPendingAction | undefined;
  /** Record a pending action awaiting an approval decision. */
  createPendingAction(action: BookingPendingAction): void;
  /** Remove a pending action once its decision has been applied. */
  completePendingAction(key: string): void;
};

function cloneBooking(booking: Booking): Booking {
  return {
    ...booking,
    createdAt: new Date(booking.createdAt.getTime()),
    updatedAt: new Date(booking.updatedAt.getTime()),
  };
}

function clonePendingAction(
  action: BookingPendingAction,
): BookingPendingAction {
  return {
    ...action,
    createdAt: new Date(action.createdAt.getTime()),
  };
}

/** Build a fresh in-memory store. Each call is isolated, which tests rely on. */
export function createBookingStore(): BookingStore {
  const bookings = new Map<string, Booking>();
  const outcomes = new Map<string, BookingOutcome>();
  const pendingActions = new Map<string, BookingPendingAction>();

  return {
    findOutcomeByIdempotencyKey(key: string): BookingOutcome | undefined {
      const recorded = outcomes.get(key);
      if (!recorded) return undefined;
      // Deep clone so callers cannot mutate the recorded outcome.
      return JSON.parse(JSON.stringify(recorded));
    },
    recordOutcome(key: string, outcome: BookingOutcome): void {
      outcomes.set(key, JSON.parse(JSON.stringify(outcome)));
    },
    createBooking(booking: Booking): void {
      bookings.set(booking.bookingId, cloneBooking(booking));
    },
    getBooking(bookingId: string): Booking | undefined {
      const row = bookings.get(bookingId);
      return row ? cloneBooking(row) : undefined;
    },
    listBookingsByCompany(companyId: string): readonly Booking[] {
      return [...bookings.values()]
        .filter((booking) => booking.companyId === companyId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map(cloneBooking);
    },
    updateBooking(
      bookingId: string,
      patch: Partial<Omit<Booking, "bookingId" | "createdAt">>,
    ): Booking | undefined {
      const row = bookings.get(bookingId);
      if (!row) return undefined;
      const updated: Booking = {
        ...row,
        ...patch,
        updatedAt: new Date(),
      };
      bookings.set(bookingId, updated);
      return cloneBooking(updated);
    },
    getPendingAction(key: string): BookingPendingAction | undefined {
      const row = pendingActions.get(key);
      return row ? clonePendingAction(row) : undefined;
    },
    createPendingAction(action: BookingPendingAction): void {
      pendingActions.set(action.idempotencyKey, clonePendingAction(action));
    },
    completePendingAction(key: string): void {
      pendingActions.delete(key);
    },
  };
}

export type { BookingStore };
