# Research and reference decisions — 2026-11-20
These sources justify the engineering process; they are not source code licensing permission or evidence the GANGNIAGA features work. Recommended process below is local adaptation, not quotation. Read only when changing guidance or investigating a version-specific uncertainty.
- OpenAI, Custom instructions with AGENTS.md: https://learn.chatgpt.com/docs/agent-configuration/agents-md — durable scoped agent instructions; keep repo entry short and link detail.
- Anthropic, Effective harnesses for long-running agents: https://www.anthropic.com/research/effective-harnesses-for-long-running-agents — initializer, durable feature list, progress file, incremental tests; no context-window reliance.
- DORA, Working in small batches: https://dora.dev/capabilities/working-in-small-batches/ — short changes with rapid feedback, not mega branches.
- DORA, Continuous integration: https://dora.dev/capabilities/continuous-integration/ — frequent integration and automated tests.
- Martin Fowler, Architecture Decision Record: https://martinfowler.com/bliki/ArchitectureDecisionRecord.html — record significant decisions and consequences; append superseding ADRs.
- GitHub, About protected branches: https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches — required review and checks; GitHub rules must be configured and verified.
- Git, worktree: https://git-scm.com/docs/git-worktree — isolated branches in one repo, not same dirty files.
- OpenAI, Evaluation best practices: https://developers.openai.com/api/docs/guides/evaluation-best-practices — representative datasets and continuous evals; deterministic safety assertions.
- OpenAI, Evaluate agent workflows: https://developers.openai.com/api/docs/guides/agent-evals — inspect actual traces; diagnose workflow-level errors.
- NIST SSDF: https://csrc.nist.gov/Projects/ssdf — secure development integrated into lifecycle.
- OWASP AI Agent Security: https://cheatsheetseries.owasp.org/cheatsheets/AI_Agent_Security_Cheat_Sheet.html — enforce authorization outside model, least privilege, prompt injection test.
- OWASP AI Agent and MCP Security: https://owasp.github.io/DevSecOpsGuideline/2-Process/2-2-Develop/2-2-5-AI-Agent-and-MCP-Security/ — scoped agents, network/tool controls and untrusted inputs.

Local sources and observed state: EVIDENCE-INDEX.md. Preserve date/version and source evidence for all newly researched facts.

<!-- gn-alignment-20261129-v2 -->
## Current scope and alignment

Expansion candidates have their own source and disposition register; external source claims remain to be independently verified before adoption. Preserve original reference manifest.

Related: [OBSIDIAN-CAPABILITY-REGISTRY.md](OBSIDIAN-CAPABILITY-REGISTRY.md), [EXPANSION-TRACEABILITY.md](EXPANSION-TRACEABILITY.md).
