/**
 * F108 Service booking connector — provider capability registry.
 *
 * The registry lists only configured, authorized providers. Each entry states the regions it
 * genuinely serves: a Singapore provider does NOT implicitly serve Malaysia, and a region with no
 * authorized provider is unavailable rather than assumed reachable.
 *
 * Capability discovery is not authorization: listing a provider does not grant a call against it.
 */

import type {
  BookingCapabilityDescriptor,
  BookingCostTier,
  BookingOperation,
  BookingProvider,
  BookingReadiness,
  BookingRegion,
} from "./types";

/** Singapore provider: serves Singapore only. */
export const PROVIDER_SINGAPORE: BookingProvider = Object.freeze({
  id: "booking-sg",
  name: "Singapore Service Booking",
  platform: "singapore-booking.example",
  kind: "singapore",
  supportedRegions: Object.freeze(["SG"]),
  supportedOperations: Object.freeze([
    "services",
    "areas",
    "slots",
    "quote",
    "request",
    "cancel",
    "move",
    "status",
  ] as const) as readonly BookingOperation[],
  readiness: "ready",
  dataResidency: Object.freeze(["SG"]),
  costTier: "standard",
});

/** Malaysia provider: serves Malaysia only. */
export const PROVIDER_MALAYSIA: BookingProvider = Object.freeze({
  id: "booking-my",
  name: "Malaysia Service Booking",
  platform: "malaysia-booking.example",
  kind: "malaysia",
  supportedRegions: Object.freeze(["MY"]),
  supportedOperations: Object.freeze([
    "services",
    "areas",
    "slots",
    "quote",
    "request",
    "cancel",
    "move",
    "status",
  ] as const) as readonly BookingOperation[],
  readiness: "ready",
  dataResidency: Object.freeze(["MY"]),
  costTier: "standard",
});

/** All configured providers, frozen. */
export const SUPPORTED_PROVIDERS: readonly BookingProvider[] = Object.freeze([
  PROVIDER_SINGAPORE,
  PROVIDER_MALAYSIA,
]);

const BY_ID = new Map(
  SUPPORTED_PROVIDERS.map((provider) => [provider.id, provider]),
);

/** Providers keyed by the regions they serve, for region → provider lookup. */
const PROVIDERS_BY_REGION = new Map<BookingRegion, BookingProvider[]>();
for (const provider of SUPPORTED_PROVIDERS) {
  for (const region of provider.supportedRegions) {
    const list = PROVIDERS_BY_REGION.get(region) ?? [];
    list.push(provider);
    PROVIDERS_BY_REGION.set(region, list);
  }
}

/** The full set of regions any authorized provider serves. */
export const SUPPORTED_REGIONS: readonly BookingRegion[] = Object.freeze([
  ...PROVIDERS_BY_REGION.keys(),
]);

/** Resolve a provider by stable id. */
export function providerById(id: string): BookingProvider | null {
  return BY_ID.get(id) ?? null;
}

/** Resolve the providers authorized to serve a region. Empty when none. */
export function providersForRegion(
  region: BookingRegion,
): readonly BookingProvider[] {
  return PROVIDERS_BY_REGION.get(region) ?? [];
}

/** Resolve the single ready provider for a region, or null when no provider serves it. */
export function providerForRegion(
  region: BookingRegion,
): BookingProvider | null {
  const providers = providersForRegion(region).filter(
    (provider) => provider.readiness === "ready",
  );
  if (providers.length === 0) return null;
  return providers[0];
}

/** Whether a region has at least one ready, authorized provider. */
export function isRegionAvailable(region: BookingRegion): boolean {
  return providerForRegion(region) !== null;
}

/** The canonical capability descriptor for discovery. Discovery is not authorization. */
export const BOOKING_CAPABILITY: BookingCapabilityDescriptor = Object.freeze({
  id: "service-booking",
  kind: "service-booking",
  version: "1.0.0",
  platform: "openbot",
  supportedOperations: Object.freeze([
    "services",
    "areas",
    "slots",
    "quote",
    "request",
    "cancel",
    "move",
    "status",
  ]) as readonly BookingOperation[],
  requiredGrants: Object.freeze(["booking:read", "booking:write"]),
  readiness: "ready",
  dataResidency: Object.freeze(["SG", "MY"]),
  costTier: "standard",
  providers: SUPPORTED_PROVIDERS,
});
