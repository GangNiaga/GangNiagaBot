import { tryClient } from "@/lib/client";
import type { SetupRow } from "@/lib/setup/queries";

export type FeatureReadinessState =
  | "loading"
  | "ready"
  | "needs_setup"
  | "unavailable";

export type FeatureStatus = FeatureReadinessState;

export type FeatureReadinessItem = {
  id: string;
  name: string;
  nameBm?: string;
  group: "access" | "capabilities" | "people" | "governance" | "organization";
  status: FeatureReadinessState;
  summary: string;
  summaryBm?: string;
  detail?: string;
  detailBm?: string;
  targetLink: string;
  fixAction?: {
    label: string;
    docsUrl?: string;
    envVars?: string[];
  };
};

export type FeatureReadinessReport = {
  checkedAt: string;
  items: FeatureReadinessItem[];
  counts: {
    ready: number;
    needsSetup: number;
    unavailable: number;
    loading: number;
    total: number;
  };
};

const TIMEOUT_MS = 8000;

function createTimeoutSignal(externalSignal?: AbortSignal): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  if (externalSignal) {
    externalSignal.addEventListener("abort", () => {
      clearTimeout(timer);
      controller.abort();
    });
  }

  return {
    signal: controller.signal,
    cleanup: () => clearTimeout(timer),
  };
}

type ProbeOutcome<T> = { ok: true; data: T } | { ok: false; status?: number };

async function probeJson<T>(
  path: string,
  signal: AbortSignal,
): Promise<ProbeOutcome<T>> {
  try {
    const response = await tryClient(path, { signal });
    if (!response.ok) {
      return { ok: false, status: response.status };
    }
    const data = (await response.json()) as T;
    return { ok: true, data };
  } catch {
    return { ok: false };
  }
}

function asArray<T>(value: unknown, nestedKey: string): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value && typeof value === "object") {
    const nested = (value as Record<string, unknown>)[nestedKey];
    if (Array.isArray(nested)) return nested as T[];
  }
  return [];
}

function statusFromSetupRow(
  setupProbe: ProbeOutcome<{ checklist?: { rows?: SetupRow[] } }>,
  rowId: SetupRow["id"],
): { status: FeatureReadinessState; row?: SetupRow } {
  if (!setupProbe.ok) {
    return { status: "unavailable" };
  }
  const rows = setupProbe.data?.checklist?.rows ?? [];
  const row = rows.find((candidate) => candidate.id === rowId);
  if (!row) {
    return { status: "needs_setup" };
  }
  if (row.status === "ready" || row.ready) {
    return { status: "ready", row };
  }
  return { status: "needs_setup", row };
}

function fixActionFromSetupRow(
  row: SetupRow | undefined,
  fallbackLabel: string,
): FeatureReadinessItem["fixAction"] {
  if (!row?.fix) return undefined;
  if (row.fix.kind === "env") {
    return {
      label: fallbackLabel,
      docsUrl: row.fix.docsUrl,
      envVars: row.fix.names,
    };
  }
  return {
    label: row.fix.label,
    docsUrl: row.fix.docsUrl,
  };
}

export async function fetchFeatureReadiness(
  externalSignal?: AbortSignal,
): Promise<FeatureReadinessReport> {
  const { signal, cleanup } = createTimeoutSignal(externalSignal);

  try {
    const [
      setupProbe,
      statusProbe,
      orgProbe,
      fleetProbe,
      credentialsProbe,
      policyProbe,
      approvalsProbe,
      pluginsProbe,
      learningProbe,
      proactiveProbe,
      componentsProbe,
      peopleProbe,
      idpProbe,
      auditProbe,
    ] = await Promise.all([
      probeJson<{ checklist?: { rows?: SetupRow[] } }>("/api/setup", signal),
      probeJson<{ status?: string }>("/api/admin/status", signal),
      probeJson<{ templates?: unknown[]; roles?: unknown[] }>(
        "/api/admin/organization-templates",
        signal,
      ),
      probeJson<{
        isolation?: string;
        computers?: { running?: boolean }[];
      }>("/api/computers/fleet", signal),
      probeJson<{ credentials?: unknown[] }>("/api/admin/credentials", signal),
      probeJson<{ mode?: string; deny?: unknown[]; allow?: unknown[] }>(
        "/api/computers/policy",
        signal,
      ),
      probeJson<{ enabled?: boolean; requests?: unknown[] }>(
        "/api/approvals",
        signal,
      ),
      probeJson<{
        servers?: unknown[];
        skills?: unknown[];
        plugins?: unknown[];
      }>("/api/plugins", signal),
      probeJson<{
        overview?: {
          configuration?: string;
          container?: { name?: string };
          pendingThreadCount?: number;
          latestRunStatus?: string;
        };
      }>("/api/admin/learning/overview", signal),
      probeJson<{ allowed?: boolean; settings?: unknown[] }>(
        "/api/proactive/settings",
        signal,
      ),
      probeJson<unknown>("/api/components", signal),
      probeJson<unknown>("/api/admin/people", signal),
      probeJson<{ providers?: unknown[] }>(
        "/api/admin/identity-providers",
        signal,
      ),
      probeJson<{ events?: unknown[]; total?: number }>(
        "/api/admin/audit-events?limit=1",
        signal,
      ),
    ]);

    const intelligenceCheck = statusFromSetupRow(setupProbe, "intelligence");
    const modelCheck = statusFromSetupRow(setupProbe, "model");
    const computerCheck = statusFromSetupRow(setupProbe, "computer");
    const appsCheck = statusFromSetupRow(setupProbe, "apps");

    const overviewStatus: FeatureReadinessState =
      !statusProbe.ok || !setupProbe.ok
        ? "unavailable"
        : intelligenceCheck.row && intelligenceCheck.status !== "ready"
          ? "needs_setup"
          : statusProbe.data?.status === "ok"
            ? "ready"
            : "needs_setup";

    const orgTemplatesCount = orgProbe.ok
      ? (orgProbe.data.templates?.length ?? 0)
      : 0;
    const orgRolesCount = orgProbe.ok ? (orgProbe.data.roles?.length ?? 0) : 0;
    const orgStatus: FeatureReadinessState = !orgProbe.ok
      ? "unavailable"
      : orgTemplatesCount > 0
        ? "ready"
        : "needs_setup";

    const fleetComputers = fleetProbe.ok
      ? (fleetProbe.data.computers ?? [])
      : [];
    const runningComputers = fleetComputers.filter((c) => c.running).length;
    const computerStatus: FeatureReadinessState = !fleetProbe.ok
      ? "unavailable"
      : runningComputers > 0 || computerCheck.status === "ready"
        ? "ready"
        : "needs_setup";

    const credentialsList = credentialsProbe.ok
      ? (credentialsProbe.data.credentials ?? [])
      : [];
    const credentialsStatus: FeatureReadinessState = !credentialsProbe.ok
      ? "unavailable"
      : credentialsList.length > 0
        ? "ready"
        : "needs_setup";

    const policyRulesCount = policyProbe.ok
      ? (policyProbe.data.deny?.length ?? 0) +
        (policyProbe.data.allow?.length ?? 0)
      : 0;
    const boundariesStatus: FeatureReadinessState = !policyProbe.ok
      ? "unavailable"
      : policyProbe.data.mode === "enforce"
        ? "ready"
        : "needs_setup";

    const approvalsStatus: FeatureReadinessState = !approvalsProbe.ok
      ? "unavailable"
      : approvalsProbe.data.enabled === false
        ? "needs_setup"
        : "ready";

    const providersStatus: FeatureReadinessState = modelCheck.status;

    const pluginServers = pluginsProbe.ok
      ? (pluginsProbe.data.servers ?? pluginsProbe.data.plugins ?? [])
      : [];
    const pluginsStatus: FeatureReadinessState = !pluginsProbe.ok
      ? "unavailable"
      : pluginServers.length > 0 || appsCheck.status === "ready"
        ? "ready"
        : "needs_setup";

    const skillsList = pluginsProbe.ok ? (pluginsProbe.data.skills ?? []) : [];
    const skillsStatus: FeatureReadinessState = !pluginsProbe.ok
      ? "unavailable"
      : skillsList.length > 0
        ? "ready"
        : "needs_setup";

    const learningConfigured =
      learningProbe.ok &&
      learningProbe.data?.overview?.configuration === "configured";
    const learningStatus: FeatureReadinessState = !learningProbe.ok
      ? "unavailable"
      : learningConfigured
        ? "ready"
        : "needs_setup";

    const proactiveStatus: FeatureReadinessState = !proactiveProbe.ok
      ? "unavailable"
      : proactiveProbe.data?.allowed
        ? "ready"
        : "needs_setup";

    const componentsList = componentsProbe.ok
      ? asArray<unknown>(componentsProbe.data, "components")
      : [];
    const playgroundStatus: FeatureReadinessState = !componentsProbe.ok
      ? "unavailable"
      : componentsList.length > 0
        ? "ready"
        : "needs_setup";

    const peopleList = peopleProbe.ok
      ? asArray<unknown>(peopleProbe.data, "people")
      : [];
    const peopleStatus: FeatureReadinessState = !peopleProbe.ok
      ? "unavailable"
      : peopleList.length > 0
        ? "ready"
        : "needs_setup";

    const idpProviders = idpProbe.ok ? (idpProbe.data.providers ?? []) : [];
    const idpStatus: FeatureReadinessState = !idpProbe.ok
      ? "unavailable"
      : idpProviders.length > 0
        ? "ready"
        : "needs_setup";

    const auditStatus: FeatureReadinessState = !auditProbe.ok
      ? "unavailable"
      : "ready";

    const items: FeatureReadinessItem[] = [
      // 1. Overview & Intelligence
      {
        id: "overview",
        name: "Overview & Status",
        group: "governance",
        status: overviewStatus,
        summary:
          overviewStatus === "ready"
            ? "Admin status and deployment setup checklist are responding normally."
            : overviewStatus === "needs_setup"
              ? intelligenceCheck.row?.detail ||
                "Core deployment setup check requires attention."
              : "Admin status or setup checklist endpoint is unavailable.",
        detail: intelligenceCheck.row?.detail,
        nameBm: "Gambaran keseluruhan dan status",
        summaryBm:
          overviewStatus === "ready"
            ? "Status Pentadbir dan senarai semak pemasangan bertindak balas seperti biasa."
            : overviewStatus === "needs_setup"
              ? "Semakan asas pemasangan memerlukan perhatian."
              : "Status Pentadbir atau senarai semak pemasangan tidak tersedia.",
        targetLink: "/admin",
        fixAction: fixActionFromSetupRow(
          intelligenceCheck.row,
          "Configure backend setup",
        ),
      },

      // 2. Organization Templates
      {
        id: "organization",
        name: "Organization Templates",
        group: "organization",
        status: orgStatus,
        summary:
          orgStatus === "ready"
            ? `${orgTemplatesCount} organization templates ready for deployment.`
            : orgStatus === "needs_setup"
              ? "Organization catalog has no templates configured yet."
              : "Organization template service is unavailable.",
        detail: orgProbe.ok
          ? `${orgTemplatesCount} templates, ${orgRolesCount} roles loaded.`
          : "GET /api/admin/organization-templates failed.",
        nameBm: "Templat organisasi",
        summaryBm:
          orgStatus === "ready"
            ? `${orgTemplatesCount} templat organisasi sedia digunakan.`
            : orgStatus === "needs_setup"
              ? "Katalog organisasi belum mempunyai templat."
              : "Perkhidmatan templat organisasi tidak tersedia.",
        detailBm: orgProbe.ok
          ? `${orgTemplatesCount} templat, ${orgRolesCount} peranan dimuatkan.`
          : "GET /api/admin/organization-templates gagal.",
        targetLink: "/admin/organization",
      },

      // 3. Computers (Screen & Terminal)
      {
        id: "computers",
        name: "Computers (Screen & Terminal)",
        group: "access",
        status: computerStatus,
        summary:
          computerStatus === "ready"
            ? runningComputers > 0
              ? `${runningComputers} bot computer${runningComputers === 1 ? "" : "s"} running.`
              : computerCheck.row?.detail || "Bot computer runtime is ready."
            : computerStatus === "needs_setup"
              ? computerCheck.row?.detail ||
                "No bot computers currently running."
              : "Bot computer fleet service is unavailable.",
        detail: fleetProbe.ok
          ? `Isolation mode: ${fleetProbe.data.isolation || "shared"}. ${fleetComputers.length} computers detected.`
          : "GET /api/computers/fleet failed.",
        nameBm: "Komputer (skrin dan terminal)",
        summaryBm:
          computerStatus === "ready"
            ? runningComputers > 0
              ? `${runningComputers} komputer Bot berjalan.`
              : "Komputer Bot sedia."
            : computerStatus === "needs_setup"
              ? "Tiada komputer Bot sedang berjalan."
              : "Perkhidmatan komputer Bot tidak tersedia.",
        detailBm: fleetProbe.ok
          ? `Mod pengasingan: ${fleetProbe.data.isolation || "shared"}. ${fleetComputers.length} komputer dikesan.`
          : "GET /api/computers/fleet gagal.",
        targetLink: "/admin/computers",
        fixAction: fixActionFromSetupRow(
          computerCheck.row,
          "Configure Bot computers",
        ),
      },

      // 4. Credentials
      {
        id: "credentials",
        name: "Credentials",
        group: "access",
        status: credentialsStatus,
        summary:
          credentialsStatus === "ready"
            ? `${credentialsList.length} stored credential${credentialsList.length === 1 ? "" : "s"} configured.`
            : credentialsStatus === "needs_setup"
              ? "No deployment credentials configured yet."
              : "Credential storage service is unavailable.",
        detail: credentialsProbe.ok
          ? `${credentialsList.length} credential entries returned.`
          : "GET /api/admin/credentials failed.",
        nameBm: "Kelayakan akses",
        summaryBm:
          credentialsStatus === "ready"
            ? `${credentialsList.length} kelayakan akses dikonfigurasi.`
            : credentialsStatus === "needs_setup"
              ? "Belum ada kelayakan akses dikonfigurasi."
              : "Storan kelayakan akses tidak tersedia.",
        detailBm: credentialsProbe.ok
          ? `${credentialsList.length} rekod kelayakan akses ditemui.`
          : "GET /api/admin/credentials gagal.",
        targetLink: "/admin/credentials",
      },

      // 5. Boundaries
      {
        id: "boundaries",
        name: "Boundaries",
        group: "access",
        status: boundariesStatus,
        summary:
          boundariesStatus === "ready"
            ? "Bot action boundary policies are active in enforce mode."
            : boundariesStatus === "needs_setup"
              ? "Action boundary policy is in dry-run mode (not yet enforcing)."
              : "Action boundary policy service is unavailable.",
        detail: policyProbe.ok
          ? `Mode: ${policyProbe.data.mode ?? "unknown"} (${policyRulesCount} rules).`
          : "GET /api/computers/policy failed.",
        nameBm: "Had tindakan",
        summaryBm:
          boundariesStatus === "ready"
            ? "Dasar had tindakan Bot sedang dikuatkuasakan."
            : boundariesStatus === "needs_setup"
              ? "Dasar had tindakan dalam mod ujian dan belum dikuatkuasakan."
              : "Perkhidmatan dasar had tindakan tidak tersedia.",
        detailBm: policyProbe.ok
          ? `Mod: ${policyProbe.data.mode ?? "unknown"} (${policyRulesCount} peraturan).`
          : "GET /api/computers/policy gagal.",
        targetLink: "/admin/boundaries",
      },

      // 6. Approvals
      {
        id: "approvals",
        name: "Approvals",
        group: "access",
        status: approvalsStatus,
        summary:
          approvalsStatus === "ready"
            ? "Human-in-the-Loop approval gates are enabled."
            : approvalsStatus === "needs_setup"
              ? "Approval gates are currently disabled."
              : "Approval service is unavailable.",
        detail: approvalsProbe.ok
          ? `${approvalsProbe.data.requests?.length ?? 0} queued approval requests.`
          : "GET /api/approvals failed.",
        nameBm: "Kelulusan",
        summaryBm:
          approvalsStatus === "ready"
            ? "Pengesahan oleh manusia diaktifkan sebelum tindakan tertentu."
            : approvalsStatus === "needs_setup"
              ? "Kelulusan kini dinyahaktifkan."
              : "Perkhidmatan kelulusan tidak tersedia.",
        detailBm: approvalsProbe.ok
          ? `${approvalsProbe.data.requests?.length ?? 0} permintaan kelulusan menunggu.`
          : "GET /api/approvals gagal.",
        targetLink: "/admin/approvals",
      },

      // 7. Providers & Models
      {
        id: "providers",
        name: "Providers & Models",
        group: "capabilities",
        status: providersStatus,
        summary:
          providersStatus === "ready"
            ? "Core AI model provider verified for inference requests."
            : providersStatus === "needs_setup"
              ? modelCheck.row?.detail ||
                "Model provider configuration requires setup or verification."
              : "Setup checklist endpoint for model providers is unavailable.",
        detail:
          modelCheck.row?.status === "not_checked"
            ? `${modelCheck.row.detail} (Not yet verified against provider.)`
            : modelCheck.row?.detail,
        nameBm: "Penyedia dan model",
        summaryBm:
          providersStatus === "ready"
            ? "Penyedia model AI teras disahkan boleh memproses permintaan."
            : providersStatus === "needs_setup"
              ? "Penyedia model memerlukan persediaan atau pengesahan."
              : "Senarai semak penyedia model tidak tersedia.",
        targetLink: "/admin/providers",
        fixAction: fixActionFromSetupRow(
          modelCheck.row,
          "Configure model provider keys",
        ),
      },

      // 8. Plugins & External Apps
      {
        id: "plugins",
        name: "Plugins",
        group: "capabilities",
        status: pluginsStatus,
        summary:
          pluginsStatus === "ready"
            ? `${pluginServers.length} configured plugin/MCP server${pluginServers.length === 1 ? "" : "s"}.`
            : pluginsStatus === "needs_setup"
              ? appsCheck.row?.detail ||
                "No plugins connected or external app broker configured yet."
              : "Plugins service is unavailable.",
        detail: appsCheck.row?.detail,
        nameBm: "Pemalam",
        summaryBm:
          pluginsStatus === "ready"
            ? `${pluginServers.length} pelayan pemalam atau MCP dikonfigurasi.`
            : pluginsStatus === "needs_setup"
              ? "Belum ada pemalam atau perantara aplikasi luar dikonfigurasi."
              : "Perkhidmatan pemalam tidak tersedia.",
        targetLink: "/admin/plugins",
        fixAction: fixActionFromSetupRow(
          appsCheck.row,
          "Configure external app integrations",
        ),
      },

      // 9. Skills
      {
        id: "skills",
        name: "Skills",
        group: "capabilities",
        status: skillsStatus,
        summary:
          skillsStatus === "ready"
            ? `${skillsList.length} executable slash-command skill${skillsList.length === 1 ? "" : "s"} available.`
            : skillsStatus === "needs_setup"
              ? "No executable skills configured yet."
              : "Skills inventory could not be loaded.",
        detail: pluginsProbe.ok
          ? `${skillsList.length} skills reported by /api/plugins.`
          : "GET /api/plugins failed.",
        nameBm: "Kemahiran",
        summaryBm:
          skillsStatus === "ready"
            ? `${skillsList.length} kemahiran boleh dijalankan dengan arahan /.`
            : skillsStatus === "needs_setup"
              ? "Belum ada kemahiran yang boleh dijalankan."
              : "Inventori kemahiran gagal dimuatkan.",
        detailBm: pluginsProbe.ok
          ? `${skillsList.length} kemahiran dilaporkan oleh /api/plugins.`
          : "GET /api/plugins gagal.",
        targetLink: "/admin/skills",
      },

      // 10. Automatic Learning
      {
        id: "learning",
        name: "Automatic Learning",
        group: "capabilities",
        status: learningStatus,
        summary:
          learningStatus === "ready"
            ? `Configured on container '${learningProbe.ok ? learningProbe.data.overview?.container?.name || "default" : "default"}'. ${learningProbe.ok ? learningProbe.data.overview?.pendingThreadCount || 0 : 0} threads pending.`
            : learningStatus === "needs_setup"
              ? "Automatic learning module is not configured."
              : "Automatic learning service is unavailable.",
        detail:
          learningProbe.ok && learningProbe.data.overview
            ? `Latest run status: ${learningProbe.data.overview.latestRunStatus || "none"}.`
            : "GET /api/admin/learning/overview failed.",
        nameBm: "Pembelajaran automatik",
        summaryBm:
          learningStatus === "ready"
            ? `Bekas: ${learningProbe.ok ? learningProbe.data.overview?.container?.name || "default" : "default"}. ${learningProbe.ok ? learningProbe.data.overview?.pendingThreadCount || 0 : 0} perbualan menunggu.`
            : learningStatus === "needs_setup"
              ? "Pembelajaran automatik belum dikonfigurasi."
              : "Perkhidmatan pembelajaran automatik tidak tersedia.",
        detailBm:
          learningProbe.ok && learningProbe.data.overview
            ? `Status pelaksanaan terakhir: ${learningProbe.data.overview.latestRunStatus || "none"}.`
            : "GET /api/admin/learning/overview gagal.",
        targetLink: "/admin/learning",
      },

      // 11. Check-ins (Proactive)
      {
        id: "proactive",
        name: "Check-ins (Proactive)",
        group: "capabilities",
        status: proactiveStatus,
        summary:
          proactiveStatus === "ready"
            ? "Proactive check-in service permitted at deployment level."
            : proactiveStatus === "needs_setup"
              ? "Proactive check-ins disabled or require configuration."
              : "Proactive check-in service is unavailable.",
        detail: proactiveProbe.ok
          ? `${proactiveProbe.data.settings?.length || 0} check-in routines configured.`
          : "GET /api/proactive/settings failed.",
        nameBm: "Semakan berkala",
        summaryBm:
          proactiveStatus === "ready"
            ? "Semakan berkala dibenarkan untuk pemasangan ini."
            : proactiveStatus === "needs_setup"
              ? "Semakan berkala dinyahaktifkan atau memerlukan persediaan."
              : "Perkhidmatan semakan berkala tidak tersedia.",
        detailBm: proactiveProbe.ok
          ? `${proactiveProbe.data.settings?.length || 0} rutin semakan berkala dikonfigurasi.`
          : "GET /api/proactive/settings gagal.",
        targetLink: "/admin/proactive",
      },

      // 12. UI Components & Playground
      {
        id: "playground",
        name: "UI Components & Playground",
        group: "capabilities",
        status: playgroundStatus,
        summary:
          playgroundStatus === "ready"
            ? `${componentsList.length} UI component${componentsList.length === 1 ? "" : "s"} registered.`
            : playgroundStatus === "needs_setup"
              ? "No UI components registered yet."
              : "UI component registry is unavailable.",
        detail: componentsProbe.ok
          ? `${componentsList.length} components available across gallery and playground.`
          : "GET /api/components failed.",
        nameBm: "Komponen antara muka dan ruang ujian",
        summaryBm:
          playgroundStatus === "ready"
            ? `${componentsList.length} komponen antara muka didaftarkan.`
            : playgroundStatus === "needs_setup"
              ? "Belum ada komponen antara muka didaftarkan."
              : "Daftar komponen antara muka tidak tersedia.",
        detailBm: componentsProbe.ok
          ? `${componentsList.length} komponen tersedia di galeri dan ruang ujian.`
          : "GET /api/components gagal.",
        targetLink: "/admin/playground",
      },

      // 13. People & Permissions
      {
        id: "people",
        name: "People & Permissions",
        group: "people",
        status: peopleStatus,
        summary:
          peopleStatus === "ready"
            ? `${peopleList.length} member${peopleList.length === 1 ? "" : "s"} visible in directory.`
            : peopleStatus === "needs_setup"
              ? "No members registered in people directory yet."
              : "People directory service is unavailable.",
        detail: peopleProbe.ok
          ? `${peopleList.length} directory entries returned.`
          : "GET /api/admin/people failed.",
        nameBm: "Ahli dan kebenaran",
        summaryBm:
          peopleStatus === "ready"
            ? `${peopleList.length} ahli disenaraikan dalam direktori.`
            : peopleStatus === "needs_setup"
              ? "Belum ada ahli dalam direktori."
              : "Perkhidmatan direktori ahli tidak tersedia.",
        detailBm: peopleProbe.ok
          ? `${peopleList.length} rekod direktori ditemui.`
          : "GET /api/admin/people gagal.",
        targetLink: "/admin/people",
      },

      // 14. Identity Providers (SSO)
      {
        id: "identity_providers",
        name: "Identity Providers (SSO)",
        group: "people",
        status: idpStatus,
        summary:
          idpStatus === "ready"
            ? `${idpProviders.length} SSO provider${idpProviders.length === 1 ? "" : "s"} configured.`
            : idpStatus === "needs_setup"
              ? "No external SSO/SAML providers configured (using local authentication)."
              : "Identity provider service is unavailable.",
        detail: idpProbe.ok
          ? "Configure enterprise identity providers such as Google Workspace or Okta."
          : "GET /api/admin/identity-providers failed.",
        nameBm: "Penyedia identiti (SSO)",
        summaryBm:
          idpStatus === "ready"
            ? `${idpProviders.length} penyedia SSO dikonfigurasi.`
            : idpStatus === "needs_setup"
              ? "Tiada penyedia SSO/SAML luaran dikonfigurasi. Pengesahan setempat digunakan."
              : "Perkhidmatan penyedia identiti tidak tersedia.",
        detailBm: idpProbe.ok
          ? "Konfigurasi penyedia identiti seperti Google Workspace atau Okta."
          : "GET /api/admin/identity-providers gagal.",
        targetLink: "/admin/identity-providers",
      },

      // 15. Audit & What Would Happen
      {
        id: "audit",
        name: "Audit & What would happen",
        group: "governance",
        status: auditStatus,
        summary:
          auditStatus === "ready"
            ? "Audit trail and policy simulation endpoints are operational."
            : "Audit logging service is unavailable.",
        detail: auditProbe.ok
          ? `${auditProbe.data.events?.length ?? 0} recent audit event sample retrieved.`
          : "GET /api/admin/audit-events failed.",
        nameBm: "Audit dan simulasi tindakan",
        summaryBm:
          auditStatus === "ready"
            ? "Rekod audit dan simulasi dasar beroperasi."
            : "Perkhidmatan rekod audit tidak tersedia.",
        detailBm: auditProbe.ok
          ? `${auditProbe.data.events?.length ?? 0} sampel peristiwa audit terkini dimuatkan.`
          : "GET /api/admin/audit-events gagal.",
        targetLink: "/admin/audit",
      },
    ];

    const counts = {
      ready: items.filter((i) => i.status === "ready").length,
      needsSetup: items.filter((i) => i.status === "needs_setup").length,
      unavailable: items.filter((i) => i.status === "unavailable").length,
      loading: items.filter((i) => i.status === "loading").length,
      total: items.length,
    };

    return {
      checkedAt: new Date().toISOString(),
      items,
      counts,
    };
  } finally {
    cleanup();
  }
}
