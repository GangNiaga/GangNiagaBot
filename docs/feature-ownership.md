# GangNiagaBot Feature Ownership & Canonical Surface Map

**Current ownership crosswalk:** [Owner execution alignment](project/OWNER-EXECUTION-ALIGNMENT.md) maps later pilot needs to existing task/service owners. Inspect live registry and revision evidence for FIX-01/02/03; the F01-era table is historical design context, not a fresh permission verdict.

**DESIGN/OWNERSHIP MAP — NOT VERIFIED AUTHORIZATION.** This F01-era map lists intended UI routes and access context. Company-scoped Customers/Library wiring, authorized resource open and atomic move remain tracked as FIX-01, FIX-02 and FIX-03; don't describe those pathways as production-safe without authenticated integration tests. Current task state is [project/kanban.json](project/kanban.json), evidence in [project/HANDOVER.md](project/HANDOVER.md). Preserve this map as a reference; changes require current source/test corroboration.

This document defines the canonical routes, owning frontend components, backend services, data authorities, edition/role ACLs, and deprecation/redirect policy established in Milestone **F01** (`C-UI1`–`C-UI6`).

---

## 1. Core Consolidation Principle

- **Expand existing features first, merge overlaps, and avoid duplicate surfaces.**
- All primary destinations live in `app/src/lib/navigation.ts` (`NAVIGATION`, `STUDIO_NAV_ITEM`, `navigationFor`, `groupedNavigationFor`) and are consumed uniformly across the default sidebar (`AppSidebar`) and alternate skins (`openduet`, `opendots`, `openmuse`).
- Server-side authority is enforced via `server/src/access/context.ts` (`resolveAccessContext`) and role/edition guards (`requireUser`, `requireAdmin`, `personalAdminRedirect`).

---

## 2. Canonical Routes & Surface Ownership

| Surface / Domain | Canonical Route(s) | Owning UI Component(s) | Backend API / Service | Scope & ACL |
|---|---|---|---|---|
| **Home Command Deck** | `/` | `app/src/routes/_authed/_app/index.tsx`, `BentoCommandDeck`, `DashboardBrand`, `Composer` | `/api/agents`, `/api/channels`, `/api/plugins`, `/api/setup`, `/api/computers/fleet` | Signed-in user; `personal` hides shared Explore section |
| **Dual-Pane Studio** | `/studio?agent=&channel=&tab=` | `app/src/routes/_authed/_app/studio.tsx`, `StudioCanvas`, `StudioStage`, `ChannelChat`, `ConversationApprovals`, `ComputerViewPanel`, `ComputerTerminal` | `/api/agents`, `/api/channels`, `/api/channels/:id`, `/api/computers/:botId/status`, `/api/computers/:botId/terminal`, `/api/approvals` | Signed-in user; computer tabs gated by `computerStatusQueryOptions(agentId)` |
| **Direct & Group Chat** | `/channel/$channelId`, `/channel/new`, `/group/$channelId`, `/bot` | `ChannelChat`, `ConversationApprovals`, `ComputerViewPanel`, `DetailPanel` | `/api/channels/*`, `/api/groups/*`, `/api/approvals/*`, `/api/computers/*` | Single-bot channels route to `/channel/$channelId`; multi-bot channels redirect to `/group/$channelId` |
| **Bots & Per-Bot Scopes** | `/bots`, `/bots/$agentId`, `/bots/$agentId/{access,activity,approvals,memory,reach,responsibilities,routines,setup,sharing}` | `BotSubpage`, `RoutinesList`, `BotResponsibilities`, `ProactiveResearchSettings` | `/api/agents/*`, `/api/routines`, `/api/responsibilities`, `/api/proactive/*` | Owner/member for accessible Bots; `/bots/$agentId/memory` redirects to `/bots/$agentId/access` when memory is not offered (`personal`) |
| **Routines (Shared)** | `/routines`, `/routines/new`, `/bots/$agentId/routines` | `RoutinesList` (`app/src/components/routines/routines-list.tsx`), `NewRoutineButton`, also embedded in `OpenDuet TasksScreen` and `AutomationPage` | `/api/routines/*`, `RoutineRunner` | Owner-scoped (`user`); global `/routines` provides Bot + status filters (`agentId === undefined`), per-Bot route scopes to `agentId` |
| **Automation Hub (3-Tab)** | `/automation` | `AutomationPage` (`app/src/components/automation/automation-page.tsx`), `WorkflowEditor`, `RoutinesList`, `BotResponsibilities` | `/api/automation/*`, `/api/routines/*`, `/api/responsibilities/*` | Signed-in user; unifies Visual Workflows, Scheduled Routines, and Bot Goals under a 3-tab hub |
| **Library & Knowledge Hub (3-Tab)** | `/library` | `LibraryPage` (`app/src/components/library/library-page.tsx`), `ExtractionReviewPage` | `/api/library/*`, `/api/search` | F01 `AccessContext` (`personal` or verified `company` scope); unifies Documents & Folders, Document Extraction Review, and SOP Skills/Memory links |
| **Customers Hub** | `/customers` | `CustomersPage` (`app/src/components/customers/customers-page.tsx`) | `/api/customers/*` | Verified `company` scope via F01 `AccessContext`; duplicate detection, merge proposal, and payment transaction reference linking |
| **Goals / Responsibilities (Shared)** | `/bots/$agentId/responsibilities`, `/bots/$agentId/access`, `OpenDuet TasksScreen`, `/automation` | `BotResponsibilities` (`app/src/components/responsibilities/responsibilities.tsx`) | `/api/responsibilities/*`, `ResponsibilityEngine` | Owner-scoped; filters `(g) => agentId === undefined || g.agentId === agentId` |
| **Capabilities** | `/capabilities`, `/capabilities/skills`, `/capabilities/memory` | `Skills`, `Memories` views | `/api/plugins`, `/api/skills`, `/api/memory/*` | Team edition only (`navigationFor` omits `capabilities` on `personal`, where skills/memory live on Bot/Settings pages) |
| **Connections / Apps** | `/connections`, `/connections/$key`, `/connections/browse/{composio,arcade}` | `PluginsListPage`, connection detail components | `/api/plugins/*`, `/api/connections/*` | Signed-in user; `personal` edition maps `/admin/plugins/*` here via `managePaths("personal")` |
| **Admin Governance & Readiness** | `/admin`, `/admin/{credentials,boundaries,approvals,computers,plugins,providers,skills,learning,proactive,components,playground,people,permissions,identity-providers,organization,audit,what-if}` | `AdminSidebar`, `FeatureReadinessPanel`, `fetchFeatureReadiness` | `/api/setup`, `/api/admin/*`, `/api/computers/*`, `/api/plugins`, `/api/approvals`, `/api/components`, `/api/proactive/settings` | Team edition + `user.role === "admin"` (`_authed/admin/route.tsx`); non-admin redirects to `/`; `personal` redirects via `personalAdminRedirect()` |
| **Components Gallery vs Playground** | `/settings/components-gallery` (Gallery) vs `/admin/playground` (Playground) & `/admin/components` (Governance) | `ComponentsGallery` (`settings/components-gallery/*`), `PlaygroundPage` (`admin/playground.tsx`) | `/api/components/*`, `/api/sandboxed/*` | **Gallery** shows `published === true` read-only components to all users; **Playground** is Admin-only draft/preview/publish workbench; unpublished drafts never leak to Gallery or conversations |
| **Settings & Setup** | `/settings`, `/settings/{notifications,approvals,browsers,learning,setup,passwords,this-computer,components-gallery}` (+ personal: `credentials`, `skills`, `computer`, `activity`) | `SettingsSidebar`, `CheckInsSection` | `/api/setup`, `/api/settings/*`, `/api/me` | Signed-in user; `/settings/setup` gated by `mayOpenSetup(user, capabilities)`; `/settings/this-computer` gated by `desktopShell() !== null` |
| **Skin Screens** | `/s/$screen` | Skin screen dispatcher (`openduet`, `opendots`, `openmuse`) | Shared app queries | Falls back to `/` when skin/screen is unavailable |

---

## 3. Navigation Parity & Grouping (`C-UI3`)

`app/src/lib/navigation.ts` defines the canonical list (`NAVIGATION`) plus `STUDIO_NAV_ITEM` (`/studio`), grouped by domain:
- **Work (`work`)**: `Studio` (`/studio` in `AppSidebar` Workspace group), `Bots` (`/bots`), `Routines` (`/routines`)
- **Capabilities (`capabilities`)**: `Capabilities` (`/capabilities`, team only), `Connections` (`/connections`)
- **Account (`account`)**: `Admin` (`/admin`, team admin only) or `OpenBot for Business` dialog (`personal` edition), `Settings` (`/settings`)

`navigationFor(role, edition)` remains the single source of truth consumed by `AppSidebar`, `OpenDuet MenuSheet`, `OpenDotsSidebar`, and `OpenMuse MenuSheet`.

---

## 4. Readiness Truthfulness Contract (`C-UI2`)

- Canonical states (`FeatureReadinessState`): `"loading" | "ready" | "needs_setup" | "unavailable"`.
- `fetchFeatureReadiness()` probes `GET /api/setup` (`server/src/setup/checklist.ts`) and live domain `GET` endpoints (`/api/admin/status`, `/api/admin/organization-templates`, `/api/computers/fleet`, `/api/admin/credentials`, `/api/computers/policy`, `/api/approvals`, `/api/plugins`, `/api/admin/learning/overview`, `/api/proactive/settings`, `/api/components`, `/api/admin/people`, `/api/admin/identity-providers`, `/api/admin/audit-events`).
- **Invariants**:
  - No readiness item may hardcode `"available"` or `"ready"`.
  - Any HTTP non-2xx or network error MUST map to `"unavailable"` (never `"ready"` or `"needs_setup"`).
  - `DashboardBrand` and `LiveSystemTelemetryPill` must derive counts from live queries and show honest loading/unavailable states rather than static telemetry constants.

---

## 5. Deprecation & Legacy Redirect Policy (`C-UI6`)

All legacy URLs preserve deep links and conversation bookmarks via `beforeLoad` `replace: true` redirects:

| Legacy Path | Redirect Target | Preserved Search / Rules | Source |
|---|---|---|---|
| `/agents` | `/bots` | `?new=true` -> `/bots?new=true`; `?agent=<id>` -> `/bots/$agentId` | `app/src/lib/agents/legacy-routes.ts`, `app/src/routes/_authed/_app/agents/index.tsx` |
| `/approvals` | `/settings/approvals` | Static redirect | `LEGACY_PAGES`, `_authed/_app/approvals.tsx` |
| `/memory` | `/capabilities/memory` | Static redirect | `LEGACY_PAGES`, `_authed/_app/memory.tsx` |
| `/reachability` | `/settings/notifications` | Static redirect | `LEGACY_PAGES`, `_authed/_app/reachability.tsx` |
| `/responsibilities` | `/bots` | Static redirect | `LEGACY_PAGES`, `_authed/_app/responsibilities.tsx` |
| `/group/new` | `/channel/new` | Static redirect | `LEGACY_PAGES`, `_authed/_app/group/new.tsx` |
| `/skills` | `/capabilities/skills` | Preserves `?new` and `?edit` search params | `_authed/_app/skills.tsx` |
| `/team-bots` | `/bots` | Static redirect | `_authed/_app/team-bots.tsx` |
| `/bots/$agentId/memory` (`!offersMemory`) | `/bots/$agentId/access` | Personal edition redirect | `_authed/_app/bots.$agentId.memory.tsx` |
| `/admin/plugins/*` (`personal`) | `/connections/*` (`/composio`, `/arcade` -> `/connections/browse/*`) | Preserves subpath | `personalAdminRedirect` (`manage-paths.ts`) |
| `/admin/{skills,credentials,computers,audit}/*` (`personal`) | `/settings/{skills,credentials,computer,activity}/*` | Preserves subpath (e.g. `/new`) | `personalAdminRedirect` (`manage-paths.ts`) |
| Other `/admin/*` (`personal`) | `/settings` | Fallback for team-only admin pages | `personalAdminRedirect` (`manage-paths.ts`) |
| `/channel/$channelId` (`agentIds.length !== 1`) | `/group/$channelId` | Multi-bot conversation redirect | `_authed/_app/channel/$channelId.tsx` |

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

CEO, Data Fabric and Company Brain candidates extend existing domains only after approval. Preserve ownership and avoid duplicate services.

Related: [EXPANSION-TRACEABILITY.md](project/EXPANSION-TRACEABILITY.md).
