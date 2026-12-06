import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  IconLock,
  IconSearch,
  IconShieldCheck,
  IconUser,
  IconUsers,
} from "@/components/edition/niaga-icons";
import {
  PageEmpty,
  PageRows,
  PageSection,
  PageShell,
} from "@/components/layout/page-shell";
import { StaggerItem } from "@/components/layout/stagger";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { type AdminCopy, useAdminCopy } from "@/lib/admin-copy";
import { currentUserQueryOptions } from "@/lib/auth/queries";
import { terminateMemberComputersMutationOptions } from "@/lib/enterprise/mutations";
import {
  PersonAccessPartialError,
  setPersonAccessMutationOptions,
  setPersonRoleMutationOptions,
} from "@/lib/people/mutations";
import { type Person, peopleListQueryOptions } from "@/lib/people/queries";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_authed/admin/people")({
  component: PeoplePage,
});

/** What each provider is called, since the id it registers under is not a name. */
const PROVIDER_NAMES: Record<string, string> = {
  google: "Google",
  microsoft: "Microsoft",
  okta: "Okta",
};

/**
 * The second line of a person's row: how they got here, and when they were last here.
 *
 * The address is the title, so this is everything else worth knowing at a glance while deciding
 * whether somebody should still have access.
 */
function describe(person: Person, t: AdminCopy): string {
  const providers = person.providers
    .map((provider) => PROVIDER_NAMES[provider] ?? provider)
    .join(", ");
  const when = person.lastSignedInAt
    ? t(
        `last signed in ${new Date(person.lastSignedInAt).toLocaleDateString()}`,
        `Log masuk terakhir ${new Date(person.lastSignedInAt).toLocaleDateString("ms-MY")}`,
      )
    : t("never signed in", "Belum pernah log masuk");

  if (person.revoked)
    return `${t("Access removed", "Akses ditarik balik")} · ${providers || t("no provider", "Tiada penyedia")} · ${when}`;
  if (person.configuredAdmin) {
    return `${t("Admin by configuration", "Pentadbir mengikut konfigurasi")} · ${when}`;
  }
  return `${providers || t("no provider", "Tiada penyedia")} · ${when}`;
}

function PeoplePage() {
  const t = useAdminCopy();
  const [search, setSearch] = useState("");
  /*
   * Debounced, so typing a name is one request rather than one per keystroke against an aggregate
   * over every user in the deployment.
   */
  const [query, setQuery] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const people = useInfiniteQuery(peopleListQueryOptions(query));
  const rows = people.data?.pages.flatMap((page) => page.people) ?? [];
  const currentUser = useQuery(currentUserQueryOptions());
  const setRole = useMutation(setPersonRoleMutationOptions(queryClient));
  const setAccess = useMutation(setPersonAccessMutationOptions(queryClient));
  // Offboarding: stops this person's Bots' computers, keeping their disks. Access is unchanged.
  const terminate = useMutation(terminateMemberComputersMutationOptions());

  // The server refuses these too. Disabling them here is so the screen does not offer something it
  // knows will be refused, not so the rule is enforced in the browser.
  const failure = setRole.error ?? setAccess.error ?? terminate.error;

  return (
    <PageShell
      description={t(
        "Manage access for people who have signed in. Only admins can access the Admin pages.",
        "Urus akses ahli yang telah log masuk. Hanya pentadbir boleh membuka halaman Pentadbir.",
      )}
      title={t("People", "Ahli")}
    >
      <PageSection
        description={t(
          "Addresses in INITIAL_ADMIN_EMAILS are always admins. You can't change them here.",
          "Alamat dalam INITIAL_ADMIN_EMAILS sentiasa mempunyai peranan pentadbir. Peranan ini tidak boleh diubah di sini.",
        )}
        title={t("Who is here", "Senarai ahli")}
      >
        {failure ? (
          <p className="mt-4 text-destructive text-sm" role="alert">
            {t(
              failure.message,
              failure instanceof PersonAccessPartialError
                ? "Akses telah ditarik balik, tetapi pembersihan belum selesai. Pilih Cuba pembersihan semula tanpa memulihkan akses."
                : "Tindakan pada ahli gagal. Cuba lagi.",
            )}
          </p>
        ) : null}
        {terminate.data ? (
          <p className="mt-4 text-muted-foreground text-sm" role="status">
            {t(
              `Stopped ${terminate.data.stopped.length} ${terminate.data.stopped.length === 1 ? "computer" : "computers"}${terminate.data.failed.length > 0 ? `. ${terminate.data.failed.length} couldn't be stopped` : ""}. Their disks are kept.`,
              `${terminate.data.stopped.length} komputer dihentikan${terminate.data.failed.length > 0 ? `. ${terminate.data.failed.length} tidak dapat dihentikan` : ""}. Cakera mereka dikekalkan.`,
            )}
          </p>
        ) : null}
        {/*
          Server-side search. Filtering what already arrived would only search the first page, which
          is the opposite of what somebody looking for a colleague needs.
        */}
        <Input
          aria-label={t("Search people", "Cari ahli")}
          className="mt-4"
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t(
            "Search by name or address",
            "Cari mengikut nama atau alamat e-mel",
          )}
          value={search}
        />

        {people.isPending ? null : people.error ? (
          <p className="mt-4 text-destructive text-sm" role="alert">
            {t(
              "Couldn't load people. Reload the page.",
              "Senarai ahli gagal dimuatkan. Muat semula halaman.",
            )}
          </p>
        ) : rows.length === 0 ? (
          <PageEmpty
            icon={query ? IconSearch : IconUsers}
            title={
              query
                ? t("No matches", "Tiada padanan")
                : t("Nobody has signed in yet", "Belum ada ahli yang log masuk")
            }
          >
            {query
              ? t(
                  `Nobody matches "${query}".`,
                  `Tiada ahli sepadan dengan “${query}”.`,
                )
              : t(
                  "People show here once they do.",
                  "Ahli dipaparkan selepas mereka log masuk.",
                )}
          </PageEmpty>
        ) : (
          <PageRows>
            {rows.map((person, index) => {
              const isSelf = person.id === currentUser.data?.id;
              const busy = setRole.isPending || setAccess.isPending;

              return (
                <StaggerItem index={index} key={person.id}>
                  <Item size="sm">
                    <ItemMedia variant="icon">
                      {person.revoked ? (
                        <IconLock />
                      ) : person.role === "admin" ? (
                        <IconShieldCheck />
                      ) : (
                        <IconUser />
                      )}
                    </ItemMedia>
                    <ItemContent className="min-w-0 break-words">
                      <ItemTitle>{person.name ?? person.email}</ItemTitle>
                      <ItemDescription>
                        {person.name ? `${person.email} · ` : ""}
                        {describe(person, t)}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions className="min-w-0 basis-full flex-wrap gap-2 md:basis-auto">
                      {/*
                       * Removing access is the louder decision, so it is a button rather than a
                       * second switch: two switches on one row invites somebody to flip the wrong
                       * one, and these two do very different things.
                       */}
                      <Button
                        className="min-h-11 md:min-h-8"
                        disabled={terminate.isPending}
                        onClick={() => terminate.mutate(person.id)}
                        size="sm"
                        variant="outline"
                      >
                        {t("Stop computers", "Hentikan komputer")}
                      </Button>
                      <Button
                        className="min-h-11 md:min-h-8"
                        disabled={busy || isSelf || person.configuredAdmin}
                        onClick={() =>
                          setAccess.mutate({
                            userId: person.id,
                            revoked: !person.revoked,
                          })
                        }
                        size="sm"
                        variant={person.revoked ? "outline" : "destructive"}
                      >
                        {person.revoked
                          ? t("Restore", "Pulihkan akses")
                          : t("Remove", "Tarik balik akses")}
                      </Button>
                      {setAccess.error instanceof PersonAccessPartialError &&
                      setAccess.variables?.userId === person.id ? (
                        <Button
                          className="min-h-11 md:min-h-8"
                          disabled={busy || isSelf || person.configuredAdmin}
                          onClick={() =>
                            setAccess.mutate({
                              userId: person.id,
                              revoked: true,
                            })
                          }
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          {t("Retry cleanup", "Cuba pembersihan semula")}
                        </Button>
                      ) : null}
                      <Switch
                        className="mx-2 my-2"
                        aria-label={t(
                          `Admin: ${person.email}`,
                          `Pentadbir: ${person.email}`,
                        )}
                        checked={person.role === "admin"}
                        disabled={busy || person.configuredAdmin || isSelf}
                        onCheckedChange={(checked) =>
                          setRole.mutate({
                            userId: person.id,
                            role: checked ? "admin" : "user",
                          })
                        }
                      />
                    </ItemActions>
                  </Item>
                  {index !== rows.length - 1 && <Separator />}
                </StaggerItem>
              );
            })}
          </PageRows>
        )}

        {/*
          Only when there is one. A button that says there is more when there is not is worse than
          no button, and this list ends for most deployments on the first page.
        */}
        {people.hasNextPage ? (
          <Button
            className="mt-4"
            disabled={people.isFetchingNextPage}
            onClick={() => people.fetchNextPage()}
            size="sm"
            variant="outline"
          >
            {people.isFetchingNextPage
              ? t("Loading…", "Memuatkan…")
              : t("Show more", "Papar lagi")}
          </Button>
        ) : null}
      </PageSection>
    </PageShell>
  );
}
