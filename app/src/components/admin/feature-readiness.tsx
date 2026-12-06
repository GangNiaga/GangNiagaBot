import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  IconAlertCircle,
  IconArrowUpRight,
  IconBrain,
  IconBuildingBank,
  IconBuildingCommunity,
  IconChecks,
  IconCode,
  IconDeviceDesktop,
  IconFileText,
  IconHelpCircle,
  IconKey,
  IconPuzzle,
  IconRadar,
  IconRefresh,
  IconShieldCheck,
  IconUsers,
} from "@/components/edition/niaga-icons";
import { Button } from "@/components/ui/button";
import {
  type FeatureReadinessState,
  fetchFeatureReadiness,
} from "@/lib/admin/feature-readiness";
import { type AdminCopy, useAdminCopy } from "@/lib/admin-copy";

function iconForFeature(id: string) {
  switch (id) {
    case "organization":
      return IconBuildingCommunity;
    case "computers":
      return IconDeviceDesktop;
    case "credentials":
      return IconKey;
    case "boundaries":
      return IconShieldCheck;
    case "approvals":
      return IconChecks;
    case "providers":
      return IconBrain;
    case "plugins":
      return IconPuzzle;
    case "skills":
      return IconFileText;
    case "learning":
      return IconBrain;
    case "proactive":
      return IconRadar;
    case "playground":
      return IconCode;
    case "people":
      return IconUsers;
    case "identity_providers":
      return IconBuildingBank;
    case "audit":
      return IconShieldCheck;
    default:
      return IconHelpCircle;
  }
}

const STATUS_BADGE: Record<
  FeatureReadinessState,
  { label: string; className: string }
> = {
  loading: {
    label: "Loading",
    className: "bg-muted text-muted-foreground",
  },
  ready: {
    label: "Ready",
    className: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  },
  needs_setup: {
    label: "Needs Setup",
    className: "bg-amber-500/10 text-amber-700 dark:text-amber-400",
  },
  unavailable: {
    label: "Unavailable",
    className: "bg-destructive/10 text-destructive",
  },
};

const statusBm: Record<FeatureReadinessState, string> = {
  loading: "Memuatkan",
  ready: "Sedia",
  needs_setup: "Perlu disediakan",
  unavailable: "Tidak tersedia",
};

function badgeForStatus(status: FeatureReadinessState, t: AdminCopy) {
  const badge = STATUS_BADGE[status];
  return (
    <span
      className={`rounded-full px-2 py-0.5 font-medium text-xs whitespace-normal ${badge.className}`}
      data-status={status}
    >
      {t(badge.label, statusBm[status])}
    </span>
  );
}

export function FeatureReadinessPanel() {
  const t = useAdminCopy();
  const [filter, setFilter] = useState<string>("all");

  const readinessQuery = useQuery({
    queryKey: ["admin", "feature-readiness"],
    queryFn: ({ signal }) => fetchFeatureReadiness(signal),
    staleTime: 30_000,
  });

  const data = readinessQuery.data;
  const items = (data?.items || []).filter((item) => {
    if (filter === "all") return true;
    if (filter === "needs_attention")
      return item.status === "needs_setup" || item.status === "unavailable";
    return item.group === filter;
  });

  const readinessPct =
    data && data.counts.total > 0
      ? Math.round((data.counts.ready / data.counts.total) * 100)
      : 0;

  return (
    <div className="rounded-xl border border-border/80 bg-card p-5 shadow-xs">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-semibold text-base">
              {t("Feature Readiness Panel", "Panel kesediaan fungsi")}
            </h2>
            {readinessQuery.isPending ? (
              badgeForStatus("loading", t)
            ) : data ? (
              <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                {data.counts.ready}/{data.counts.total} ({readinessPct}%)
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-muted-foreground text-xs">
            {t(
              "Live checklist and endpoint readiness across 15 core GangNiagaBot capabilities.",
              "Senarai semak langsung untuk 15 fungsi teras GangNiagaBot.",
            )}
          </p>
          {data ? (
            <div className="mt-2 h-1.5 w-48 max-w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${readinessPct}%` }}
              />
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {data && (
            <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
              <span className="rounded bg-emerald-500/10 px-2 py-1 font-medium text-emerald-700 dark:text-emerald-400">
                {data.counts.ready} {t("Ready", "Sedia")}
              </span>
              {data.counts.needsSetup > 0 && (
                <span className="rounded bg-amber-500/10 px-2 py-1 font-medium text-amber-700 dark:text-amber-400">
                  {data.counts.needsSetup}{" "}
                  {t("Needs Setup", "Perlu disediakan")}
                </span>
              )}
              {data.counts.unavailable > 0 && (
                <span className="rounded bg-destructive/10 px-2 py-1 font-medium text-destructive">
                  {data.counts.unavailable} {t("Unavailable", "Tidak tersedia")}
                </span>
              )}
            </div>
          )}

          <Button
            disabled={readinessQuery.isFetching}
            onClick={() => readinessQuery.refetch()}
            size="sm"
            variant="outline"
          >
            <IconRefresh
              className={`mr-1.5 h-3.5 w-3.5 ${
                readinessQuery.isFetching ? "motion-safe:animate-spin" : ""
              }`}
            />
            {readinessQuery.isFetching
              ? t("Checking…", "Sedang menyemak…")
              : t("Re-check", "Semak semula")}
          </Button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="mt-3 flex flex-wrap gap-2">
        {[
          { key: "all", label: t("All Features", "Semua fungsi") },
          {
            key: "needs_attention",
            label: t("Needs Action", "Perlu tindakan"),
          },
          { key: "organization", label: t("Organization", "Organisasi") },
          {
            key: "access",
            label: t("Access & Computers", "Akses dan komputer"),
          },
          { key: "capabilities", label: t("AI Capabilities", "Keupayaan AI") },
          { key: "people", label: t("People & Access", "Ahli dan akses") },
          { key: "governance", label: t("Governance", "Tadbir urus") },
        ].map((tab) => (
          <button
            className={`min-w-0 rounded-md px-2.5 py-1 text-xs transition-colors ${
              filter === tab.key
                ? "bg-primary font-medium text-primary-foreground"
                : "bg-muted/50 text-muted-foreground hover:bg-muted"
            }`}
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Loading & Error States */}
      {readinessQuery.isPending && (
        <div className="py-8 text-center text-muted-foreground text-sm">
          <IconRefresh className="mx-auto mb-2 h-5 w-5 motion-safe:animate-spin" />
          {t(
            "Collecting module readiness status…",
            "Menyemak kesediaan fungsi…",
          )}
        </div>
      )}

      {readinessQuery.isError && (
        <div className="mt-4 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-destructive text-sm">
          <div className="flex items-center gap-2 font-medium">
            <IconAlertCircle className="h-4 w-4" />
            <span>
              {t(
                "Failed to check feature readiness.",
                "Kesediaan fungsi gagal disemak.",
              )}
            </span>
          </div>
          <p className="mt-1 text-xs">
            {t(
              readinessQuery.error?.message ?? "",
              "Cuba semak semula selepas sambungan dipulihkan.",
            )}
          </p>
        </div>
      )}

      {/* Items Bento Grid */}
      {data && (
        <div className="mt-4">
          {items.length === 0 ? (
            <div className="rounded-lg border p-4 text-center text-muted-foreground text-xs">
              {t(
                "No features in this category require attention.",
                "Tiada fungsi dalam kategori ini memerlukan perhatian.",
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {items.map((item) => {
                const Icon = iconForFeature(item.id);
                return (
                  <div
                    className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border/80 bg-background/40 p-3.5 transition-colors hover:border-foreground/20 hover:bg-muted/30"
                    key={item.id}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <div className="mt-0.5 shrink-0 rounded-lg border bg-muted/20 p-2 text-foreground">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-sm">
                            {t(item.name, item.nameBm ?? item.name)}
                          </span>
                          {badgeForStatus(item.status, t)}
                        </div>
                        <p className="mt-1 text-muted-foreground text-xs leading-relaxed">
                          {t(item.summary, item.summaryBm ?? item.summary)}
                        </p>
                        {item.detail && (
                          <p className="mt-1 truncate font-mono text-muted-foreground/80 text-[11px]">
                            {t(item.detail, item.detailBm ?? item.detail)}
                          </p>
                        )}
                        {item.fixAction && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                            {item.fixAction.docsUrl && (
                              <a
                                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                                href={item.fixAction.docsUrl}
                                rel="noreferrer"
                                target="_blank"
                              >
                                <span>
                                  {t("Setup guide", "Panduan persediaan")}
                                </span>
                                <IconArrowUpRight className="h-3 w-3" />
                              </a>
                            )}
                            {item.fixAction.envVars &&
                              item.fixAction.envVars.length > 0 && (
                                <span className="font-mono text-muted-foreground text-[10px]">
                                  ({t("Required:", "Diperlukan:")}{" "}
                                  {item.fixAction.envVars.join(", ")})
                                </span>
                              )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      <Button
                        render={(props) => (
                          <Link to={item.targetLink} {...props}>
                            <span>{t("Configure", "Tetapkan")}</span>
                            <IconArrowUpRight className="ml-1 h-3 w-3" />
                          </Link>
                        )}
                        size="sm"
                        variant="outline"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
