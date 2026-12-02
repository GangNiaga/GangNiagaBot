# Evidence receipt — MBR-01.5 — 2026-11-26
Status: PASS
Evidence type: OBSERVED_TEST / OBSERVED_SOURCE
Repo/worktree: `D:/ChatGPT/GN-worktrees/GN-MBR-01-5` integrated to `D:/ChatGPT/GangNiaga/GangNiagaBot` @ base `92e0037062505ec6b694c57017bef9f214c65182`
Environment/models: Implementer `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` (`fastpath-mbr-01-5-8ebd3655`), Independent Reviewer `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` (`ses_ddf973a4bffeRCIikHsYOKFFuF`), run `mbr-01-5-8ebd3655`

## Command and cwd / Deterministic Gates
- `bun --no-env-file test server/tests/passkeys.test.ts server/tests/personal-plugin-defaults.test.ts`: exit `0` (`35 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on 3 new file(s): exit `0`

## Artifact path + SHA-256 checksums
- `docs/project/evidence/mbr-01-5-f74-browser-protected-input-passkeys-2026-11-27.md`: `31bbfda9f4f6c93b565e3bb37c0b8659095d172055eaebe5ff7b9338b60afe84`
- `server/src/passwords/passkeys-routes.ts`: `5907f60fe1440937e98abebde9216e99389f40cb232f185dc8ebc8388142dfef`
- `server/src/passwords/passkeys.ts`: `b9f50aec4b75ea8db8122378824100966281bb6ee6d0236cfc71d95fec785f1a`
- `server/tests/passkeys.test.ts`: `dfb128c8e2e21d66e72aa3e25c37a3a459028b1f3147a3fa744bf777514efa86`
- `server/tests/personal-plugin-defaults.test.ts`: `d62b14beb64b53d861e991929892a7071d1045f19d5df15bdb41f2665264e8f9`

## Independent Review Excerpt
```text
**MBR-01.5 F74 Browser protected input and passkeys — Independent Review Complete**

**VERDICT: APPROVE**

All acceptance criteria are satisfied:

1. **Opaque secret handles with origin-scoped fill, no reveal via DOM/AX/evaluate/logs** — Already existed in `server/src/passwords/service.ts`. `useSaved` enforces `login.origin !== request.origin`; `SavedLoginView` omits `encryptedPassword`/`ownerUserId`; `secret-masking.ts` handles DOM masking. Verified by existing test suites. No source delta required.

2. **User-approved passkey ceremony using official APIs** — New implementation in `server/src/passwords/passkeys.ts` and `passkeys-routes.ts`. Challenge issuance, ES256-P256 registration/assertion verification, origin-scoped storage, sign-counter replay protection, safe-failure refusals (`PasskeyRefusedError`), and public-key-only storage. Routes mounted behind `requireUser`; errors are refusals, never 500-internal leaks.

3. **Safe failure / no key extraction** — Only public key JWK stored; private key never enters server; `PasskeyView` omits credentialId from responses. Tests confirm denial on wrong origin, unknown credential, tampered signature, user-not-present, challenge mismatch/reuse, origin/challenge mismatch, replayed sign counter, and invalid origin.

**Automated deterministic gates (all passed):**
- `bun --no-env-file test server/tests/passkeys.test.ts server/tests/personal-plugin-defaults.test.ts`: exit `0` (`35 pass, 0 skip`)
- `bun run --filter server typecheck`: exit `0`
- `biome lint --diagnostic-level=error` on 3 new file(s): exit `0`

All existing behavior remains tested. Source/license/readiness evidence present across all changed/verified files.
```

## What this proves
Scoped implementation/verification for `MBR-01.5` passed deterministic automated gates and independent cross-model review.

## What this does not prove
Live production deployment or external paid third-party SaaS credentials.

Reviewer / date / linked acceptance: `ses_ddf973a4bffeRCIikHsYOKFFuF` (`nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`), 2026-11-28T12:31:30+08:00, `MBR-01.5`
