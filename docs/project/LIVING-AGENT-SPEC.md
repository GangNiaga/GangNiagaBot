# Living Agent — technical and acceptance specification

**Review-branch boundary:** approved product intent and historical local observations. This docs-only branch does not include the local runtime/brand implementation or original master bytes. Verify source and asset paths against the actual checkout; missing code is not accepted or permission to substitute. No new task is accepted by this draft.

Date: 2026-12-02. See [current concept](CURRENT-PRODUCT-CONCEPT.md), [ADR 0007](adr/0007-niaga-pixel-identity.md), handoff (`handoffs/LIVING-AGENT-IMPLEMENTATION-20261130.md`, local/reference path; not included in this draft), evidence (`evidence/direct-implementation-2026-12-01.md`, local/reference path; not included in this draft). Clarifies approved scope, not new queue or waiver.

## Sprite contract
Transparent 1536x1872 atlas; 8 columns, 9 rows, 192x208 per cell. Canonical state controller (`../../app/src/lib/living-agent-state.ts`, local/reference path; not included in this draft) and atlas helper (`../../app/src/lib/living-agent-atlas.ts`, local/reference path; not included in this draft). Each row uses active frame count; unused cells never displayed. Existing six-frame loop nominally 1100ms; other rows scaled by frame count. Verify actual size and reduced motion.

| Row (zero-based) | Petdex state | Active frames |
| --- | --- | ---: |
| 0 | idle | 6 |
| 1 | running-right | 8 |
| 2 | running-left | 8 |
| 3 | waving | 4 |
| 4 | jumping | 5 |
| 5 | failed | 8 |
| 6 | waiting | 6 |
| 7 | running (working/handoff) | 6 |
| 8 | review | 6 |

Current mapping: quiet to idle, working/handoff to row 7, approval/waiting to row 6, failure to row 5, review to row 8; unknown/paused do not animate. Locomotion, greeting and completion reactions are presentation, not execution or proof of completion. Artwork follows [character bible](THE-GANG-CHARACTER-BIBLE.md).

## Runtime contract
Reuse authenticated [activity route](../../server/src/agents/lifecycle-routes.ts), [agent resolver](../../server/src/agents/agent-resolver.ts), runtime observer (`../../server/src/agents/runtime-activity.ts`, local/reference path; not included in this draft), renderer (`../../app/src/components/agents/living-gang.tsx`, local/reference path; not included in this draft). Successful snapshots expire after 35 seconds; errors or paused fetch are unavailable. Current source precedence: unavailable, paused, approval, waiting/input, positive runtime start, tracked work, tracked handoff, failure, needs input, ready/review, quiet. Quiet means no tracked work, not globally idle/online. Positive AG-UI evidence is actor/Bot scoped, replica-local, bounded, cleaned at terminal/error/disconnect. Direct-chat state is scoped to that conversation. No full Hermes/ACP coverage, cross-replica presence or provider health claim without actual tests. No parallel activity authority or widened permissions.

| Surface | Required behavior/evidence | Latest evidence boundary |
| --- | --- | --- |
| Dashboard/Bot/Chat | Authorized roster, fresh state, invalid/missing atlas fallback, accessibility | Core focused tests passed; full visual/live acceptance open |
| Public welcome | Explicit demo only, no private queries or false telemetry | Pilot preview previously tested |
| Six atlases | Original-derived frames, visual QA | Only boss-working.png pilot |
| Native Desktop Pet | Opt-in existing desktop shell, floating window, drag/resize/hide/restore, reduced motion, focus/close | Incomplete |
| Roaming and reactions | Idle-only presentation; genuine status priority, no task execution | Pending |
| Quick Composer / speech bubble | Existing authorized chat and fresh status; no implicit sending or private content leak | Pending full acceptance |
| Virtual Office / Project Room | Authorized roster, membership and tasks, no invented activity | Pending |
| Hermes / ACP | Actual provider start/finish/error/cancel/disconnect, two actor/thread isolation, restart | Unverified |

Negative cases: foreign Bot/actor, expired/error snapshot, paused/approval precedence, concurrent turns, mismatched starts, terminal/error cleanup, malformed/absent atlas and reduced motion. Verify exact revision in authenticated runtime and native desktop before acceptance. No new grants, paid provider, sample success or automatic board changes.

**Frame count:** 57 active frames per character (342 across six), within 72 atlas cells. Unused cells are not animation frames.
