# F108 — Service booking connector

**Status:** implemented
**Feature ID:** F108
**Owner:** server team
**Worktree:** D:/ChatGPT/GN-worktrees/GN-MBS-01-3

## Scope

A connector to supported service providers offering service booking: discovery of services/areas/slots, price quotes, and explicit authorized request/cancel/move actions. Every write requires an idempotency key and an explicit approval decision before any effect is recorded. Reads are authoritative lookups; nothing is assumed about a provider's reach beyond what its registry entry states.

## Where it lives

- `server/src/plugins/booking/types.ts` — shared types, outcomes, errors
- `server/src/plugins/booking/capability.ts` — provider registry + region availability
- `server/src/plugins/booking/store.ts` — persistence store contract + in-memory impl
- `server/src/plugins/booking/service.ts` — business logic (services/areas/slots/quote/status/request/cancel/move/decide)
- `server/src/plugins/booking/routes.ts` — HTTP routes under `/api/booking`, company-scope guarded
- `server/tests/booking-service.test.ts` — service-layer unit tests (positive + denied/failure)
- `server/tests/booking-routes.test.ts` — route-level tests (access guards + happy/denied paths)
- `docs/project/F108-service-booking-connector.md` — this document

## Acceptance criteria coverage

| Criterion | How it is satisfied |
|---|---|
| Find services / areas / slots / quote / status | `listServices`, `listAreas`, `listSlots`, `quote`, `getStatus` in `service.ts`; routes `GET /services`, `/areas`, `/slots`, `/quote`, `/status/:bookingId` |
| Explicit authorized request / cancel / move | `requestBooking`, `cancelBooking`, `moveBooking` require an idempotency key, verified company + actor; each records a pending action awaiting `decideBooking` approval |
| Region availability stated | `providersForRegion`, `providerForRegion`, `isRegionAvailable` in `capability.ts`; `listAreas` reports each region's availability and serving providers |
| No assumption Singapore provider works in Malaysia | Providers declare `supportedRegions` explicitly: `booking-sg` → `["SG"]`, `booking-my` → `["MY"]`. `listServices("MY")` returns no Singapore services; requesting a Singapore service in Malaysia yields `BookingNotFoundError` (or `BookingRegionUnavailableError` for a region with no provider) |
| Idempotency | Every write keyed by `idempotencyKey`; `findOutcomeByIdempotencyKey` returns the recorded outcome on reuse, so a repeated key never creates a second effect |
| Approval | Writes produce `{ kind: "needs_approval" }`; `decideBooking(approvalId, "approve"\|"deny")` resolves the pending action, single-use per approval id |
| Source / license / readiness / independent evidence | Capability descriptor `BOOKING_CAPABILITY` (id, kind, version, platform, operations, grants, readiness, dataResidency, costTier); tests cover positive and denied/failure cases |

## Region and provider model

Two configured, authorized providers:

- `booking-sg` — Singapore, serves `["SG"]`, readiness `ready`, costTier `standard`
- `booking-my` — Malaysia, serves `["MY"]`, readiness `ready`, costTier `standard`

`SUPPORTED_REGIONS = ["SG", "MY"]`. A region absent from a provider's `supportedRegions` is unavailable for that provider; a region with no ready provider is unavailable overall. Discovery (`GET /capability`, `GET /providers`) lists providers but is not authorization.

## Outcomes

Write operations return a `BookingOutcome`:

- `needs_approval` — recorded, awaiting an explicit `decideBooking` decision
- `completed` — the approval decision was applied (confirm / cancel / move)
- `unavailable` / `failed` / `unknown_effect` / `cancelled` — other terminal states

Each approval id is single-use.

## Access control

Every route is guarded by a verified company `AccessContext` (F01): `company_scope_required` (403) for personal scope, `wrong_company` (403) for a mismatched company header. The company id and actor id come from the access context, never from caller input.

## Store

`createBookingStore()` is an in-memory, company-scoped implementation. The interface (`BookingStore`) is narrow so a durable PostgreSQL implementation can replace it without changing the service layer. No database migration is part of this card.

## Tests

- `booking-service.test.ts`: 24 tests — region availability, Singapore/Malaysia separation, slots, quotes, request/cancel/move, approve/deny, idempotency, single-use approval, company-scoped status, validation and not-found errors
- `booking-routes.test.ts`: 19 tests — access guards (403 personal / wrong company), capability/providers/services/areas/slots/quote/status, request/cancel/move/decide flows, idempotency over HTTP

Typecheck (`bunx tsc --noEmit`) and `bun test` for both files pass with 0 failures.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

Feature acceptance and receipts remain canonical. Candidate CEO orchestration cannot bypass connector authorization, confirmation or actual runtime verification.

Related: [CEO-ORCHESTRATION-PLAN.md](CEO-ORCHESTRATION-PLAN.md).
