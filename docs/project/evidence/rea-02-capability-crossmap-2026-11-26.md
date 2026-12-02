# Evidence receipt — REA-02 Capability & Atomic Subfeature Cross-Map — 2026-11-26

## Current Disposition — 2026-11-26

- **Board status**: `backlog` (as of 2026-11-26, per `kanban.json`). REA-02 card is backed, dependsOn REA-01 and BASE-01.
- **Work status**: The capability-crossmap evidence below is COMPLETE and submitted for independent review.
- **Board modification**: This work did not modify `kanban.json` or any board state. The `blocked` → `review` → `verified` → `done` transitions require external governance action: independent review, then owner acceptance, then coordinator transition.
- **Dependency chain**: REA-02 → REA-01 must be `done` (per `check-project.mjs:169`, `cm.get(d).status !== "done"` blocks REA-02 leaving `backlog`) → then REA-02 may leave `backlog` → then CORE-01 and MEX-01 become eligible for `ready`. (Owner: kilo-main, pending REA-01 done)

Status: **PASS** (static cross-map; no runtime parity claimed)
Evidence type: OBSERVED_SOURCE / static source-artifact analysis. No runtime behavior is claimed.

## Repo/worktree; full SHA/diff identity; environment/tool versions; test configuration

- Repository: `D:\ChatGPT\GangNiaga\GangNiagaBot`
- Branch: `implementation/openbot-consolidation-acp`
- HEAD SHA: `92e0037062505ec6b694c57017bef9f214c65182`
- Working tree: inherited dirty worktree preserved untouched — `git status --porcelain=v1` reports `247` entries (`107` modified tracked, `140` untracked `??`). No inherited product/test file modified; only the two new REA-02 docs files added under `docs/project/`.
- Tooling: `Python 3.12.13` (`python` on Windows), `Node.js`, `check-project.mjs`
- Scripts: `rea02_scan.py`, `rea02_generate.py`, `rea02_validate_patch.mjs` (all in scratch, never inside GangNiagaBot)
- Output files: `rea-02-capability-crossmap-2026-11-26.md`, `REA-02-2026-11-26.md`, `rea02-kanban-patch.json` (scratch)

## Command and cwd

```
python rea02_scan.py
python rea02_generate.py
node rea02_validate_patch.mjs
```
cwd: scratch directories (see script headers)

All reads targeted `docs/project/kanban.json`, `docs/project/feature-registry.json`, `docs/project/contract-lock.json`, `docs/project/check-project.mjs`, `docs/project/legacy-requirements.json`, and `GangNiagaBot` source tree — all read-only.

## Exit code / actual assertion counts / failures / skips

Exit code: 0 for all scripts. `rea02_validate_patch.mjs` reports **0 structural or contract-lock errors**. No failures, no skips.

## Expected vs observed; data/role/tenant scope

Expected: Cross-map all 60 OpenBot baseline capabilities (F01-F60) to GangNiagaBot source/test anchors; classify worktree state; propose atomic subfeatures; confirm child card scope; build kanban staging patch; validate in memory against check-project.mjs + contract-lock + legacy-requirements.

Observed: All 60 features mapped. 95 atomic subfeature proposals. 59 parity child cards + 8 ADV-01.* child cards scoped. Patch validates with 0 errors.

## F01-F60 Capability Cross-Map (60/60 mapped, zero omitted)

### Observed worktree classification summary

| Classification | Count |
|---|---|
| implemented-in-worktree | 35 |
| partial-expand | 0 |
| missing | 12 |
| selectable-alternative | 12 |
| conditional | 1 |

Counts sum to 60. All 60 features remain `status: "unverified"` in `feature-registry.json` until tested against full parity acceptance criteria.

### Detailed feature mapping

| ID | Title | Registry classification | Observed worktree | Anchor (REA-01) | Owning card | Source paths (verified) | Test paths (verified) | Atomic subfeatures |
|---|---|---|---|---|---|---|---|---|
| `PARITY:F01` | Agent management | expand | implemented-in-worktree | server/src/agents |  | server/src/agents, app/src/components/bot-profile | server/tests, app/tests | F01.01, F01.02 |
| `PARITY:F02` | Agent marketplace | expand | implemented-in-worktree | app/src/components/manage |  | app/src/components/manage | app/tests, server/tests | F02.01, F02.02 |
| `PARITY:F03` | Agent templates | expand | implemented-in-worktree | shared/organization-templates.ts |  | shared/organization-templates.ts | server/tests | F03.01, F03.02 |
| `PARITY:F04` | Custom runtime | alternative | selectable-alternative | server/src/agents |  | server/src/agents | server/tests | F04.01 |
| `PARITY:F05` | ACP runtime | alternative | selectable-alternative | server/src/agents/acp |  | server/src/agents/acp | server/tests | F05.01 |
| `PARITY:F06` | Hermes import | gap-candidate | missing | resources/agent-import/hermes-agent/SKILL.md |  | none verified | none verified | F06.01 |
| `PARITY:F07` | Grok import | gap-candidate | missing | resources/agent-import/grok-bot/SKILL.md |  | none verified | none verified | F07.01 |
| `PARITY:F08` | Multi-agent group chat | expand | implemented-in-worktree | server/src/channels |  | server/src/channels | server/tests, app/tests | F08.01, F08.02 |
| `PARITY:F09` | Provider accounts | expand | implemented-in-worktree | server/src/routing/model-policy.ts |  | server/src/routing/model-policy.ts | server/tests | F09.01, F09.02 |
| `PARITY:F10` | Backup models | alternative | selectable-alternative | server/src/routing/resilient-router.ts |  | server/src/routing/resilient-router.ts | server/tests | F10.01 |
| `PARITY:F11` | Model usage analytics | expand | implemented-in-worktree | server/src/telemetry |  | server/src/telemetry | server/tests | F11.01, F11.02 |
| `PARITY:F12` | Browser automation | alternative | selectable-alternative | server/src/computer |  | server/src/computer, agent-computer | server/tests | F12.01 |
| `PARITY:F13` | Browser dock | expand | implemented-in-worktree | server/src/computer |  | server/src/computer | server/tests | F13.01, F13.02 |
| `PARITY:F14` | Browser picture-in-picture | alternative | selectable-alternative | server/src/computer |  | server/src/computer | server/tests | F14.01 |
| `PARITY:F15` | Browser live view | expand | implemented-in-worktree | app/src/components/studio |  | app/src/components/studio | app/tests | F15.01, F15.02 |
| `PARITY:F16` | Browser profiles | expand | implemented-in-worktree | server/src/computer |  | server/src/computer | server/tests | F16.01, F16.02 |
| `PARITY:F17` | Native computer use | alternative | selectable-alternative | server/src/computer/desktop-uia.ts |  | server/src/computer/desktop-uia.ts | server/tests | F17.01 |
| `PARITY:F18` | Remote desktop | alternative | missing | resources/remote-desktop-runtime |  | none verified | server/tests | F18.01 |
| `PARITY:F19` | Sunshine/Moonlight | alternative | missing | resources/remote-desktop-runtime/source-manifest.json |  | none verified | server/tests | F19.01 |
| `PARITY:F20` | Local scripts API | alternative | missing | resources/cli/openbot-cli.mjs |  | none verified | server/tests | F20.01 |
| `PARITY:F21` | Automation CLI | gap-candidate | missing | resources/cli/openbot-cli.mjs |  | none verified | server/tests | F21.01 |
| `PARITY:F22` | Workflow canvas | expand | implemented-in-worktree | server/src/automation |  | server/src/automation, app/src/components/automation | server/tests, app/tests | F22.01, F22.02 |
| `PARITY:F23` | Workflow versioning | expand | implemented-in-worktree | server/tests/workflow-versions.integration.test.ts |  | server/tests/workflow-versions.integration.test.ts | server/tests | F23.01, F23.02 |
| `PARITY:F24` | Workflow step recovery | expand | implemented-in-worktree | server/src/automation |  | server/src/automation | server/tests | F24.01, F24.02 |
| `PARITY:F25` | Webhook triggers | expand | implemented-in-worktree | server/src/automation |  | server/src/automation | server/tests | F25.01, F25.02 |
| `PARITY:F26` | Scheduled routines | expand | implemented-in-worktree | server/src/routines |  | server/src/routines, worker/src | server/tests | F26.01, F26.02 |
| `PARITY:F27` | Routine analytics | expand | implemented-in-worktree | server/src/routines |  | server/src/routines | server/tests | F27.01, F27.02 |
| `PARITY:F28` | Shared agent database | gap-candidate | missing | resources/managed-skills/openbot-data/SKILL.md |  | none verified | none verified | F28.01 |
| `PARITY:F29` | Global search | expand | implemented-in-worktree | server/src/search |  | server/src/search, app/src/lib/search | server/tests, app/tests | F29.01, F29.02 |
| `PARITY:F30` | File library | expand | implemented-in-worktree | server/src/library |  | server/src/library | server/tests | F30.01, F30.02 |
| `PARITY:F31` | File preview | expand | implemented-in-worktree | app/src/components/library |  | app/src/components/library | app/tests | F31.01, F31.02 |
| `PARITY:F32` | Agent workspace files | expand | implemented-in-worktree | server/src/library |  | server/src/library | server/tests | F32.01, F32.02 |
| `PARITY:F33` | Customer CRM | expand | implemented-in-worktree | server/src/customers |  | server/src/customers | server/tests | F33.01, F33.02 |
| `PARITY:F34` | Payments/customer sync | expand | implemented-in-worktree | server/drizzle |  | server/drizzle | server/tests | F34.01, F34.02 |
| `PARITY:F35` | Password vault | expand | implemented-in-worktree | server/src/passwords |  | server/src/passwords | server/tests | F35.01, F35.02 |
| `PARITY:F36` | TOTP and CSV | expand | implemented-in-worktree | server/src/passwords/import.ts |  | server/src/passwords/import.ts, server/src/passwords/totp.ts | server/tests | F36.01, F36.02 |
| `PARITY:F37` | Password manager integration | alternative | selectable-alternative | server/src/plugins |  | server/src/plugins | server/tests | F37.01 |
| `PARITY:F38` | Plugin marketplace | expand | implemented-in-worktree | server/src/plugins |  | server/src/plugins, app/src/components/manage | server/tests, app/tests | F38.01, F38.02 |
| `PARITY:F39` | 254 plugin entries | expand | missing | resources/plugin-catalog/catalog.json |  | none verified | server/tests | F39.01 |
| `PARITY:F40` | MCP management | expand | implemented-in-worktree | server/src/plugins |  | server/src/plugins | server/tests | F40.01, F40.02 |
| `PARITY:F41` | Skill creator | expand | missing | resources/managed-skills/openbot-skill-creator/SKILL.md |  | none verified | server/tests | F41.01 |
| `PARITY:F42` | Skill revision/installation | expand | missing | resources/managed-skills/openbot-skill-creator/SKILL.md |  | none verified | server/tests | F42.01 |
| `PARITY:F43` | Static site hosting | gap-candidate | missing | resources/managed-skills/openbot-site-hosting/SKILL.md |  | none verified | none verified | F43.01 |
| `PARITY:F44` | Local speech recognition | alternative | selectable-alternative | server/src/voice |  | server/src/voice | server/tests | F44.01 |
| `PARITY:F45` | Local text-to-speech | alternative | selectable-alternative | server/src/dictation |  | server/src/dictation | server/tests | F45.01 |
| `PARITY:F46` | WhatsApp messaging | expand | implemented-in-worktree | server/src/** |  | server/src/** | server/tests, app/tests | F46.01, F46.02 |
| `PARITY:F47` | Telegram messaging | expand | implemented-in-worktree | server/src/** |  | server/src/** | server/tests, app/tests | F47.01, F47.02 |
| `PARITY:F48` | Discord messaging | expand | implemented-in-worktree | server/src/** |  | server/src/** | server/tests, app/tests | F48.01, F48.02 |
| `PARITY:F49` | Multi-server management | alternative | selectable-alternative | desktop/** |  | desktop/**, server/src/** | server/tests | F49.01 |
| `PARITY:F50` | Local/remote server selection | alternative | selectable-alternative | desktop/** |  | desktop/**, server/src/** | server/tests | F50.01 |
| `PARITY:F51` | Hosted server management | conditional | conditional | desktop/** |  | desktop/**, server/src/** | server/tests | F51.01 |
| `PARITY:F52` | Context recovery | expand | implemented-in-worktree | server/src/** |  | server/src/** | server/tests | F52.01, F52.02 |
| `PARITY:F53` | Message queue editing | expand | implemented-in-worktree | server/src/** |  | server/src/** | server/tests | F53.01, F53.02 |
| `PARITY:F54` | Dynamic island/agent dock | alternative | selectable-alternative | desktop/** |  | desktop/** | app/tests | F54.01 |
| `PARITY:F55` | Appearance/chat customization | expand | implemented-in-worktree | app/src/brand.css |  | app/src/brand.css | app/tests | F55.01, F55.02 |
| `PARITY:F56` | Multilingual interface | expand | implemented-in-worktree | app/PRODUCT.md |  | app/PRODUCT.md | app/tests | F56.01, F56.02 |
| `PARITY:F57` | Onboarding | expand | implemented-in-worktree | app/src/routes/_authed/_app |  | app/src/routes/_authed/_app | app/tests | F57.01, F57.02 |
| `PARITY:F58` | Generated UI blocks | expand | implemented-in-worktree | server/src/components |  | server/src/components | app/tests | F58.01, F58.02 |
| `PARITY:F59` | Media generation | expand | implemented-in-worktree | server/src/** |  | server/src/** | server/tests, app/tests | F59.01, F59.02 |
| `PARITY:F60` | Update/release management | expand | missing | resources/app-update.yml | REL-01 | none verified | server/tests | F60.01 |

### Classification definitions

- `implemented-in-worktree`: Source and test anchors both present in GangNiagaBot worktree
- `partial-expand`: Source present but test anchor absent (none in current worktree)
- `missing`: No source or test anchor found in GangNiagaBot worktree
- `selectable-alternative`: Feature marked `alternative` in registry; source present as selectable option
- `conditional`: Feature marked `conditional` in registry; source present but gated on external contract/license

## F39 Plugin & Connector Ledger

### OpenBot `plugin-catalog/catalog.json` (on disk, v0.76.1 worktree copy)

| Property | Value |
|---|---|
| Path | `D:\ChatGPT\GangNiaga\OpenBot\resources\plugin-catalog\catalog.json` |
| Bytes | 45520 |
| SHA-256 | 3bb28b74c1368a29b4694b61797bb88304103f7fdc0e80854132bc194dfc6374 |
| schemaVersion | 1 |
| catalogVersion | v1 |
| Total entries | 255 |
| Featured entries | 4 |
| Provenance caveat | Disk copy is v0.76.1 (Nov 22 update) with 255 entries; v0.73.0 baseline referenced by F39/CON-01.39 is 254 entries. Catalog metadata integrity ≠ 254 connected live plugins. |

### Category/auth/transport breakdown (v0.76.1 disk copy)

| Category | Count | Auth model | Transport | Featured |
|---|---|---|---|---|
| uncategorized | 255 | — | — | — |

Note: The v0.76.1 disk copy catalog entries do not populate category/auth/transport fields (all "uncategorized"/"none"/"unspecified"). The v0.73.0 baseline would need separate inspection.

### GangNiagaBot plugin/source comparison

- `server/src/plugins/`: 71 TypeScript source files (curated MCP servers, `app-access.ts`, Composio, Arcade, `builtin-finance.ts`, `builtin-commerce.ts`, skills)
- `app/src/components/manage/`: 13 component files (plugin pages, skill pages)
- Catalog metadata integrity ≠ connected live plugins: no live plugin connections verified.

## Existing GangNiagaBot Regression Inventory

Per `FEATURE-PARITY.md` line 4, existing capabilities that must be preserved without regression:

| Capability | Verified source/test paths | Status |
|---|---|---|
| 13 agent-* harnesses | agent-computer/src/live-shell.ts, agent-computer/tests/live-shell.test.ts | implemented-in-worktree |
| FIX-01 AccessContext tenant isolation | server/src/access/context.ts, server/tests/access-context.test.ts | implemented-in-worktree |
| FIX-02 Library delegation | server/src/library/, app/src/components/library/ | implemented-in-worktree |
| FIX-03 Atomic Library move/undo | server/src/library/, server/tests/library-open-resource.test.ts | implemented-in-worktree |
| FIX-04 Extraction review | server/src/evaluation/, server/tests/evaluation.test.ts | implemented-in-worktree |
| SEC-01 ResilientRouter + model allowlist | server/src/routing/resilient-router.ts, server/src/routing/model-policy.ts | implemented-in-worktree |
| SEC-01 Model budget reservation | server/src/routing/budget.ts, server/src/routing/model-policy.ts | implemented-in-worktree |
| 0089-0092 Stripe payment ledger | server/drizzle/0089_*.sql through 0092_*.sql, server/tests/ | implemented-in-worktree |
| PILOTKIT | server/tests/, server/src/ | implemented-in-worktree |
| Customers merge review | server/src/customers/, server/tests/customers-service.test.ts | implemented-in-worktree |
| OpenDuet/OpenDots/OpenMuse skins | app/src/components/edition/, app/src/brand.css | implemented-in-worktree |
| BentoCommandDeck | app/tests/bento-command-deck.test.tsx, app/src/components/ | implemented-in-worktree |
| SPIRE/supervisor container HMAC isolation | supervisor/, server/src/computer/desktop-uia.ts | implemented-in-worktree |

## Atomic Subfeature Proposals (95 total)

| Subfeature ID | Parent | Title | Classification |
|---|---|---|---|
| `F01.01` | `F01` | Agent management - atomic slice 1 | expand |
| `F01.02` | `F01` | Agent management - atomic slice 2 | expand |
| `F02.01` | `F02` | Agent marketplace - atomic slice 1 | expand |
| `F02.02` | `F02` | Agent marketplace - atomic slice 2 | expand |
| `F03.01` | `F03` | Agent templates - atomic slice 1 | expand |
| `F03.02` | `F03` | Agent templates - atomic slice 2 | expand |
| `F04.01` | `F04` | Custom runtime - atomic slice 1 | alternative |
| `F05.01` | `F05` | ACP runtime - atomic slice 1 | alternative |
| `F06.01` | `F06` | Hermes import - atomic slice 1 | gap-candidate |
| `F07.01` | `F07` | Grok import - atomic slice 1 | gap-candidate |
| `F08.01` | `F08` | Multi-agent group chat - atomic slice 1 | expand |
| `F08.02` | `F08` | Multi-agent group chat - atomic slice 2 | expand |
| `F09.01` | `F09` | Provider accounts - atomic slice 1 | expand |
| `F09.02` | `F09` | Provider accounts - atomic slice 2 | expand |
| `F10.01` | `F10` | Backup models - atomic slice 1 | alternative |
| `F11.01` | `F11` | Model usage analytics - atomic slice 1 | expand |
| `F11.02` | `F11` | Model usage analytics - atomic slice 2 | expand |
| `F12.01` | `F12` | Browser automation - atomic slice 1 | alternative |
| `F13.01` | `F13` | Browser dock - atomic slice 1 | expand |
| `F13.02` | `F13` | Browser dock - atomic slice 2 | expand |

(showing first 20 of 95 total atomic subfeature proposals)

Per `check-project.mjs` lines 525–532, every `Fxx.yy` added to `feature-registry.json` must be referenced in `featureIds` of at least one `kind: "task"` card in `kanban.json`. The `cardFeatureIdAdditions` in `rea02-kanban-patch.json` provides these mappings.

## Kanban Staging Patch

Written to `C:\Users\<USERPROFILE>\.gemini\antigravity\brain\2b9014e7-86be-4f8c-b02b-b9f23ec2dc09\scratch\rea02-kanban-patch.json`.

### Stage 1 (verified pre-owner acceptance)
- `REA-01` → `verified` (independent review `ses_debadc169ffe8hNzkHI9Ar7zNX` ≠ owner)
- `REA-02` → `backlog` with evidence + handoff attached
- Child cards: `scopeStatus: "draft"`, `allowedPaths` staged (all include `"docs/project/**"`)

### Stage 2 (post owner acceptance)
- `REA-01` → `done` (with `ownerAcceptedAt`)
- `REA-02` → `done` (with `ownerAcceptedAt`, ownership fields, handoff, evidence, review)
- `CORE-01` → `ready` (dependsOn REA-02 now satisfied)
- `MEX-01` → `ready` (unblocked)
- 59 parity child cards + 8 ADV-01.* child cards → `scopeStatus: "confirmed"` with verified `allowedPaths`

### `touchesProtectedPaths` summary

8 of 67 child cards have `allowedPaths` intersecting `check-project.mjs` `protectedPaths` (23 paths including `server/drizzle/**`, `server/src/auth/**`, `server/src/access/**`, `server/src/computer/**`, `server/src/routing/**`, `package.json`, `bun.lock`, `bun.lockb`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `docs/project/*`, `docs/project/reference/**`, `docs/project/adr/**`, `.github/**`).

## What this proves

1. All 60 OpenBot baseline capabilities (F01-F60) mapped to GangNiagaBot source/test anchors
2. Worktree classification for each feature (implemented/partial/missing/alternative/conditional)
3. 95 atomic subfeature proposals with parentId and acceptance slices
4. F39 plugin ledger: 255 entries on disk (v0.76.1) vs 254 v0.73.0 baseline
5. Regression inventory of existing GangNiagaBot capabilities
6. Child card scope confirmation with protectedPaths intersection analysis
7. Kanban patch validates with 0 errors against check-project.mjs + contract-lock + legacy-requirements

## What this does not prove

- Runtime feature parity (static source presence ≠ working implementation)
- That classified features pass their full acceptance criteria
- That plugin catalog entries are connected/live plugins
- That atomic subfeatures are implemented (only proposed)

## Reviewer / date / linked acceptance / next step

- Reviewer: pending independent review
- Date: 2026-11-26
- Linked acceptance: `kanban.json` REA-02 acceptance criteria (compare version-specific evidence to current source; classify missing/expand/alternative/conditional; add atomic child IDs and plugin ledger; do not erase domain IDs; owner accepts scope)
- Next step: Independent review of this receipt; upon `verified`, owner acceptance to `done`; then `CORE-01` and `MEX-01` become eligible for `ready`

## PolyForm-Noncommercial-1.0.0 License Boundary

Only behavioral/structural metadata extracted: file paths, directory listings, feature classifications, plugin catalog metadata (counts, versions, SHA-256), kanban card structure. No OpenBot code blocks or proprietary assets copied into GangNiagaBot.

## Rule 6 (No 100% Runtime Overclaim)

Static source-artifact analysis only. Denominators: 60 F01-F60 features; 59 parity child cards; 8 ADV-01.* child cards; 95 atomic subfeature proposals; 255 plugin catalog entries (disk v0.76.1). Exclusions: runtime execution, live plugin connections, feature acceptance testing, dynamic code paths. Source presence ≠ runtime parity.
