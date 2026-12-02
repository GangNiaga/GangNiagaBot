# Evidence receipt — MBS-01.4 / F109 — Unsupported platform add-on assessment

Date: 2026-11-27
Card: MBS-01.4 — F109 ? Unsupported platform add-on assessment
Feature registry: `docs/project/feature-registry.json` F109 (`classification: conditional`, `status: unverified`, `owningCard: MBS-01.4`, `delivery: delta-only`)
Reference: `docs/project/reference/manus-studio-v2.1.5/RESEARCH.md` ?7.6 — "12 unsupported Windows add-ons"
Reference: `docs/project/reference/manus-studio-v2.1.5/LICENSE-REVIEW.md` — license/provider/privacy review required before implementation

## Files changed

| Path | Role |
|---|---|
| `server/src/plugins/unsupported-addons.ts` | New: assessed-unsupported add-on registry, lookup functions, `assertNoAutomaticInstall` enforcement surface |
| `server/tests/unsupported-addons.test.ts` | New: unit tests — positive and denied/failure cases |
| `docs/project/evidence/mbs-01-4-f109-unsupported-addon-assessment-2026-11-27.md` | This receipt |

No existing files were modified. No backends duplicated; no security boundaries weakened. The existing `unsupported` connection-kind pattern in `server/src/plugins/plugin-store/model.ts` (`schemeFor` returns `null` for `"unsupported"`), `composio-vendor.ts` (`connectionOf`), `route-groups/composio-apps.ts` (enable refusal) and `composio-client/directory.ts` (`ensureAuthConfig` refusal) remains unchanged and is reused where it already applies. This module adds only the F109 assessment surface for the twelve report-named Manus add-ons.

## Files inspected

- `docs/project/feature-registry.json` — F109 record (acceptance, owning card, delivery)
- `docs/project/reference/manus-studio-v2.1.5/RESEARCH.md` — the twelve unsupported Windows add-on IDs
- `docs/project/reference/manus-studio-v2.1.5/LICENSE-REVIEW.md` — provider/license/privacy review obligations
- `server/src/plugins/plugin-store/model.ts` — `schemeFor`, `BrokerConnection`, existing `unsupported` kind handling
- `server/src/plugins/composio-vendor.ts` — `connectionOf` derivation of `unsupported` with reason
- `server/src/plugins/route-groups/composio-apps.ts` — enable-path refusal of `unsupported` apps
- `server/src/plugins/composio-client/directory.ts` — `ensureAuthConfig` refusal of `unsupported` connections
- `server/tests/customers-service.test.ts`, `server/tests/plugins-page-provider.test.ts`, `server/tests/tenant-package-plugins.test.ts` — existing test conventions (bun:test)

## Acceptance criteria satisfied

**Individually assess nine health/fitness and three finance/marketplace add-ons as outside installed Windows capability.**

Twelve report-named add-ons, each individually assessed:

| # | Add-on id | Category |
|---|---|---|
| 1 | `manus-google-health` | health-fitness |
| 2 | `manus-oura` | health-fitness |
| 3 | `manus-peloton` | health-fitness |
| 4 | `manus-polar` | health-fitness |
| 5 | `manus-trainingpeaks` | health-fitness |
| 6 | `manus-withings` | health-fitness |
| 7 | `manus-myfitnesspal` | health-fitness |
| 8 | `manus-cronometer` | health-fitness |
| 9 | `manus-clue` | health-fitness |
| 10 | `manus-plaid` | finance-marketplace |
| 11 | `manus-agents-payment` | finance-marketplace |
| 12 | `manus-carousell` | finance-marketplace |

**Document consent, geography, provider/license, privacy, risk and owner disposition.**

Per-add-on dispositions are recorded in `server/src/plugins/unsupported-addons.ts` (`AddOnDisposition` type) with non-empty `consent`, `geography`, `providerLicense`, `privacy`, `risk` and `ownerDisposition` fields for every entry. Provider names are inferred from the add-on id and flagged as inferred; license terms are explicitly marked not-reviewed per `LICENSE-REVIEW.md`. No proprietary external code is copied.

**No automatic install, sensitive data collection or readiness claim.**

Every disposition carries `installed: false`, `automaticInstall: false`, `sensitiveDataCollection: false`, `readinessClaim: null` as type-level literals, so these cannot be true for any entry. `assertNoAutomaticInstall(id)` throws `UnsupportedAddOnError` for any assessed add-on id and is a no-op for unknown ids — an enforcement surface for any install/enable path.

## Source/license/readiness and independent evidence

- Source: type-strict TypeScript module (`strict: true`, no `any`, no unsafe casts) in the existing `server/src/plugins` surface; no new backend, no duplication of existing services.
- License: no vendor API account connected, no paid service enabled, no proprietary code copied; provider/license review flagged as pending per `LICENSE-REVIEW.md`.
- Readiness: `readinessClaim: null` on every entry; no readiness claim is made for any add-on.
- Independent evidence: assessment is anchored to the report's named add-on IDs only; the report is reference only and not proof of installed functionality.

## Test coverage

`server/tests/unsupported-addons.test.ts` (bun:test):

Positive:
- all twelve reported add-on ids are recognised as unsupported (`isUnsupportedWindowsAddOn` true, `addOnDisposition` non-null)
- nine health/fitness and three finance/marketplace, each with the correct category
- every disposition has `installed: false`, `automaticInstall: false`, `sensitiveDataCollection: false`, `readinessClaim: null`, and non-empty consent/geography/providerLicense/privacy/risk/ownerDisposition

Denied / failure:
- an unknown id (`manus-does-not-exist`) is not unsupported and returns no disposition in either category
- `assertNoAutomaticInstall` throws `UnsupportedAddOnError` naming the disposition for every assessed add-on id
- `assertNoAutomaticInstall` does not throw for an unknown id
- no readiness claim is made for any assessed add-on

## Verdict

F109 acceptance satisfied: twelve add-ons individually assessed as outside installed Windows capability, with consent, geography, provider/license, privacy, risk and owner disposition documented; no automatic install, no sensitive data collection, no readiness claim; existing behavior unchanged and covered by existing tests; deterministic tests run by coordinator.
