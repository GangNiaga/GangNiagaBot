import {
  NiagaIcon,
  type NiagaIconName,
} from "@/components/edition/niaga-icons";

const capabilityGroups = [
  {
    title: "CEO, Project Rooms & Boardroom",
    icon: "boardroom",
    detail:
      "Give THE BOSS an objective and budget. Review the proposed plan, track the work in a Project Room, and record owner decisions in the Boardroom.",
    features: [
      "CEO mandates",
      "Project Rooms & Virtual Office",
      "Approvals & cash forecasts",
    ],
  },
  {
    title: "Bots, chat & teamwork",
    icon: "workforce",
    detail:
      "Set up specialist Bots and work with them in individual chats, multi-Bot groups or shared channels.",
    features: [
      "Bot profiles, templates & marketplace",
      "Bot sharing & responsibilities",
      "Chat history, queue & context recovery",
    ],
  },
  {
    title: "Components Gallery & connections",
    icon: "connections",
    detail:
      "See what each component can do, connect supported accounts and check what your Bots are allowed to use.",
    features: [
      "Components Gallery & connection setup",
      "Plugin marketplace & MCP tools",
      "Optional shopping, travel & booking connectors",
    ],
  },
  {
    title: "Workflow Canvas, Routines & Bot Goals",
    icon: "workflow",
    detail:
      "Define multi-step work once, schedule recurring jobs, and review where a run paused, failed or needs approval.",
    features: [
      "Visual canvas, versions & recovery",
      "Schedules, events & webhooks",
      "Parallel steps, budgets & approvals",
    ],
  },
  {
    title: "Library, knowledge & skills",
    icon: "library",
    detail:
      "Organize files and SOPs, turn repeatable procedures into skills, and give Bots access to only the knowledge they need.",
    features: [
      "File Library, previews & search",
      "Workspace files, shared data & memory",
      "Skill creation and revisions",
    ],
  },
  {
    title: "Browser & computer use",
    icon: "computer-use",
    detail:
      "Review work in the browser dock and use authorized computer tools on an enrolled device. Remote tools depend on your setup and permissions.",
    features: [
      "Browser profiles, live view & downloads",
      "Enrolled computers & remote sessions",
      "WebMCP & authorized browser actions",
    ],
  },
  {
    title: "Developer Studio & site previews",
    icon: "studio",
    detail:
      "Work on code in local projects, inspect previews and publish supported static sites through configured hosting.",
    features: [
      "Terminal, Git & project checkpoints",
      "Local previews & code diagnostics",
      "Static sites & specialist development tools",
    ],
  },
  {
    title: "Customers & finance",
    icon: "customers",
    detail:
      "Manage customer records in the workspace. Use connected payment data and Boardroom forecasts when those integrations are configured.",
    features: [
      "Customer CRM & synced records",
      "Payment/customer sync",
      "Cash forecasts for owner review",
    ],
  },
  {
    title: "Messaging & voice",
    icon: "voice",
    detail:
      "Use configured channels to talk to Bots and route messages. Speech and voice features depend on the installed runtime.",
    features: [
      "WhatsApp, Telegram & Discord",
      "Speech-to-text, dictation & text-to-speech",
      "Recording-to-skill on supported devices",
    ],
  },
  {
    title: "Models, runtimes & hosting",
    icon: "dashboard",
    detail:
      "Choose a configured provider and runtime for the work, review model usage and select an available local or remote server.",
    features: [
      "Provider accounts, backups & usage",
      "Custom runtimes, ACP & Bot imports",
      "Local, remote & hosted server management",
    ],
  },
  {
    title: "Governance, security & admin",
    icon: "audit",
    detail:
      "Configure who can use which tools and data, review approvals and inspect the audit trail.",
    features: [
      "Approval policies & scoped access",
      "People, providers & device administration",
      "Credential vault & audit logs",
    ],
  },
  {
    title: "Living Agents, desktop & mobile",
    icon: "bots",
    detail:
      "See activity for Bots you’re allowed to view. Supported native clients add features such as the Desktop Pet and task notifications.",
    features: [
      "Living Agent status & Desktop Pet",
      "Native notifications & workspace handoff",
      "Mobile remote controls where supported",
    ],
  },
] as const satisfies readonly {
  title: string;
  icon: NiagaIconName;
  detail: string;
  features: readonly string[];
}[];

// The lead stories are shown first. Supporting product areas remain in the index.
const leadIndices = new Set([0, 2, 3]);

function CapabilityDetail({
  capability,
}: {
  capability: (typeof capabilityGroups)[number];
}) {
  return (
    <>
      <p>{capability.detail}</p>
      <ul>
        {capability.features.map((feature) => (
          <li key={feature}>{feature}</li>
        ))}
      </ul>
    </>
  );
}

export function GangniagaCapabilities() {
  return (
    <section
      className="niaga-section niaga-catalogue"
      id="capabilities"
      aria-labelledby="niaga-capabilities-title"
    >
      <div className="niaga-section-heading">
        <p className="niaga-kicker">01 / CAPABILITIES</p>
        <h2 id="niaga-capabilities-title">Explore the GANGNIAGA workspace.</h2>
        <p>
          See what you can do across the product. This landing preview does not
          run the workspace. Access depends on your role, device, runtime and
          configured integrations.
        </p>
      </div>
      <div className="niaga-catalogue-layout">
        <div className="niaga-lead-features">
          {capabilityGroups
            .filter((_, index) => leadIndices.has(index))
            .map((capability) => (
              <article className="niaga-lead-feature" key={capability.title}>
                <NiagaIcon name={capability.icon} size={28} />
                <div>
                  <h3>{capability.title}</h3>
                  <CapabilityDetail capability={capability} />
                </div>
              </article>
            ))}
        </div>
        <div className="niaga-feature-index">
          <h3 className="niaga-kicker">WORKSPACE INDEX</h3>
          {capabilityGroups
            .filter((_, index) => !leadIndices.has(index))
            .map((capability) => (
              <details key={capability.title}>
                <summary>
                  <NiagaIcon name={capability.icon} size={20} />
                  <span>{capability.title}</span>
                  <NiagaIcon
                    name="add"
                    size={16}
                    className="niaga-index-plus"
                  />
                  <NiagaIcon
                    name="remove"
                    size={16}
                    className="niaga-index-minus"
                  />
                </summary>
                <div className="niaga-index-detail">
                  <CapabilityDetail capability={capability} />
                </div>
              </details>
            ))}
        </div>
      </div>
    </section>
  );
}
