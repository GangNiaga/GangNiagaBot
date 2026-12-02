# Evidence Receipt — PIX-02 — Six Complete Reviewed Petdex Sprite Atlases (342 Active Frames)

- **Card ID:** `PIX-02`
- **Date:** `2026-12-03 02:41 MYT`
- **Integration Branch / Base Revision:** `feat/reconcile-wave1-4-20261202` at `ffc731c3b5a50ea8805463162971f7f30610636b`
- **Generator:** `scripts/build-living-atlases.py` (deterministic Pillow RGBA derivation strictly from verified `docs/project/assets/living-masters/{id}-master.png` + owner-approved `boss-working.png` in Row 7 for `boss`; zero procedural body synthesis, zero paid APIs)
- **Owner Visual QA:** **EXPLICITLY APPROVED by Owner** on `2026-12-03T02:40:56+08:00` via Visual QA contact sheet (`Master + all 9 Petdex rows` for all 6 characters).

## 1. Verified Atlas Inventory (`1536 × 1872`, 8-bit RGBA, 8×9 Grid, 57 Active Frames Each = 342 Total)

| Character | Atlas Path | Active Frames | Bytes | SHA-256 | Source Master |
| --- | --- | ---: | ---: | --- | --- |
| `boss` | `app/src/assets/brand/pixel/living/boss-atlas.png` | 57 | 1,380,662 | `3f47d520a95ec05ad690155a76327d56ae130e4669278747fa4223ccda8ec41a` | `docs/project/assets/living-masters/boss-master.png` + `boss-working.png` |
| `operator` | `app/src/assets/brand/pixel/living/operator-atlas.png` | 57 | 1,365,258 | `0f44dc181a72a82e0be0f4e7abdd842959a8bf1891ee9efcf10e06713d9f7ebf` | `docs/project/assets/living-masters/operator-master.png` |
| `broker` | `app/src/assets/brand/pixel/living/broker-atlas.png` | 57 | 1,298,933 | `ddb8446ccb971ff5a8bcdd765baf3b6b3678b81c716a85300c8ad2f900d8cbe1` | `docs/project/assets/living-masters/broker-master.png` |
| `engineer` | `app/src/assets/brand/pixel/living/engineer-atlas.png` | 57 | 1,443,837 | `ad3613c500fb8fb483ed9a7e02308456f46b8226048c9e9e8e14ca92f0a81d61` | `docs/project/assets/living-masters/engineer-master.png` |
| `archivist` | `app/src/assets/brand/pixel/living/archivist-atlas.png` | 57 | 1,300,910 | `1becd8f3f2625c3565d3fadbdab198abd807b833d76271405b61e6cf4864a615` | `docs/project/assets/living-masters/archivist-master.png` |
| `runner` | `app/src/assets/brand/pixel/living/runner-atlas.png` | 57 | 1,345,062 | `b6425d904ac060f0df4c6ee5156935761bb508778ac89535916af772de9f0eac` | `docs/project/assets/living-masters/runner-master.png` |

## 2. Deterministic Verification Results

- `bun --no-env-file test app/tests/living-agent-atlas.test.ts app/tests/living-agent-state.test.ts`: **`RC=0` — 10 pass, 0 fail, 83 `expect()` calls** (validates exact `1536×1872` dimensions, 8-bit RGBA `colorType=6`, 6 distinct SHA-256 hashes, 9-row Petdex contract `[6, 8, 8, 4, 5, 8, 6, 6, 6]`, fail-closed invalid/paused dimensions, and `prefers-reduced-motion: reduce` CSS rule).
- `bun --no-env-file x biome check app/tests/living-agent-atlas.test.ts`: **`RC=0`**.
- Trailing unused cells in rows with fewer than 8 frames verified 100% transparent (`getbbox() is None`) during build.

## 3. Scope Boundaries
- Validated static asset contract, Petdex layout math, reduced-motion CSS, and Owner Visual QA contact sheet. Live browser frame playback is verified downstream under `LIVE-02` and `LIVE-03`.
