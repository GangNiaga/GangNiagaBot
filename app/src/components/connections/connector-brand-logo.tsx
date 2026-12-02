import { useState } from "react";
import { IconPlug } from "@/components/edition/niaga-icons";
import brand from "@/assets/brand/gangniaga-mark.png";
import directory from "@/lib/connections/composio-directory.json";

const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const bySlug = new Map(
  directory.entries.map((e) => [normalize(e.slug), e.logo]),
);
const byName = new Map(
  directory.entries.map((e) => [normalize(e.title), e.logo]),
);
export function connectorLogo(key: string, title: string): string | undefined {
  if (
    [
      "routines",
      "commerce-marketing",
      "gangniaga-shopping",
      "gangniaga-travel",
      "gangniaga-finance",
    ].includes(key)
  )
    return brand;
  const slug = normalize(
    key.replace(/^(composio|arcade)-/, "").replace(/-authenticated$/, ""),
  );
  return (
    bySlug.get(slug) ??
    byName.get(normalize(title.replace(/ \(API key\)$/, ""))) ??
    undefined
  );
}
export function ConnectorBrandLogo({ logo }: { logo?: string | null }) {
  const [failed, setFailed] = useState<string | null>(null);
  return logo && failed !== logo ? (
    <img
      data-connector-logo=""
      alt=""
      src={logo}
      className="size-8 shrink-0 object-contain"
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(logo)}
    />
  ) : (
    <IconPlug
      aria-label="Logo unavailable"
      data-connector-logo-missing=""
      className="size-6 text-muted-foreground"
    />
  );
}
