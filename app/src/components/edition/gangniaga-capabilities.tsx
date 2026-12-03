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

export function GangniagaCapabilities() {
  return (
    <section
      className="niaga-section"
      id="capabilities"
      aria-labelledby="niaga-capabilities-title"
    >
      <div className="niaga-section-heading">
        <p className="niaga-kicker">03 / CAPABILITY SYSTEM</p>
        <h2 id="niaga-capabilities-title">Explore the GANGNIAGA workspace.</h2>
        <p>
          See what you can do across the product. This landing preview does not
          run the workspace. In a connected workspace, available features depend
          on your role, installed runtime, configured integrations and device.
        </p>
      </div>
      <div className="niaga-capability-grid">
        {capabilityGroups.map(({ title, icon, detail, features }) => (
          <article key={title} className="niaga-feature-card">
            <NiagaIcon name={icon} size={32} />
            <h3>{title}</h3>
            <p>{detail}</p>
            <ul className="mt-3 list-disc space-y-1 ps-4 text-sm">
              {features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}
