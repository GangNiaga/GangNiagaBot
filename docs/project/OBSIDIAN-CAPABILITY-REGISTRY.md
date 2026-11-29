# Obsidian capability registry

Status: proposed research register, 2026-11-29; consolidated earlier findings, not a fresh source/security audit. [Company Brain](COMPANY-BRAIN.md) defines authority. No plugin installed. Before adoption verify upstream repository, exact version/license/dependencies, maintenance, advisories, permissions, Windows compatibility, tests and rollback. Core first; third-party code requires explicit review.

| Candidate | Source | Disposition |
| --- | --- | --- |
| Markdown, Properties, Bases, Canvas, Graph, Backlinks, Templates, Workspaces | https://help.obsidian.md/ | Core pilot |
| CLI/headless | https://help.obsidian.md/ | Verify prerequisites, restricted access |
| Official skills | https://github.com/obsidianmd/obsidian-skills | Inspect markdown, bases, canvas, CLI, headless |
| Web Clipper | https://github.com/obsidianmd/obsidian-clipper | Human capture |
| Defuddle | https://github.com/kepano/defuddle | Compare existing extraction |
| Knap | https://github.com/obsidianmd/knap | Verify export capability |
| QuickAdd | https://github.com/chhoumann/quickadd | Conditional scoped macros |
| Templater | https://github.com/SilentVoid13/Templater | Defer scripts unless needed |
| Dataview | https://github.com/blacksmithgu/obsidian-dataview | Compare Bases; restrict JS |
| Tasks | https://github.com/obsidian-tasks-group/obsidian-tasks | Human tasks only |
| Note Toolbar | https://github.com/chrisgurney/obsidian-note-toolbar | Conditional navigation |
| Linter | https://github.com/platers/obsidian-linter | Formatting only |
| Excalidraw | https://github.com/zsviczian/obsidian-excalidraw-plugin | Compare Canvas |
| Smart Connections | https://github.com/brianpetro/obsidian-smart-connections | Benchmark local related notes |
| Copilot | https://github.com/logancyang/obsidian-copilot | Defer duplicate AI UI |
| Omnisearch | https://github.com/scambier/obsidian-omnisearch | Compare native search |
| Obsidian Git | https://github.com/Vinzent03/obsidian-git | Conditional versioning, no backup substitute |
| Local REST API | https://github.com/coddingtonbear/obsidian-local-rest-api | Defer unrestricted API; review traversal and code execution advisories |
| QMD | https://github.com/tobi/qmd | Conditional retrieval/MCP benchmark |
| sqlite-vec | https://github.com/asg017/sqlite-vec | Conditional native extension |

## Research expansion
Official plugin directory https://obsidian.md/plugins and registry https://github.com/obsidianmd/obsidian-releases/blob/master/community-plugins.json ; inspect source, manifest, releases, issues and advisories. Reddit r/ObsidianMD experiences are qualitative, YouTube demonstrations require verification of actual behavior. LLM Wiki reference https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f ; no wholesale source copying. Record evidence per candidate rather than popularity claims.

Research domains and gates: AI/MCP (scoped authorization), graph (typed links vs semantic benefit), BI (correct totals), workflow (idempotent proposals), external DB/API (read-only projection), CRM (no competing ledger), visual programming (portable safe Canvas), financial/spreadsheet (published reports), sync (conflict and privacy tests), publishing (explicit approval), PDF extraction (reuse library), multimedia/YouTube (provenance/rights), security (supply chain and path boundary), dashboard (watermark), SDK (https://github.com/obsidianmd/obsidian-api ; narrow integration only). These fifteen domains remain research backlog, not fully audited.

Adoption order: Owner-only core pilot; reviewed pinned human automation; FTS5 baseline and optional semantic benchmark; advanced integrations only on measured need. No unrestricted filesystem, developer commands or secrets to Bots.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

### Adoption record
For each candidate retain stable ID, category, upstream URL, inspected tag/commit/date, license text, manifest/version, maintenance evidence, advisory search and result, dependencies, permissions, data egress, Windows/host compatibility, overlap, disposition, acceptance command and rollback. Unknown fields remain NOT_VERIFIED; no fabricated license, CVE status or benchmark. Research all 15 listed domains via official registry/source and qualitative Reddit/YouTube evidence; do not equate popularity or demo with security.
Pilot core Markdown/Properties/Bases and existing search/export first. Test plugin in disposable vault with synthetic content, no secrets, restricted network/filesystem, pinned package and restore/uninstall procedure. Reject unrestricted developer execution for Bots, shared-vault private memory, and duplicate task/approval authority. Only adopt candidate when specific measured gain and reviewed permissions justify it. Human-only tool can be useful without being an agent tool.

Related: [COMPANY-BRAIN.md](COMPANY-BRAIN.md), [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md).
