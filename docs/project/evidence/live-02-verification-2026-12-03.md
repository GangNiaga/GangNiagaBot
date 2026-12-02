# LIVE-02 Verification Receipt — Native Desktop Pet & Authorized Interactions

- **Date:** `2026-12-03 MYT`
- **Card:** `LIVE-02` (`Complete native Desktop Pet and authorized interactions`)
- **Branch / Base Revision:** `feat/reconcile-wave1-4-20261202` / `main` at `f0fe3310792ecad0e06534c0a84c9294247b0c83`
- **Live services touched:** None (isolated local unit & component tests only; no preview DB or live ports accessed)

## 1. Native Rust Module & Tauri IPC Wiring (`OBSERVED`)

- **Source module:** `desktop/src-tauri/src/desktop_pet.rs` (lines 1–283)
  - Strictly opt-in by default (`DesktopPetState::default()` sets `enabled: false`, `visible: false`, `character_id: "boss"`).
  - Persists only window geometry (`x`, `y`, `width`, `height`) and UI preferences (`enabled`, `visible`, `roaming`, `reduced_motion`, `character_id`) in `desktop-pet.json` — zero chat text, prompts, tokens, or private conversation fields.
  - Enforces idle-only roaming (`step_roam()` returns `Err(PetRoamBlockReason::*)` when disabled, hidden, roaming off, `reduced_motion`, `dragging`, `composer_open`, or `phase != "quiet"`).
  - Enforces safe screen work-area bounds (`clamp()` + finite `sanitize()`) and allowlist of 6 approved character IDs (`boss`, `operator`, `broker`, `engineer`, `archivist`, `runner`).
- **Tauri IPC registration:** `desktop/src-tauri/src/main.rs`
  - Module export at line 22 (`desktop_pet`).
  - Command handlers implemented at lines 6863–6989 (`desktop_pet_state`, `open_desktop_pet`, `hide_desktop_pet`, `close_desktop_pet`, `update_desktop_pet_bounds`, `set_desktop_pet_preferences`).
  - All 6 commands registered in `tauri::generate_handler![...]` at lines 10490–10495.
- **Native Rust unit test execution (`rustc --edition 2021 --test desktop/src-tauri/src/desktop_pet.rs` linked against `target/debug/deps/libserde-*.rlib` and `libserde_json-*.rlib`):**
  - `RC=0` — **`4 passed; 0 failed; 0 ignored`** (`0.01s`):
    - `tests::default_pet_is_opt_in_disabled_and_hidden` — `ok`
    - `tests::bounds_clamp_inside_work_area_and_reject_unknown_characters` — `ok`
    - `tests::roaming_only_moves_when_idle_and_unobstructed` — `ok`
    - `tests::persistence_round_trips_without_private_fields` — `ok`

## 2. Frontend Overlay & Authorized Interaction Tests (`OBSERVED`)

- **Command:** `bun --no-env-file test app/tests/desktop-pet-overlay.test.tsx app/tests/living-agent-state.test.ts app/tests/living-agent-atlas.test.ts`
- **Result:** `RC=0` — **`13 pass, 0 fail, 100 expect()`** across 3 files:
  - `app/tests/desktop-pet-overlay.test.tsx` (3/3 pass): verifies `canRoamNow` idle-only roaming (blocked during `working`, `reducedMotion`, `dragging`, `composerOpen`), explicit distinction between browser preview (`Browser preview only`) vs native Tauri runtime (`NATIVE` + IPC calls `update_desktop_pet_bounds`, `hide_desktop_pet`, `open_desktop_pet`), and unauthorized fail-closed behavior (`Not authorized`, disabled `Quick chat`, zero implicit chat dispatch).
  - `app/tests/living-agent-atlas.test.ts` (4/4 pass): verifies all 6 owner-approved `PIX-02` `1536×1872` RGBA atlases and `prefers-reduced-motion: reduce`.
  - `app/tests/living-agent-state.test.ts` (6/6 pass): verifies fail-closed status resolution on absent/stale/paused snapshots.
- **Lint/Format:** `bunx biome check app/src/components/desktop/desktop-pet-overlay.tsx app/tests/desktop-pet-overlay.test.tsx` — `RC=0` (Checked 2 files, 0 issues).

## 3. Honest Limitations & Deferred Release Scope (`NOT TESTED` / `FAILED` env ceiling)

- Full `cargo test --manifest-path desktop/src-tauri/Cargo.toml` compilation of the upstream `tauri v2.12.5` binary crate hit the workstation RAM ceiling (`0xc0000409` / `STATUS_STACK_BUFFER_OVERRUN` at ~92% host RAM utilization), and `CARGO_PROFILE_DEV_DEBUG=0` triggered a `rustc 1.97.1` internal compiler error on `-C strip=debuginfo` in third-party `parking_lot_core-0.9.12`. Native Rust tests for `desktop_pet.rs` were therefore compiled and executed directly via `rustc --test` against the workspace Cargo `serde`/`serde_json` artifacts.
- Interactive OS desktop window spawning (actual WebView2 transparent window drag/focus on Windows desktop), signed desktop installer bundling, and live authenticated chat submission remain gated under `REL-01` (release build, native signing, and owner runtime acceptance).
