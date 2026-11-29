import { QueryClientContext, useQuery } from "@tanstack/react-query";
import { useContext } from "react";
import wordmark from "@/assets/brand/gangniaga-wordmark.png";
import { pluginsPageQueryOptions } from "@/lib/plugins/queries";
import { setupChecklistQueryOptions } from "@/lib/setup/queries";
import { OpenBotLogo } from "./openbot-logo";

export function BrandLockup({
  compact = false,
  showBadge = false,
  className = "",
}: {
  compact?: boolean;
  showBadge?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-label="GANGNIAGA"
      className={`gangniaga-lockup ${className}`}
      role="img"
    >
      <OpenBotLogo size={32} />
      {!compact && (
        <svg
          aria-hidden="true"
          className="gangniaga-wordmark"
          data-slot="brand-wordmark"
          height="24"
          viewBox="40 240 2092 250"
          width="160"
        >
          <image height="724" href={wordmark} width="2172" />
        </svg>
      )}
      {!compact && showBadge && (
        <span aria-hidden="true" className="gangniaga-version-pill">
          OS v2
        </span>
      )}
    </span>
  );
}

function LiveBrandStatusPill() {
  const plugins = useQuery(pluginsPageQueryOptions());
  const setup = useQuery(setupChecklistQueryOptions());

  let dotColor = "#71717a";
  let label = "Checking runtime…";

  if (plugins.isPending || setup.isPending) {
    dotColor = "#71717a";
    label = "Checking runtime…";
  } else if (plugins.isError && setup.isError) {
    dotColor = "#ef4444";
    label = "Runtime status unavailable";
  } else {
    const servers = plugins.data?.servers.length;
    const skills = plugins.data?.skills.length;
    const rows = setup.data?.rows ?? [];
    const readyRows = rows.filter((row) => row.ready).length;
    const allReady = rows.length > 0 && readyRows === rows.length;
    dotColor = allReady ? "#10b981" : "#f59e0b";

    const parts: string[] = [];
    if (servers !== undefined) {
      parts.push(`${servers} MCP`);
    }
    if (skills !== undefined) {
      parts.push(`${skills} Skills`);
    }
    if (rows.length > 0) {
      parts.push(`${readyRows}/${rows.length} Checks Ready`);
    }
    label = parts.length > 0 ? parts.join(" • ") : "Runtime status unavailable";
  }

  return (
    <span className="gangniaga-status-pill">
      <span
        aria-hidden="true"
        className="gangniaga-status-dot"
        style={{ background: dotColor, boxShadow: "none" }}
      />
      <span>{label}</span>
    </span>
  );
}

export function DashboardBrand() {
  const queryClient = useContext(QueryClientContext);

  return (
    <div className="gangniaga-home-brand">
      <div className="gangniaga-home-brand-content">
        <div className="gangniaga-home-brand-top">
          <BrandLockup showBadge />
          {queryClient ? <LiveBrandStatusPill /> : null}
        </div>
        <p className="gangniaga-eyebrow">AI BUSINESS OPERATING SYSTEM</p>
        <p className="gangniaga-tagline">
          Bring the <strong>GANG.</strong> We’ll handle the{" "}
          <strong>NIAGA.</strong>
        </p>
      </div>
    </div>
  );
}
