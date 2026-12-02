# Markdown alignment follow-up — 23 November 2026

**Classification:** Audit evidence, NOT a new roadmap, task queue, owner approval, runtime certification or replacement for live project documents.

## Scope and method

- Inspected the workspace rooted at `D:/ChatGPT/GangNiaga` using read-only Markdown inventory and link scanners, excluding dependency/build caches and symlink traversal.
- Inventory at the start of this pass: **265 Markdown files** outside excluded generated subtrees, including governance, technical references, installed repository skills, dated audit reports, archived execution records and research backups. Do not interpret this as 265 active instructions.
- Examined workspace/repository agent entry points, canonical project documents, major sibling README/roadmap entry points and conflicting task-status statements. Scanned file text for stale directives and cross-document links. This is **not** a line-by-line semantic certification of every historical file or third-party document.
- Checked **586 locally relative link references** with a heuristic scanner: **79 unresolved** (76 research/relocated backup links, 2 historical spec snapshot links, 1 old CHANGELOG link); **zero unresolved in active governance-entry documents**. Historical links were preserved rather than silently rewriting original evidence. External URL reachability and Markdown anchors were not validated.

## Corrections applied to active, non-locked Markdown

| File under `GangNiagaBot/docs/project/` | Correction |
| --- | --- |
| `WORKSPACE-MAP.md` | Canonical PARITY namespace covers F01–F109; distinct legacy IDs; explains the protected Manus historical READY sentence |
| `ALIGNMENT.md` | Supersedes the old claim that BASE-01 and REA-01 are currently READY; points to live Kanban and coordinator selection |
| `START-HERE.md` | Corrects feature namespaces; honors owner/coordinator-assigned task IDs; identifies historical Manus status note |
| `SESSION-PROMPT.md` | Makes explicitly assigned card ID take precedence over self-selection from READY |
| `KANBAN.md` | Marks the table's task states as historical (20 November), not the live board |
| `ENGINEERING-PLAYBOOK.md` | Aligns coordinator and implementer task selection with assigned cards and formal claim rules |

Original copies of these six files are in `D:/ChatGPT/GangNiaga/research/markdown-alignment-2026-11-23/backup/`. No application code, database, package dependencies, Git history, feature registry, canonical Kanban, mission, brand or architecture was changed.

## Protected-document disposition

`MANUS-EXPANSION.md` contains an outdated 20 November sentence in delivery step 1 saying BASE-01 and REA-01 remain the only READY cards. A proposed textual correction triggered the existing document lock. **The document was restored byte-for-byte to its locked original** (SHA-256: `48e79a5b63179998d5e36bd365a4e0f870205c71a04da220d16bb01c2951a50c`). Active `START-HERE.md` and `WORKSPACE-MAP.md` now explicitly state this line is a superseded historical observation. Any direct edit to the protected Manus document and its lock requires the owner-reviewed ADR process plus independent review; do not silently re-lock to force a pass.

## Fresh structural verification

- `node docs/project/check-project.mjs --self-test`: **15 negative fixtures PASS**.
- `node docs/project/check-project.mjs`: **PROJECT STRUCTURE PASS; 109 feature records / 154 cards**.
- The checks establish documentation/contract structure only; they do not verify any new feature, readiness, CI enforcement, owner approval or deployment.
- Source inventory and link details: `D:/ChatGPT/GangNiaga/research/markdown-alignment-2026-11-23/markdown-inventory.json` and `markdown-link-audit.json`.

## Agent instruction hierarchy

1. Read workspace `AGENTS.md`, repository `GangNiagaBot/AGENTS.md` and `docs/project/START-HERE.md`.
2. Follow the **specific owner/coordinator-assigned task ID** when provided; otherwise use the coordinator's selection rules in `SESSION-PROMPT.md`.
3. Read the **live** `kanban.json`, `feature-registry.json`, `HANDOVER.md` and actual source/tests. A dated table or old handoff does not confer task eligibility.
4. Respect dependencies, `allowedPaths`, claim metadata, independent review, protected files and the mandatory verification gates. Do not select another task silently.
5. OpenBot parity + original legacy scope + approved Manus expansion remain one product mission and one canonical board; no independent roadmap or status queue.

**Outstanding:** independent reviewer sign-off, protected-branch enforcement, unresolved historical links as noted above, and product/runtime verification are separate from this documentation audit.
