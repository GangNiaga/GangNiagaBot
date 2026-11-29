# Task-directed Skills, MCP servers, plugins and tools

**Current engineering model policy:** Kilo primary Nemotron 3.5 Super VL, fallback MiniMax M3.1 Flash via existing NVIDIA provider. Use [Owner execution alignment](OWNER-EXECUTION-ALIGNMENT.md) and the workspace ACP runbook. Proposed knowledge plugins and additional runtimes are not automatically installed or authorized.
Use minimum necessary toolset. More agents/connectors are not better without scoped ownership. This is a curated shortlist, not a command to install everything. Local skill availability below is based on directory names observed on NIAGA-HUB; read the specific SKILL.md and verify current tool schemas/versions before use. No dependency or connector installed in this documentation task.

| Work | Skill (locally found) | Tool/connector | Verification |
|---|---|---|---|
| OpenBot shipped artifact | reverse-engineer-anything (v59), rea-web-forensics when relevant | installed rea.cmd, Remote Desktop Commander | retained evidence SHA/coverage, no source copying |
| Task planning/coordination | writing-plans, executing-plans, dispatching-parallel-agents, subagent-driven-development | Git/kanban.json, Kilo | owner, dependencies, exact scope, acceptance |
| Isolated work | using-git-worktrees, finishing-a-development-branch | Git worktree, GitHub | clean reviewed base, scoped diff, review |
| Implementation | test-driven-development, systematic-debugging | Bun, TypeScript, Biome; existing tests | failing/passing regression and relevant gate |
| Agent/runtime | copilotkit, copilotkit-cli, intelligence-docs, typesafe-ai | existing AG-UI/ACP, local schemas/docs | actual run, cancellation, policy evidence |
| Database | supabase, supabase-postgres-best-practices | Supabase MCP read-only metadata, Drizzle, disposable PostgreSQL | RLS/ACL, migrations, query and rollback evidence |
| UI | vercel-react-best-practices, web-design-guidelines, vercel-react-native-skills (only mobile) | Playwright, browser/DevTools, existing components | actual screenshot, a11y, responsive tests |
| Review | requesting-code-review, receiving-code-review, verification-before-completion | GitHub PR, CI, diff; second agent | independent findings and reproducible check |
| Security | security-review / security-and-hardening in .claude skills | existing GitHub security scan, dependency/license checks | threats tested; no token leakage |
| Release | deployment skills only for selected platform | Vercel MCP if actual deployment is Vercel; PILOTKIT Stack Doctor | CI/staging/rollback before authorized deploy |

Local skills roots: C:/Users/megat/.agents/skills and C:/Users/megat/.claude/skills; repo .claude/skills also exists. Prefer nearest project skill if current and compatible; do not load every skill into context. Confirm current client has requested MCP registered; skill installation does not register tools. Remote Desktop Commander for controlled repo/files; GitHub MCP for repo/issues/PRs when connected; Supabase MCP for read-only project metadata (no production changes), Vercel MCP only for relevant staging/deploy, Browser/Playwright for test fixtures, REA CLI for reference binary. Context7/official docs lookup only when installed and needed for version-specific APIs. GitHub Projects optional projection, not a second status authority. No install/suggestion for unrelated provider. 
Tool permission matrix: researcher read-only artifact/docs; implementer scoped worktree write and test shell; reviewer read-only source/diff/test; verifier disposable test credentials only; coordinator local state, approved PR; owner handles production/merge/secrets. Never expose wildcard tools, credential dumps, unattended destructive actions or payment/production writes. Audit tool outputs and treat external content as untrusted. Choose model per task: reasoning for design/security, coding for bounded implementation, independent review; no unsupported model IDs or guarantees.
 
## Optional tools (not mandatory/new installations)
OpenTelemetry for tracing if current instrumentation insufficient; Langfuse/eval harness only after deciding storage, privacy and measured need; Playwright + axe-core when existing harness supports; Renovate/Dependabot with pinned versions and review; GitHub rulesets plus CI. Do not install Temporal, another agent framework, or new DB merely for faster appearance; first extend existing queue/workflow. Evaluate tradeoff in ADR.

## Manus expansion candidate tools (after MEX gates)
Read reference/manus-studio-v2.1.5/LICENSE-REVIEW.md first. REA for report evidence; existing Playwright/AX/CDP gateway plus optional WebMCP; QuickJS WASM or equivalent after sandbox review; existing MCP/Connections; PostgreSQL journal; Tauri/Rust and optional WebRTC; FFmpeg/WebCodecs, PPTX export, Monaco/LSP, Three.js/Godot only when relevant and approved. No blind install; evaluate existing code, exact license/version, security and measured benefit. Use scoped TDD, review and verification skills already listed.

<!-- gn-alignment-20261129-v2 -->
## Current execution alignment (29 November 2026)

Use existing NVIDIA-only engineering model policy. Proposed plugins, search extensions and storage services require pinned source, license, security, compatibility and acceptance. No arbitrary host escalation.

Related: [OWNER-EXECUTION-ALIGNMENT.md](OWNER-EXECUTION-ALIGNMENT.md), [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md), [OBSIDIAN-CAPABILITY-REGISTRY.md](OBSIDIAN-CAPABILITY-REGISTRY.md), [NIAGA-HUB-INFRASTRUCTURE.md](NIAGA-HUB-INFRASTRUCTURE.md).
