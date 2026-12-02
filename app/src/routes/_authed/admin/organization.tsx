import {
  ORGANIZATION_DEPARTMENTS,
  ORGANIZATION_ROLES,
  ORGANIZATION_ROLE_KEYS,
  type OrganizationLanguage,
  type OrganizationRoleKey,
  organizationInstallSchema,
} from "@openbot/shared/organization-templates";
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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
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
import { agentListQueryOptions } from "@/lib/agents/queries";
import {
  installOrganizationTemplate,
  type OrganizationResult,
  previewOrganizationTemplate,
} from "@/lib/organizations/queries";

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
      description="Install and customize 12-role (GangNiaga Internal Operations) or 8-role SME bot organization templates with governance boundaries and department channels."
      title="Bot Organization"
      width="full"
    >
      <PageRows>
        {/* Template & Metadata Configuration */}
        <PageSection
          description="Select the base template, company name, primary language, and unique identity slug for the organization."
          title="1. Organization Configuration"
        >
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <div>
                <Label htmlFor="companyName">Company Name</Label>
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
                  placeholder="e.g. GangNiaga Sdn Bhd"
                  value={companyName}
                />
                <p className="mt-1 text-muted-foreground text-xs">
                  Official business name injected into the prompt context of
                  each bot.
                </p>
              </div>

              <div>
                <Label htmlFor="organizationKey">Organization Key (Slug)</Label>
                <Input
                  className="mt-1"
                  id="organizationKey"
                  maxLength={64}
                  onChange={(e) => {
                    invalidatePreview();
                    setOrganizationKey(slugify(e.target.value));
                  }}
                  placeholder="e.g. gangniaga-hq"
                  value={organizationKey}
                />
                <p className="mt-1 text-muted-foreground text-xs">
                  Stable identifier for deterministic bot IDs (lowercase
                  letters, numbers, hyphens).
                </p>
              </div>

              <div>
                <Label>Bot Operating Language</Label>
                <div className="mt-2 flex gap-4">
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
                    <span>English (EN)</span>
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
                    <span>Bahasa Melayu (BM)</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <Label>Organization Template Selection</Label>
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
                      <span>GangNiaga Internal Operations</span>
                      <span className="rounded bg-primary/10 px-2 py-0.5 text-primary text-xs">
                        12 Full Roles
                      </span>
                    </div>
                    <p className="mt-1 text-muted-foreground text-xs">
                      Comprehensive structure covering Management, Finance,
                      Operations, Sales, HR, Compliance, Analytics & QA.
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
                      <span>Malaysian SME (PKS)</span>
                      <span className="rounded bg-muted px-2 py-0.5 text-muted-foreground text-xs">
                        8 Core Roles
                      </span>
                    </div>
                    <p className="mt-1 text-muted-foreground text-xs">
                      Tailored for small & medium enterprises with flexible
                      essential roles.
                    </p>
                  </button>
                </div>
              </div>

              <div className="rounded-lg border bg-card p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="channelsToggle">
                      Department Conversations
                    </Label>
                    <p className="text-muted-foreground text-xs">
                      Automatically create dedicated conversation channels for
                      each department.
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
          description="Choose the bot roles to activate. You can also explicitly bind roles to existing bots."
          title="2. Role Selection & Existing Bot Bindings"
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
                      Department: {dept.name[language]}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {deptRoles.length} Roles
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
                                {role.name[language]}
                              </label>
                              <span className="ml-2 font-mono text-muted-foreground text-xs">
                                ({role.key})
                              </span>
                              <p className="mt-1 text-muted-foreground text-xs">
                                {role.purpose[language]}
                              </p>

                              {isSelected && (
                                <div className="mt-3">
                                  <Label className="text-xs">
                                    Bind to Existing Bot (Optional):
                                  </Label>
                                  <select
                                    aria-label={`Bind existing bot for role ${role.name[language]}`}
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
                                      (Create New Governed Bot)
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
                                      Note: Binding preserves the existing bot.
                                      Automatic delegation grants from
                                      coordinator are omitted for existing bots.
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
                Generating Preview…
              </>
            ) : (
              <>
                <IconEye className="mr-2 h-4 w-4" />
                Generate Organization Preview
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
                Installing Organization…
              </>
            ) : (
              <>
                <IconShieldCheck className="mr-2 h-4 w-4" />
                Install Organization Now
              </>
            )}
          </Button>

          {installedResult && (
            <span className="flex items-center gap-1 font-medium text-emerald-600 text-xs dark:text-emerald-400">
              <IconCheck className="h-4 w-4" />
              Organization Installed Successfully
            </span>
          )}
        </div>

        {errorMessage && (
          <div className="rounded-lg border border-destructive/20 bg-destructive/10 p-4 text-destructive text-sm">
            <div className="flex items-center gap-2 font-medium">
              <IconAlertCircle className="h-4 w-4" />
              <span>Organization Request Error</span>
            </div>
            <p className="mt-1">{errorMessage}</p>
          </div>
        )}

        {/* Results / Preview Display */}
        {currentResult && (
          <PageSection
            description={
              currentResult.applied
                ? "Organization successfully installed into database with verified transaction state."
                : "Integrity check prior to execution. Status 'created' indicates records will be created during installation."
            }
            title={
              currentResult.applied
                ? "3. Organization Installation Results"
                : "3. Organization Preview"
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
                    Template: {currentResult.templateId} | Language:{" "}
                    {currentResult.language.toUpperCase()} | Status:{" "}
                    {currentResult.applied ? (
                      <span className="font-medium text-emerald-600 dark:text-emerald-400">
                        Installed
                      </span>
                    ) : (
                      <span className="font-medium text-amber-600 dark:text-amber-400">
                        Valid Preview (Will Create on Install)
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
                        ? "Audit Recorded"
                        : "Audit Unrecorded"}
                    </span>
                  )}
                  <span className="rounded bg-muted px-2.5 py-1 text-xs">
                    {currentResult.roles.length} Role Bots
                  </span>
                  <span className="rounded bg-muted px-2.5 py-1 text-xs">
                    {currentResult.departments.length} Department Channels
                  </span>
                </div>
              </div>

              {/* Roles Breakdown */}
              <div className="rounded-lg border">
                <div className="border-b bg-muted/20 px-4 py-2 font-medium text-sm">
                  Bot Role Status ({currentResult.roles.length})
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
                          Bot ID: {role.botId}
                        </p>
                        {role.missingCapabilities.length > 0 && (
                          <div className="mt-2 text-xs">
                            <span className="font-medium text-amber-600 dark:text-amber-400">
                              Required Access / Setup:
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
                              ? "Created"
                              : "Will Create"
                            : role.state === "reused"
                              ? "Reused"
                              : role.state === "preserved"
                                ? "Preserved"
                                : "Needs Replacement"}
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
                    <span>Department Channels</span>
                  </div>
                  {currentResult.departments.length === 0 ? (
                    <p className="text-muted-foreground text-xs">
                      No department channels selected.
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
                    <span>Coordinator Delegation Grants</span>
                  </div>
                  {currentResult.delegationGrants.length === 0 ? (
                    <p className="text-muted-foreground text-xs">
                      No automatic delegation grants (only applies from new
                      coordinator to new specialists within the same
                      organization).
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
