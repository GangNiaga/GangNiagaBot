import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { IconKey, IconPlus } from "@/components/edition/niaga-icons";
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
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { revokeCredentialMutationOptions } from "@/lib/credentials/mutations";
import { credentialListQueryOptions } from "@/lib/credentials/queries";
import { deploymentCapabilitiesQueryOptions } from "@/lib/deployment/queries";
import { useManagePaths } from "@/lib/manage-paths";
import { useUiLanguage } from "@/lib/ui-language";

export function CredentialsPage() {
  const bm = useUiLanguage() === "bm";
  const paths = useManagePaths();
  // Called Keys in the personal edition, which links here from Connections too.
  const personal =
    useQuery(deploymentCapabilitiesQueryOptions()).data?.edition === "personal";
  const queryClient = useQueryClient();
  const credentials = useQuery(credentialListQueryOptions());
  const revokeCredential = useMutation(
    revokeCredentialMutationOptions(queryClient),
  );

  return (
    <PageShell
      action={
        // Its own screen, `credentials_.new.tsx`, which says why the form is not on this page.
        <Button
          render={(props) => <Link {...props} {...paths.newCredential()} />}
          size="sm"
          variant="ghost"
        >
          <IconPlus />
          {bm ? "Tambah kelayakan" : "Add credential"}
        </Button>
      }
      description={
        personal
          ? bm
            ? "Kunci API dan token untuk aplikasi dan model. Kunci yang disimpan tidak boleh dilihat lagi."
            : "API keys and tokens your apps and models use. A saved key can't be viewed again."
          : bm
            ? "Urus kunci dan token pemasangan ini. Rahsia yang disimpan tidak boleh dilihat lagi."
            : "Manage this deployment’s keys and tokens. Saved secrets cannot be viewed again."
      }
      title={bm ? (personal ? "Kunci" : "Kelayakan") : paths.credentialsLabel}
    >
      <PageSection title={bm ? "Kelayakan yang disimpan" : "Saved credentials"}>
        {credentials.isPending ? null : credentials.error ? (
          <p className="mt-4 text-destructive text-sm" role="alert">
            {bm
              ? "Kelayakan tidak dapat dimuatkan. Muat semula halaman."
              : "Couldn't load credentials. Reload the page."}
          </p>
        ) : credentials.data?.length === 0 ? (
          <PageEmpty
            action={
              <Button
                render={(props) => (
                  <Link {...props} {...paths.newCredential()} />
                )}
                size="sm"
                variant="outline"
              >
                <IconPlus />
                {bm ? "Tambah kelayakan" : "Add credential"}
              </Button>
            }
            icon={IconKey}
            title={bm ? "Belum ada kelayakan" : "No credentials yet"}
          >
            {bm
              ? "Kunci dan token untuk model dan penyambung disimpan di sini."
              : "Keys and tokens for models and connectors are kept here."}
          </PageEmpty>
        ) : (
          <PageRows>
            {credentials.data?.map((credential, index) => (
              <StaggerItem index={index} key={credential.id}>
                <Item size="sm">
                  <ItemContent>
                    <ItemTitle>{credential.provider}</ItemTitle>
                    <ItemDescription>
                      {bm
                        ? credential.kind === "model"
                          ? "model"
                          : "penyambung"
                        : credential.kind}{" "}
                      · {credential.keyId} ·{" "}
                      {credential.revokedAt
                        ? bm
                          ? "ditarik balik"
                          : "revoked"
                        : bm
                          ? "aktif"
                          : "active"}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Button
                      disabled={
                        Boolean(credential.revokedAt) ||
                        revokeCredential.isPending
                      }
                      onClick={() => revokeCredential.mutate(credential.id)}
                      size="sm"
                      variant="outline"
                    >
                      {bm ? "Tarik balik" : "Revoke"}
                    </Button>
                  </ItemActions>
                </Item>
                {index !== (credentials.data?.length ?? 0) - 1 && <Separator />}
              </StaggerItem>
            ))}
          </PageRows>
        )}
      </PageSection>
    </PageShell>
  );
}
