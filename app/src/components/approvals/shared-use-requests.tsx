import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment } from "react";
import { IconShare } from "@/components/edition/niaga-icons";
import { PageRows, PageSection } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { currentUserQueryOptions } from "@/lib/auth/queries";
import {
  decideSharedUseMutationOptions,
  describeApproval,
  type SharedUseRequestReason,
  sharedUseRequestsQueryOptions,
} from "@/lib/plugins/shared-use";
import { useUiLanguage } from "@/lib/ui-language";

const WHY: Record<SharedUseRequestReason, string> = {
  refused_call:
    "An action was blocked. This Bot reaches more people than approved.",
  publish: "Its owner widened who can reach it.",
  trigger: "Its owner added a trigger that lets outside messages steer it.",
  grant: "It was given the app's actions.",
};

/**
 * Requests to use a shared account, for an administrator to approve or decline: one row each,
 * saying what is approved now against what is asked, with the decision beneath. Nothing is drawn
 * for anyone else, or when nothing is waiting.
 */
const WHY_BM: Record<SharedUseRequestReason, string> = {
  refused_call:
    "Tindakan disekat. Bot ini boleh diakses lebih ramai pengguna daripada yang diluluskan.",
  publish: "Pemilik meluaskan akses Bot ini.",
  trigger:
    "Pemilik menambah pencetus yang membolehkan mesej luar mengarahkan Bot.",
  grant: "Bot diberi akses kepada tindakan aplikasi ini.",
};

export function SharedUseRequests() {
  const language = useUiLanguage();
  const bm = language === "bm";
  const queryClient = useQueryClient();
  const me = useQuery(currentUserQueryOptions()).data;
  const isAdmin = me?.role === "admin";
  const requests = useQuery(sharedUseRequestsQueryOptions(isAdmin));
  const decide = useMutation(decideSharedUseMutationOptions(queryClient));
  if (!isAdmin || !requests.data?.length) return null;

  return (
    <PageSection
      title={bm ? "Permintaan akaun kongsi" : "Shared account requests"}
    >
      {decide.error ? (
        <p className="mt-4 text-destructive text-sm" role="alert">
          {decide.error.message}
        </p>
      ) : null}
      <PageRows>
        {requests.data.map((request, index) => (
          <Fragment key={request.id}>
            {index > 0 ? <Separator /> : null}
            <Item size="sm">
              <ItemMedia variant="icon">
                <IconShare />
              </ItemMedia>
              <ItemContent>
                <ItemTitle className="line-clamp-none">
                  {bm
                    ? `${request.botName} meminta akses kepada akaun kongsi ${request.title}`
                    : `${request.botName} wants the shared ${request.title} account`}
                </ItemTitle>
                <ItemDescription className="line-clamp-none">
                  {(bm ? WHY_BM : WHY)[
                    request.reason as SharedUseRequestReason
                  ] ?? request.reason}
                </ItemDescription>
                <p className="text-sm">
                  {bm ? "Akses semasa:" : "Now:"}{" "}
                  {request.current
                    ? describeApproval(request.current, language)
                    : bm
                      ? "Belum diluluskan"
                      : "Not approved"}
                </p>
                <p className="text-sm">
                  {bm ? "Akses diminta:" : "Asked:"}{" "}
                  {describeApproval(request.proposed, language)}
                </p>
              </ItemContent>
              <ItemFooter className="justify-start">
                <Button
                  disabled={decide.isPending}
                  onClick={() =>
                    decide.mutate({ id: request.id, decision: "approve" })
                  }
                  size="sm"
                >
                  {bm ? "Luluskan" : "Approve"}
                </Button>
                <Button
                  disabled={decide.isPending}
                  onClick={() =>
                    decide.mutate({ id: request.id, decision: "decline" })
                  }
                  size="sm"
                  variant="outline"
                >
                  {bm ? "Tolak" : "Decline"}
                </Button>
              </ItemFooter>
            </Item>
          </Fragment>
        ))}
      </PageRows>
    </PageSection>
  );
}
