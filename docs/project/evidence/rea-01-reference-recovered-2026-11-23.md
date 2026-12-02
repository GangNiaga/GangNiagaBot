# REA-01: Reference Recovered Metadata Receipt
**Date**: 2026-11-23  
**Session**: ses_df723888affe46RNt0yHLq7SmP (Kilo, read-only)  
**Scope**: Metadata-only receipt; no source modifications, no board touches, no inference.

---

## 1. Version Identity
- **Version**: `0.73.0`
- **Verified Date**: `2026-11-23`
- **Official Release**: https://github.com/nightly-labs/openbot/releases/tag/v0.73.0

## 2. Publisher & Reference Digests
| Artifact | SHA-256 |
|---|---|
| Installer | `a14b4343b17e0d21dd3ca7b88e9e90b6f4cb6245b01a08a207eb9adb51af52cf` |
| ASAR Archive | `033a2c9f83489ede4e22d0d520a49c891d5080d4a74ebd5d5d0bc09994571361` |

### Member SHA-256 Digests (5 members)
- `out/main/chunks/download-url-Dzi6CQzl.js` → `c1ffa323d8afbe9b480e7eec2c59cae6ab0b3cc86035cbc19313730146be70e9`
- `out/renderer/assets/index-4URayQ61.js` → `ef5d0a166c2c235a3d07537a4039d4685af9b75b26297f65e35b81c93598fbc7`
- `out/preload/index.cjs` → `ca10c4da17ae29a6df412bf4a7dac9d6833c49da33b06995fa2f783421a202ef`
- `out/main/index.js` → `c284e75ac0e878ae41787e8dce15714eca41b91dc401bc2124c472e4022f2769`
- `out/main/voice-transcription-host.js` → `bc7026e602a43bee7fdac220a54dd347512c4f74802029cc23aa9c3efc14bd5a`

## 3. Aggregate Counts
- **Total Members Verified**: 5
- **Total Bytes Across Members**: 41,925,360
- **Member Summary Statistics** (from `reference-summary.json`):
  - `topLevelStatements`: 21,593 combined
  - `nodes`: 3,208,887 combined
  - `calls`: 237,394 combined
  - `distinctLiteralModuleRefs`: 154
  - `relativeModuleRefs`: 154

## 4. Earlier Cache Member Equality
All 5 members have `priorCacheMatches: true` in `member-provenance.json`, confirming:
- Each member's cached prior state matches the verified reference.
- No cache drift or stale-entry divergence detected.
- Integrity check: `declaredIntegrityChecked: true` for all members.

## 5. Stated Limitations
- Static syntax and literal archive membership only. No launched app, auth/data flows, feature parity or dynamic semantics established.
- Current installed OpenBot v0.76.1 was excluded from this verification scope.
- Scratch analysis parsed each selected member under 1024 MiB / 45 seconds.

---
*End of receipt. This file is read-only and independently approved by Kilo session ses_df723888affe46RNt0yHLq7SmP.*