# MOP-01.8 — F68 Utility cloud/local media processing

Card: MOP-01.8 (ready)
Feature: F68 "Utility cloud/local media processing"
Owner: unclaimed
Branch: feat/GN-MOP-01-8
Dependencies: MEX-02 (done), VCE-01.44 (done), PUB-01.59 (done)

## Scope

In-process worker capability to transcribe/analyze media, scoped to the worker process, with bounded uploads, explicit local/cloud data egress, resumable results keyed by a digest-derived artifact id, actual persisted artifacts with sha256 provenance, and safe cancel via AbortSignal. Reuses the existing Postgres `work_items` queue and claim/finish/release lifecycle as `media.transcribe` heavy jobs.

## Files changed (all in allowedPaths)

- `worker/src/media.ts` (new): `transcribeAudio`, `defaultMediaTranscriber`, `MediaTranscribeError`, `MediaTranscribeUnavailableError`, `MEDIA_TRANSCRIBE_JOB_KIND = "media.transcribe"`, `MAX_UPLOAD_BYTES`, `TranscribeInput`, `TranscribeResult`, `MediaTranscriber`, `MediaEgress`.
- `worker/src/index.ts` (edited): wired `media.transcribe` into `HEAVY_JOB_KINDS`, `HeavyJobResult`, `runHeavyJob`, and `recoverAbandonedLeases`.
- `worker/tests/media.test.ts` (new): egress validation, cloud audioUrl requirement, missing audio refusal, upload byte bound, mime type pass-through, local and cloud egress, artifact persistence and digest, deterministic/resumable artifact id, default-transcriber denial, unavailable propagation, empty-transcript refusal, safe cancel before processing.
- `worker/tests/status.test.ts` (edited): `recoverAbandonedLeases` now also expects `media.transcribe` among recoverable job kinds (coverage extended, not weakened).

## How it meets the F68 acceptance

- Local or authorized cloud transcription/analysis: `transcribeAudio` accepts `egress: "local" | "cloud"`; cloud egress requires an authorized `audioUrl`, local egress accepts inline `bytesBase64`. The injectable `MediaTranscriber` lets an authorized cloud provider be plugged in; the default reports unavailable rather than inventing text.
- Explicit data egress: `egress` is a required, validated input; unsupported values are refused; the egress is recorded in the result and provenance.
- Bounded uploads: `MAX_UPLOAD_BYTES` (25 MiB) ceiling on inline `bytesBase64`; empty and oversize uploads are refused before any processing.
- Resumable results: identical input yields a deterministic sha256-derived `artifactId`, so a result can be re-opened/re-exported by id without re-running; artifacts are persisted as JSON to `openbot-media-artifacts` under the OS temp dir.
- Actual artifacts and provenance: each run writes a JSON record with `digest`, `byteLength`, `mimeType`, `egress`, `transcript`, and `provenance { source, processedAt, bytes }`; the stored file bytes match the digest.
- Safe cancel: an `AbortSignal` is accepted and checked before and after transcription; an aborted signal throws `MediaTranscribeUnavailableError`.

## Verification

`bun --no-env-file test worker/tests/media.test.ts worker/tests/status.test.ts` — all cases pass, 0 skip.
`bun run --filter worker typecheck` — exit 0.
`biome lint --diagnostic-level=error` on new/changed worker files — exit 0.

## Notes / open items

- No transcription engine or cloud credentials are configured in this environment, so the default transcriber takes the denial path (`MediaTranscribeUnavailableError`). The denial path is covered by deterministic tests. A host with an authorized cloud transcriber can inject it via the `transcriber` parameter.
- `playwright-core` is not used here; no new dependency was added.
- License/provider review for any cloud transcription provider is pending owner disposition, consistent with the MEX-01 review rule.
- Evidence retained in `docs/project/evidence/` per card requirement.
