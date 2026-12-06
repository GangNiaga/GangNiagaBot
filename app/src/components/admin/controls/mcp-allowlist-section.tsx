import { IconKey, IconPlug } from "@/components/edition/niaga-icons";
import { PageRows } from "@/components/layout/page-shell";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { useUiLanguage } from "@/lib/ui-language";
import { ControlsSection } from "./controls-section";

/** Admin, Plugins: the allowlist of MCP servers Bots may call tools on. */
export function McpAllowlistSection() {
  const bm = useUiLanguage() === "bm";
  return (
    <ControlsSection
      description={
        bm
          ? "Apabila senarai dibenarkan aktif, Bot hanya boleh menggunakan alat pada pelayan MCP yang diluluskan di sini. Panggilan kepada pelayan lain ditolak."
          : "With the allowlist on, Bots can only call tools on the MCP servers approved here. Calls to any other server are refused."
      }
      title={bm ? "Pelayan MCP" : "MCP servers"}
    >
      {({ data, setSetting, saving }) => {
        const { mcpAllowlist } = data.settings;
        return (
          <PageRows>
            <Item size="sm">
              <ItemMedia variant="icon">
                <IconPlug />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>
                  {bm
                    ? "Pelayan yang diluluskan sahaja"
                    : "Only approved servers"}
                </ItemTitle>
                <ItemDescription>
                  {mcpAllowlist.enabled
                    ? `${mcpAllowlist.servers.length} ${bm ? "diluluskan" : "approved"}`
                    : bm
                      ? "Dimatikan. Bot boleh menggunakan mana-mana pelayan berdaftar yang boleh diaksesnya."
                      : "Off. Bots can use any registered server they have access to."}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <Switch
                  aria-label={
                    bm
                      ? "Pelayan MCP yang diluluskan sahaja"
                      : "Only approved MCP servers"
                  }
                  checked={mcpAllowlist.enabled}
                  disabled={saving}
                  onCheckedChange={(enabled) =>
                    setSetting("mcpAllowlist", { ...mcpAllowlist, enabled })
                  }
                />
              </ItemActions>
            </Item>
            {data.mcpServers.length === 0 ? (
              <p className="px-3 py-2 text-muted-foreground text-sm">
                {bm
                  ? "Tiada pelayan MCP berdaftar."
                  : "No MCP servers registered."}
              </p>
            ) : null}
            {data.mcpServers.map((server) => (
              <div key={server.id}>
                <Separator />
                <Item size="sm">
                  <ItemMedia variant="icon">
                    <IconKey />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>{server.title}</ItemTitle>
                    <ItemDescription>{server.url}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Switch
                      aria-label={
                        bm
                          ? `Luluskan ${server.title}`
                          : `Approve ${server.title}`
                      }
                      checked={mcpAllowlist.servers.includes(server.id)}
                      disabled={saving}
                      onCheckedChange={(checked) =>
                        setSetting("mcpAllowlist", {
                          ...mcpAllowlist,
                          servers: checked
                            ? [...mcpAllowlist.servers, server.id]
                            : mcpAllowlist.servers.filter(
                                (id) => id !== server.id,
                              ),
                        })
                      }
                    />
                  </ItemActions>
                </Item>
              </div>
            ))}
          </PageRows>
        );
      }}
    </ControlsSection>
  );
}
