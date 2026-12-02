# FIX-05.4 Chart locale evidence

Verified 2026-11-23 on `feat/GN-FIX-05-4-gallery-locale`, base `92e0037062505ec6b694c57017bef9f214c65182`.

The tests verify the compact figure when the chart overflows, the exact value in the screen-reader text and tooltip, and the visible exact figure with no compact rendering when the chart fits.

| Check | Result |
| --- | --- |
| Original suite on Bun's default en-GB | 8 passed, 1 failed, 18 assertions. The test expected 15K and received 15k. |
| Partial patch with synthetic de-DE | 8 passed, 1 failed, 19 assertions. The screen-reader lookup expected 14,808 and the locale rendered 14.808. |
| Final suite on Bun's default en-GB | 9 passed, 0 failed, 21 assertions. |
| Final suite with synthetic en-US and de-DE | Each 9 passed, 0 failed, 21 assertions. |
| Installed Biome and Git whitespace | Both exit 0. |
| Independent Kilo Code review | APPROVE, session `ses_df6fdeb64ffekDWWFRwM9njAXG`. |

```powershell
bun --no-env-file test app/tests/gallery-streaming.test.tsx
./node_modules/.bin/biome.exe check app/tests/gallery-streaming.test.tsx
git diff --check
```

The two synthetic locale runs used an isolated Bun test process with a temporary preload that supplied the selected default to `Intl.NumberFormat` and `Number.prototype.toLocaleString`. The application and machine locale were untouched. The reviewer noted the tests intentionally use the same resolved default locale as the chart. The final test SHA-256 is `FB274C8CB6F168AF3F6AB139E96AA6CD6F2DEC5F449F54A7068D8AE0E6DE31EF`. This receipt covers the focused unit/render test.
