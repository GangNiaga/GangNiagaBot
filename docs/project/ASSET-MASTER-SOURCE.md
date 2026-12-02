# THE GANG — original master recovery

Date: 2026-12-02. The original lineup from the approved concept conversation has been recovered in the ChatGPT artifact workspace. It has been inspected visually and byte-compared with the original Brand Kit archive entry.

- Original filename: the_gang_pixel_streetwear_lineup.png
- Brand kit entry: GANGNIAGA_Brand_Kit_v1.0.zip / assets/the-gang-series-001-master.png
- Canvas & actual container format: 1122 x 1402 lossless WebP (`RIFF/WEBP/VP8L`, named `.png` in original Brand Kit); 1,336,890 bytes
- SHA-256: ca7b169651ead1c53f7fcfbfd4841b812ee2a64ff22965c561769da5a8bf54ff
- Actual roles in original: THE BOSS, THE OPERATOR, THE BROKER, THE ENGINEER, THE ARCHIVIST, THE RUNNER.
- Local archival path (installed & SHA-256 verified on NIAGA-HUB, 2026-12-02): `docs/project/assets/the-gang-series-001-master.png`.
- High-resolution per-character RGBA PNG masters (source archive from `THE_GANG_Living_Agent_Assets_v0.1.zip`): `docs/project/assets/living-masters/{boss,operator,broker,engineer,archivist,runner}-master.png` (~308–340 x 548–576 RGBA).
- Installed working pilot: `app/src/assets/brand/pixel/living/boss-working.png` updated with RGBA `20e718d6...` (1152 x 208), replacing the prior blank white palette placeholder (`86f71cd6...`).
- Preview reference only: `docs/project/assets/references/THE_BOSS_Working_Preview.gif` (12-frame 358 x 347 GIF89a; reference only, does not alter the 8x9 Petdex contract).

Use the original byte-identical source; do not upscale thumbnails, redraw characters, or claim the master sheet is an animation atlas. The companion import utility (`scripts/import-the-gang-master.py`) verifies exact SHA-256, byte size, PNG or WebP VP8L header dimensions (`1122 x 1402`), and non-overwrite policy. Full six-character 8x9 atlases (342 active frames) remain pending.

Local import command (only after the exact recovery ZIP is available): `python scripts/import-the-gang-master.py <path-to-THE_GANG_Original_Master_Recovery.zip>`. The importer never overwrites different artwork or changes board/acceptance.
