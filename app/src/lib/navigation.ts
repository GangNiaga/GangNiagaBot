import {
  type Icon,
  IconBolt,
  IconBook,
  IconBox,
  IconBuildingStore,
  IconCheckbox,
  IconClock,
  IconHierarchy2,
  IconLayoutColumns,
  IconPlug,
  IconSettings,
  IconShieldLock,
  IconSparkles,
  IconUsers,
} from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { createNiagaIcon } from "@/components/edition/niaga-icons";
import { OpenBotLogo } from "@/components/edition/openbot-logo";
import { currentUserQueryOptions } from "@/lib/auth/queries";
import { deploymentCapabilitiesQueryOptions } from "@/lib/deployment/queries";

import { type UiLanguage, useUiLanguage } from "@/lib/ui-language";

const malayLabels = {
  studio: "Studio",
  library: "Pustaka",
  automation: "Aliran Kerja",
  customers: "Pelanggan",
  "components-gallery": "Komponen",
  marketplace: "Pasaran Ejen",
  "skills-catalog": "Kemahiran & SOP",
  "approvals-hub": "Peraturan Kelulusan",
  "admin-console": "Pentadbir",
  bots: "Bot",
  routines: "Rutin",
  capabilities: "Keupayaan",
  connections: "Sambungan",
  admin: "Pentadbir",
  settings: "Tetapan",
  "team-features": "OpenBot untuk Perniagaan",
} satisfies Record<
  NavigationItem["id"] | WorkspaceNavigationItem["id"],
  string
>;

export function navigationLabel(
  item: { id: keyof typeof malayLabels; label: string },
  language: UiLanguage,
): string {
  return language === "bm" ? malayLabels[item.id] : item.label;
}

export type NavigationGroup = "work" | "capabilities" | "account";

/**
 * Where a person can go in OpenBot, in one list.
 *
 * OpenBot's own sidebar draws it, and so does every skin that replaces the sidebar, so a destination
 * added here reaches every frame at once. One left out of a frame's own copy would simply be
 * missing from that skin, with nothing failing to say so.
 *
 * `section` says where OpenBot's sidebar puts each entry: `primary` destinations sit in its footer,
 * `account` ones in the menu under the person's name. A skin may group them its own way.
 *
 * Bots, Routines, Capabilities and Connections are each somebody's own, which is why they sit beside
 * each other and not inside Admin. Routines are the work your Bots do on a schedule, every Bot's on
 * one page, where somebody who wants a Bot to do something every morning looks first. Capabilities
 * are your skills and what your Bots remember about you; Connections are the apps a Bot reaches as
 * you. Capabilities links to `/capabilities` rather than a tab, so it stays lit on both of its tabs.
 */
export type NavigationItem =
  | {
      kind?: undefined;
      id:
        | "bots"
        | "routines"
        | "capabilities"
        | "connections"
        | "admin"
        | "settings";
      label: string;
      to:
        | "/bots"
        | "/routines"
        | "/capabilities"
        | "/connections"
        | "/admin"
        | "/settings";
      icon: Icon;
      section: "primary" | "account";
      group: NavigationGroup;
      /** Admin routes are guarded on the server; the entry is hidden from people who cannot open them. */
      adminOnly?: boolean;
    }
  | {
      /**
       * Not a page: the personal edition's list of team features, opened as a dialog where Admin
       * would be. See `components/edition/team-features-dialog.tsx`, which every frame draws it
       * through.
       */
      kind: "dialog";
      id: "team-features";
      label: string;
      icon: Icon;
      section: "account";
      group: "account";
    };

export type StudioNavigationItem = {
  id: "studio";
  label: string;
  to: "/studio";
  icon: Icon;
  group: "work";
};

export const STUDIO_NAV_ITEM: StudioNavigationItem = {
  id: "studio",
  label: "Studio",
  to: "/studio",
  icon: createNiagaIcon("studio", IconLayoutColumns),
  group: "work",
};

export type WorkspaceNavigationItem = {
  id:
    | "studio"
    | "library"
    | "automation"
    | "components-gallery"
    | "customers"
    | "marketplace"
    | "skills-catalog"
    | "approvals-hub"
    | "admin-console";
  label: string;
  to:
    | "/studio"
    | "/library"
    | "/automation"
    | "/settings/components-gallery"
    | "/customers"
    | "/bots"
    | "/capabilities/skills"
    | "/settings/approvals"
    | "/admin";
  search?: { tab?: "marketplace" };
  icon: Icon;
  group: "work";
  adminOnly?: boolean;
};

export const WORKSPACE_NAV_ITEMS: readonly WorkspaceNavigationItem[] = [
  STUDIO_NAV_ITEM,
  {
    id: "library",
    label: "Library",
    to: "/library",
    icon: createNiagaIcon("library", IconBook),
    group: "work",
  },
  {
    id: "automation",
    label: "Workflows",
    to: "/automation",
    icon: createNiagaIcon("workflow", IconHierarchy2),
    group: "work",
  },
  {
    id: "customers",
    label: "Customers",
    to: "/customers",
    icon: createNiagaIcon("customers", IconUsers),
    group: "work",
  },
];

export const OPERATIONS_NAV_ITEMS: readonly WorkspaceNavigationItem[] = [
  {
    id: "components-gallery",
    label: "Components",
    to: "/settings/components-gallery",
    icon: createNiagaIcon("dashboard", IconBox),
    group: "work",
  },
  {
    id: "marketplace",
    label: "Agent Marketplace",
    to: "/bots",
    search: { tab: "marketplace" },
    icon: createNiagaIcon("marketplace", IconBuildingStore),
    group: "work",
  },
  {
    id: "skills-catalog",
    label: "Skills & SOPs",
    to: "/capabilities/skills",
    icon: createNiagaIcon("skills", IconSparkles),
    group: "work",
  },
  {
    id: "approvals-hub",
    label: "Approval Rules",
    to: "/settings/approvals",
    icon: createNiagaIcon("approval", IconCheckbox),
    group: "work",
  },
];

/** An entry that is a page. Bots, Capabilities, Connections and Settings always are. */
export type NavigationLink = Extract<NavigationItem, { to: string }>;

export function isNavigationLink(item: NavigationItem): item is NavigationLink {
  return item.kind !== "dialog";
}

const TEAM_FEATURES_ITEM: NavigationItem = {
  kind: "dialog",
  id: "team-features",
  label: "OpenBot for Business",
  icon: OpenBotLogo,
  section: "account",
  group: "account",
};

export const NAVIGATION: readonly NavigationItem[] = [
  {
    id: "bots",
    label: "Bots",
    to: "/bots",
    icon: createNiagaIcon("bots", IconBolt),
    section: "primary",
    group: "work",
  },
  {
    id: "routines",
    label: "Routines",
    to: "/routines",
    icon: createNiagaIcon("routines", IconClock),
    section: "primary",
    group: "work",
  },
  {
    id: "capabilities",
    label: "Capabilities",
    to: "/capabilities",
    icon: createNiagaIcon("skills", IconBox),
    section: "primary",
    group: "capabilities",
  },
  {
    id: "connections",
    label: "Connections",
    to: "/connections",
    icon: createNiagaIcon("connections", IconPlug),
    section: "primary",
    group: "capabilities",
  },
  {
    id: "admin",
    label: "Admin",
    to: "/admin",
    icon: createNiagaIcon("admin", IconShieldLock),
    section: "account",
    group: "account",
    adminOnly: true,
  },
  {
    id: "settings",
    label: "Settings",
    to: "/settings",
    icon: createNiagaIcon("settings", IconSettings),
    section: "account",
    group: "account",
  },
];

/**
 * The destinations this person may open, in order. The personal edition has no Admin: the team
 * features entry takes its place, for everybody, since nobody there administers anybody else. It has
 * no Capabilities either: a person's skills and what their Bots remember are on the Bots page, so
 * there is one place fewer to go.
 */
export function navigationFor(
  role: string | undefined,
  edition: "team" | "personal" = "team",
): readonly NavigationItem[] {
  if (edition === "personal") {
    return NAVIGATION.filter((item) => item.id !== "capabilities").map(
      (item) => (item.id === "admin" ? TEAM_FEATURES_ITEM : item),
    );
  }
  return NAVIGATION.filter(
    (item) => item.kind === "dialog" || !item.adminOnly || role === "admin",
  );
}

/**
 * Canonical navigation grouped by domain (`work`, `capabilities`, `account`) for structured
 * sidebar rendering, including `/studio` under `work`, while preserving `navigationFor` parity
 * across all skins and scopes.
 */
export function groupedNavigationFor(
  role: string | undefined,
  edition: "team" | "personal" = "team",
): {
  work: readonly (NavigationItem | StudioNavigationItem)[];
  capabilities: readonly NavigationItem[];
  account: readonly NavigationItem[];
} {
  const items = navigationFor(role, edition);
  return {
    work: [STUDIO_NAV_ITEM, ...items.filter((item) => item.group === "work")],
    capabilities: items.filter((item) => item.group === "capabilities"),
    account: items.filter((item) => item.group === "account"),
  };
}

/** `navigationFor` the signed-in person, on this deployment's edition. */
export function useNavigationItems(): readonly NavigationItem[] {
  const { data: user } = useQuery(currentUserQueryOptions());
  const { data: capabilities } = useQuery(deploymentCapabilitiesQueryOptions());
  const language = useUiLanguage();
  return navigationFor(user?.role, capabilities?.edition ?? "team").map(
    (item) => ({
      ...item,
      label: navigationLabel(item, language),
    }),
  );
}
