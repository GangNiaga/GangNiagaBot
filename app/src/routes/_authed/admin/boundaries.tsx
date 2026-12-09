import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  IconChevronRight,
  IconListSearch,
  IconPlus,
  IconShieldX,
} from "@/components/edition/niaga-icons";
import {
  PageEmpty,
  PageRows,
  PageSection,
  PageShell,
} from "@/components/layout/page-shell";
import { StaggerItem } from "@/components/layout/stagger";
import { Button } from "@/components/ui/button";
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
import { useAdminCopy } from "@/lib/admin-copy";
import { ruleDisplayLabel } from "@/lib/boundaries/copy";
import { saveActionPolicyMutationOptions } from "@/lib/computers/mutations";
import { actionPolicyQueryOptions } from "@/lib/computers/queries";

export const Route = createFileRoute("/_authed/admin/boundaries")({
  component: BoundariesPage,
});

const DESCRIPTION =
  "Define actions that Bots must never take. OpenBot checks these rules before a Bot acts on its computer or in a connected app.";

/**
 * The deployment's boundaries, read as a list of things Bots may never do.
 *
 * It used to be one screen that was also the editor: the rule language explained in a paragraph of
 * attribute names, rules shown as raw CEL, and ready-made rules drawn as buttons. Nobody could tell
 * from it what the page was for. Now each rule is a row with a name, adding one is its own screen
 * (`boundaries_.new.tsx`) and a rule opens to what it has stopped (`boundaries_.$index.tsx`).
 */
function BoundariesPage() {
  const t = useAdminCopy();
  const queryClient = useQueryClient();
  const stored = useQuery(actionPolicyQueryOptions());
  const savePolicy = useMutation(saveActionPolicyMutationOptions(queryClient));
  /* What the server stored wins once a save lands: it normalises what it keeps. */
  const policy = savePolicy.data ?? stored.data ?? null;

  const addRule = (
    <Button
      render={(props) => <Link {...props} to="/admin/boundaries/new" />}
      size="sm"
      variant="ghost"
    >
      <IconPlus />
      {t("Add rule", "Tambah peraturan")}
    </Button>
  );

  if (!policy) {
    return (
      <PageShell
        description={t(
          DESCRIPTION,
          "Tetapkan tindakan yang dilarang kepada Bot. Aplikasi menyemak peraturan ini sebelum Bot bertindak di komputer atau aplikasi yang disambungkan.",
        )}
        title={t("Boundaries", "Had tindakan")}
      >
        {/* Nothing until the policy is known: a rule list that guesses is worse than a blank. */}
        {stored.error ? (
          <p className="text-destructive text-sm" role="alert">
            {t(
              stored.error.message,
              "Dasar tindakan gagal dimuatkan. Muat semula halaman.",
            )}
          </p>
        ) : null}
      </PageShell>
    );
  }

  const trial = policy.mode === "dry-run";
  const allowsEverythingElse =
    policy.allow.length === 1 && policy.allow[0] === "true";

  return (
    <PageShell
      action={addRule}
      description={t(
        DESCRIPTION,
        "Tetapkan tindakan yang dilarang kepada Bot. Aplikasi menyemak peraturan ini sebelum Bot bertindak di komputer atau aplikasi yang disambungkan.",
      )}
      title={t("Boundaries", "Had tindakan")}
    >
      <PageSection
        title={t("Bots may never", "Tindakan yang dilarang kepada Bot")}
      >
        {policy.deny.length === 0 ? (
          <PageEmpty
            action={
              <Button
                render={(props) => (
                  <Link {...props} to="/admin/boundaries/new" />
                )}
                size="sm"
                variant="outline"
              >
                <IconPlus />
                {t("Add rule", "Tambah peraturan")}
              </Button>
            }
            icon={IconShieldX}
            title={t("No rules yet", "Belum ada peraturan")}
          >
            {t(
              "Bots can do anything their own permissions allow.",
              "Bot boleh mengambil tindakan yang dibenarkan oleh kebenarannya sendiri.",
            )}
          </PageEmpty>
        ) : (
          <PageRows>
            {policy.deny.map((rule, index) => {
              const label = ruleDisplayLabel(policy, rule, t);
              return (
                <StaggerItem index={index} key={rule}>
                  <Item
                    render={(props) => (
                      <Link
                        {...props}
                        params={{ index: String(index) }}
                        to="/admin/boundaries/$index"
                      />
                    )}
                    size="sm"
                  >
                    <ItemMedia variant="icon">
                      <IconShieldX />
                    </ItemMedia>
                    <ItemContent className="min-w-0">
                      <ItemTitle>{label.name}</ItemTitle>
                      {label.description ? (
                        <ItemDescription>{label.description}</ItemDescription>
                      ) : (
                        // A rule nobody named is still told apart from the next by what it says.
                        <ItemDescription className="line-clamp-1 font-mono">
                          {rule}
                        </ItemDescription>
                      )}
                    </ItemContent>
                    <IconChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </Item>
                  {index !== policy.deny.length - 1 && <Separator />}
                </StaggerItem>
              );
            })}
          </PageRows>
        )}
      </PageSection>

      <PageSection title={t("How rules apply", "Cara peraturan digunakan")}>
        <PageRows>
          <Item size="sm">
            <ItemContent className="min-w-0">
              <ItemTitle>{t("Trial mode", "Mod percubaan")}</ItemTitle>
              <ItemDescription className="line-clamp-none break-words">
                {trial
                  ? t(
                      "On. A matching action goes ahead and is recorded in Audit, so you can see what a rule catches before it stops anything.",
                      "Aktif. Tindakan yang sepadan tetap diteruskan dan direkodkan dalam Audit, supaya anda boleh menyemak kesan peraturan sebelum ia menyekat tindakan.",
                    )
                  : t(
                      "Off. A matching action is stopped, and the Bot is told which rule stopped it.",
                      "Tidak aktif. Tindakan yang sepadan disekat dan Bot diberitahu peraturan yang menyekatnya.",
                    )}
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              <Switch
                aria-label={t("Trial mode", "Mod percubaan")}
                checked={trial}
                disabled={savePolicy.isPending}
                onCheckedChange={(checked) =>
                  savePolicy.mutate({
                    ...policy,
                    mode: checked ? "dry-run" : "enforce",
                  })
                }
              />
            </ItemActions>
          </Item>
          <Separator />
          <Item
            render={(props) => <Link {...props} to="/admin/audit" />}
            size="sm"
          >
            <ItemMedia variant="icon">
              <IconListSearch />
            </ItemMedia>
            <ItemContent className="min-w-0">
              <ItemTitle>
                {t("Stopped actions", "Tindakan yang disekat")}
              </ItemTitle>
              <ItemDescription className="line-clamp-none break-words">
                {t(
                  "In Audit, choose Blocked to see every action a rule stopped and which rule it was.",
                  "Dalam Audit, tapis tindakan yang disekat untuk melihat tindakan dan peraturan yang menyekatnya.",
                )}
              </ItemDescription>
            </ItemContent>
            <IconChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </Item>
          <Separator />
          {/*
           * Read-only, and only interesting when it is not the default. Allow rules are checked after
           * the list above and an empty list refuses everything, so a deployment that narrowed them
           * in configuration needs to see that here rather than wonder why every action is refused.
           */}
          <Item size="sm">
            <ItemContent className="min-w-0">
              <ItemTitle>{t("Everything else", "Tindakan lain")}</ItemTitle>
              <ItemDescription
                className={
                  allowsEverythingElse
                    ? "line-clamp-none break-words"
                    : "line-clamp-none break-words font-mono"
                }
              >
                {allowsEverythingElse
                  ? t(
                      "Allowed. A Bot can do anything no rule above stops, within its own permissions.",
                      "Dibenarkan. Bot boleh mengambil tindakan yang tidak disekat di atas, dalam lingkungan kebenarannya.",
                    )
                  : policy.allow.length === 0
                    ? t(
                        "Nothing else is allowed. Every action is refused.",
                        "Tiada tindakan lain dibenarkan. Semua tindakan lain ditolak.",
                      )
                    : t(
                        `Only what these allow: ${policy.allow.join(" · ")}`,
                        `Hanya tindakan yang dibenarkan oleh: ${policy.allow.join(" · ")}`,
                      )}
              </ItemDescription>
            </ItemContent>
          </Item>
        </PageRows>
        {savePolicy.error ? (
          <p className="mt-3 text-destructive text-sm" role="alert">
            {t(
              savePolicy.error.message,
              "Mod percubaan gagal dikemas kini. Cuba lagi.",
            )}
          </p>
        ) : null}
      </PageSection>
    </PageShell>
  );
}
