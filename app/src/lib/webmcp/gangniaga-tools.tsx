import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { skillTemplates } from "@/components/skills/skill-catalogue";
import { useTheme } from "@/components/theme-provider";
import { botDisplayName } from "@/lib/agents/bot-display-name";
import { agentListQueryOptions } from "@/lib/agents/queries";
import {
  ceoMandatesQueryOptions,
  formatMyrFromSen,
  type MandateStatus,
} from "@/lib/ceo/queries";
import { deploymentCapabilitiesQueryOptions } from "@/lib/deployment/queries";
import { appConfig } from "@/lib/generated/application-config";
import { pluginsPageQueryOptions } from "@/lib/plugins/queries";
import { getUiLanguage, setUiLanguage } from "@/lib/ui-language";
import { useWebMcpTool } from "./model-context";

const DIRECT_WORKSPACE_ROUTES = {
  home: "/",
  boardroom: "/boardroom",
  bots: "/bots",
  automation: "/automation",
  skills: "/capabilities/skills",
  customers: "/customers",
  browser: "/browser",
  settings: "/settings",
  welcome: "/welcome",
  sign: "/sign",
} as const;

type DirectWorkspaceSection = keyof typeof DIRECT_WORKSPACE_ROUTES;
type WorkspaceSection = DirectWorkspaceSection | "marketplace";

const WORKSPACE_SECTION_ENUM: readonly WorkspaceSection[] = [
  "home",
  "boardroom",
  "bots",
  "marketplace",
  "automation",
  "skills",
  "customers",
  "browser",
  "settings",
  "welcome",
  "sign",
];

const OPEN_WORKSPACE_PAGE_SCHEMA = {
  type: "object",
  properties: {
    section: {
      type: "string",
      enum: WORKSPACE_SECTION_ENUM,
      description: "Target GangNiaga workspace section to open",
    },
  },
  required: ["section"],
} as const;

const SET_DISPLAY_PREFERENCES_SCHEMA = {
  type: "object",
  properties: {
    language: {
      type: "string",
      enum: ["en", "bm"],
      description: "Display language: English (en) or Bahasa Melayu (bm)",
    },
    theme: {
      type: "string",
      enum: ["light", "dark"],
      description: "Color appearance mode for the current browser",
    },
  },
} as const;

const LIST_BOTS_SCHEMA = {
  type: "object",
  properties: {
    query: {
      type: "string",
      description: "Optional keyword to match Bot name or role",
    },
    limit: {
      type: "integer",
      minimum: 1,
      maximum: 20,
      description: "Maximum Bots to return (default 10)",
    },
  },
} as const;

const LIST_MANDATES_SCHEMA = {
  type: "object",
  properties: {
    status: {
      type: "string",
      enum: ["active", "completed", "revoked"],
      description: "Optional mandate lifecycle status filter",
    },
    limit: {
      type: "integer",
      minimum: 1,
      maximum: 15,
      description: "Maximum mandates to return (default 8)",
    },
  },
} as const;

const LIST_SKILLS_SCHEMA = {
  type: "object",
  properties: {
    query: {
      type: "string",
      description: "Optional keyword to match skill or SOP title",
    },
    source: {
      type: "string",
      enum: ["saved", "templates", "all"],
      description: "Which skill collection to inspect (default all)",
    },
    limit: {
      type: "integer",
      minimum: 1,
      maximum: 20,
      description: "Maximum skills to return (default 10)",
    },
  },
} as const;

const READ_ONLY_ANNOTATIONS = { readOnlyHint: true } as const;
const READ_ONLY_UNTRUSTED_ANNOTATIONS = {
  readOnlyHint: true,
  untrustedContentHint: true,
} as const;

function clampLimit(value: unknown, fallback: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.max(1, Math.min(max, Math.trunc(value)));
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, Math.max(0, maxLen - 1))}…`;
}

/**
 * Public-safe WebMCP tools mounted at the application root.
 *
 * Exposes only non-sensitive navigation, browser-local display preferences, and public
 * workspace status; authenticated data tools live exclusively inside `WebMcpAuthedTools`.
 */
export function WebMcpRootTools() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { dark, setDark } = useTheme();

  useWebMcpTool({
    name: "open_workspace_page",
    description:
      "Opens a GangNiaga workspace screen in the current browser tab. Use when the user wants to navigate to a specific area such as Boardroom, Bots, Automation, Skills, Customers, Browser, or Settings.",
    inputSchema: OPEN_WORKSPACE_PAGE_SCHEMA,
    execute: async (args) => {
      const section = args.section;
      if (section === "marketplace") {
        await router.navigate({ to: "/bots", search: { tab: "marketplace" } });
        return { opened: "marketplace", path: "/bots?tab=marketplace" };
      }
      if (
        typeof section !== "string" ||
        !(section in DIRECT_WORKSPACE_ROUTES)
      ) {
        return { error: "Unknown workspace section." };
      }
      const key = section as DirectWorkspaceSection;
      const to = DIRECT_WORKSPACE_ROUTES[key];
      await router.navigate({ to });
      return { opened: key, path: to };
    },
  });

  useWebMcpTool({
    name: "set_display_preferences",
    description:
      "Changes the display language or light/dark appearance in this browser. Use when the user asks to switch between English and Bahasa Melayu or toggle dark mode.",
    inputSchema: SET_DISPLAY_PREFERENCES_SCHEMA,
    execute: (args) => {
      const language = args.language;
      const theme = args.theme;
      if (language === undefined && theme === undefined) {
        return { error: "Specify language or theme to update." };
      }
      if (language !== undefined) {
        if (language !== "en" && language !== "bm") {
          return { error: "Unsupported language value." };
        }
        setUiLanguage(language);
      }
      if (theme !== undefined) {
        if (theme !== "light" && theme !== "dark") {
          return { error: "Unsupported theme value." };
        }
        setDark(theme === "dark");
      }
      return {
        language: language ?? getUiLanguage(),
        theme: theme ?? (dark ? "dark" : "light"),
      };
    },
  });

  useWebMcpTool({
    name: "get_workspace_status",
    description:
      "Reads the current page path, display language, color theme, and enabled workspace capabilities. Use to orient before navigating or checking available features.",
    annotations: READ_ONLY_ANNOTATIONS,
    execute: async () => {
      const capabilities = await queryClient
        .ensureQueryData(deploymentCapabilitiesQueryOptions())
        .catch(() => undefined);
      return {
        product: appConfig.brand.productName,
        path: router.state.location.pathname,
        language: getUiLanguage(),
        theme: dark ? "dark" : "light",
        edition: capabilities?.edition ?? "team",
        voiceEnabled: capabilities?.voice === true,
        transcriptionEnabled: capabilities?.transcription === true,
        generativeUiEnabled: capabilities?.generativeUi === true,
      };
    },
  });

  return null;
}

/**
 * Authenticated WebMCP tools mounted strictly inside `/_authed`.
 *
 * Every read uses the browser's existing same-origin session cookie through the server's
 * authorization boundary. Sensitive mutations (such as submitting mandates or spending) are
 * never executed silently — `initiate_ceo_mandate` opens Boardroom for explicit owner review.
 */
export function WebMcpAuthedTools() {
  const router = useRouter();
  const queryClient = useQueryClient();

  useWebMcpTool({
    name: "list_bots",
    description:
      "Lists authorized AI Bots available in the signed-in workspace. Use when the user asks which Bots are available, searches for a Bot by role, or needs a Bot name.",
    inputSchema: LIST_BOTS_SCHEMA,
    annotations: READ_ONLY_UNTRUSTED_ANNOTATIONS,
    execute: async (args) => {
      const agents = await queryClient.ensureQueryData(
        agentListQueryOptions(false),
      );
      const needle =
        typeof args.query === "string" ? args.query.trim().toLowerCase() : "";
      const limit = clampLimit(args.limit, 10, 20);
      const matched = agents.filter((agent) => {
        if (!needle) return true;
        const label = botDisplayName(agent);
        return `${label} ${agent.name} ${agent.title} ${agent.roleDescription}`
          .toLowerCase()
          .includes(needle);
      });
      const items = matched.slice(0, limit).map((agent) => ({
        id: agent.id,
        name: truncateText(botDisplayName(agent), 48),
        role: truncateText(agent.title || agent.roleDescription || "", 72),
        pinned: agent.pinned,
        mine: agent.mine,
      }));
      return {
        total: matched.length,
        shown: items.length,
        hasMore: matched.length > items.length,
        items,
      };
    },
  });

  useWebMcpTool({
    name: "list_boardroom_mandates",
    description:
      "Lists authorized CEO mandates and their current Boardroom approval status. Use when the user asks about active mandates, budget caps, or pending Boardroom reviews.",
    inputSchema: LIST_MANDATES_SCHEMA,
    annotations: READ_ONLY_UNTRUSTED_ANNOTATIONS,
    execute: async (args) => {
      const views = await queryClient.ensureQueryData(
        ceoMandatesQueryOptions(),
      );
      const statusFilter =
        args.status === "active" ||
        args.status === "completed" ||
        args.status === "revoked"
          ? (args.status as MandateStatus)
          : null;
      const limit = clampLimit(args.limit, 8, 15);
      const matched = statusFilter
        ? views.filter((view) => view.mandate.status === statusFilter)
        : views;
      const items = matched.slice(0, limit).map((view) => {
        const latestProposal = view.proposals.at(-1);
        const latestDecision = latestProposal
          ? view.decisions.find(
              (d) =>
                d.proposalVersion === latestProposal.version &&
                d.proposalDigest === latestProposal.digest,
            )
          : undefined;
        return {
          mandateId: view.mandate.mandateId,
          status: view.mandate.status,
          scope: view.mandate.scope,
          budgetCap: formatMyrFromSen(view.mandate.budgetCapSen),
          objective: truncateText(view.mandate.objective, 96),
          proposalVersion: latestProposal?.version ?? null,
          decision: latestDecision?.decision ?? null,
        };
      });
      return {
        total: matched.length,
        shown: items.length,
        hasMore: matched.length > items.length,
        items,
      };
    },
  });

  useWebMcpTool({
    name: "list_skills",
    description:
      "Lists saved workspace skills and ready-to-customize GangNiaga SOP templates. Use when the user asks what reusable skills or SOPs are available.",
    inputSchema: LIST_SKILLS_SCHEMA,
    annotations: READ_ONLY_UNTRUSTED_ANNOTATIONS,
    execute: async (args) => {
      const source =
        args.source === "saved" ||
        args.source === "templates" ||
        args.source === "all"
          ? args.source
          : "all";
      const needle =
        typeof args.query === "string" ? args.query.trim().toLowerCase() : "";
      const limit = clampLimit(args.limit, 10, 20);

      const combined: Array<{
        slug: string;
        title: string;
        source: "saved" | "template";
        summary: string;
      }> = [];

      if (source === "saved" || source === "all") {
        const plugins = await queryClient.ensureQueryData(
          pluginsPageQueryOptions(),
        );
        for (const skill of plugins.skills) {
          combined.push({
            slug: skill.slug,
            title: truncateText(skill.title, 48),
            source: "saved",
            summary: truncateText(skill.summary ?? "", 72),
          });
        }
      }
      if (source === "templates" || source === "all") {
        for (const template of skillTemplates) {
          combined.push({
            slug: template.slug,
            title: truncateText(template.title, 48),
            source: "template",
            summary: truncateText(template.category, 72),
          });
        }
      }

      const matched = needle
        ? combined.filter((entry) =>
            `${entry.slug} ${entry.title} ${entry.summary}`
              .toLowerCase()
              .includes(needle),
          )
        : combined;
      const items = matched.slice(0, limit);
      return {
        total: matched.length,
        shown: items.length,
        hasMore: matched.length > items.length,
        items,
      };
    },
  });

  useWebMcpTool({
    name: "initiate_ceo_mandate",
    description:
      "Opens the Boardroom screen so the owner can review and submit a new CEO mandate in plan mode. Use when the user wants to start a new business mandate without bypassing Boardroom governance.",
    execute: async () => {
      await router.navigate({ to: "/boardroom" });
      return {
        opened: "boardroom",
        path: "/boardroom",
        nextStep:
          "Enter the business objective and MYR cash cap in the Boardroom form to open a scoped Project Room.",
      };
    },
  });

  return null;
}
