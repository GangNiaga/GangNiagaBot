import { IconLayoutSidebar } from "@tabler/icons-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChannelItemContent } from "@/components/app-sidebar/channel-item-content";
import { PageRows } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { appConfig } from "@/lib/generated/application-config";
import {
  saveUserPreferencesMutationOptions,
  useUserPreferences,
} from "@/lib/settings/message-list";
import { useUiLanguage } from "@/lib/ui-language";

export function MessageListPreference() {
  const bm = useUiLanguage() === "bm";
  const t = (en: string, ms: string) => (bm ? ms : en);
  const preferences = useUserPreferences();
  const queryClient = useQueryClient();
  const save = useMutation(
    saveUserPreferencesMutationOptions(queryClient, preferences.userId),
  );
  const emphasis =
    (save.isPending ? save.variables?.messageListEmphasis : undefined) ??
    preferences.data?.messageListEmphasis;

  return (
    <PageRows>
      <Item size="sm">
        <ItemMedia variant="icon">
          <IconLayoutSidebar />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>
            {t("Message list emphasis", "Keutamaan senarai perbualan")}
          </ItemTitle>
          <ItemDescription>
            {t(
              "Choose which line stands out in the sidebar.",
              "Pilih baris yang ditonjolkan dalam bar sisi.",
            )}
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <Select
            value={emphasis ?? null}
            disabled={!preferences.data || save.isPending}
            onValueChange={(value) => {
              if (value === "agent" || value === "thread") {
                save.mutate({ messageListEmphasis: value });
              }
            }}
          >
            <SelectTrigger
              aria-label={t(
                "Message list emphasis",
                "Keutamaan senarai perbualan",
              )}
              className="min-h-11 sm:min-h-0"
            >
              <SelectValue>
                {emphasis
                  ? emphasis === "agent"
                    ? t("Bot name", "Nama bot")
                    : t("Conversation title", "Tajuk perbualan")
                  : t("Loading…", "Memuatkan…")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="thread">
                {t("Conversation title", "Tajuk perbualan")}
              </SelectItem>
              <SelectItem value="agent">{t("Bot name", "Nama bot")}</SelectItem>
            </SelectContent>
          </Select>
        </ItemActions>
      </Item>
      {preferences.isError ? (
        <div className="px-3 pb-3">
          <p role="alert" className="text-sm text-destructive">
            {bm ? "Tak dapat memuatkan tetapan." : preferences.error.message}
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void preferences.refetch()}
          >
            {t("Try again", "Cuba lagi")}
          </Button>
        </div>
      ) : null}
      {save.isError ? (
        <p role="alert" className="px-3 pb-3 text-sm text-destructive">
          {bm ? "Tak dapat menyimpan tetapan." : save.error.message}
        </p>
      ) : null}
      {save.isPending ? (
        <p role="status" className="px-3 text-sm text-muted-foreground">
          {t("Saving…", "Menyimpan…")}
        </p>
      ) : null}
      {emphasis ? (
        <div className="flex justify-center px-6 pt-3 pb-6">
          <figure
            aria-label={t(
              "Message list preview",
              "Pratonton senarai perbualan",
            )}
            className="flex h-16 w-full max-w-xs items-center rounded-lg border border-border bg-sidebar px-3"
          >
            <ChannelItemContent
              participantIds={["message-list-preview"]}
              name={
                appConfig.brand.tenantId === "gangniaga"
                  ? "THE BOSS"
                  : t("General Assistant", "Pembantu umum")
              }
              title={t("Plan next week", "Rancang minggu depan")}
              lastMessageAt={t("2h", "2 jam")}
              emphasis={emphasis}
            />
          </figure>
        </div>
      ) : null}
    </PageRows>
  );
}
