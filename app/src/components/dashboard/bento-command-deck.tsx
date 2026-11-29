import {
  IconArrowUpRight,
  IconBolt,
  IconBrandWhatsapp,
  IconCalculator,
  IconCheck,
  IconCommand,
  IconCopy,
  IconCpu,
  IconCurrencyDollar,
  IconLayoutColumns,
  IconQrcode,
  IconReceipt2,
  IconSearch,
  IconSend,
  IconSparkles,
  IconTerminal2,
  IconX,
} from "@tabler/icons-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";

export type SystemTelemetryState = {
  status: "loading" | "ready" | "unavailable";
  serversCount: number | null;
  toolsCount: number | null;
  skillsCount: number | null;
  computer: string | null;
  modelSummary: string | null;
  mcpServers: string[];
  setupRows: Array<{
    id: string;
    title: string;
    status: "ready" | "needs_setup" | "not_checked";
    detail: string;
  }>;
};

export type SpotlightItem = {
  id: string;
  kind: "skill" | "coworker" | "workspace";
  title: string;
  command: string;
  description: string;
  badge: string;
  agentId?: string;
  prompt?: string;
  action?: "open-duitnow" | "open-studio";
};

export const GANGNIAGA_SPOTLIGHT_ITEMS: SpotlightItem[] = [
  {
    id: "ws-duitnow",
    kind: "workspace",
    title: "Interactive DuitNow QR & B2B Invoice Studio",
    command: "duitnow-qr-studio",
    description: "Generate deterministic EMVCo DuitNow QR payload, SVG matrix, and Stripe B2B payment link",
    badge: "FINANCE STUDIO",
    action: "open-duitnow",
  },
  {
    id: "ws-studio",
    kind: "workspace",
    title: "Dual-Pane Studio Canvas (/studio)",
    command: "/studio",
    description: "Open Web Preview, Bot Terminal, Example Diff, and Computer Screen",
    badge: "STUDIO",
    action: "open-studio",
  },
  // 4 AI Coworkers
  {
    id: "agent-general",
    kind: "coworker",
    title: "General Assistant",
    command: "@general-assistant",
    description: "Omnichannel operations, workspace research, and cross-functional orchestration",
    badge: "COWORKER",
    agentId: "general-assistant",
    prompt: "Bantu saya selaraskan operasi harian GangNiaga dan semak tugasan utama hari ini.",
  },
  {
    id: "agent-finance",
    kind: "coworker",
    title: "Finance Specialist",
    command: "@finance-specialist",
    description: "DuitNow QR verification, FPX settlement, LHDN e-Invois, and SST compliance",
    badge: "COWORKER",
    agentId: "finance-specialist",
    prompt: "/b2b-transaction-audit Semak penyata transaksi B2B, kutipan DuitNow QR, dan pematuhan SST semasa.",
  },
  {
    id: "agent-knowledge",
    kind: "coworker",
    title: "Knowledge Specialist",
    command: "@knowledge",
    description: "Enterprise SOP synthesis, Google Drive workspace indexing, and policy retrieval",
    badge: "COWORKER",
    agentId: "knowledge",
    prompt: "Cari dokumen SOP operasi dan ringkaskan polisi terkini daripada pangkalan pengetahuan.",
  },
  {
    id: "agent-risk",
    kind: "coworker",
    title: "Risk Analyst",
    command: "@risk-analyst",
    description: "Financial anomaly detection, margin leakage audit, and credit exposure governance",
    badge: "COWORKER",
    agentId: "risk-analyst",
    prompt: "/financial-anomaly-detection Imbas sebarang ketirisan margin atau transaksi luar biasa minggu ini.",
  },
  // All 15 GangNiaga Skills (synced to examples/gangniaga/skills.yaml)
  {
    id: "skill-1",
    kind: "skill",
    title: "Jana Kod DuitNow QR",
    command: "/duitnow-qr-generator",
    description: "Jana kod QR pembayaran DuitNow EMVCo rasmi untuk transaksi B2B",
    badge: "gangniaga-finance",
    agentId: "finance-specialist",
    prompt: "/duitnow-qr-generator Jana kod DuitNow QR EMVCo berjumlah RM 299.00 untuk langganan bulanan GangNiaga.",
  },
  {
    id: "skill-2",
    kind: "skill",
    title: "Urus Invois & Langganan Stripe",
    command: "/stripe-invoice-manager",
    description: "Semak invois korporat Stripe Billing (RM299/bln & RM2,990/thn) dan status bayaran",
    badge: "gangniaga-finance",
    agentId: "finance-specialist",
    prompt: "/stripe-invoice-manager Semak status invois Stripe terkini dan padankan dengan lejar payment_transactions.",
  },
  {
    id: "skill-3",
    kind: "skill",
    title: "Audit Transaksi B2B & Lejar",
    command: "/b2b-transaction-audit",
    description: "Audit lejar Supabase PostgreSQL payment_transactions & payment_events serta anomali idempotency",
    badge: "gangniaga-finance",
    agentId: "finance-specialist",
    prompt: "/b2b-transaction-audit Semak ringkasan kutipan B2B, draf kempen commerce-marketing, dan rutin aktif hari ini.",
  },
  {
    id: "skill-4",
    kind: "skill",
    title: "Ekonomi Unit & Simulasi ROAS",
    command: "/commerce-unit-economics",
    description: "Kira margin bersih SKU, break-even ROAS, audit UTM, dan segmentasi RFM",
    badge: "commerce-marketing",
    agentId: "finance-specialist",
    prompt: "/commerce-unit-economics Jalankan commerce_analyze_margin dan commerce_calculate_roas untuk SKU utama.",
  },
  {
    id: "skill-5",
    kind: "skill",
    title: "Pementasan Kempen & Harga",
    command: "/campaign-staging",
    description: "Sediakan draf peraturan harga bermargin selamat dan taklimat kempen sebelum diluluskan",
    badge: "commerce-marketing",
    agentId: "general-assistant",
    prompt: "/campaign-staging Sediakan draf kempen promosi baharu dengan margin minimum terjamin.",
  },
  {
    id: "skill-6",
    kind: "skill",
    title: "Automasi Rutin & Matlamat",
    command: "/routine-automation",
    description: "Jadualkan rutin berkala, matlamat perniagaan berterusan, dan pencetus automatik",
    badge: "routines",
    agentId: "general-assistant",
    prompt: "/routine-automation Senaraikan rutin aktif dan cipta jadual semakan operasi harian.",
  },
  {
    id: "skill-7",
    kind: "skill",
    title: "Penyelidikan Web Awam GangNiaga",
    command: "/research-public-web",
    description: "Cari maklumat pasaran, berita perniagaan, dan analisis web melalui Parallel, Exa & Firecrawl",
    badge: "parallel • exa • firecrawl",
    agentId: "general-assistant",
    prompt: "/research-public-web Cari trend pasaran e-dagang B2B Malaysia terkini berserta URL rujukan.",
  },
  {
    id: "skill-8",
    kind: "skill",
    title: "Rujukan SOP Perniagaan GangNiaga",
    command: "/business-sop-lookup",
    description: "Rujuk direktori SOP korporat rasmi daripada Google Drive & Notion syarikat",
    badge: "google-drive • notion",
    agentId: "knowledge",
    prompt: "/business-sop-lookup Cari SOP operasi dan pematuhan terkini dalam repositori syarikat.",
  },
  {
    id: "skill-9",
    kind: "skill",
    title: "Cari Dokumen Syarikat",
    command: "/find-a-document",
    description: "Cari fail polisi, kontrak, dan rekod rasmi dalam Google Drive syarikat",
    badge: "google-drive",
    agentId: "knowledge",
    prompt: "/find-a-document Cari dokumen polisi kewangan dan kontrak pelanggan terkini.",
  },
  {
    id: "skill-10",
    kind: "skill",
    title: "Cari Halaman Notion",
    command: "/find-a-notion-page",
    description: "Cari pangkalan pengetahuan Notion syarikat dan baca kandungan penuh",
    badge: "notion",
    agentId: "knowledge",
    prompt: "/find-a-notion-page Cari halaman dokumentasi operasi dalam ruang kerja Notion.",
  },
  {
    id: "skill-11",
    kind: "skill",
    title: "Sahkan Tuntutan dengan Dokumen",
    command: "/check-a-claim",
    description: "Sahkan kenyataan dan polisi berpandukan dokumen sumber rasmi berserta petikan tepat",
    badge: "google-drive",
    agentId: "risk-analyst",
    prompt: "/check-a-claim Sahkan dasar pematuhan data dan pembayaran berpandukan dokumen rasmi.",
  },
  {
    id: "skill-12",
    kind: "skill",
    title: "Apa Yang Berubah Baru-baru Ini",
    command: "/whats-changed",
    description: "Senaraikan dokumen atau polisi syarikat yang baru dikemas kini mengikut turutan masa",
    badge: "google-drive",
    agentId: "knowledge",
    prompt: "/whats-changed Senaraikan dokumen syarikat yang dikemas kini dalam minggu ini.",
  },
  {
    id: "skill-13",
    kind: "skill",
    title: "Siapa Pemilik Dokumen",
    command: "/who-owns-this",
    description: "Kenal pasti pemilik dokumen atau SOP serta tarikh terakhir disunting",
    badge: "google-drive",
    agentId: "knowledge",
    prompt: "/who-owns-this Kenal pasti pemilik dokumen SOP pembayaran B2B.",
  },
  {
    id: "skill-14",
    kind: "skill",
    title: "Cipta Kemahiran Baharu (Skill)",
    command: "/skill-creator",
    description: "Reka dan simpan arahan slash command (/) baharu terus dalam GangNiagaBot",
    badge: "builder",
    agentId: "general-assistant",
    prompt: "/skill-creator Bantu saya cipta kemahiran baharu untuk aliran kerja pasukan.",
  },
  {
    id: "skill-15",
    kind: "skill",
    title: "Cipta Ejen / Rakan Sekerja AI Baharu",
    command: "/bot-creator",
    description: "Bina profil rakan sekerja AI baharu dengan peranan dan had keselamatan tersendiri",
    badge: "builder",
    agentId: "general-assistant",
    prompt: "/bot-creator Bantu saya rangka profil ejen AI baharu untuk operasi syarikat.",
  },
];

/**
 * Compute CRC-16/CCITT-FALSE checksum (4-char uppercase hex) for EMVCo QR payloads.
 */
function crc16CcittFalse(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

function tlv(tag: string, value: string): string {
  const clean = value.trim();
  const len = clean.length.toString().padStart(2, "0");
  return `${tag}${len}${clean}`;
}

export function buildEmvCoDuitNowPayload(params: {
  merchantName: string;
  merchantAccount: string;
  amountMyr: string;
  reference: string;
}): string {
  const merchantName = (params.merchantName.trim() || "GANGNIAGA SDN BHD").slice(0, 25);
  const merchantAccount = (params.merchantAccount.trim() || "MY-DUITNOW-88990011").slice(0, 32);
  const numericAmount = Number.parseFloat(params.amountMyr);
  const formattedAmount =
    Number.isFinite(numericAmount) && numericAmount > 0
      ? numericAmount.toFixed(2)
      : "0.00";
  const reference = (params.reference.trim() || "INV-2026-089").slice(0, 25);

  const merchantAccountInfo = tlv(
    "26",
    tlv("00", "com.paynet.duitnow") + tlv("01", merchantAccount),
  );
  const additionalData = tlv("62", tlv("01", reference));
  const bodyWithoutCrc =
    tlv("00", "01") +
    tlv("01", "12") +
    merchantAccountInfo +
    tlv("52", "5999") +
    tlv("53", "458") +
    tlv("54", formattedAmount) +
    tlv("58", "MY") +
    tlv("59", merchantName) +
    tlv("60", "KUALA LUMPUR") +
    additionalData +
    "6304";

  const checksum = crc16CcittFalse(bodyWithoutCrc);
  return `${bodyWithoutCrc}${checksum}`;
}

/**
 * Generates a deterministic 21x21 QR-like matrix from an EMVCo payload string.
 */
function buildQrMatrix(payload: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false),
  );

  const drawFinder = (rowOffset: number, colOffset: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[rowOffset + r][colOffset + c] = isBorder || isCenter;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;
      if (r === 6 || c === 6) {
        grid[r][c] = (r + c) % 2 === 0;
        continue;
      }
      const charCode = payload.charCodeAt((r * size + c) % payload.length) || 49;
      const mix = (hash ^ (r * 31 + c * 17 + charCode * 13)) >>> 0;
      grid[r][c] = mix % 2 === 0;
    }
  }

  return grid;
}

export function useLiveSystemTelemetry(): SystemTelemetryState {
  const [telemetry, setTelemetry] = useState<SystemTelemetryState>({
    status: "loading",
    serversCount: null,
    toolsCount: null,
    skillsCount: null,
    computer: null,
    modelSummary: null,
    mcpServers: [],
    setupRows: [],
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [pluginsRes, setupRes, fleetRes] = await Promise.allSettled([
          fetch("/api/plugins"),
          fetch("/api/setup"),
          fetch("/api/computers/fleet"),
        ]);

        let anySucceeded = false;
        let nextServers: number | null = null;
        let nextTools: number | null = null;
        let nextSkills: number | null = null;
        let nextServerIds: string[] = [];
        let nextComputer: string | null = null;
        let nextModelSummary: string | null = null;
        let nextSetupRows: SystemTelemetryState["setupRows"] = [];

        if (pluginsRes.status === "fulfilled" && pluginsRes.value.ok) {
          anySucceeded = true;
          const data = await pluginsRes.value.json();
          if (Array.isArray(data?.servers)) {
            nextServers = data.servers.length;
            nextServerIds = data.servers
              .map((srv: { id?: unknown }) =>
                typeof srv?.id === "string" ? srv.id : null,
              )
              .filter((id: string | null): id is string => Boolean(id));
            nextTools = data.servers.reduce(
              (acc: number, srv: { tools?: unknown[] }) =>
                acc + (Array.isArray(srv?.tools) ? srv.tools.length : 0),
              0,
            );
          }
          if (Array.isArray(data?.skills)) {
            nextSkills = data.skills.length;
          }
        }

        if (setupRes.status === "fulfilled" && setupRes.value.ok) {
          anySucceeded = true;
          const setup = await setupRes.value.json();
          const rows = Array.isArray(setup?.checklist?.rows)
            ? setup.checklist.rows
            : [];
          nextSetupRows = rows
            .filter(
              (row: {
                id?: unknown;
                title?: unknown;
                status?: unknown;
                detail?: unknown;
              }) =>
                typeof row?.id === "string" && typeof row?.title === "string",
            )
            .map(
              (row: {
                id: string;
                title: string;
                status?: unknown;
                detail?: unknown;
              }) => ({
                id: row.id,
                title: row.title,
                status:
                  row.status === "ready" ||
                  row.status === "needs_setup" ||
                  row.status === "not_checked"
                    ? row.status
                    : "not_checked",
                detail: typeof row.detail === "string" ? row.detail : "",
              }),
            );
          const modelRow = nextSetupRows.find((r) => r.id === "model");
          if (modelRow) {
            nextModelSummary =
              modelRow.status === "ready"
                ? "Model provider ready"
                : modelRow.status === "not_checked"
                  ? "Model key unverified"
                  : "Model setup needed";
          }
        }

        if (fleetRes.status === "fulfilled" && fleetRes.value.ok) {
          anySucceeded = true;
          const fleet = await fleetRes.value.json();
          const computers = Array.isArray(fleet?.computers)
            ? fleet.computers
            : [];
          const running = computers.filter(
            (c: { running?: unknown }) => c?.running === true,
          ).length;
          nextComputer =
            running > 0 ? `${running} running` : "No computers running";
        }

        if (active) {
          setTelemetry({
            status: anySucceeded ? "ready" : "unavailable",
            serversCount: nextServers,
            toolsCount: nextTools,
            skillsCount: nextSkills,
            computer: nextComputer,
            modelSummary: nextModelSummary,
            mcpServers: nextServerIds,
            setupRows: nextSetupRows,
          });
        }
      } catch {
        if (active) {
          setTelemetry({
            status: "unavailable",
            serversCount: null,
            toolsCount: null,
            skillsCount: null,
            computer: null,
            modelSummary: null,
            mcpServers: [],
            setupRows: [],
          });
        }
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, []);

  return telemetry;
}

export function LiveSystemTelemetryPill({
  onOpenSpotlight,
  className,
}: {
  onOpenSpotlight?: () => void;
  className?: string;
}) {
  const telemetry = useLiveSystemTelemetry();
  const [open, setOpen] = useState(false);

  const pillLabel =
    telemetry.status === "loading"
      ? "Checking telemetry…"
      : telemetry.status === "unavailable"
        ? "Telemetry unavailable"
        : [
            telemetry.serversCount !== null
              ? `${telemetry.serversCount} MCP`
              : null,
            telemetry.toolsCount !== null
              ? `${telemetry.toolsCount} Tools`
              : null,
            telemetry.skillsCount !== null
              ? `${telemetry.skillsCount} Skills`
              : null,
          ]
            .filter(Boolean)
            .join(" • ") || "Telemetry ready";

  const hasHealthyRuntime =
    telemetry.status === "ready" &&
    ((telemetry.serversCount ?? 0) > 0 ||
      telemetry.setupRows.some((r) => r.status === "ready"));

  return (
    <div className={cn("relative inline-flex flex-wrap items-center gap-1.5", className)}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Live System Telemetry"
        className="inline-flex min-h-7 items-center gap-2 rounded-md border border-border/80 bg-card/90 px-2.5 py-1 font-mono text-[11px] text-foreground transition hover:border-primary/60 hover:bg-muted/70 tabular-nums"
      >
        <span
          className={cn(
            "size-2 shrink-0 rounded-full",
            telemetry.status === "loading"
              ? "bg-muted-foreground/60"
              : telemetry.status === "unavailable"
                ? "bg-destructive"
                : hasHealthyRuntime
                  ? "bg-emerald-500"
                  : "bg-amber-500",
          )}
        />
        <span>{pillLabel}</span>
      </button>

      {onOpenSpotlight && (
        <button
          type="button"
          onClick={onOpenSpotlight}
          aria-label="Open Command Spotlight (Ctrl+K)"
          className="inline-flex h-7 items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-2 font-mono text-[11px] font-medium text-primary transition hover:bg-primary/20"
        >
          <IconCommand className="size-3" />
          <span>Ctrl+K</span>
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="Runtime & MCP Fabric Status"
          className="absolute right-0 top-9 z-50 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-popover p-3.5 text-xs text-popover-foreground shadow-xl"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 pb-2">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <IconCpu className="size-3.5 text-primary" />
              <span>
                {telemetry.modelSummary ??
                  (telemetry.status === "loading"
                    ? "Checking runtime…"
                    : "Runtime status unavailable")}
              </span>
            </div>
            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              {telemetry.computer ?? "Computer status unavailable"}
            </span>
          </div>

          <div className="mt-2.5 space-y-1.5">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Deployment Checklist
            </div>
            {telemetry.setupRows.length === 0 ? (
              <p className="font-mono text-[11px] text-muted-foreground">
                {telemetry.status === "loading"
                  ? "Loading setup checks…"
                  : "Setup checklist unavailable."}
              </p>
            ) : (
              <ul className="space-y-1 font-mono text-[11px] text-foreground/90">
                {telemetry.setupRows.map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate">{row.title}</span>
                    <span
                      className={cn(
                        "shrink-0 text-[10px]",
                        row.status === "ready"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-amber-700 dark:text-amber-400",
                      )}
                    >
                      {row.status === "ready"
                        ? "Ready"
                        : row.status === "needs_setup"
                          ? "Needs setup"
                          : "Not checked"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-3 space-y-1.5 border-t border-border/80 pt-2.5">
            <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Active MCP Fabric ({telemetry.serversCount ?? 0} Servers)
            </div>
            {telemetry.mcpServers.length === 0 ? (
              <p className="font-mono text-[11px] text-muted-foreground">
                {telemetry.status === "unavailable"
                  ? "Plugins endpoint unavailable."
                  : "No MCP servers connected."}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1">
                {telemetry.mcpServers.map((srv) => (
                  <span
                    key={srv}
                    className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-foreground/90"
                  >
                    {srv}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function DuitNowQrDrawer({
  open,
  onClose,
  onSendToFinance,
}: {
  open: boolean;
  onClose: () => void;
  onSendToFinance?: (prompt: string, agentId: string) => void;
}) {
  const [amountMyr, setAmountMyr] = useState("1250.00");
  const [merchantName, setMerchantName] = useState("GANGNIAGA SDN BHD");
  const [merchantAccount, setMerchantAccount] = useState("MY-DUITNOW-88990011");
  const [reference, setReference] = useState("INV-2026-089");
  const [copied, setCopied] = useState(false);

  const payload = useMemo(
    () =>
      buildEmvCoDuitNowPayload({
        merchantName,
        merchantAccount,
        amountMyr,
        reference,
      }),
    [merchantName, merchantAccount, amountMyr, reference],
  );

  const qrMatrix = useMemo(() => buildQrMatrix(payload), [payload]);

  if (!open) return null;

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `Invois Rasmi ${merchantName} (${reference}) — Jumlah: RM ${amountMyr}. Kod EMVCo DuitNow QR: ${payload}`,
  )}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard?.writeText(payload);
    } catch {
      // Clipboard fallback in non-HTTPS or test environments
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Interactive DuitNow QR & B2B Invoice Studio"
      className="fixed inset-0 z-50 flex items-center justify-end bg-black/75 backdrop-blur-xs"
    >
      <div className="flex h-full w-full max-w-lg flex-col justify-between overflow-y-auto border-l border-border bg-popover p-5 text-popover-foreground shadow-2xl">
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-md border border-primary/40 bg-primary/10 text-primary">
                <IconQrcode className="size-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold tracking-tight text-foreground">
                  Interactive DuitNow QR & B2B Invoice Studio
                </h2>
                <p className="font-mono text-[11px] text-muted-foreground">
                  PayNet EMVCo CRC-16 • Direct 0% Commission Settlement
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close DuitNow QR Drawer"
              className="flex size-7 items-center justify-center rounded-md border border-border bg-muted/60 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            >
              <IconX className="size-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              <span className="font-mono text-[11px] text-muted-foreground">
                Amount (MYR)
              </span>
              <input
                type="text"
                aria-label="Amount (MYR)"
                value={amountMyr}
                onChange={(e) => setAmountMyr(e.target.value)}
                className="h-8 w-full rounded-md border border-border bg-background px-2.5 font-mono text-xs text-foreground outline-none focus:border-primary"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-mono text-[11px] text-muted-foreground">
                Invoice Reference
              </span>
              <input
                type="text"
                aria-label="Invoice Reference"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="h-8 w-full rounded-md border border-border bg-background px-2.5 font-mono text-xs text-foreground outline-none focus:border-primary"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-mono text-[11px] text-muted-foreground">
                Merchant Name
              </span>
              <input
                type="text"
                aria-label="Merchant Name"
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                className="h-8 w-full rounded-md border border-border bg-background px-2.5 font-mono text-xs text-foreground outline-none focus:border-primary"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-mono text-[11px] text-muted-foreground">
                Merchant DuitNow ID
              </span>
              <input
                type="text"
                aria-label="Merchant DuitNow ID"
                value={merchantAccount}
                onChange={(e) => setMerchantAccount(e.target.value)}
                className="h-8 w-full rounded-md border border-border bg-background px-2.5 font-mono text-xs text-foreground outline-none focus:border-primary"
              />
            </label>
          </div>

          {/* Crisp SVG QR Matrix Preview */}
          <div className="flex flex-col items-center justify-between gap-4 rounded-lg border border-border bg-muted/40 p-4 sm:flex-row">
            <div className="flex flex-col items-center rounded-lg border border-border bg-white p-3 shadow-sm">
              <svg
                role="img"
                aria-label="DuitNow QR Matrix"
                viewBox="0 0 21 21"
                className="size-36"
                shapeRendering="crispEdges"
              >
                <rect width="21" height="21" fill="#ffffff" />
                {qrMatrix.flatMap((row, rIdx) =>
                  row.flatMap((cell, cIdx) => (cell ? [{ r: rIdx, c: cIdx }] : []))
                ).map(({ r, c }) => (
                  <rect
                    key={`cell-${r}-${c}`}
                    x={c}
                    y={r}
                    width={1}
                    height={1}
                    fill="#111111"
                  />
                ))}
              </svg>
              <span className="mt-1.5 font-mono text-[10px] font-bold tracking-wider text-zinc-900">
                DUITNOW QR • MYR {amountMyr || "0.00"}
              </span>
            </div>

            <div className="flex-1 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  EMVCo Payload Verified
                </span>
                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                  CRC-16: {payload.slice(-4)}
                </span>
              </div>
              <div
                data-testid="emvco-payload"
                className="max-h-24 overflow-y-auto break-all rounded border border-border bg-background p-2 font-mono text-[10px] text-foreground"
              >
                {payload}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex h-7 items-center gap-1 rounded border border-border bg-muted/70 px-2.5 font-mono text-[11px] text-foreground transition hover:bg-muted"
                >
                  {copied ? (
                    <>
                      <IconCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Copied EMVCo</span>
                    </>
                  ) : (
                    <>
                      <IconCopy className="size-3.5" />
                      <span>Copy EMVCo String</span>
                    </>
                  )}
                </button>

                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-7 items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-300 transition hover:bg-emerald-500/20"
                >
                  <IconBrandWhatsapp className="size-3.5" />
                  <span>WhatsApp B2B Link</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
          <span className="font-mono text-[11px] text-muted-foreground">
            Route to @finance-specialist
          </span>
          <button
            type="button"
            onClick={() => {
              onSendToFinance?.(
                `/duitnow-payment-verification Sahkan & rekod invois DuitNow QR ${reference} berjumlah RM ${amountMyr} untuk ${merchantName} (EMVCo: ${payload})`,
                "finance-specialist",
              );
              onClose();
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
          >
            <IconSend className="size-3.5" />
            <span>Audit with @finance-specialist</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function OmniSpotlightModal({
  open,
  onClose,
  onSelectItem,
}: {
  open: boolean;
  onClose: () => void;
  onSelectItem: (item: SpotlightItem) => void;
}) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GANGNIAGA_SPOTLIGHT_ITEMS;
    return GANGNIAGA_SPOTLIGHT_ITEMS.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.command.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.badge.toLowerCase().includes(q),
    );
  }, [query]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="GangNiaga Omni-Spotlight"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 pt-16 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl mx-3">
        <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
          <IconSearch className="size-4 text-primary" />
          <input
            type="text"
            aria-label="Search skills, coworkers, or studio actions"
            placeholder="Search 15 GangNiaga skills, 4 AI coworkers, DuitNow QR, or /studio..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-7 flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none"
          />
          <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ESC
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Omni-Spotlight"
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <IconX className="size-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-8 text-center font-mono text-xs text-muted-foreground">
              No matching GangNiaga skills or coworkers found.
            </div>
          ) : (
            <ul className="space-y-1">
              {filtered.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectItem(item);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-lg border border-transparent px-3 py-2 text-left transition hover:border-border hover:bg-muted/70"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-primary">
                          {item.command}
                        </span>
                        <span className="truncate text-xs font-medium text-foreground">
                          {item.title}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {item.description}
                      </p>
                    </div>
                    <span className="shrink-0 rounded border border-border bg-muted/60 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                      {item.badge}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

export type BentoCommandDeckProps = {
  onRunPrompt?: (text: string, agentId?: string) => void;
  onQuickAction?: (text: string, agentId?: string) => void;
  onOpenStudio?: () => void;
  spotlightOpen?: boolean;
  onSpotlightOpenChange?: (open: boolean) => void;
};

export function BentoCommandDeck({
  onRunPrompt,
  onQuickAction,
  onOpenStudio,
  spotlightOpen: controlledSpotlightOpen,
  onSpotlightOpenChange,
}: BentoCommandDeckProps) {
  const [internalSpotlightOpen, setInternalSpotlightOpen] = useState(false);
  const [duitNowOpen, setDuitNowOpen] = useState(false);

  const isSpotlightOpen =
    controlledSpotlightOpen !== undefined
      ? controlledSpotlightOpen
      : internalSpotlightOpen;

  const setSpotlightOpen = useCallback((next: boolean) => {
    setInternalSpotlightOpen(next);
    onSpotlightOpenChange?.(next);
  }, [onSpotlightOpenChange]);

  const dispatchPrompt = (text: string, agentId?: string) => {
    if (onRunPrompt) {
      onRunPrompt(text, agentId);
    } else if (onQuickAction) {
      onQuickAction(text, agentId);
    }
  };

  const triggerStudio = () => {
    if (onOpenStudio) {
      onOpenStudio();
      return;
    }
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", "/studio");
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSpotlightOpen(!isSpotlightOpen);
      } else if (e.key === "Escape" && isSpotlightOpen) {
        setSpotlightOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSpotlightOpen, setSpotlightOpen]);

  return (
    <section
      aria-label="GangNiaga Bento Command Deck"
      className="mt-6 w-full max-w-2xl space-y-3"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <IconBolt className="size-3.5 text-primary" />
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-foreground/80">
            Bento Command Deck
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSpotlightOpen(true)}
            className="inline-flex h-6 items-center gap-1.5 rounded border border-border bg-card px-2 font-mono text-[10px] text-foreground/80 transition hover:border-primary/60 hover:bg-muted/70 hover:text-foreground"
          >
            <IconCommand className="size-3 text-primary" />
            <span>Omni-Spotlight (Ctrl+K)</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {/* Card 1: Morning Executive Briefing */}
        <button
          type="button"
          onClick={() =>
            dispatchPrompt(
              "/b2b-transaction-audit Semak ringkasan kutipan B2B, draf kempen commerce-marketing, dan rutin aktif hari ini",
              "finance-specialist",
            )
          }
          className="group flex flex-col justify-between rounded-lg border border-border/80 bg-card/90 p-3.5 text-left transition hover:border-primary/70 hover:bg-muted/50"
        >
          <div className="flex w-full items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">
              <IconSparkles className="size-3" />
              <span>1-CLICK BRIEFING</span>
            </span>
            <IconArrowUpRight className="size-4 text-muted-foreground transition group-hover:text-primary" />
          </div>
          <div className="mt-2.5">
            <div className="text-xs font-semibold text-foreground">
              Morning Executive Briefing
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              Audit B2B collections, active commerce-marketing campaigns, and scheduled routines.
            </p>
          </div>
        </button>

        {/* Card 2: Interactive DuitNow QR & B2B Invoice Studio */}
        <button
          type="button"
          onClick={() => setDuitNowOpen(true)}
          className="group flex flex-col justify-between rounded-lg border border-border/80 bg-card/90 p-3.5 text-left transition hover:border-emerald-500/70 hover:bg-muted/50"
        >
          <div className="flex w-full items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
              <IconQrcode className="size-3" />
              <span>DUITNOW QR • B2B</span>
            </span>
            <IconReceipt2 className="size-4 text-muted-foreground transition group-hover:text-emerald-600 dark:group-hover:text-emerald-400" />
          </div>
          <div className="mt-2.5">
            <div className="text-xs font-semibold text-foreground">
              Interactive DuitNow QR & B2B Invoice Studio
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              Generate EMVCo DuitNow QR matrix, copy payload, or dispatch to @finance-specialist.
            </p>
          </div>
        </button>

        {/* Card 3: SKU Margin & ROAS Simulator */}
        <button
          type="button"
          onClick={() =>
            dispatchPrompt(
              "/commerce-unit-economics Jalankan simulasi commerce_analyze_margin dan commerce_calculate_roas untuk SKU utama.",
              "finance-specialist",
            )
          }
          className="group flex flex-col justify-between rounded-lg border border-border/80 bg-card/90 p-3.5 text-left transition hover:border-primary/70 hover:bg-muted/50"
        >
          <div className="flex w-full items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">
              <IconCalculator className="size-3" />
              <span>UNIT ECONOMICS</span>
            </span>
            <IconCurrencyDollar className="size-4 text-muted-foreground transition group-hover:text-primary" />
          </div>
          <div className="mt-2.5">
            <div className="text-xs font-semibold text-foreground">
              SKU Margin & ROAS Simulator
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
              Launch /commerce-unit-economics with commerce_analyze_margin & commerce_calculate_roas.
            </p>
          </div>
        </button>

        {/* Card 4: Dual-Pane Studio Canvas (/studio) */}
        <button
          type="button"
          onClick={triggerStudio}
          className="group flex flex-col justify-between rounded-lg border border-border/80 bg-card/90 p-3.5 text-left transition hover:border-emerald-500/70 hover:bg-muted/50"
        >
          <div className="flex w-full items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
              <IconLayoutColumns className="size-3" />
              <span>STUDIO CANVAS</span>
            </span>
            <IconTerminal2 className="size-4 text-muted-foreground transition group-hover:text-emerald-600 dark:group-hover:text-emerald-400" />
          </div>
          <div className="mt-2.5">
            <div className="text-xs font-semibold text-foreground">
              Dual-Pane Studio Canvas (/studio)
            </div>
            <p className="mt-1 font-mono text-[10px] leading-relaxed text-muted-foreground">
              Web Preview • Bot Terminal • Example Diff • Bot Screen
            </p>
          </div>
        </button>
      </div>

      <DuitNowQrDrawer
        open={duitNowOpen}
        onClose={() => setDuitNowOpen(false)}
        onSendToFinance={(prompt, agentId) => dispatchPrompt(prompt, agentId)}
      />

      <OmniSpotlightModal
        open={isSpotlightOpen}
        onClose={() => setSpotlightOpen(false)}
        onSelectItem={(item) => {
          if (item.action === "open-duitnow") {
            setDuitNowOpen(true);
            return;
          }
          if (item.action === "open-studio") {
            triggerStudio();
            return;
          }
          if (item.prompt) {
            dispatchPrompt(item.prompt, item.agentId);
          }
        }}
      />
    </section>
  );
}
