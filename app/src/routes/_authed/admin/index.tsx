import { useQuery } from "@tanstack/react-query";
import {
  createFileRoute,
  Link,
  type LinkOptions,
} from "@tanstack/react-router";
import { FeatureReadinessPanel } from "@/components/admin/feature-readiness";
import {
  IconArrowUpRight,
  IconBolt,
  IconBrain,
  IconBuildingBank,
  IconBuildingCommunity,
  IconChecks,
  IconChevronRight,
  IconCode,
  IconDeviceDesktop,
  IconFileText,
  IconKey,
  IconLayoutGrid,
  IconListDetails,
  IconLockAccess,
  IconPuzzle,
  IconRadar,
  IconShieldCheck,
  IconTerminal2,
  IconUsers,
  IconZoomQuestion,
} from "@/components/edition/niaga-icons";
import { PageSection, PageShell } from "@/components/layout/page-shell";
import { StaggerItem } from "@/components/layout/stagger";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { fetchFeatureReadiness } from "@/lib/admin/feature-readiness";
import { adminNavigationCopy, useAdminCopy } from "@/lib/admin-copy";
import { pluginsPageQueryOptions } from "@/lib/plugins/queries";

export const Route = createFileRoute("/_authed/admin/")({
  component: RouteComponent,
});

/**
 * Grouped by what the decision is about rather than by how the code is organised.
 *
 * "What Bots can reach" is the group an administrator arrives worrying about, so it goes first.
 * Everything in it either grants a capability or fences one in.
 */
const SECTIONS: {
  title: string;
  description: string;
  items: {
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    linkOptions: LinkOptions;
    title: string;
  }[];
}[] = [
  {
    title: "What Bots can reach",
    description: "Control what Bots can access outside GangNiagaBot.",
    items: [
      {
        title: "Credentials",
        description: "Manage this deployment’s keys and tokens.",
        icon: IconKey,
        linkOptions: { to: "/admin/credentials" },
      },
      {
        title: "Boundaries",
        description: "Define actions that no Bot may take.",
        icon: IconShieldCheck,
        linkOptions: { to: "/admin/boundaries" },
      },
      {
        title: "Approvals",
        description: "Choose which actions require approval for members’ Bots.",
        icon: IconChecks,
        linkOptions: { to: "/admin/approvals" },
      },
      {
        title: "Computers",
        description:
          "Manage the computers that run Bot tools, when idle ones stop, and where they can connect.",
        icon: IconDeviceDesktop,
        linkOptions: { to: "/admin/computers" },
      },
    ],
  },
  {
    title: "What Bots can do",
    description:
      "Configure the models, apps, skills, and UI components available to Bots.",
    items: [
      {
        title: "Plugins",
        description:
          "Connect services, choose which Bots can use them, and approve MCP servers.",
        icon: IconPuzzle,
        linkOptions: { to: "/admin/plugins" },
      },
      {
        title: "Providers",
        description:
          "See which provider serves your Bots' models, and choose which models they may use.",
        icon: IconBrain,
        linkOptions: { to: "/admin/providers" },
      },
      {
        title: "Skills",
        description: "Create reusable instructions people can run with /.",
        icon: IconFileText,
        linkOptions: { to: "/admin/skills" },
      },
      {
        title: "Automatic learning",
        description:
          "Learn from finished conversations, review the skills it proposes, and choose whether people may share theirs.",
        icon: IconFileText,
        linkOptions: { to: "/admin/learning" },
      },
      {
        title: "Check-ins",
        description:
          "Turn check-ins on or off, limit them, and see how often people start what Bots raise.",
        icon: IconRadar,
        linkOptions: { to: "/admin/proactive" },
      },
      {
        title: "UI components",
        description:
          "Manage custom components that Bots can display in conversations.",
        icon: IconLayoutGrid,
        linkOptions: { to: "/admin/components" },
      },
      {
        title: "Playground",
        description: "Write a component and watch it render as you type.",
        icon: IconCode,
        linkOptions: { to: "/admin/playground" },
      },
    ],
  },
  {
    title: "Who can get in",
    description: "",
    items: [
      {
        title: "People",
        description: "Review members, manage admin roles, and remove access.",
        icon: IconUsers,
        linkOptions: { to: "/admin/people" },
      },
      {
        title: "Permissions",
        description:
          "Choose what people may do with Bots, for everybody and per role or group.",
        icon: IconLockAccess,
        linkOptions: { to: "/admin/permissions" },
      },
      {
        title: "Identity providers",
        description:
          "Configure your company’s sign-in provider for each email domain, and require SSO.",
        icon: IconBuildingBank,
        linkOptions: { to: "/admin/identity-providers" },
      },
      {
        title: "Organization",
        description:
          "Deploy governed 12-role AI coworker teams or tailored SME presets with explicit delegation and department channels.",
        icon: IconBuildingCommunity,
        linkOptions: { to: "/admin/organization" },
      },
    ],
  },
  {
    title: "What happened",
    description: "",
    items: [
      {
        title: "Audit",
        description:
          "Review actions taken in GangNiagaBot and who took them, and record Bots' commands.",
        icon: IconListDetails,
        linkOptions: { to: "/admin/audit" },
      },
      {
        title: "What would happen",
        description:
          "Ask what GangNiagaBot would do if a Bot took an action, and see which control decides.",
        icon: IconZoomQuestion,
        linkOptions: { to: "/admin/what-if" },
      },
    ],
  },
];

function RouteComponent() {
  const t = useAdminCopy();
  const plugins = useQuery(pluginsPageQueryOptions());
  const readiness = useQuery({
    queryKey: ["admin", "feature-readiness"],
    queryFn: ({ signal }) => fetchFeatureReadiness(signal),
    staleTime: 30_000,
  });

  const serverCount = plugins.data?.servers.length ?? 0;
  const toolCount = (plugins.data?.servers ?? []).reduce(
    (sum, s) => sum + s.tools.length,
    0,
  );
  const readyCount = readiness.data?.counts.ready ?? 0;
  const readyTotal = readiness.data?.counts.total ?? 15;
  const readyPct =
    readyTotal > 0 ? Math.round((readyCount / readyTotal) * 100) : 0;

  return (
    <PageShell
      className="max-w-5xl!"
      description={t(
        "Manage settings that apply to everyone and every Bot in this deployment.",
        "Urus tetapan untuk semua ahli dan Bot dalam pemasangan ini.",
      )}
      title={t("Admin", "Pentadbir")}
    >
      {/* Top Admin Telemetry Bento Overview */}
      <div
        className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
        data-slot="admin-kpi-grid"
      >
        <Link
          to="/admin/plugins"
          className="group flex flex-col justify-between rounded-xl border border-border/80 bg-card p-3.5 transition-colors hover:border-primary/60 hover:bg-muted/30"
        >
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="font-mono text-[11px] uppercase tracking-wider">
              {t("Plugins & MCPs", "Pemalam & MCP")}
            </span>
            <IconPuzzle className="size-4 transition-colors group-hover:text-primary" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="font-semibold text-2xl tabular-nums tracking-tight">
              {plugins.isPending ? "—" : plugins.isError ? "!" : serverCount}
            </span>
            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
              {plugins.isPending
                ? t("Loading…", "Memuatkan…")
                : plugins.isError
                  ? t("Unavailable", "Tidak tersedia")
                  : t(`${toolCount} tools live`, `${toolCount} alat aktif`)}
            </span>
          </div>
        </Link>

        <div className="flex flex-col justify-between rounded-xl border border-border/80 bg-card p-3.5">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="font-mono text-[11px] uppercase tracking-wider">
              {t("Readiness Score", "Skor kesediaan")}
            </span>
            <IconBolt className="size-4 text-emerald-500" />
          </div>
          <div className="mt-2.5 space-y-1.5">
            <div className="flex items-baseline justify-between">
              <span className="font-semibold text-2xl tabular-nums tracking-tight">
                {readiness.isPending
                  ? "—"
                  : readiness.isError
                    ? "!"
                    : `${readyPct}%`}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {readiness.isPending
                  ? t("Loading…", "Memuatkan…")
                  : readiness.isError
                    ? t("Unavailable", "Tidak tersedia")
                    : t(
                        `${readyCount}/${readyTotal} ready`,
                        `${readyCount}/${readyTotal} sedia`,
                      )}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${readyPct}%` }}
              />
            </div>
          </div>
        </div>

        <Link
          to="/studio"
          className="group flex flex-col justify-between rounded-xl border border-border/80 bg-card p-3.5 transition-colors hover:border-primary/60 hover:bg-muted/30"
        >
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="font-mono text-[11px] uppercase tracking-wider">
              {t("Dual-Pane Studio", "Studio dua panel")}
            </span>
            <IconTerminal2 className="size-4 transition-colors group-hover:text-primary" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="font-semibold text-lg tracking-tight">
              {t("Workbench", "Ruang kerja")}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground group-hover:text-foreground">
              {t("Open", "Buka")} <IconArrowUpRight className="size-3" />
            </span>
          </div>
        </Link>

        <Link
          to="/admin/audit"
          className="group flex flex-col justify-between rounded-xl border border-border/80 bg-card p-3.5 transition-colors hover:border-emerald-500/50 hover:bg-muted/30"
        >
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="font-mono text-[11px] uppercase tracking-wider">
              {t("Governance", "Tadbir urus")}
            </span>
            <IconShieldCheck className="size-4 transition-colors group-hover:text-emerald-500" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between">
            <span className="font-semibold text-lg tracking-tight">
              {t("Audit & Policies", "Audit & dasar")}
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground group-hover:text-foreground">
              {t("Inspect", "Semak")} <IconArrowUpRight className="size-3" />
            </span>
          </div>
        </Link>
      </div>

      <div className="mb-8">
        <FeatureReadinessPanel />
      </div>

      {SECTIONS.map((section) => (
        <PageSection
          description={
            section.description
              ? adminNavigationCopy(section.description, t)
              : undefined
          }
          key={section.title}
          title={adminNavigationCopy(section.title, t)}
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {section.items.map((item, index) => (
              <StaggerItem
                index={index}
                key={adminNavigationCopy(item.title, t)}
              >
                {/*
                 * The whole tile is the link, in a clean 2-column Bento layout so administrators
                 * scan governance controls quickly without excessive vertical scrolling.
                 */}
                <div className="h-full rounded-xl border border-border/80 bg-card/80 transition-colors hover:border-foreground/20 hover:bg-muted/30">
                  <Item
                    render={(props) => (
                      <Link {...item.linkOptions} {...props} />
                    )}
                    size="sm"
                  >
                    <ItemMedia variant="icon">
                      <item.icon />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>
                        {adminNavigationCopy(item.title, t)}
                      </ItemTitle>
                      <ItemDescription>
                        {adminNavigationCopy(item.description, t)}
                      </ItemDescription>
                    </ItemContent>
                    <IconChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </Item>
                </div>
              </StaggerItem>
            ))}
          </div>
        </PageSection>
      ))}
    </PageShell>
  );
}
