import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { GuidanceBacktestField } from "@/components/approvals/guidance-backtest";
import { ReadingStatus } from "@/components/boundaries/rule-reading";
import { IconShieldLock } from "@/components/edition/niaga-icons";
import {
  PageCard,
  PageSection,
  PageShell,
} from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import {
  backtestReviewerGuidance,
  checkReviewerGuidance,
  GUIDANCE_LIMIT,
  type GuidanceReading,
} from "@/lib/reviewer-guidance/check";
import {
  removeReviewerGuidanceMutationOptions,
  saveReviewerGuidanceMutationOptions,
} from "@/lib/reviewer-guidance/mutations";
import {
  guidanceBacktestPreviewQueryOptions,
  reviewerGuidanceQueryOptions,
} from "@/lib/reviewer-guidance/queries";
import { useUiLanguage } from "@/lib/ui-language";
import { queryClient } from "@/query-client";

export const Route = createFileRoute("/_authed/admin/approvals_/guidance")({
  component: ReviewerGuidancePage,
});

const BACK = {
  label: "Approvals",
  linkProps: { to: "/admin/approvals" as const },
};

/**
 * Guidance for auto-review, in the admin's words, with the describe screen's pattern: write it, check
 * it, test it on recent decisions, then save it.
 *
 * Check hands the words to a call that sees nothing else, which says what they change and whether they
 * read as guidance at all. The replay costs one model call a request, so it runs only when the admin
 * presses for it, after being told how many. Save reads the words again on the server, and only
 * guidance that still reads as guidance is saved, on the trail, with the words.
 */
function ReviewerGuidancePage() {
  const bm = useUiLanguage() === "bm";
  const navigate = Route.useNavigate();
  const saved = useQuery(reviewerGuidanceQueryOptions());
  const preview = useQuery(guidanceBacktestPreviewQueryOptions());
  const save = useMutation(saveReviewerGuidanceMutationOptions(queryClient));
  const remove = useMutation(
    removeReviewerGuidanceMutationOptions(queryClient),
  );
  const check = useMutation({ mutationFn: checkReviewerGuidance });
  const backtest = useMutation({ mutationFn: backtestReviewerGuidance });
  /* Null until the admin types, so the saved guidance shows once it has loaded. */
  const [draft, setDraft] = useState<string | null>(null);
  const [checked, setChecked] = useState<{
    text: string;
    reading: GuidanceReading;
  } | null>(null);

  const text = (draft ?? saved.data ?? "").trim();
  const passed =
    checked !== null && checked.text === text && checked.reading.check.ok;
  const unchanged = text === (saved.data ?? "");
  const ready = passed && !unchanged;
  const [removing, setRemoving] = useState(false);
  const back = () => void navigate({ to: "/admin/approvals" });

  const runCheck = () => {
    if (!text || check.isPending) return;
    save.reset();
    check.mutate(text, {
      onSuccess: (reading) => setChecked({ text, reading }),
    });
  };

  return (
    <PageShell
      backButton={{ ...BACK, label: bm ? "Kelulusan" : BACK.label }}
      description={
        bm
          ? "Nyatakan tindakan rutin dan tindakan yang mesti dikendalikan oleh manusia. Penyemak membaca panduan ini bagi setiap tindakan yang diperiksa. Tiada perubahan sehingga disimpan."
          : "Tell the reviewer what your organization needs a person for, or what is routine. It reads your guidance with every action it checks. Nothing changes until you save."
      }
      title={bm ? "Panduan semakan automatik" : "Guidance for auto-review"}
    >
      {saved.isPending ? null : saved.error ? (
        <p className="text-destructive text-sm" role="alert">
          {saved.error.message}
        </p>
      ) : (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (ready) save.mutate(text, { onSuccess: back });
          }}
        >
          <PageCard
            footer={
              <>
                <Button
                  render={(props) => <Link {...props} to="/admin/approvals" />}
                  variant="outline"
                >
                  {bm ? "Batal" : "Cancel"}
                </Button>
                <Button disabled={!ready || save.isPending} type="submit">
                  {save.isPending
                    ? bm
                      ? "Menyimpan…"
                      : "Saving…"
                    : bm
                      ? "Simpan panduan"
                      : "Save guidance"}
                </Button>
              </>
            }
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="reviewer-guidance">
                  {bm ? "Panduan" : "Guidance"}
                </FieldLabel>
                <FieldDescription>
                  {bm
                    ? "Tulis seperti memberi taklimat kepada rakan sekerja. Semakan bebas yang hanya membaca panduan ini menerangkan kesannya."
                    : "Write it the way you'd brief a colleague. A second reading that sees only your words says what they change."}
                </FieldDescription>
                <Textarea
                  id="reviewer-guidance"
                  maxLength={GUIDANCE_LIMIT}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder={
                    bm
                      ? "E-mel kepada sesiapa di luar syarikat perlu dikendalikan manusia"
                      : "Anything that emails someone outside the company needs a person"
                  }
                  rows={4}
                  value={draft ?? saved.data ?? ""}
                />
                <p className="flex gap-1.5 text-muted-foreground text-sm">
                  <IconShieldLock className="mt-0.5 size-4 shrink-0" />
                  <span>
                    {bm
                      ? "Peraturan keselamatan terbina dalam sentiasa diutamakan. Pemadaman, penghantaran, perkongsian, penyiaran, pembayaran dan perubahan tetapan akaun memerlukan kebenaran dahulu. Ahli boleh membenarkan sekali, sepanjang perbualan, atau sentiasa, melainkan kelulusan diwajibkan setiap kali. Kata laluan laman web hanya boleh diubah oleh pengguna sendiri. Panduan tidak boleh mengubah syarat ini."
                      : "Built-in safety always comes first. Deleting, sending, sharing, posting, paying and changing account settings ask first. Members can allow each once, for a conversation, or always, unless you set it to ask every time. Changing a password on a website is always left to the person. Guidance can't change that."}
                  </span>
                </p>
                <div>
                  <Button
                    disabled={!text || check.isPending}
                    onClick={runCheck}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    {check.isPending
                      ? bm
                        ? "Menyemak…"
                        : "Checking…"
                      : bm
                        ? "Semak panduan"
                        : "Check guidance"}
                  </Button>
                </div>
                {check.error ? (
                  <p className="text-destructive text-sm" role="alert">
                    {check.error.message}
                  </p>
                ) : null}
              </Field>
              {checked ? (
                <ReadingStatus
                  check={checked.reading.check}
                  edited={
                    checked.text !== text
                      ? bm
                        ? "Panduan berubah selepas semakan. Semak sekali lagi sebelum menyimpan."
                        : "You've changed the guidance since it was checked. Check it again before you save."
                      : null
                  }
                  explanation={checked.reading.explanation}
                  failed={
                    bm
                      ? "OpenBot tidak akan menyimpan panduan ini."
                      : "OpenBot won't save this."
                  }
                  heading={bm ? "Kesan panduan ini" : "What this changes"}
                  passed={
                    bm
                      ? "Sah sebagai panduan. Peraturan keselamatan terbina dalam masih diutamakan."
                      : "Reads as guidance. Built-in safety still comes first."
                  }
                  warning={null}
                />
              ) : null}
              {passed ? (
                <GuidanceBacktestField
                  preview={preview.data}
                  run={backtest}
                  text={text}
                />
              ) : null}
            </FieldGroup>
            {save.error ? (
              <p className="mt-5 text-destructive text-sm" role="alert">
                {save.error.message}
              </p>
            ) : null}
          </PageCard>
        </form>
      )}
      {saved.data ? (
        <PageSection
          description={
            bm
              ? "Penyemak kembali menggunakan arahannya sendiri mulai tindakan yang disemak seterusnya."
              : "The reviewer goes back to its own instructions from the next action it checks."
          }
          title={bm ? "Buang" : "Remove"}
        >
          <Button
            className="mt-4"
            onClick={() => {
              remove.reset();
              setRemoving(true);
            }}
            variant="destructive"
          >
            {bm ? "Buang panduan" : "Remove guidance"}
          </Button>
        </PageSection>
      ) : null}
      <Dialog onOpenChange={setRemoving} open={removing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {bm ? "Buang panduan ini?" : "Remove the guidance?"}
            </DialogTitle>
            <DialogDescription>
              {bm
                ? "Penyemak kembali menggunakan arahannya sendiri mulai tindakan yang disemak seterusnya."
                : "The reviewer goes back to its own instructions from the next action it checks."}
            </DialogDescription>
          </DialogHeader>
          {remove.error ? (
            <p className="text-destructive text-sm" role="alert">
              {remove.error.message}
            </p>
          ) : null}
          <DialogFooter>
            <Button
              onClick={() => setRemoving(false)}
              size="sm"
              variant="ghost"
            >
              {bm ? "Batal" : "Cancel"}
            </Button>
            <Button
              disabled={remove.isPending}
              onClick={() => remove.mutate(undefined, { onSuccess: back })}
              size="sm"
              variant="destructive"
            >
              {remove.isPending
                ? bm
                  ? "Membuang…"
                  : "Removing…"
                : bm
                  ? "Buang"
                  : "Remove"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
