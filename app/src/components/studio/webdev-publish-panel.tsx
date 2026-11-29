import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type WebdevPublishBuildType = "local" | "cloud";

interface WebdevPublishPanelProps {
  /** Build the project with the chosen local vs authorized cloud destination. */
  onBuild?: (input: {
    buildType: WebdevPublishBuildType;
    projectPath: string;
    cloudEndpoint?: string;
    cloudToken?: string;
  }) => void | Promise<void>;
  /** Preview the built site at its address. */
  onPreview?: (siteUrl: string) => void | Promise<void>;
  /** Publish the site: a "publishing" action that asks the person first. */
  onPublish?: (input: {
    buildType: WebdevPublishBuildType;
    projectPath: string;
    storeDomain?: string;
    siteUrl: string;
  }) => void | Promise<void>;
  /** The last real build output, when a build completed. */
  buildResult?: { output: string; buildType: WebdevPublishBuildType } | null;
  /** True when no build engine or authorized cloud destination is configured. */
  unavailable?: boolean;
  /** True while a build or publish is in flight. */
  busy?: boolean;
}

function BuildTypeItem({
  children,
  value,
}: {
  children: React.ReactNode;
  value: WebdevPublishBuildType;
}) {
  return <SelectItem value={value}>{children}</SelectItem>;
}

export function WebdevPublishPanel(props: WebdevPublishPanelProps) {
  const {
    onBuild,
    onPreview,
    onPublish,
    buildResult,
    unavailable = false,
    busy = false,
  } = props;
  const [buildType, setBuildType] = useState<WebdevPublishBuildType>("local");
  const [projectPath, setProjectPath] = useState("");
  const [cloudEndpoint, setCloudEndpoint] = useState("");
  const [cloudToken, setCloudToken] = useState("");
  const [storeDomain, setStoreDomain] = useState("");
  const [scopedToken, setScopedToken] = useState("");
  const [siteUrl, setSiteUrl] = useState("");

  const cloudChosen = buildType === "cloud";
  const readyForBuild =
    projectPath.trim().length > 0 &&
    (!cloudChosen ||
      (cloudEndpoint.trim().length > 0 && cloudToken.trim().length > 0));

  const handleBuild = async () => {
    if (!readyForBuild || !onBuild) return;
    await onBuild({
      buildType,
      projectPath: projectPath.trim(),
      ...(cloudChosen
        ? { cloudEndpoint: cloudEndpoint.trim(), cloudToken: cloudToken.trim() }
        : {}),
    });
  };

  const handlePublish = async () => {
    if (!siteUrl.trim() || !onPublish) return;
    await onPublish({
      buildType,
      projectPath: projectPath.trim(),
      ...(storeDomain.trim() ? { storeDomain: storeDomain.trim() } : {}),
      siteUrl: siteUrl.trim(),
    });
  };

  return (
    <section aria-label="Web project build and publish">
      <div className="field">
        <Label>Build destination</Label>
        <Select
          value={buildType}
          onValueChange={(value) => {
            if (value === "local" || value === "cloud") setBuildType(value);
          }}
        >
          <SelectTrigger aria-label="Build destination">
            <SelectValue>
              {buildType === "local"
                ? "Local build (no transfer)"
                : "Authorized cloud build"}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <BuildTypeItem value="local">
              Local build (no transfer)
            </BuildTypeItem>
            <BuildTypeItem value="cloud">Authorized cloud build</BuildTypeItem>
          </SelectContent>
        </Select>
        <p className="field-description">
          {cloudChosen
            ? "Builds on an authorized cloud endpoint using a scoped cloud token. Nothing is transferred unless you choose cloud."
            : "Builds in place on this machine. No transfer to any cloud."}
        </p>
      </div>

      <div className="field">
        <Label>Project path</Label>
        <Input
          value={projectPath}
          onChange={(event) => setProjectPath(event.target.value)}
          placeholder="site"
        />
      </div>

      {cloudChosen && (
        <>
          <div className="field">
            <Label>Cloud build endpoint</Label>
            <Input
              value={cloudEndpoint}
              onChange={(event) => setCloudEndpoint(event.target.value)}
              placeholder="https://build.example.com"
            />
          </div>
          <div className="field">
            <Label>Scoped cloud token</Label>
            <Input
              value={cloudToken}
              onChange={(event) => setCloudToken(event.target.value)}
              type="password"
              placeholder="scoped cloud build token"
            />
          </div>
        </>
      )}

      <div className="field">
        <Label>Shopify dev store</Label>
        <Input
          value={storeDomain}
          onChange={(event) => setStoreDomain(event.target.value)}
          placeholder="store.myshopify.com"
        />
        <Input
          value={scopedToken}
          onChange={(event) => setScopedToken(event.target.value)}
          type="password"
          placeholder="scoped Shopify dev-store token"
        />
      </div>

      <div className="field">
        <Label>Site URL</Label>
        <Input
          value={siteUrl}
          onChange={(event) => setSiteUrl(event.target.value)}
          placeholder="https://site.example.com"
        />
      </div>

      <div className="field-group">
        <Button onClick={handleBuild} disabled={busy || !readyForBuild}>
          {busy ? "Building…" : "Build"}
        </Button>
        <Button
          onClick={() => void onPreview?.(siteUrl.trim())}
          variant="outline"
          disabled={busy || !siteUrl.trim()}
        >
          Preview
        </Button>
        <Button
          onClick={handlePublish}
          variant="destructive"
          disabled={busy || !siteUrl.trim()}
        >
          Publish
        </Button>
        <p className="field-description">
          Publish is a publishing action: the person approves it before the site
          goes live.
        </p>
      </div>

      {unavailable && (
        <p className="field-description text-destructive">
          Unavailable: no build engine or authorized cloud destination is
          configured. Output is not invented.
        </p>
      )}

      {buildResult && (
        <div className="field">
          <Label>Build output</Label>
          <p className="build-output">{buildResult.output}</p>
          <p className="field-description">
            {buildResult.buildType} build ·
            {new TextEncoder().encode(buildResult.output).length} bytes
          </p>
        </div>
      )}
    </section>
  );
}
