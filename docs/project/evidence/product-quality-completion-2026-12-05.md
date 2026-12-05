# Product Quality Completion Evidence — 5 December 2026 (MYT)

- **Branch / Base:** `feat/t4-local-verify-env-20261205` on `origin/main` (`32b3817`).
- **Governance Boundary:** No `kanban.json`, `feature-registry.json`, `legacy-requirements.json`, `contract-lock.json`, `DESIGN-SYSTEM.md`, or retired `MCR` card was modified.

## 1. Deliverables Implemented

1. **Task 4 (`445290d`):** `scripts/local-verify-env.ts`, `scripts/local-verify-env.ps1`, `scripts/local-verify-env.test.ts` — detects stale shell `DATABASE_URL` overrides, redacts credentials, enforces `TEST_DATABASE_URL` isolation, and reads `server/drizzle/meta/_journal.json` (`94` entries).
2. **Task 5 (`0c77da7`, `6b61075`):** `scripts/verify-routes.ts`, `scripts/verify-routes.test.ts` — Playwright route verification harness + `--classify-no-screen` breakdown (`41` no-screen verified features: `2` `computer_runtime`, `39` `potential_web_gap`).
3. **Task 6 (`ef6e040`):**
   - `app/src/components/automation/automation-page.tsx`: renamed tab & panel from *Execution History* to *Routine History* / *Routine Run History* with explicit scope disclosure.
   - `app/src/routes/_authed/settings/components-gallery/index.tsx`: replaced ambiguous `"Renderer ready"` with `Renderer compiled`, `Access: all Bots` / `Restricted (N Bot withheld)`, and `Runtime not probed` / `Draft changes pending`.
   - `app/tests/product-quality-upgrades.test.tsx`: updated tests to verify the honest labels.
4. **Task 3 (`828bb6d` cherry-picked cleanly):** normalized 25 arbitrary font sizes (`107 -> 82`) and added `type="button"` on `SidebarRail`.
5. **Task 9 (`ADR 0009`):** `docs/project/adr/0009-product-acceptance-evidence-tiers.md` (Proposed, pending Owner approval).

## 2. Dated Correction to Prior Audit Claims

- **Button `type=` AST Correction (5 Dec 2026):** Direct TypeScript AST inspection across all `471` `.tsx` files in `app/src` (`828bb6d`) observed **`153` `<button>` elements and `0` missing `type=`**. The earlier `66 / 65 / 64` figures in `product-quality-acceptance-audit-2026-12-05.md` and `product-quality-review-2026-12-05.md` were regex false positives caused by `>` inside JSX arrow functions.

## 3. Empirical Database & Production Proof

- **Production `BO-ASUS` (`bo-gangniagabot-pg`, read-only SSH inspection):** `128` `public` tables, **`94/94` migrations** in `drizzle.__drizzle_migrations`, `workflow` present (`1`), `projects` present (`1`), `15` rows in `public.skills` (all `origin=catalogue`, `installed_by IS NULL`), `4` rows in `public.agents`. The local `.env` `HTTP 500` was caused by an older local `.env` Supabase instance (`90` migrations, `109` `public` tables), not production.
- **Disposable PostgreSQL (`pgvector/pgvector:pg17`):** Applied `94/94` Drizzle migrations (`MIGRATE_RC=0`), verified `pg_dump` + `psql` restore roundtrip, and passed **`243/243` real-DB server tests** (`SERVER_TESTS_RC=0`) across 8 suites.

## 4. Honest Limitations

- Live Google OAuth interactive browser sign-in on `https://gangniaga.my/` was not re-run in this session.
- Local dev server route-harness live crawl (`127.0.0.1:3001` / `:3010`) did not start cleanly inside the background PowerShell wrapper (`LOCAL_SRV_UP=False`); `verify-routes.ts` is verified via `--dry-run`, `--classify-no-screen`, and unit tests.
- Production `public.skills` installation (`15` catalogue rows) and `ADR 0009` approval remain Owner-gated.


## Owner Approval, PR #4 Merge & BO-ASUS Skill Grant Correction (2026-12-05)

- **PR #4 Merged to `main`:** `9a7fda34794b75ff5ad323cb031a5e763b99f4b3` after all `25/25` `full-ci` GitHub Actions jobs passed (run `47515265332`, including `image`, `component dockerfiles`, `tests` shards 1–5, `migrations`, `build`, `project-contract`, `verify`).
- **ADR 0009 Accepted:** Owner formally approved `docs/project/adr/0009-product-acceptance-evidence-tiers.md` (`Proposed` → `Accepted` on `2026-12-05`).
- **Dated Empirical Correction (`BO-ASUS` `bo-gangniagabot-pg` Skills):** Read-only inspection of `public.plugin_grants` on `2026-12-05` confirmed `22` active `skill` grants (`granted_by = 'tenant-package'`) and `168` `mcp` grants across all 4 production Bots (`general-assistant`, `finance-specialist`, `knowledge`, `risk-analyst`), including `business-sop-lookup`, `research-public-web`, and `b2b-transaction-audit`. The `installed_by IS NULL` column in `public.skills` reflects `origin = 'catalogue'` seeding by `tenant-package.ts`, not uninstalled status; no production DB mutation was required.
