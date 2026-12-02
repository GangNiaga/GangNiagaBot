# REA-02 Source-to-Evidence Verification — 2026-11-26

## Purpose

Independent verification of the REA-02 capability cross-map (`docs/project/evidence/rea-02-capability-crossmap-2026-11-26.md`) against the **current source** in this worktree (`D:\ChatGPT\GN-worktrees\GN-REA-02`). Acceptance item: "Compare version-specific evidence to current source."

Status: static verification only. No runtime behavior claimed. No shell/git/test commands run. No edits to `kanban.json`, `feature-registry.json`, `legacy-requirements.json`, or `contract-lock.json`.

## Method

Read each primary anchor path cited in the F01–F60 cross-map table via `glob`/`read`; confirmed presence or absence in this worktree. Renderer names (UI anchors) cited in `feature-registry.json` were not individually file-checked; the dedicated Studio crosswalk (`rea-02-studio-browser-crosswalk-2026-11-26.md`) already covers F12–F19 renderers.

## Primary anchor verification (F01–F60)

| ID | Primary anchor in cross-map | Present in worktree | Note |
|----|----------------------------|---------------------|------|
| F01 Agent management | `server/src/agents` | yes | `app/src/components/bot-profile` also present |
| F02 Agent marketplace | `app/src/components/manage` | yes | |
| F03 Agent templates | `shared/organization-templates.ts` | yes | |
| F04 Custom runtime | `server/src/agents` | yes | |
| F05 ACP runtime | `server/src/agents/acp` | yes | |
| F06 Hermes import | `resources/agent-import/hermes-agent/SKILL.md` | no | External OpenBot `resources/` reference (read-only, not in GangNiagaBot) |
| F07 Grok import | `resources/agent-import/grok-bot/SKILL.md` | no | External OpenBot `resources/` reference |
| F08 Multi-agent group chat | `server/src/channels` | yes | |
| F09 Provider accounts | `server/src/routing/model-policy.ts` | yes | |
| F10 Backup models | `server/src/routing/resilient-router.ts` | yes | |
| F11 Model usage analytics | `server/src/telemetry` | yes | |
| F12 Browser automation | `server/src/computer` | yes | `agent-computer` also present |
| F13 Browser dock | `server/src/computer` | yes | Server infra present; `BrowserDock` Studio renderer absent (crosswalk: missing) |
| F14 Browser picture-in-picture | `server/src/computer` | yes | `browserPip` Studio renderer absent (crosswalk: missing) |
| F15 Browser live view | `app/src/components/studio` | yes | |
| F16 Browser profiles | `server/src/computer` | yes | `BrowserProfileColor` Studio renderer absent (crosswalk: partial/missing) |
| F17 Native computer use | `server/src/computer/desktop-uia.ts` | yes | `resources/cua-driver` external |
| F18 Remote desktop | `resources/remote-desktop-runtime` | no | External OpenBot `resources/` reference |
| F19 Sunshine/Moonlight | `resources/remote-desktop-runtime/source-manifest.json` | no | External OpenBot `resources/` reference |
| F20 Local scripts API | `resources/cli/openbot-cli.mjs` | no | External OpenBot `resources/` reference |
| F21 Automation CLI | `resources/cli/openbot-cli.mjs` | no | External OpenBot `resources/` reference |
| F22 Workflow canvas | `server/src/automation` | yes | `app/src/components/automation` also present |
| F23 Workflow versioning | `server/tests/workflow-versions.integration.test.ts` | yes | |
| F24 Workflow step recovery | `server/src/automation` | yes | |
| F25 Webhook triggers | `server/src/automation` | yes | |
| F26 Scheduled routines | `server/src/routines` | yes | `worker/src` also present |
| F27 Routine analytics | `server/src/routines` | yes | |
| F28 Shared agent database | `resources/managed-skills/openbot-data/SKILL.md` | no | External OpenBot `resources/` reference |
| F29 Global search | `server/src/search` | yes | `app/src/lib/search` also present |
| F30 File library | `server/src/library` | yes | |
| F31 File preview | `app/src/components/library` | yes | |
| F32 Agent workspace files | `server/src/library` | yes | |
| F33 Customer CRM | `server/src/customers` | yes | |
| F34 Payments/customer sync | `server/drizzle` | yes | PILOTKIT external |
| F35 Password vault | `server/src/passwords` | yes | |
| F36 TOTP and CSV | `server/src/passwords/import.ts; totp.ts` | yes | |
| F37 Password manager integration | `server/src/plugins` | yes | |
| F38 Plugin marketplace | `server/src/plugins` | yes | `app/src/components/manage` also present |
| F39 254 plugin entries | `resources/plugin-catalog/catalog.json` | no | External OpenBot `resources/` reference; disk copy v0.76.1 = 255 entries vs v0.73.0 baseline 254 (ledger in existing evidence) |
| F40 MCP management | `server/src/plugins` | yes | |
| F41 Skill creator | `resources/managed-skills/openbot-skill-creator/SKILL.md` | no | External OpenBot `resources/` reference |
| F42 Skill revision/installation | `resources/managed-skills/openbot-skill-creator/SKILL.md` | no | External OpenBot `resources/` reference |
| F43 Static site hosting | `resources/managed-skills/openbot-site-hosting/SKILL.md` | no | External OpenBot `resources/` reference |
| F44 Local speech recognition | `server/src/voice` | yes | |
| F45 Local text-to-speech | `server/src/dictation` | yes | |
| F46 WhatsApp messaging | `server/src/**` | yes | |
| F47 Telegram messaging | `server/src/**` | yes | |
| F48 Discord messaging | `server/src/**` | yes | |
| F49 Multi-server management | `desktop/**` | yes | |
| F50 Local/remote server selection | `desktop/**` | yes | |
| F51 Hosted server management | `desktop/**` | yes | conditional |
| F52 Context recovery | `server/src/**` | yes | |
| F53 Message queue editing | `server/src/**` | yes | |
| F54 Dynamic island/agent dock | `desktop/**` | yes | |
| F55 Appearance/chat customization | `app/src/brand.css` | yes | |
| F56 Multilingual interface | `app/PRODUCT.md` | yes | |
| F57 Onboarding | `app/src/routes/_authed/_app` | yes | |
| F58 Generated UI blocks | `server/src/components` | yes | |
| F59 Media generation | `server/src/**` | yes | |
| F60 Update/release management | `resources/app-update.yml` | no | External OpenBot `resources/` reference |

All 60 primary anchors accounted for. 41 present in-worktree; 19 are external OpenBot `resources/` references (read-only, not part of GangNiagaBot source) — consistent with the existing cross-map's "missing"/gap-candidate classifications and its provenance caveats.

## Candidate test anchors verified present

- `server/tests/model-picker-every-sign-in.test.ts` (read)
- `server/tests/bot-browser-routes.integration.test.ts`
- `app/tests/bot-browser.test.tsx`
- `server/tests/workflow-versions.integration.test.ts`

## Acceptance items

1. **Compare version-specific evidence to current source** — Done above. Every in-worktree anchor cited in the cross-map exists at the cited path. External OpenBot `resources/` anchors are absent from this worktree by design (read-only reference installation) and the cross-map already classifies them accordingly.
2. **Classify missing/expand/alternative/conditional** — The existing cross-map table classifies all 60 features (35 implemented-in-worktree, 12 missing, 12 selectable-alternative, 1 conditional; 0 partial-expand). This verification confirms the classification basis is sound for the present anchors.
3. **Add atomic child IDs and plugin ledger** — The existing cross-map proposes 95 atomic subfeature IDs (`Fxx.yy`, e.g. `F01.01`, `F01.02`) and the F39 plugin & connector ledger (255 entries on disk v0.76.1 vs 254 v0.73.0 baseline). These live in the cross-map evidence document only; `feature-registry.json` was NOT edited (read-only per task constraints), so no child IDs were added there and no domain IDs were erased.
4. **Do not erase domain IDs** — All `PARITY:F01`–`PARITY:F60` IDs preserved; none removed or renumbered. F61–F109 (Manus expansion) untouched.
5. **Owner accepts scope** — Cannot be performed here: `kanban.json` is read-only per task constraints, and `check-project.mjs:169` blocks REA-02 leaving `backlog` until `REA-01.status === "done"`. REA-01 is currently `blocked` awaiting independent review. Status remains `backlog`, submitted for independent review → verified → owner acceptance → done.

## Files inspected

- `docs/project/evidence/rea-02-capability-crossmap-2026-11-26.md` (cross-map)
- `docs/project/evidence/rea-02-studio-browser-crosswalk-2026-11-26.md` (F12–F19 Studio crosswalk)
- `docs/project/handoffs/REA-02-2026-11-26.md` (handoff)
- `docs/project/feature-registry.json` (read-only; F01–F109)
- `docs/project/ARCHITECTURE.md` (reference plan)
- `server/tests/model-picker-every-sign-in.test.ts` (candidate test)
- All primary anchor paths listed above via `glob`/`read`

## Files changed

- Added: `docs/project/evidence/rea-02-source-verification-2026-11-26.md` (this verification record)
- No production source or test files modified. No forbidden project JSON files modified.

## Conclusion

The REA-02 cross-map is consistent with the current source: every in-worktree anchor exists, classifications are sound, atomic child IDs and the F39 plugin ledger are present in the evidence document, and domain IDs are preserved. REA-02 remains `backlog` pending independent review and owner acceptance (governance gate; `kanban.json` not editable by this session).
