/**
 * F108 Service booking connector — HTTP routes.
 *
 * Every route is guarded by a verified company AccessContext (F01), so company-scoped actor
 * attribution and request id come from the access context, never from caller input. Writes require
 * an idempotency key and resolve through an explicit approval decision before any effect is
 * recorded.
 */

import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { z } from "zod";
import {
  type AccessContextResolverDeps,
  type AccessContextVariables,
  accessErrorStatus,
  createAccessContextResolver,
} from "../../access/context";
import type { AppVariables } from "../../auth/guards";
import { BOOKING_CAPABILITY, providersForRegion } from "./capability";
import {
  type BookingServiceDeps,
  type BookingStore,
  bookingErrorStatus,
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
} from "./service";
import type { BookingDecision, BookingRegion, Service } from "./types";
import {
  BookingFeatureUnavailableError,
  BookingNotFoundError,
  BookingProviderUnavailableError,
  BookingRegionUnavailableError,
  BookingValidationError,
} from "./types";

interface BookingRouteDeps {
  database: unknown;
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>;
  accessContextDeps?: AccessContextResolverDeps;
  /** Company-scoped booking store. A fresh store per request keeps tests isolated. */
  store: BookingStore;
  /** Service catalog: the services this deployment offers, keyed by region. */
  catalog: { services: readonly Service[] };
}

const requireRegionSchema = z.object({
  region: z.string().trim().min(1).max(16),
});

const requireServiceIdSchema = z.object({
  serviceId: z.string().trim().min(1),
  region: z.string().trim().min(1).max(16),
});

const slotsSchema = z.object({
  serviceId: z.string().trim().min(1),
  region: z.string().trim().min(1).max(16),
  date: z.string().trim().min(1).max(16),
});

const quoteSchema = z.object({
  serviceId: z.string().trim().min(1),
  region: z.string().trim().min(1).max(16),
  slotId: z.string().trim().min(1).optional(),
});

const requestSchema = z.object({
  serviceId: z.string().trim().min(1),
  region: z.string().trim().min(1).max(16),
  idempotencyKey: z.string().trim().min(1).max(128),
});

const cancelSchema = z.object({
  bookingId: z.string().trim().min(1),
  idempotencyKey: z.string().trim().min(1).max(128),
});

const moveSchema = z.object({
  bookingId: z.string().trim().min(1),
  slotId: z.string().trim().min(1),
  idempotencyKey: z.string().trim().min(1).max(128),
});

const decideSchema = z.object({
  approvalId: z.string().trim().min(1).max(128),
  decision: z.enum(["approve", "deny"]),
});

function verifiedCompanyId(context: { var: AccessContextVariables }): string {
  const scope = context.var.accessContext.scope;
  if (scope.kind !== "company") {
    throw new Error("Company scope required");
  }
  return scope.companyId;
}

function verifiedActor(context: { var: AccessContextVariables }): {
  actorId: string;
  requestId: string;
} {
  const actor = context.var.accessContext.actor;
  return {
    actorId: actor.id,
    requestId: context.var.accessContext.requestId,
  };
}

function bookingErrorHttpStatus(error: unknown): ContentfulStatusCode {
  if (error instanceof BookingValidationError) return 400;
  if (error instanceof BookingNotFoundError) return 404;
  if (
    error instanceof BookingRegionUnavailableError ||
    error instanceof BookingProviderUnavailableError
  )
    return error.status as ContentfulStatusCode;
  if (error instanceof BookingFeatureUnavailableError)
    return error.status as ContentfulStatusCode;
  return 500;
}

export function createBookingRoutes(deps: BookingRouteDeps) {
  const { requireUser, accessContextDeps, store, catalog } = deps;
  const router = new Hono<{ Variables: AccessContextVariables }>();

  const resolveAccess = createAccessContextResolver(accessContextDeps);

  // F01 company-scope enforcement: every booking operation requires a verified company AccessContext
  router.use("/*", requireUser, async (context, next) => {
    try {
      const accessContext = await resolveAccess(context);
      if (accessContext.scope.kind !== "company") {
        return context.json(
          {
            error: "Company scope is required for booking operations.",
            reason: "company_scope_required",
          },
          403,
        );
      }
      context.set("accessContext", accessContext);
      await next();
    } catch (error) {
      if (error instanceof Error) {
        const status = accessErrorStatus(error) ?? 403;
        return context.json(
          {
            error: error.message,
            reason: (error as { reason?: string }).reason ?? "access_denied",
          },
          status,
        );
      }
      throw error;
    }
  });

  /**
   * GET /api/booking/capability - Publish the capability descriptor for discovery.
   * Discovery is not authorization: listing a provider does not grant a call against it.
   */
  router.get("/capability", async (context) => {
    return context.json(BOOKING_CAPABILITY);
  });

  /**
   * GET /api/booking/providers - List configured providers and the regions they serve.
   */
  router.get("/providers", async (context) => {
    const providers =
      providersForRegion("SG").length > 0 || providersForRegion("MY").length > 0
        ? [...providersForRegion("SG"), ...providersForRegion("MY")]
        : [];
    return context.json({ providers });
  });

  /**
   * GET /api/booking/services - Services served by ready providers, optionally filtered by region.
   * An unsupported region returns no services rather than a guessed list.
   */
  router.get("/services", async (context) => {
    const parsed = requireRegionSchema.safeParse(
      context.req.query("region") === undefined
        ? {}
        : { region: context.req.query("region") },
    );
    const region = parsed.success
      ? (parsed.data.region as BookingRegion)
      : undefined;
    const serviceDeps: BookingServiceDeps = createBookingDeps(catalog);
    const services = listServices(serviceDeps, { region });
    return context.json({ services });
  });

  /**
   * GET /api/booking/areas - Every known region with availability and serving providers.
   */
  router.get("/areas", async (context) => {
    const serviceDeps: BookingServiceDeps = createBookingDeps(catalog);
    const areas = listAreas(serviceDeps);
    return context.json({ areas });
  });

  /**
   * GET /api/booking/slots - Available slots for a service in a region on a date.
   */
  router.get("/slots", async (context) => {
    const parsed = slotsSchema.safeParse({
      serviceId: context.req.query("serviceId"),
      region: context.req.query("region"),
      date: context.req.query("date"),
    });
    if (!parsed.success) {
      return context.json(
        { error: "serviceId, region and date query parameters are required." },
        400,
      );
    }
    const serviceDeps: BookingServiceDeps = createBookingDeps(catalog);
    try {
      const slots = listSlots(serviceDeps, {
        serviceId: parsed.data.serviceId,
        region: parsed.data.region as BookingRegion,
        date: parsed.data.date,
      });
      return context.json({ slots });
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        bookingErrorHttpStatus(error),
      );
    }
  });

  /**
   * GET /api/booking/quote - A price quote for a service in a region, optionally tied to a slot.
   */
  router.get("/quote", async (context) => {
    const parsed = quoteSchema.safeParse({
      serviceId: context.req.query("serviceId"),
      region: context.req.query("region"),
      slotId: context.req.query("slotId"),
    });
    if (!parsed.success) {
      return context.json(
        { error: "serviceId and region query parameters are required." },
        400,
      );
    }
    const serviceDeps: BookingServiceDeps = createBookingDeps(catalog);
    try {
      const result = quote(serviceDeps, {
        serviceId: parsed.data.serviceId,
        region: parsed.data.region as BookingRegion,
        slotId: parsed.data.slotId ?? null,
      });
      return context.json({ quote: result });
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        bookingErrorHttpStatus(error),
      );
    }
  });

  /**
   * GET /api/booking/status/:bookingId - The current status of a booking, scoped to its company.
   */
  router.get("/status/:bookingId", async (context) => {
    const bookingId = context.req.param("bookingId").trim();
    if (!bookingId) {
      return context.json({ error: "bookingId is required." }, 400);
    }
    const companyId = verifiedCompanyId(context);
    const booking = getStatus(store, { bookingId, companyId });
    if (!booking) {
      return context.json({ error: "Booking not found." }, 404);
    }
    return context.json({ booking });
  });

  const requireBody = async (context: {
    req: { json: () => Promise<unknown> };
  }): Promise<unknown> => {
    return await context.req.json().catch(() => null);
  };

  /**
   * POST /api/booking/request - Request a booking. Creates a pending booking awaiting approval.
   * Reusing the idempotency key returns the recorded outcome instead of creating a second booking.
   */
  router.post("/request", async (context) => {
    const body = await requireBody(context);
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid request payload.", details: parsed.error.issues },
        400,
      );
    }
    const { actorId, requestId } = verifiedActor(context);
    const companyId = verifiedCompanyId(context);
    const serviceDeps: BookingServiceDeps = createBookingDeps(catalog);
    try {
      const outcome = requestBooking(serviceDeps, store, {
        serviceId: parsed.data.serviceId,
        region: parsed.data.region as BookingRegion,
        idempotencyKey: parsed.data.idempotencyKey,
        companyId,
        actorId,
        requestId,
      });
      return context.json({ outcome });
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        bookingErrorHttpStatus(error),
      );
    }
  });

  /**
   * POST /api/booking/cancel - Cancel a booking. Records a pending cancellation awaiting approval.
   * Reusing the idempotency key returns the recorded outcome instead of cancelling twice.
   */
  router.post("/cancel", async (context) => {
    const body = await requireBody(context);
    const parsed = cancelSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid cancel payload.", details: parsed.error.issues },
        400,
      );
    }
    const { actorId } = verifiedActor(context);
    const companyId = verifiedCompanyId(context);
    const serviceDeps: BookingServiceDeps = createBookingDeps(catalog);
    try {
      const outcome = cancelBooking(serviceDeps, store, {
        bookingId: parsed.data.bookingId,
        idempotencyKey: parsed.data.idempotencyKey,
        companyId,
        actorId,
      });
      return context.json({ outcome });
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        bookingErrorHttpStatus(error),
      );
    }
  });

  /**
   * POST /api/booking/move - Move a booking to a different slot. Records a pending move awaiting
   * approval. Reusing the idempotency key returns the recorded outcome instead of moving twice.
   */
  router.post("/move", async (context) => {
    const body = await requireBody(context);
    const parsed = moveSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid move payload.", details: parsed.error.issues },
        400,
      );
    }
    const { actorId } = verifiedActor(context);
    const companyId = verifiedCompanyId(context);
    const serviceDeps: BookingServiceDeps = createBookingDeps(catalog);
    try {
      const outcome = moveBooking(serviceDeps, store, {
        bookingId: parsed.data.bookingId,
        slotId: parsed.data.slotId,
        idempotencyKey: parsed.data.idempotencyKey,
        companyId,
        actorId,
      });
      return context.json({ outcome });
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        bookingErrorHttpStatus(error),
      );
    }
  });

  /**
   * POST /api/booking/decide - Resolve a pending booking action with an explicit approval decision.
   * Approve confirms the intended effect; deny leaves a requested booking cancelled and a
   * cancellation/move unchanged. Each approval id is single-use.
   */
  router.post("/decide", async (context) => {
    const body = await requireBody(context);
    const parsed = decideSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid decide payload.", details: parsed.error.issues },
        400,
      );
    }
    const { actorId } = verifiedActor(context);
    const companyId = verifiedCompanyId(context);
    const serviceDeps: BookingServiceDeps = createBookingDeps(catalog);
    try {
      const outcome = decideBooking(serviceDeps, store, {
        approvalId: parsed.data.approvalId,
        decision: parsed.data.decision as BookingDecision,
        companyId,
        actorId,
      });
      return context.json({ outcome });
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        bookingErrorHttpStatus(error),
      );
    }
  });

  return router;
}

export type { BookingRouteDeps };
