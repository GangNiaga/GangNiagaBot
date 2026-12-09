# GangNiagaBot technical reference (OpenBot-derived documentation)

**Panduan pembaca:** [Dokumentasi GANGNIAGA](handbook/README.md) dan [status ciri](handbook/status.md). Gunakan [GANGNIAGA Product & Operations Handbook](GANGNIAGA.md) untuk rujukan operasi dalaman. Rujukan teknikal di bawah kekal berasingan daripada bukti pelancaran.

## Peranan dokumen (living docs)

- **MAP/INDEX (navigasi):** docs/README.md (fail ini) + project/START-HERE.md + project/WORKSPACE-MAP.md
- **STATUS (snapshot bertarikh, sentiasa baca terus):** handbook/status.md + project/HANDOVER.md + project/EVIDENCE-INDEX.md
- **CANONICAL DATA (jangan percayai bilangan dalam prose):** project/kanban.json, project/feature-registry.json, project/contract-lock.json
- **HISTORY (jangan treat sebagai sedia ada):** project/evidence/ (242 receipts), project/handoffs/ (186), project/reference/consolidation-2026-11-18/, GANGNIAGA-REVIEW-*.md, HANDOFF-*.md, project/KANBAN.md + project/ROADMAP.md (self-labelled historical), dan snapshot basi yang ditandai dengan banner "HISTORICAL SNAPSHOT"
- **PROPOSED (belum diterima):** project/CEO-ORCHESTRATION-PLAN.md, DATA-FABRIC.md, COMPANY-BRAIN.md, MANUS expansion specs
- Banner HISTORICAL SNAPSHOT = angka di dalamnya basi; rujuk kanban.json.

**Latest direction:** [Hermes hybrid integration](project/HERMES-HYBRID-INTEGRATION.md) and [ADR 0005](project/adr/0005-hermes-hybrid-capability-engine.md) — reuse-first, direct baseline, gated agentic execution, Desktop/Webapp, messaging and Android.

**Owner execution crosswalk:** [OWNER-EXECUTION-ALIGNMENT.md](project/OWNER-EXECUTION-ALIGNMENT.md) is the navigation bridge for runtime, CEO/workforce, Company Brain and proposed Data Fabric. Existing feature ownership and canonical engineering rules are unchanged.

**Live board is authoritative.** Card and feature counts live in [project/kanban.json](project/kanban.json) and [project/feature-registry.json](project/feature-registry.json). Do not read a count printed in any document as current state — snapshots in the 79-, 95-, 146-, 154-, 158-, 164- and 167-card ranges are all historical.

For the Owner workspace pilot, follow [runtime and database identity](configuration.md) and the [CEO plan for workforce delegation and Company Brain](project/CEO-ORCHESTRATION-PLAN.md).

**Development execution entry:** [project/SESSION-PROMPT.md](project/SESSION-PROMPT.md), then [project/START-HERE.md](project/START-HERE.md). The pages below document source surfaces and upstream design; they do not prove complete runtime acceptance, current readiness or a READY task. Use live [kanban.json](project/kanban.json) and focused tests. For current audit crosswalk see [project/ALIGNMENT.md](project/ALIGNMENT.md). Original OpenBot documentation below is retained as technical reference for GangNiagaBot; upstream names are not instructions to rebrand or replace the product.

Start with the root [README](../README.md), then use these references:

- [Architecture](architecture.md): services, ports, browser governance, computers, components, plugins, knowledge, and security boundaries.
- [Configuration](configuration.md): environment variables and tenant package YAML.
- [Personal edition](personal-edition.md): OpenBot for one person, with no sign-in and no Admin.
- [Development](development.md): local setup, migrations, ports, and quality checks.
- [Coworkers](coworkers.md): durable Bot profiles, channels, visibility, deletion, and external AG-UI registration.
- [Routines](routines.md): standing instructions a Bot runs on a schedule, the worker that fires them, and who they run as.
- [Automatic Learning](automatic-learning.md): which Bots contribute conversations to a Learning container, and receive its published skills.
- [Public-web research](web-research.md): search and page reading through Parallel, Exa or Firecrawl.
- Plugins, one connector per page — what an administrator registers, what each person consents to, and what the failures mean:
  - [Composio](plugins/composio.md): the broker, and so the one page here that is a catalogue of apps rather than a single connector.
  - [Google Drive](plugins/google-drive.md)
  - [Arcade](plugins/arcade.md)
  - [Notion](plugins/notion.md)
- [Deployment](deployment.md): the container, what is in the image, minimum sizes, and the platform notes.
- [Kubernetes](../charts/openbot/README.md): the Helm chart, what a cluster needs before it, and the values that differ per cloud.
- [Releasing](releasing.md): how a release is proposed, reviewed and published.
- [Installer runbook](installer-runbook.md): build an installer, release it, install it on a clean machine, and check that it is the build you meant.
- [Windows desktop signing](windows-signing.md): protected Azure Key Vault signing and verification of the app and NSIS installer.
- [Desktop install](desktop-install.md): the desktop app's setup flow, who owns each step, and the decisions behind it.
- [Desktop provider OAuth](../desktop/PROVIDER_OAUTH.md): what a distributor configures to offer Google and xAI sign-in in a desktop build.
- [Desktop telemetry](../desktop/TELEMETRY.md): every event the desktop app sends, and what it carries.

## Build the public handbook

The standalone handbook uses the same Markdown as the [GitHub handbook](handbook/README.md). Only `docs/handbook` is a source directory. The project board, owner operations, old handoffs, and release evidence must never be part of the published output.

```sh
npm ci --prefix docs/handbook
npm run --prefix docs/handbook build
npm run --prefix docs/handbook preview
```

The deployable static files are in `docs/handbook/dist`. For public hosting use a separate docs project, not the production app project or a mirror of `docs/`. Review the public output before promoting it. The sidebar, page map and local search follow the reader-first approach in [Hermes Agent Docs](https://hermes-agent.nousresearch.com/docs), [GitHub README guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes) and [Diátaxis](https://diataxis.fr/).

Do not include credential values, customer data, transcripts, or local-only notes in public docs.

<!-- gn-expansion-navigation-v1 -->
## Current expansion specifications (proposed)

- [DATA-FABRIC.md](project/DATA-FABRIC.md)
- [COMPANY-BRAIN.md](project/COMPANY-BRAIN.md)
- [OBSIDIAN-CAPABILITY-REGISTRY.md](project/OBSIDIAN-CAPABILITY-REGISTRY.md)
- [NIAGA-HUB-INFRASTRUCTURE.md](project/NIAGA-HUB-INFRASTRUCTURE.md)
- [EXPANSION-TRACEABILITY.md](project/EXPANSION-TRACEABILITY.md)

These refine Owner alignment; they are not accepted ADRs or implementation evidence. Existing kanban.json, feature-registry.json, protected contracts and release gates remain authoritative. Register only verified approved gaps through change control; do not create another task queue.
