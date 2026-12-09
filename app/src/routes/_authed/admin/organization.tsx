import {
  ORGANIZATION_DEPARTMENTS,
  ORGANIZATION_ROLE_KEYS,
  ORGANIZATION_ROLES,
  type OrganizationLanguage,
  type OrganizationRoleKey,
  organizationInstallSchema,
} from "@openbot/shared/organization-templates";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
  IconAlertCircle,
  IconCheck,
  IconChevronRight,
  IconEye,
  IconHierarchy2,
  IconMessages,
  IconReload,
  IconShieldCheck,
} from "@/components/edition/niaga-icons";
import {
  PageRows,
  PageSection,
  PageShell,
} from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useAdminCopy } from "@/lib/admin-copy";
import { agentListQueryOptions } from "@/lib/agents/queries";
import {
  installOrganizationTemplate,
  type OrganizationResult,
  previewOrganizationTemplate,
} from "@/lib/organizations/queries";
import { useUiLanguage } from "@/lib/ui-language";

export const Route = createFileRoute("/_authed/admin/organization")({
  component: OrganizationPage,
});

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

export function OrganizationPage() {
  const t = useAdminCopy();
  const uiLanguage = useUiLanguage();
  const queryClient = useQueryClient();
  const existingBotsQuery = useQuery(agentListQueryOptions());

  // Form State
  const [companyName, setCompanyName] = useState("GangNiaga Sdn Bhd");
  const [organizationKey, setOrganizationKey] = useState("gangniaga-hq");
  const [language, setLanguage] = useState<OrganizationLanguage>("en");
  const [templateId, setTemplateId] = useState<"gangniaga-internal" | "my-sme">(
    "gangniaga-internal",
  );
  const [selectedRoles, setSelectedRoles] = useState<OrganizationRoleKey[]>([
    ...ORGANIZATION_ROLE_KEYS,
  ]);
  const [existingBindings, setExistingBindings] = useState<
    Partial<Record<OrganizationRoleKey, string>>
  >({});
  const [createDepartmentChannels, setCreateDepartmentChannels] =
    useState(true);

  // Interaction State
  const [preview, setPreview] = useState<OrganizationResult | null>(null);
  const [installedResult, setInstalledResult] =
    useState<OrganizationResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Invalidate preview whenever inputs change
  function invalidatePreview() {
    if (preview) setPreview(null);
    if (installedResult) setInstalledResult(null);
    if (errorMessage) setErrorMessage(null);
  }

  function handleTemplateChange(
    nextTemplateId: "gangniaga-internal" | "my-sme",
  ) {
    invalidatePreview();
    setTemplateId(nextTemplateId);
    if (nextTemplateId === "gangniaga-internal") {
      setSelectedRoles([...ORGANIZATION_ROLE_KEYS]);
    } else {
      // SME preset: first 8 core roles
      setSelectedRoles(ORGANIZATION_ROLE_KEYS.slice(0, 8));
    }
  }

  function toggleRole(roleKey: OrganizationRoleKey) {
    invalidatePreview();
    setSelectedRoles((prev) => {
      const exists = prev.includes(roleKey);
      if (exists) {
        if (prev.length <= 1) return prev; // Keep at least 1
        const next = prev.filter((k) => k !== roleKey);
        // Clear binding if unselected
        if (existingBindings[roleKey]) {
          const nextBindings = { ...existingBindings };
          delete nextBindings[roleKey];
          setExistingBindings(nextBindings);
        }
        return next;
      }
      return [...prev, roleKey];
    });
  }

  function handleBindingChange(roleKey: OrganizationRoleKey, botId: string) {
    invalidatePreview();
    setExistingBindings((prev) => {
      const next = { ...prev };
      if (!botId) {
        delete next[roleKey];
      } else {
        next[roleKey] = botId;
      }
      return next;
    });
  }

  // Mutations
  const previewMutation = useMutation({
    mutationFn: async () => {
      const payload = organizationInstallSchema.parse({
        companyName,
        language,
        templateId,
        organizationKey: organizationKey.trim() || slugify(companyName),
        roleKeys: selectedRoles,
        existingRoleBindings: existingBindings,
        createDepartmentConversations: createDepartmentChannels,
      });
      return previewOrganizationTemplate(payload);
    },
    onSuccess: (data) => {
      setPreview(data);
      setErrorMessage(null);
    },
    onError: (err: Error) => {
      setErrorMessage(
        err.message || "Failed to generate organization preview.",
      );
      setPreview(null);
    },
  });

  const installMutation = useMutation({
    mutationFn: async () => {
      const payload = organizationInstallSchema.parse({
        companyName,
        language,
        templateId,
        organizationKey: organizationKey.trim() || slugify(companyName),
        roleKeys: selectedRoles,
        existingRoleBindings: existingBindings,
        createDepartmentConversations: createDepartmentChannels,
      });
      return installOrganizationTemplate(payload);
    },
    onSuccess: (data) => {
      setInstalledResult(data);
      setPreview(null);
      setErrorMessage(null);
      queryClient.invalidateQueries({ queryKey: ["agents"] });
      queryClient.invalidateQueries({ queryKey: ["channels"] });
    },
    onError: (err: Error) => {
      setErrorMessage(
        err.message || "Failed to install organization template.",
      );
    },
  });

  const isFormValid =
    companyName.trim().length >= 1 &&
    organizationKey.trim().length >= 1 &&
    selectedRoles.length >= 1;

  const currentResult = installedResult || preview;

  return (
    <PageShell
      description={t(
        "Install and customize 12-role (GangNiaga Internal Operations) or 8-role SME bot organization templates with governance boundaries and department channels.",
        "Sediakan dan sesuaikan templat organisasi Bot GangNiaga (12 peranan) atau PKS (8 peranan), dengan kawalan tadbir urus dan saluran jabatan.",
      )}
      title={t("Bot Organization", "Organisasi Bot")}
      width="full"
    >
      <PageRows>
        {/* Template & Metadata Configuration */}
        <PageSection
          description={t(
            "Select the base template, company name, primary language, and unique identity slug for the organization.",
            "Pilih templat, nama syarikat, bahasa operasi Bot dan pengecam unik organisasi.",
          )}
          title={t(
            "1. Organization Configuration",
            "1. Konfigurasi organisasi",
          )}
        >
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <div>
                <Label htmlFor="companyName">
                  {t("Company Name", "Nama syarikat")}
                </Label>
                <Input
                  className="mt-1"
                  id="companyName"
                  maxLength={80}
                  onChange={(e) => {
                    invalidatePreview();
                    setCompanyName(e.target.value);
                    if (
                      !organizationKey ||
                      organizationKey === slugify(companyName)
                    ) {
                      setOrganizationKey(slugify(e.target.value));
                    }
                  }}
                  placeholder={t(
                    "e.g. GangNiaga Sdn Bhd",
                    "cth. GangNiaga Sdn Bhd",
                  )}
                  value={companyName}
                />
                <p className="mt-1 text-muted-foreground text-xs">
                  {t(
                    "Official business name injected into the prompt context of each bot.",
                    "Nama rasmi syarikat yang digunakan dalam konteks arahan setiap Bot.",
                  )}
                </p>
              </div>

              <div>
                <Label htmlFor="organizationKey">
                  {t("Organization Key (Slug)", "Pengecam organisasi")}
                </Label>
                <Input
                  className="mt-1"
                  id="organizationKey"
                  maxLength={64}
                  onChange={(e) => {
                    invalidatePreview();
                    setOrganizationKey(slugify(e.target.value));
                  }}
                  placeholder={t("e.g. gangniaga-hq", "cth. gangniaga-hq")}
                  value={organizationKey}
                />
                <p className="mt-1 text-muted-foreground text-xs">
                  {t(
                    "Stable identifier for deterministic bot IDs (lowercase letters, numbers, hyphens).",
                    "Pengecam tetap untuk ID Bot yang konsisten. Gunakan huruf kecil, nombor dan tanda sempang.",
                  )}
                </p>
              </div>

              <div>
                <p
                  id="organization-operation-language"
                  className="font-medium text-sm"
                >
                  {t("Bot Operating Language", "Bahasa operasi Bot")}
                </p>
                <p className="mt-1 text-muted-foreground text-xs">
                  {t(
                    "Controls the names and instructions created for these Bots. It does not change the display language.",
                    "Menetapkan bahasa nama dan arahan Bot yang disediakan. Pilihan ini tidak mengubah bahasa paparan.",
                  )}
                </p>
                <div
                  className="mt-2 flex flex-wrap gap-4"
                  role="radiogroup"
                  aria-labelledby="organization-operation-language"
                >
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      checked={language === "en"}
                      name="language"
                      onChange={() => {
                        invalidatePreview();
                        setLanguage("en");
                      }}
                      type="radio"
                    />
                    <span lang="en">English (EN)</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      checked={language === "bm"}
                      name="language"
                      onChange={() => {
                        invalidatePreview();
                        setLanguage("bm");
                      }}
                      type="radio"
                    />
                    <span lang="ms-MY">Bahasa Melayu (BM)</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <Label>
                  {t("Organization Template Selection", "Templat organisasi")}
                </Label>
                <div className="mt-2 space-y-2">
                  <button
                    type="button"
                    className={`rounded-lg border p-3 transition-colors ${
                      templateId === "gangniaga-internal"
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-muted/50"
                    }`}
                    onClick={() => handleTemplateChange("gangniaga-internal")}
                  >
                    <div className="flex items-center justify-between font-medium text-sm">
                      <span>
                        {t(
                          "GangNiaga Internal Operations",
                          "Operasi dalaman GangNiaga",
                        )}
                      </span>
                      <span className="rounded bg-primary/10 px-2 py-0.5 text-primary text-xs">
                        {t("12 Full Roles", "12 peranan")}
                      </span>
                    </div>
                    <p className="mt-1 text-muted-foreground text-xs">
                      {t(
                        "Comprehensive structure covering Management, Finance, Operations, Sales, HR, Compliance, Analytics & QA.",
                        "Struktur lengkap untuk pengurusan, kewangan, operasi, jualan, sumber manusia, pematuhan, analitik dan jaminan kualiti.",
                      )}
                    </p>
                  </button>

                  <button
                    type="button"
                    className={`rounded-lg border p-3 transition-colors ${
                      templateId === "my-sme"
                        ? "border-primary bg-primary/5"
                        : "border-border hover:bg-muted/50"
                    }`}
                    onClick={() => handleTemplateChange("my-sme")}
                  >
                    <div className="flex items-center justify-between font-medium text-sm">
                      <span>{t("Malaysian SME (PKS)", "PKS Malaysia")}</span>
                      <span className="rounded bg-muted px-2 py-0.5 text-muted-foreground text-xs">
                        {t("8 Core Roles", "8 peranan teras")}
                      </span>
                    </div>
                    <p className="mt-1 text-muted-foreground text-xs">
                      {t(
                        "Tailored for small & medium enterprises with flexible essential roles.",
                        "Templat untuk perusahaan kecil dan sederhana dengan peranan teras yang fleksibel.",
                      )}
                    </p>
                  </button>
                </div>
              </div>

              <div className="rounded-lg border bg-card p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="channelsToggle">
                      {t("Department Conversations", "Perbualan jabatan")}
                    </Label>
                    <p className="text-muted-foreground text-xs">
                      {t(
                        "Automatically create dedicated conversation channels for each department.",
                        "Cipta saluran perbualan khusus untuk setiap jabatan secara automatik.",
                      )}
                    </p>
                  </div>
                  <Switch
                    checked={createDepartmentChannels}
                    id="channelsToggle"
                    onCheckedChange={(checked) => {
                      invalidatePreview();
                      setCreateDepartmentChannels(checked);
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </PageSection>

        {/* Role Selection & Bindings */}
        <PageSection
          description={t(
            "Choose the bot roles to activate. You can also explicitly bind roles to existing bots.",
            "Pilih peranan yang akan diaktifkan. Anda juga boleh memautkan peranan kepada Bot sedia ada.",
          )}
          title={t(
            "2. Role Selection & Existing Bot Bindings",
            "2. Pilihan peranan dan pautan Bot sedia ada",
          )}
        >
          <div className="space-y-6">
            {ORGANIZATION_DEPARTMENTS.map((dept) => {
              const deptRoles = ORGANIZATION_ROLES.filter(
                (r) => r.department === dept.key,
              );
              if (deptRoles.length === 0) return null;

              return (
                <div className="rounded-lg border p-4" key={dept.key}>
                  <div className="mb-3 flex items-center justify-between border-b pb-2">
                    <span className="font-semibold text-sm">
                      {t("Department:", "Jabatan:")} {dept.name[uiLanguage]}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {t(
                        `${deptRoles.length} Roles`,
                        `${deptRoles.length} peranan`,
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {deptRoles.map((role) => {
                      const isSelected = selectedRoles.includes(role.key);
                      const boundBotId = existingBindings[role.key] || "";

                      return (
                        <div
                          className={`rounded-md border p-3 transition-colors ${
                            isSelected
                              ? "border-border bg-card"
                              : "border-dashed bg-muted/20 opacity-60"
                          }`}
                          key={role.key}
                        >
                          <div className="flex items-start gap-3">
                            <Checkbox
                              checked={isSelected}
                              id={`role-${role.key}`}
                              onCheckedChange={() => toggleRole(role.key)}
                            />
                            <div className="flex-1">
                              <label
                                className="cursor-pointer font-medium text-sm"
                                htmlFor={`role-${role.key}`}
                              >
                                {role.name[uiLanguage]}
                              </label>
                              <span className="ml-2 font-mono text-muted-foreground text-xs">
                                ({role.key})
                              </span>
                              <p className="mt-1 text-muted-foreground text-xs">
                                {role.purpose[uiLanguage]}
                              </p>

                              {isSelected && (
                                <div className="mt-3">
                                  <Label className="text-xs">
                                    {t(
                                      "Bind to Existing Bot (Optional):",
                                      "Pautkan Bot sedia ada (pilihan):",
                                    )}
                                  </Label>
                                  <select
                                    aria-label={t(
                                      `Bind existing bot for role ${role.name[uiLanguage]}`,
                                      `Pautkan Bot sedia ada untuk peranan ${role.name[uiLanguage]}`,
                                    )}
                                    className="mt-1 w-full rounded border bg-background px-2 py-1 text-xs"
                                    onChange={(e) =>
                                      handleBindingChange(
                                        role.key,
                                        e.target.value,
                                      )
                                    }
                                    value={boundBotId}
                                  >
                                    <option value="">
                                      {t(
                                        "(Create New Governed Bot)",
                                        "(Cipta Bot baharu tertakluk kepada dasar)",
                                      )}
                                    </option>
                                    {(existingBotsQuery.data || []).map(
                                      (bot) => (
                                        <option key={bot.id} value={bot.id}>
                                          {bot.name} ({bot.id})
                                        </option>
                                      ),
                                    )}
                                  </select>
                                  {boundBotId && (
                                    <p className="mt-1 text-amber-600 text-xs dark:text-amber-400">
                                      {t(
                                        "Note: Binding preserves the existing bot. Automatic delegation grants from coordinator are omitted for existing bots.",
                                        "Pautan ini mengekalkan Bot sedia ada. Bot tersebut tidak menerima kebenaran delegasi automatik daripada penyelaras.",
                                      )}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </PageSection>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-4">
          <Button
            disabled={
              !isFormValid ||
              previewMutation.isPending ||
              installMutation.isPending
            }
            onClick={() => previewMutation.mutate()}
            variant="outline"
          >
            {previewMutation.isPending ? (
              <>
                <IconReload className="mr-2 h-4 w-4 animate-spin" />
                {t("Generating Preview…", "Menjana pratonton…")}
              </>
            ) : (
              <>
                <IconEye className="mr-2 h-4 w-4" />
                {t(
                  "Generate Organization Preview",
                  "Jana pratonton organisasi",
                )}
              </>
            )}
          </Button>

          <Button
            disabled={
              !preview ||
              previewMutation.isPending ||
              installMutation.isPending ||
              Boolean(installedResult)
            }
            onClick={() => installMutation.mutate()}
            variant="default"
          >
            {installMutation.isPending ? (
              <>
                <IconReload className="mr-2 h-4 w-4 animate-spin" />
                {t(
                  "Installing Organization…",
                  "Sedang menyediakan organisasi…",
                )}
              </>
            ) : (
              <>
                <IconShieldCheck className="mr-2 h-4 w-4" />
                {t("Install Organization Now", "Sediakan organisasi sekarang")}
              </>
            )}
          </Button>

          {installedResult && (
            <span className="flex items-center gap-1 font-medium text-emerald-600 text-xs dark:text-emerald-400">
              <IconCheck className="h-4 w-4" />
              {t(
                "Organization Installed Successfully",
                "Organisasi berjaya disediakan",
              )}
            </span>
          )}
        </div>

        {errorMessage && (
          <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-destructive text-sm">
            <div className="flex items-center gap-2 font-medium">
              <IconAlertCircle className="h-4 w-4" />
              <span>
                {t("Organization Request Error", "Permintaan organisasi gagal")}
              </span>
            </div>
            <p className="mt-1">
              {t(errorMessage, "Semak konfigurasi organisasi dan cuba lagi.")}
            </p>
          </div>
        )}

        {/* Results / Preview Display */}
        {currentResult && (
          <PageSection
            description={
              currentResult.applied
                ? t(
                    "Organization successfully installed into database with verified transaction state.",
                    "Organisasi berjaya disediakan dan keadaan transaksi pangkalan data disahkan.",
                  )
                : t(
                    "Integrity check prior to execution. Status 'created' indicates records will be created during installation.",
                    "Semak perubahan sebelum penyediaan. Status «Akan dicipta» menunjukkan rekod yang akan ditambah.",
                  )
            }
            title={
              currentResult.applied
                ? t(
                    "3. Organization Installation Results",
                    "3. Hasil penyediaan organisasi",
                  )
                : t("3. Organization Preview", "3. Pratonton organisasi")
            }
          >
            <div className="space-y-6">
              {/* Header Status Card */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border bg-muted/30 p-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-base">
                      {currentResult.companyName}
                    </span>
                    <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-primary text-xs">
                      {currentResult.organizationId}
                    </span>
                  </div>
                  <p className="mt-1 text-muted-foreground text-xs">
                    {t("Template:", "Templat:")} {currentResult.templateId} |{" "}
                    {t("Language:", "Bahasa operasi:")}{" "}
                    {currentResult.language.toUpperCase()} |{" "}
                    {t("Status:", "Status:")}{" "}
                    {currentResult.applied ? (
                      <span className="font-medium text-emerald-600 dark:text-emerald-400">
                        {t("Installed", "Disediakan")}
                      </span>
                    ) : (
                      <span className="font-medium text-amber-600 dark:text-amber-400">
                        {t(
                          "Valid Preview (Will Create on Install)",
                          "Pratonton sah (rekod ditambah semasa penyediaan)",
                        )}
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {currentResult.applied && (
                    <span
                      className={`rounded px-2.5 py-1 font-medium text-xs ${
                        currentResult.auditRecorded
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          : "bg-destructive/10 text-destructive"
                      }`}
                    >
                      {currentResult.auditRecorded
                        ? t("Audit Recorded", "Audit direkodkan")
                        : t("Audit Unrecorded", "Audit tidak direkodkan")}
                    </span>
                  )}
                  <span className="rounded bg-muted px-2.5 py-1 text-xs">
                    {t(
                      `${currentResult.roles.length} Role Bots`,
                      `${currentResult.roles.length} peranan Bot`,
                    )}
                  </span>
                  <span className="rounded bg-muted px-2.5 py-1 text-xs">
                    {t(
                      `${currentResult.departments.length} Department Channels`,
                      `${currentResult.departments.length} saluran jabatan`,
                    )}
                  </span>
                </div>
              </div>

              {/* Roles Breakdown */}
              <div className="rounded-lg border">
                <div className="border-b bg-muted/20 px-4 py-2 font-medium text-sm">
                  {t(
                    `Bot Role Status (${currentResult.roles.length})`,
                    `Status peranan Bot (${currentResult.roles.length})`,
                  )}
                </div>
                <div className="divide-y">
                  {currentResult.roles.map((role) => (
                    <div
                      className="flex flex-wrap items-center justify-between gap-3 p-4"
                      key={role.roleKey}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm">
                            {role.name}
                          </span>
                          <span className="font-mono text-muted-foreground text-xs">
                            ({role.roleKey})
                          </span>
                          <span className="rounded bg-muted px-1.5 py-0.5 text-xs">
                            {role.department}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-muted-foreground text-xs">
                          {t("Bot ID:", "ID Bot:")} {role.botId}
                        </p>
                        {role.missingCapabilities.length > 0 && (
                          <div className="mt-2 text-xs">
                            <span className="font-medium text-amber-600 dark:text-amber-400">
                              {t(
                                "Required Access / Setup:",
                                "Akses atau persediaan diperlukan:",
                              )}
                            </span>
                            <ul className="mt-0.5 list-inside list-disc text-muted-foreground">
                              {role.missingCapabilities.map((cap) => (
                                <li key={cap}>{cap}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      <div>
                        <span
                          className={`rounded px-2 py-1 font-medium text-xs ${
                            role.state === "created"
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              : role.state === "reused"
                                ? "bg-blue-500/10 text-blue-700 dark:text-blue-400"
                                : role.state === "preserved"
                                  ? "bg-violet-500/10 text-violet-700 dark:text-violet-400"
                                  : "bg-destructive/10 text-destructive"
                          }`}
                        >
                          {role.state === "created"
                            ? currentResult.applied
                              ? t("Created", "Dicipta")
                              : t("Will Create", "Akan dicipta")
                            : role.state === "reused"
                              ? t("Reused", "Digunakan semula")
                              : role.state === "preserved"
                                ? t("Preserved", "Dikekalkan")
                                : t("Needs Replacement", "Perlu diganti")}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Department Channels & Delegation Grants */}
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div className="rounded-lg border p-4">
                  <div className="mb-3 flex items-center gap-2 font-medium text-sm">
                    <IconMessages className="h-4 w-4" />
                    <span>{t("Department Channels", "Saluran jabatan")}</span>
                  </div>
                  {currentResult.departments.length === 0 ? (
                    <p className="text-muted-foreground text-xs">
                      {t(
                        "No department channels selected.",
                        "Tiada saluran jabatan dipilih.",
                      )}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {currentResult.departments.map((dept) => (
                        <div
                          className="flex items-center justify-between rounded border bg-card p-2 text-xs"
                          key={dept.departmentKey}
                        >
                          <div>
                            <span className="font-medium">{dept.name}</span>
                            <span className="ml-1 text-muted-foreground">
                              ({dept.departmentKey})
                            </span>
                          </div>
                          <span className="font-mono text-muted-foreground">
                            {dept.channelId.slice(0, 16)}…
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border p-4">
                  <div className="mb-3 flex items-center gap-2 font-medium text-sm">
                    <IconHierarchy2 className="h-4 w-4" />
                    <span>
                      {t(
                        "Coordinator Delegation Grants",
                        "Kebenaran delegasi penyelaras",
                      )}
                    </span>
                  </div>
                  {currentResult.delegationGrants.length === 0 ? (
                    <p className="text-muted-foreground text-xs">
                      {t(
                        "No automatic delegation grants (only applies from new coordinator to new specialists within the same organization).",
                        "Tiada kebenaran delegasi automatik. Ia hanya terpakai daripada penyelaras baharu kepada pakar baharu dalam organisasi yang sama.",
                      )}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {currentResult.delegationGrants.map((grant) => (
                        <div
                          className="flex items-center justify-between rounded border bg-card p-2 text-xs"
                          key={`${grant.fromBotId}-${grant.toBotId}`}
                        >
                          <span className="font-mono">{grant.fromBotId}</span>
                          <IconChevronRight className="h-3 w-3 text-muted-foreground" />
                          <span className="font-mono font-medium text-primary">
                            {grant.toBotId}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </PageSection>
        )}
      </PageRows>
    </PageShell>
  );
}
