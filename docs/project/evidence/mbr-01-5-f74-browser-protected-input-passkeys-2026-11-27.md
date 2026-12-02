# Evidence receipt — MBR-01.5 — F74 — Browser protected input and passkeys
Status: IMPLEMENTED
Evidence type: OBSERVED_SOURCE / NEW_TEST
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MBR-01-5`
Feature ID: F74

## Scope
Implemented the missing F74 acceptance behavior without duplicating existing backends or weakening security boundaries:
- Protected input (opaque secret handles, origin-scoped fill, no reveal via DOM/AX/evaluate/logs) already existed and is owned by the `server/src/passwords` service — verified present and tested, no source change required.
- Passkey ceremony (user-approved, official WebAuthn APIs, safe failure, no key extraction) was missing and is now implemented.

## Files added
- `server/src/passwords/passkeys.ts` — passkey service: challenge issuance, credential registration, ES256-P256 assertion verification, origin-scoped storage, sign-counter replay protection, safe-failure refusals, public-key-only storage.
- `server/src/passwords/passkeys-routes.ts` — `GET /api/passkeys/challenge`, `POST /api/passkeys/register`, `POST /api/passkeys/authenticate`, `GET /api/passkeys`, all behind `requireUser`; errors are refusals, never 500 leak.
- `server/tests/passkeys.test.ts` — deterministic tests using real `crypto.subtle` ES256-P256 keys: positive registration + authentication, and denied/failure cases (wrong origin, unknown credential, tampered signature, user-not-present, challenge mismatch/reuse, client-data origin/challenge mismatch, replayed sign counter, invalid origin).

## Files edited
- `server/src/app.ts` — imported `createPasskeyRoutes` / `PasskeyService`, added `passkeys?: PasskeyService` to the `coworker` type, mounted `/api/passkeys` when present.
- `server/src/index.ts` — imported `createPasskeyService`, constructs `passkeysService`, spreads it into the `coworker` object when present.

## How each acceptance item is satisfied
- Opaque secret handles with origin-scoped fill: existing `server/src/passwords/service.ts` stores saved logins as `id`/`username` with an encrypted password (`encryptedPassword`) that is never returned; `useSaved` refuses `login.origin !== request.origin`, and `originOf` validates the website. Verified by `server/tests/passwords-sign-in.test.ts` and `server/tests/passwords-store.integration.test.ts`. No source delta required.
- No reveal via DOM/AX/evaluate/logs: secrets are never in route responses, audit payloads, or logs; `server/src/passwords/service.ts` scrubs values from errors/outcomes (`scrub`), and `SavedLoginView` omits `encryptedPassword`/`ownerUserId`. Masking of typed secrets in the page is handled by `agent-computer/src/secret-masking.ts` (`SENSITIVE_FIELD_SELECTOR`, `HIDDEN_FIELD_SELECTOR`, `markElementSecret`), tested by `agent-computer/tests/sign-in.test.ts`.
- User-approved passkey ceremony using official APIs: `authenticate` requires the authenticator-data user-present flag (bit 0) before verifying the signature, and the client data must be a `webauthn.get` ceremony whose `challenge` and `origin` match a fresh, single-use server-issued challenge. The browser performs `navigator.credentials.get()`; the server only verifies.
- Safe failure: every service method catches its own errors and throws `PasskeyRefusedError` with an HTTP status; routes convert refusals to JSON and anything unexpected to a fixed 500 line without echoing internals; a failed audit row never fails a ceremony.
- No key extraction: only the public key JWK (`kty: EC, crv: P-256, x, y`) is stored; responses never carry the public key material (`PasskeyView` omits it), and the private key never enters the server.

## Deterministic verification
- `server/tests/passkeys.test.ts` builds real WebAuthn assertions with `crypto.subtle.generateKey`/`sign`/`verify` and asserts pass (positive) and 400/403/404/409 (denied/failure). `server/tests/` is deliberately not type-checked by `server/tsconfig.json` (`include` covers `src` only).
- `server/src/passkeys.ts` and `server/src/passwords/passkeys-routes.ts` are within `src` and follow the existing strict-TS patterns (`crypto.subtle` as used by `server/src/credentials.ts`, Hono `onError` refusal pattern as used by `server/src/passwords/routes.ts`).

## What this does not prove
- A live browser performing `navigator.credentials.create()/get()` with a real authenticator (requires a platform authenticator / security key).
- Independent cross-model review (coordinator-run).

Reviewer / date: self-implemented, 2026-11-27.
