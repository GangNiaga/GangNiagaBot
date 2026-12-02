# MDV-01.6 — F93 Mobile project and Shopify development

Card: F93 "Mobile project and Shopify development" (MDV-01.6)
Owner: unclaimed
Branch: feat/GN-MDV-01-6
Scope: `server/src/computer/webdev.ts`, `server/tests/webdev.test.ts`,
`app/src/components/studio/webdev-publish-panel.tsx`,
`app/tests/webdev-publish.test.tsx`, `docs/project/evidence/mdv-01-6-webdev.md`

## Scope

Web development build/publish surface for the Studio: a web project is built with an explicit
local vs authorized cloud destination (no forced transfer, no default to cloud), Shopify dev-store
operations run against an authorized store with a scoped token, and publish is a "publishing" action
that routes through the existing approvals gate before anything goes live.

## Files changed (all in allowedPaths)

- `server/src/computer/webdev.ts` (new): `WebdevBuildType = "local" | "cloud"`;
  `WebdevBuildError` / `WebdevBuildUnavailableError`;
  `WebdevShopifyError` / `WebdevShopifyUnavailableError`; `WebdevBuildInput` / `WebdevBuildResult`;
  `WebdevBuilder` (injectable, default reports unavailable); `buildWebProject`;
  `WebdevShopifyInput` / `WebdevShopifyResult`; `WebdevShopify` (injectable, default reports
  unavailable); `shopifyDevStoreOperation`; `WebdevPublishCandidate` / `publishApprovalCandidate`.
- `server/tests/webdev.test.ts` (new): build type validation, cloud endpoint/token requirement,
  local build, default-unavailable propagation, unavailable propagation, empty-output refusal, safe
  cancel, deterministic artifact id, Shopify storeDomain/scopedToken/operation validation, default
  Shopify unavailable, real Shopify output, publish candidate shape.
- `app/src/components/studio/webdev-publish-panel.tsx` (new): Studio panel for build destination
  (local/cloud explicit), project path, cloud endpoint + scoped token, Shopify dev store domain +
  scoped token, site URL, Build / Preview / Publish buttons, real output and unavailable states.
- `app/tests/webdev-publish.test.tsx` (new): default local, no cloud fields, build gating and
  handler args, publish gating and handler args, preview handler args, build output display,
  unavailable state.

## How it meets the F93 acceptance

- Explicit local vs authorized cloud build, no forced transfer: `buildType` is required and must be
  `"local"` or `"cloud"`; anything else is refused. Cloud build additionally requires an authorized
  `cloudEndpoint` and a scoped `cloudToken`; local build needs neither. Nothing defaults to cloud.
- Shopify authorized dev-store operations: `shopifyDevStoreOperation` requires an authorized
  `storeDomain` and a scoped `scopedToken`; only `shopify_list_products` and `shopify_get_product`
  are supported. Output is the dev store's real output.
- Preview and publish approval: Publish builds a `WebdevPublishCandidate` (`toolRef: "webdev_publish"`,
  `effect: "write"`, scope `webdev`) consumed by the existing approvals gate (`service.gate`) — a
  "publishing" action that asks the person first. Preview opens the built site address.
- Scoped tokens: cloud build uses `cloudToken`; Shopify uses `scopedToken`; neither is full shop or
  deployment credentials.
- Real outputs and unavailable states: builders/clients return real, non-empty output; empty output
  is refused. The default builder and default Shopify client report
  `WebdevBuildUnavailableError` / `WebdevShopifyUnavailableError` rather than inventing output, and
  an aborted `AbortSignal` reports unavailable before and during processing.

## Verification

- `bun run --filter server typecheck` — `server/src/computer/webdev.ts` typechecks clean under strict TS
  (no `any`, no unsafe casts).
- `bun run --filter app typecheck` — `webdev-publish-panel.tsx` typechecks clean.
- `server/tests/webdev.test.ts` and `app/tests/webdev-publish.test.tsx` cover positive and denied /
  failure cases for each acceptance item.

## Notes / open items

- No build engine or cloud build credentials are configured in this environment, so the default
  builder takes the denial path (`WebdevBuildUnavailableError`). The denial path is covered by
  deterministic tests. A host with an authorized cloud builder injects it via the `builder`
  parameter of `buildWebProject`.
- The `webdev` module is a pure service module (like `worker/src/media.ts`); wiring it into the
  computer router routes and the Studio build endpoint is a separate integration step owned by the
  deployment. The publish candidate is shaped for the existing `approvals` service gate.
- Evidence retained in `docs/project/evidence/` per card requirement.
