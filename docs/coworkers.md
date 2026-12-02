# Coworkers

**CEO workforce pilot:** General Assistant is the entry point. Verify authenticated SOP handoff to Pusat Ilmu and back with citations, audit and persistence before expanding roles. See [owner execution alignment](project/OWNER-EXECUTION-ALIGNMENT.md). Kilo coding workers are not product Bot profiles.

For the GangNiaga workforce pilot, see the [CEO mandate, handoff acceptance and proposed specialist roles](project/CEO-ORCHESTRATION-PLAN.md).

A coworker is a Bot with a durable profile and standing role. The role is sent with every run so the user does not have to restate the job in each channel.

## Data model

| Piece                | Table                           | Purpose                                                                                  |
| -------------------- | ------------------------------- | ---------------------------------------------------------------------------------------- |
| Runtime agent        | `agents`                        | Type (built-in, remote AG-UI or remote Mastra), endpoint or prompt, optional key reference. |
| Profile              | `agent_profiles`                | Name, title, role, avatar seed, owner, visibility, and soft deletion.                    |
| Personal roster      | `agent_preferences`             | Per-user hidden and pinned state.                                                        |
| Team publication     | `team_bot_publications`         | A Bot its owner has published to the whole team or to named people and groups.          |
| Channel              | `channels`                      | Conversation membership and coworker binding.                                            |
| Intelligence mapping | `intelligence_channel_mappings` | Channel-to-thread mapping.                                                               |

Package-provided agents are public and ownerless. User-created coworkers are owned by the creator.

## Standing role

Remote coworkers receive a system message derived from their title and role description:

```text
You are Expense Manager, Finance Operations.

Review receipts, categorize expenses, and prepare reimbursement reports.

This standing role applies in every channel. Treat channel messages as task-specific instructions within it.
```

A further provenance block is appended by the deployment rather than the package: it tells the
coworker to say where each answer came from, to mark plainly anything it answers from its own
knowledge rather than from a source, and never to present the latter as the former. A second block
tells it how to read the untrusted-content envelope its tool results carry. Being deployment-wide,
both cannot be forgotten from the next coworker somebody adds.

The message is ordinary AG-UI system content, so it works with any AG-UI-compatible backend. Editing the role affects the next run.

## Visibility

| Visibility | Who can see and run it      |
| ---------- | --------------------------- |
| `private`  | Owner and administrators.   |
| `public`   | Everyone in the deployment. |

Filtering happens in server/database queries. Package-provided agents cannot be edited or deleted through the product.

An owner can also publish a Bot as a Team Bot, to everybody signed in or to named people and groups
(`/api/team-bots`, the Bot's **Sharing** page). Publishing is a separate, revocable record; the Bot's own
visibility is unchanged by it. A published Bot stays invisible to teammates until it has a role
description and a name other than a placeholder such as "New Bot".

A Team Bot reaches a Personal app through its **owner's own account** when the owner has connected
it — for everyone it is published to, triggers included — and otherwise through the asker's own
account, with their consent. A Shared app is the governed alternative: one account that belongs to
the deployment, with an administrator approving who may use it through each Bot. See
[Composio → Shared apps](plugins/composio.md#shared-apps).

## Channels

Starting a channel creates a new conversation and Intelligence thread. Two channels with the same coworker stay separate.

Each channel routes through a channel-local proxy agent id, pinned to that channel's thread id, then forwards to the coworker runtime id.

## Deleting and hiding

Deleting is soft. The coworker stops running, but existing channels remain readable for their members and restore as tombstones.

Hiding and pinning are personal roster state. Hiding removes the coworker from one user's list without disabling the coworker for anyone else; pinning moves it into the **Pinned** section at the top of `/bots` for that user only. A Team Bot an administrator assigned to a group is always pinned for its members.

## Default endpoint

Product-created coworkers use:

```dotenv
MANAGED_AGENT_AG_UI_URL=http://localhost:4201/ag-ui
```

That is `agent-langgraph`, which runs a real framework and its own tool loop. The proof-of-concept on
`4200` hand-writes the protocol and leaves the loop to whatever is watching, so it is a reference
rather than something to build a deployment on.

The URL is optional. Set it with `MANAGED_AGENT_TOKEN`, or leave it unset: product-created coworkers
then need their own endpoint, and a package agent whose endpoint expands to nothing is omitted
rather than registered against a missing host. A leftover token with no URL is ignored.
Package-provided agents otherwise use their own `agents.yaml` configuration.

## Register an external AG-UI agent

In `agents.yaml`:

```yaml
agents:
  - id: risk
    name: Risk
    title: Risk & Compliance
    role_description: Investigate policies and controls.
    type: remote-ag-ui
    endpoint: http://risk.internal/ag-ui
```

In the product, create a coworker from `/bots` and edit it from its page's **Setup**, and set:

- name;
- title;
- role description;
- visibility;
- optional endpoint;
- optional authorization header.

Endpoint registration uses target checks. Cloud metadata addresses are refused under every configuration. Optional keys are write-only: sending a key stores/replaces it, omitting it keeps the existing key, and APIs do not return it.

`POST /api/agents/test-connection` checks whether an endpoint answers before saving it.

### Hermes Agent on NIAGA-HUB

This Windows installation registers **Hermes Agent** as a private external coworker. The GangNiagaBot UI on port 3010 sends chat through the Bot server on port 3001. The server calls the local adapter at `http://127.0.0.1:18643/ag-ui`. The adapter translates text turns into streaming requests to the installed Hermes gateway at `http://127.0.0.1:8642/v1/chat/completions` and returns the completed reply as AG-UI events. These loopback addresses assume that the Bot server runs on NIAGA-HUB.

**Capability contract.** The adapter accepts a text turn, streams it to the Hermes gateway, and returns the completed reply as AG-UI events. It stops a run that requests approval. GangNiaga tool grants are not forwarded, and Hermes uses its own configured tools and memory.

**Local setup and recovery.** The adapter and its tests live in the workspace's `.local-stack` directory, outside this repository, so the host-specific commands below are operator steps rather than a product surface. On a configured host:

1. Check the existing Bot in **Bots → Hermes Agent → Setup**. For a fresh registration choose **Connect a custom agent → An agent you already run**, select private visibility and enter the adapter's AG-UI URL. Use the existing bridge bearer credential from the local credential file under `%LOCALAPPDATA%\GangNiaga`. The adapter separately reads the gateway API key from the installed Hermes profile. Keep both values out of project documents and logs.
2. Check `curl.exe -fsS http://127.0.0.1:18643/health` from CMD. If the adapter is stopped, from the GangNiagaBot repository run `.\scripts\start-hermes-bridge.ps1 -Check` and then `.\scripts\start-hermes-bridge.ps1`. The recovery script validates loopback listeners, reuses local credentials, leaves a healthy bridge unchanged, and never restarts Hermes or stops another process. See [hybrid integration](project/HERMES-HYBRID-INTEGRATION.md). Starting this adapter requires the configured Hermes gateway and credentials for a working chat.
3. Open **Message Hermes Agent**, send a short prompt asking for a unique reply and verify the assistant's answer in the UI. For adapter regression tests run `bun test hermes-bridge.test.mjs` in the same directory.

**Model selection.** Run `hermes model` in CMD on NIAGA-HUB under the Windows user running this gateway. Choose the provider, authenticate if prompted and select the default model. Start a new Bot conversation for verification. Existing gateway sessions may keep their model. To apply the setting across sessions, finish active work first, then use `hermes gateway restart`. The bridge sends the gateway's `hermes-agent` alias, so its endpoint and Bot registration stay valid. Confirm the selected provider/model in Hermes and verify a new UI reply. [Hermes model configuration](https://hermes-agent.nousresearch.com/docs/user-guide/configuring-models)

**Observed on 28 November 2026.** A UI request of 138,549 bytes exceeded the original 128 KiB adapter limit. The installed adapter now accepts up to 512 KiB. Five timeout errors were also recorded with the previous 90-second deadline. The adapter now waits up to 240 seconds for a complete reply and reports an explicit timeout. After restart, six adapter tests passed and the UI displayed the expected reply in 31 seconds. For recurring errors inspect the adapter error log under `.local-stack/logs/` and the Hermes profile's `logs/gateway.log` for the same turn.

**Open limitation.** The bridge derives a Hermes session ID from each thread ID. In the live isolation check a fresh channel nevertheless returned the code supplied in another channel. The source of that recall remains unresolved. Use this setup for single-user testing. Separate channels in the UI do not establish isolated external-agent memory.

### Other external coworkers

| Candidate | Example project task | Integration path |
|---|---|---|
| LangGraph agent | Route a marketing draft through a review step | Start from the project's `agent-langgraph` service described above and configure its endpoint and credential. |
| Pydantic AI agent | Extract invoice fields into a validated schema | Serve the agent using its AG-UI integration and register that service as a private coworker. [Pydantic AI integration](https://pydantic.dev/docs/ai/integrations/ui/ag-ui/) |
| Google ADK agent | Coordinate research and drafting agents for a campaign | Expose the agent through the AG-UI ADK adapter, then register and test the endpoint. [Google integration example](https://developers.googleblog.com/en/developers-guide-to-ai-agent-protocols/) |

These are integration options. Verify a real reply, cancellation, approval behavior and thread separation on the selected runtime before sharing it with other users. KiloCode's existing fleet role runs delegated project tasks. An interactive KiloCode coworker would need its own tested chat transport.

## Capabilities

A coworker's role does not grant capabilities. Capabilities are governed separately:

- browser and file actions go through the computer gateway policy;
- components are published deployment-wide and can be withheld per Bot;
- MCP tools are granted per Bot by administrators;
- personal skills can be attached only to Bots the author owns;
- deployment skills are managed by administrators.

See [architecture.md](architecture.md).

<!-- gn-alignment-20261129-v2 -->
## Current execution alignment (29 November 2026)

CEO is one role; General Assistant remains current direct baseline, Hermes is the proposed scoped agentic runtime pending isolation and latency gates. See [hybrid integration](project/HERMES-HYBRID-INTEGRATION.md). Six specialists and Hermes depend on actual roster/grants. Three candidate roles need recurring demand. No automatic registration or grant.

Related: [CEO-ORCHESTRATION-PLAN.md](project/CEO-ORCHESTRATION-PLAN.md), [OWNER-EXECUTION-ALIGNMENT.md](project/OWNER-EXECUTION-ALIGNMENT.md).
