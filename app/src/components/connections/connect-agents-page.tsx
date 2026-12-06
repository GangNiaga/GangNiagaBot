import {
  IconArrowUpRight,
  IconCode,
  IconPlug,
  IconRobot,
  IconSearch,
  IconTerminal2,
} from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { NewBotSheet } from "@/components/agents/new-bot-sheet";
import { PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { botDisplayName } from "@/lib/agents/bot-display-name";
import { agentListQueryOptions } from "@/lib/agents/queries";
import { currentUserQueryOptions } from "@/lib/auth/queries";
import { useManagePaths } from "@/lib/manage-paths";
import { useUiLanguage } from "@/lib/ui-language";

const clients = [
  {
    id: "hermes",
    name: "Hermes Agent",
    description: "Autonomous execution",
    group: "Autonomous agents",
  },
  {
    id: "openclaw",
    name: "OpenClaw",
    description: "Agent automation",
    group: "Autonomous agents",
  },
  {
    id: "claude",
    name: "Claude Code",
    description: "Software engineering",
    group: "Coding agents",
  },
  {
    id: "codex",
    name: "Codex",
    description: "Coding and development",
    group: "Coding agents",
  },
  {
    id: "gemini",
    name: "Gemini CLI",
    description: "Research and engineering",
    group: "Coding agents",
  },
  {
    id: "custom",
    name: "Custom MCP",
    description: "External tool integration",
    group: "Tools",
  },
] as const;

type Client = (typeof clients)[number];
const groups = ["Autonomous agents", "Coding agents", "Tools"] as const;
const groupBm = {
  "Autonomous agents": "Ejen autonomi",
  "Coding agents": "Ejen pengaturcaraan",
  Tools: "Alat",
} satisfies Record<Client["group"], string>;
const descriptionBm = {
  hermes: "Pelaksanaan autonomi",
  openclaw: "Automasi ejen",
  claude: "Kejuruteraan perisian",
  codex: "Pengaturcaraan dan pembangunan",
  gemini: "Penyelidikan dan kejuruteraan",
  custom: "Integrasi peralatan luar",
} satisfies Record<Client["id"], string>;
const capabilitySchema = z.object({
  runtimeId: z.string(),
  protocolVersion: z.string().nullable(),
  advertised: z.array(z.string()),
});

export function AgentConnectionCatalog({
  admin,
  onRegister,
  mcpAction,
}: {
  admin: boolean;
  onRegister: (name: string) => void;
  mcpAction: React.ReactNode;
}) {
  const bm = useUiLanguage() === "bm";
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Client | null>(null);
  const matches = clients.filter((entry) =>
    `${entry.name} ${entry.description} ${entry.group} ${descriptionBm[entry.id]} ${groupBm[entry.group]}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <div className="space-y-6">
      <div className="relative">
        <IconSearch
          aria-hidden="true"
          className="absolute left-3 top-3 size-4 text-muted-foreground"
        />
        <Input
          className="pl-9"
          aria-label={bm ? "Cari ejen" : "Search agents"}
          placeholder={bm ? "Cari ejen" : "Search agents"}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      {selected ? (
        <section
          className="rounded-xl border bg-card p-4 sm:p-6 space-y-4"
          aria-label={
            bm ? `Persediaan ${selected.name}` : `${selected.name} setup`
          }
        >
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setSelected(null)}
          >
            {bm ? "Kembali ke senarai ejen" : "Back to all agents"}
          </Button>
          <div className="flex items-center gap-3">
            {selected.id === "custom" ? (
              <IconPlug className="size-8" />
            ) : (
              <IconRobot className="size-8" />
            )}
            <div>
              <h2 className="font-semibold text-lg">{selected.name}</h2>
              <p className="text-sm text-muted-foreground">
                {bm ? descriptionBm[selected.id] : selected.description}
              </p>
            </div>
          </div>
          {selected.id === "custom" ? (
            <div className="space-y-3">
              <h3 className="font-medium">
                {bm ? "Pelayan MCP" : "MCP server"}
              </h3>
              <p className="text-sm text-muted-foreground">
                {bm
                  ? "Sambungkan alat melalui tetapan Pemalam dan Sambungan. Ini tidak mendedahkan titik akhir MCP GangNiagaBot kepada umum atau memberikan ejen luar akses kepada akaun."
                  : "Connect tools through the existing Plugins and Connections settings. This does not expose a public GangNiagaBot MCP endpoint or grant an external agent access to your accounts."}
              </p>
              {mcpAction}
            </div>
          ) : (
            <>
              <div className="rounded-lg border p-4 space-y-3">
                <h3 className="flex items-center gap-2 font-medium">
                  <IconCode className="size-4" />{" "}
                  {bm ? "Titik akhir AG-UI" : "AG-UI endpoint"}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {bm
                    ? "Jalankan penyesuai AG-UI yang dibenarkan dahulu. Daftarkan titik akhirnya melalui Bot baharu. Sambungan akan diuji sebelum disimpan. Pemasangan CLI sahaja bukan titik akhir AG-UI."
                    : "Run an authorized AG-UI adapter for this agent first. Register its endpoint using the existing New Bot flow, which tests the connection before saving it. A CLI installation alone is not an AG-UI endpoint."}
                </p>
                <Button type="button" onClick={() => onRegister(selected.name)}>
                  {bm ? "Daftar Bot luar" : "Register external Bot"}{" "}
                  <IconArrowUpRight />
                </Button>
              </div>
              <div className="rounded-lg border p-4 space-y-3">
                <h3 className="flex items-center gap-2 font-medium">
                  <IconTerminal2 className="size-4" />{" "}
                  {bm ? "Persekitaran ACP" : "ACP runtime"}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {bm
                    ? "Operator mesti memasang penyesuai dan menetapkan ID persekitaran dalam OPENBOT_ACP_RUNTIMES. Semakan hanya memeriksa persekitaran yang disediakan, tanpa memasang perisian atau menyambungkan Bot."
                    : "An operator must install the adapter and configure its runtime ID in OPENBOT_ACP_RUNTIMES. Inspection checks the configured runtime; it does not install software or connect a Bot."}
                </p>
                {admin ? (
                  <RuntimeInspection key={selected.id} />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {bm
                      ? "Minta pentadbir menyemak persekitaran yang disediakan."
                      : "Ask an administrator to inspect the configured runtime."}
                  </p>
                )}
              </div>
            </>
          )}
        </section>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {groups.map((group) => {
            const entries = matches.filter((entry) => entry.group === group);
            if (!entries.length) return null;
            return (
              <section
                key={group}
                className="overflow-hidden rounded-xl border bg-card"
                aria-label={bm ? groupBm[group] : group}
              >
                <h2 className="border-b px-4 py-3 text-sm font-semibold">
                  {bm ? groupBm[group] : group}
                </h2>
                {entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center gap-3 border-b p-4 last:border-b-0"
                  >
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                      {entry.id === "custom" ? (
                        <IconPlug className="size-5" />
                      ) : (
                        <IconRobot className="size-5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-medium text-sm">{entry.name}</h3>
                      <p className="text-xs text-muted-foreground">
                        {bm ? descriptionBm[entry.id] : entry.description}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={
                        bm ? `Sambung ${entry.name}` : `Connect ${entry.name}`
                      }
                      onClick={() => setSelected(entry)}
                    >
                      {bm ? "Sambung" : "Connect"} <IconArrowUpRight />
                    </Button>
                  </div>
                ))}
              </section>
            );
          })}
          {matches.length === 0 ? (
            <p role="status" className="text-sm text-muted-foreground">
              {bm
                ? "Tiada ejen sepadan dengan carian ini."
                : "No agents match your search."}
            </p>
          ) : null}
          <section className="rounded-xl border bg-card p-4 space-y-3">
            <h2 className="font-semibold text-sm">
              {bm ? "Kaedah sambungan" : "Connection methods"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {bm
                ? "Pilih integrasi yang disokong oleh pemasangan ini."
                : "Choose the integration that your deployment actually supports."}
            </p>
            <div className="flex flex-wrap gap-2">
              {["AG-UI", "ACP", "MCP"].map((method) => (
                <span
                  key={method}
                  className="rounded-md border px-2 py-1 text-xs"
                >
                  {method}
                </span>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {bm
                ? "CLI dan SDK disediakan pada hos yang dibenarkan. Tiada penyedia luar dipasang secara automatik."
                : "CLI and SDK setup happen on the authorized runtime host. No external provider is installed automatically."}
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

const inspectionErrors = {
  admin: ["Administrator access is required.", "Akses pentadbir diperlukan."],
  config: [
    "Runtime or ACP endpoint is not configured.",
    "Persekitaran atau titik akhir ACP belum disediakan.",
  ],
  failed: ["Runtime inspection failed.", "Semakan persekitaran gagal."],
  response: [
    "Unexpected runtime inspection response.",
    "Respons semakan persekitaran tidak dijangka.",
  ],
  unavailable: [
    "Could not reach the runtime inspection service.",
    "Perkhidmatan semakan persekitaran tidak dapat dicapai.",
  ],
} as const;

function RuntimeInspection() {
  const bm = useUiLanguage() === "bm";
  const [runtimeId, setRuntimeId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<keyof typeof inspectionErrors | null>(
    null,
  );
  const [result, setResult] = useState<z.infer<typeof capabilitySchema> | null>(
    null,
  );
  async function inspect() {
    const requestedId = runtimeId.trim();
    if (!requestedId || requestedId.length > 120 || busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/acp/inspect", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ runtimeId: requestedId }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        setError(
          response.status === 403
            ? "admin"
            : response.status === 404
              ? "config"
              : "failed",
        );
        return;
      }
      const parsed = capabilitySchema.safeParse(body);
      if (!parsed.success || parsed.data.runtimeId !== requestedId) {
        setError("response");
        return;
      }
      setResult(parsed.data);
    } catch {
      setError("unavailable");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-3">
      <Input
        aria-label={
          bm ? "ID persekitaran yang ditetapkan" : "Configured runtime ID"
        }
        placeholder={
          bm ? "ID persekitaran yang ditetapkan" : "Configured runtime ID"
        }
        maxLength={120}
        disabled={busy}
        value={runtimeId}
        onChange={(event) => {
          setRuntimeId(event.target.value);
          setResult(null);
          setError(null);
        }}
      />
      <Button
        type="button"
        variant="outline"
        disabled={busy || !runtimeId.trim()}
        onClick={() => void inspect()}
      >
        {busy
          ? bm
            ? "Sedang menyemak…"
            : "Inspecting…"
          : bm
            ? "Semak persekitaran"
            : "Inspect Runtime"}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {inspectionErrors[error][bm ? 1 : 0]}
        </p>
      ) : null}
      {result ? (
        <div role="status" className="text-sm">
          <p>
            {bm ? "Semakan berjaya:" : "Inspection succeeded:"}{" "}
            {result.runtimeId}
          </p>
          <p>
            {bm ? "Protokol:" : "Protocol:"}{" "}
            {result.protocolVersion ??
              (bm ? "Tidak dilaporkan" : "Not reported")}
          </p>
          <p>
            {bm ? "Keupayaan:" : "Capabilities:"}{" "}
            {result.advertised.join(", ") ||
              (bm ? "Tidak dilaporkan" : "Not reported")}
          </p>
        </div>
      ) : null}
    </div>
  );
}

export function ConnectAgentsPage() {
  const bm = useUiLanguage() === "bm";
  const user = useQuery(currentUserQueryOptions());
  const agents = useQuery(agentListQueryOptions());
  const manage = useManagePaths();
  const navigate = useNavigate();
  const admin = user.data?.role === "admin";
  const [register, setRegister] = useState<string | null>(null);
  const external = (agents.data ?? []).filter(
    (agent) => !agent.builtIn && agent.endpoint,
  );
  return (
    <PageShell
      title={bm ? "Sambungkan ejen" : "Connect Agents"}
      description={
        bm
          ? "Sambungkan pasukan AI ke GANGNIAGA."
          : "Connect your AI workforce to GANGNIAGA."
      }
      backButton={{
        label: bm ? "Sambungan" : "Connections",
        linkProps: { to: "/connections", search: {} },
      }}
    >
      <AgentConnectionCatalog
        admin={admin}
        onRegister={setRegister}
        mcpAction={
          admin || manage.edition === "personal" ? (
            <Button
              render={(props) => (
                <Link {...props} {...manage.plugins()} search={{}} />
              )}
            >
              {bm ? "Urus MCP dan pemalam" : "Manage MCP and plugins"}
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">
              {bm
                ? "Minta pentadbir menyediakan pelayan MCP. Aplikasi sedia ada kekal di bawah Sambungan."
                : "Ask an administrator to configure an MCP server. Your existing apps remain under Connections."}
            </p>
          )
        }
      />
      <section className="mt-8 space-y-3">
        <h2 className="font-semibold">
          {bm ? "Bot luar berdaftar" : "Registered external Bots"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {bm
            ? "Ini profil tersimpan yang boleh dilihat. Pendaftaran bukan semakan sama ada Bot sedang berfungsi."
            : "Saved profiles visible to you; registration is not a live health check."}
        </p>
        {agents.isPending ? (
          <p role="status" className="text-sm">
            {bm ? "Memuatkan Bot…" : "Loading Bots…"}
          </p>
        ) : agents.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {bm ? "Bot tidak dapat dimuatkan." : "Couldn't load Bots."}
          </p>
        ) : external.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {bm ? "Tiada Bot luar berdaftar." : "No external Bots registered."}
          </p>
        ) : (
          <div className="rounded-xl border bg-card">
            {external.map((agent) => (
              <div
                key={agent.id}
                className="flex items-center gap-3 p-4 border-b last:border-b-0"
              >
                <IconRobot className="size-5" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sm truncate">
                    {botDisplayName(agent)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {bm
                      ? "Berdaftar · belum disemak"
                      : "Registered · health not checked"}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  render={(props) => (
                    <Link
                      {...props}
                      to="/bots/$agentId"
                      params={{ agentId: agent.id }}
                    />
                  )}
                >
                  {bm ? "Lihat Bot" : "View Bot"}
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>
      {register !== null ? (
        <NewBotSheet
          key={register}
          open
          initialExternalName={register}
          onClose={() => setRegister(null)}
          onCreated={(agentId) => {
            setRegister(null);
            void navigate({ to: "/bots/$agentId", params: { agentId } });
          }}
        />
      ) : null}
    </PageShell>
  );
}
