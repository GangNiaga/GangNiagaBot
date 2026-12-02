# FIX-05.3 OpenDots wordmark evidence

Verified 2026-11-23 at base `92e0037062505ec6b694c57017bef9f214c65182`, branch `feat/GN-FIX-05-3-opendots-wordmark`.

The test asserts the exact configured wordmark. OpenBot and OpenBot for Business append the trademark symbol. Custom deployment names appear verbatim. The accessible home link name and the skin name exclusions are also checked.

| Check | Result |
| --- | --- |
| Original test with GangNiagaBot | 23 passed, 1 failed, 115 assertions. It expected GangNiagaBot™ and the component displayed GangNiagaBot. |
| Final suite with GangNiagaBot | 24 passed, 0 failed, 121 assertions. |
| Focused wordmark test with OpenBot | 1 passed, 0 failed, 7 assertions. |
| Focused wordmark test with OpenBot for Business | 1 passed, 0 failed, 7 assertions. |
| Installed Biome and Git whitespace | Both exit 0. |
| Independent Kilo Code review | APPROVE, session `ses_df702e5cdffeL71QrjIaRqIW7m`. |

```powershell
bun --no-env-file test app/tests/skins-opendots-frame.test.tsx
bun --no-env-file test app/tests/skins-opendots-frame.test.tsx --test-name-pattern 'the frame names the product'
./node_modules/.bin/biome.exe check app/tests/skins-opendots-frame.test.tsx
git diff --check
```

The alternate brands used the worktree's ignored generated application configuration. It was restored to SHA-256 `B78B16DEA536CA133F67D096018B83FAA83738573724886FAC6CC1C39F3F5EA1`. The final test SHA-256 is `B631F6786E103D10179C7FD9E9E25F6BA085E213EBBB8113D9B75C376502DD16`. Evidence covers the focused UI suite with installed dependency junctions and test doubles.
