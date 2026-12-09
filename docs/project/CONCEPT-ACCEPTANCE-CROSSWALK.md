# Current concept — canonical acceptance crosswalk

> **HISTORICAL SNAPSHOT** — angka/status di dalam ini basi berbanding kanban.json/feature-registry.json semasa. Rujuk [kanban.json](kanban.json) untuk state terkini. Disposition: HISTORY.

**Review-branch boundary:** approved product intent and historical local observations. This docs-only branch does not include the local runtime/brand implementation or original master bytes. Verify source and asset paths against the actual checkout; missing code is not accepted or permission to substitute. No new task is accepted by this draft.

Date: 2026-12-02 MYT. Navigation and acceptance supplement to CURRENT-PRODUCT-CONCEPT.md. The live kanban.json and feature-registry.json remain the only task/feature authorities. This is not another queue, new card authorization, or evidence of completion. Stable IDs and locked acceptance are unchanged.

| Approved outcome | Existing feature/card to inspect first | Additional acceptance not established by historical Done |
| --- | --- | --- |
| NIAGA/PIXEL across web, desktop, mobile and skins | F55 / UX-01.55; F54 / UX-01.54; F105 / MOB-01.6 | Original converted brand assets, reviewed icons, actual all-surface visual/a11y evidence per UI-SURFACE-ALIGNMENT.md |
| THE GANG original identity and six complete sprite atlases | F55 / UX-01.55; F54 / UX-01.54 | Exact original master, reviewed full 9-row animation for each of six characters; current historical acceptance does not require this |
| Living Agent actual runtime and authorized chat | F05 / AGT-01.05; F08 / AGT-01.08; F54 / UX-01.54; F105 / MOB-01.6 | Fresh scoped evidence, multi-run/cancellation/restart/disconnect, real provider and visual behavior; no global presence claims |
| Hermes real execution | F06 / AGT-01.06 (archive import only); F05 / AGT-01.05 runtime alternatives; ADR 0005 | Live hybrid provider, identity, permissions, two actors/threads, persistence/cancellation/performance; import acceptance is not live execution |
| Floating native Desktop Pet, roaming, quick composer, bubbles/reactions | F54 / UX-01.54; F104 / MOB-01.5; F105 / MOB-01.6 | Opt-in actual native window, focus, drag/resize/hide/restore, reduced motion, scoped chat and idle-only movement; no fake work |
| Virtual Office and Project Room character presentation | F08 / AGT-01.08; F86 / MAD-01.4; F105 / MOB-01.6 | Actual authorized room membership, tasks and state; no fake office activity |
| Autonomous CEO P0–P6 | F08 / AGT-01.08; F86 / MAD-01.4; F05 / AGT-01.05; CEO-ORCHESTRATION-PLAN.md | Real delegated work, one mandate/room/task, idempotent retry/cancel, persisted evidence, version-bound proposal/Boardroom decision and RM0 pilot; no unapproved publication or spending |
| THE OPERATOR live Computer Use | F12 / CMP-01.12; F17 / CMP-01.17, CMP-01.20 | Actual authorized Stitch, AI Studio, Flow, NotebookLM, Gemini, ChatGPT/Codex Web and PC workflows, denied/cancel/error recovery and verified output |
| Dedicated Creative Studio retirement | F94–F99 / MCR-01 and children; ADR 0006 | Registry excludes six features; historical done cards retained; unfinished MCR parked. Technical retirement review still required; preserve shared Library, slides, Browser, Terminal, Developer Studio |
| Release, runtime recovery, security, docs and deployment | F60/F60.01 / REL-01 | Actual service recovery, exact committed revision, full acceptance, security/tenant tests, CI, disposable DB recovery, licensing, signed desktop and release decision |

## Execution boundary
Existing verified cards above are overlap anchors, not automatic permission to reopen them, extend their allowedPaths or count new behavior as accepted. In particular REL-01 has docs-only allowedPaths and depends on MCR-01; do not smuggle implementation into REL-01 or mark retired MCR done. Reconcile the dependency and any necessary additive acceptance/allowedPaths via owner-reviewed change control and independent review. Until then record approved gaps and missing evidence here and use the existing scope workflow. Never create competing IDs/queues or alter locked acceptance/edges to get a pass.

Current observed board: 165 done / 3 blocked / 1 backlog, 169 cards. Registry: 199 verified / 6 excluded / 2 unverified, 207 records. Historical Done is not a current live acceptance. Read current machine state before acting.

## Candidate exact gate mapping (ADR 0008)
RET-01 retirement; PIX-01 original master; PIX-02 six atlases; PIX-03 visual acceptance; LIVE-01 runtime; LIVE-02 native pet; LIVE-03 virtual office; CEO-01 P0–P6; OPR-01 computer-use specialist. All nine are backlog in this draft. REL-01 depends on them and retains original acceptance. No current product status is changed by this candidate.
