// app/src/components/plugins/account-mode-dialog.tsx
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
  accountModePreview,
  setAccountModeMutationOptions,
} from "@/lib/plugins/mutations";
import { describeApproval } from "@/lib/plugins/shared-use";
import { useUiLanguage } from "@/lib/ui-language";

/**
 * The one moment an administrator decides between people's own accounts and one shared account.
 *
 * WHAT GOES IS NAMED BEFORE THE BUTTON, from the server's own dry run, so the count on screen is the
 * count that will be revoked — and each Bot's approval is listed as it will be written, because that
 * is the decision being made on their behalf, not a detail of it.
 */
export function AccountModeDialog({
  serverId,
  title,
  target,
  open,
  onOpenChange,
  names = {},
}: {
  serverId: string;
  title: string;
  target: "personal" | "shared";
  open: boolean;
  onOpenChange: (open: boolean) => void;
  names?: Record<string, string>;
}) {
  const language = useUiLanguage();
  const bm = language === "bm";
  const queryClient = useQueryClient();
  /**
   * Kept out of the `["plugins", …]` family on purpose. `invalidatePlugins` — which every plugin
   * write, including the switch below, runs `onSettled` — invalidates by that prefix, and this
   * dialog stays mounted and enabled through its own confirm. Sharing the prefix would have the
   * switch's own settle re-fire this dry run a moment after the real write, so the last request the
   * dialog sent would read as a second preview rather than the switch that just happened.
   */
  const preview = useQuery({
    queryKey: ["account-mode", serverId, target],
    queryFn: () => accountModePreview(serverId, target),
    enabled: open,
  });
  const change = useMutation({
    ...setAccountModeMutationOptions(queryClient),
    onSuccess: () => onOpenChange(false),
  });
  const count = preview.data?.wouldRevoke.count ?? 0;
  const goes =
    preview.data?.wouldRevoke.holder === "deployment"
      ? count > 0
        ? bm
          ? "Sambungan akaun kongsi akan diputuskan."
          : "The shared account will be disconnected."
        : bm
          ? "Tiada akaun kongsi disambungkan."
          : "No shared account is connected."
      : bm
        ? `Sambungan ${count} akaun peribadi akan diputuskan.`
        : `${count} personal ${count === 1 ? "account" : "accounts"} will be disconnected.`;
  const action =
    target === "shared"
      ? bm
        ? `Jadikan ${title} akaun kongsi`
        : `Make ${title} shared`
      : bm
        ? `Jadikan ${title} akaun peribadi`
        : `Make ${title} personal`;

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {target === "shared"
              ? bm
                ? `Kongsi satu akaun ${title}?`
                : `Share one ${title} account?`
              : bm
                ? `Berikan setiap pengguna akaun ${title} sendiri?`
                : `Give everyone their own ${title} account?`}
          </DialogTitle>
          <DialogDescription>
            {preview.data
              ? goes
              : bm
                ? "Menyemak perkara yang akan berubah…"
                : "Checking what this would change…"}
          </DialogDescription>
        </DialogHeader>
        {target === "shared" ? (
          <div className="mt-4 space-y-3 text-sm">
            <p>
              {bm
                ? "Semua pengguna yang menggunakan aplikasi ini melalui Bot akan menggunakan satu akaun ini."
                : "Everyone using a Bot with this app will act as this one account."}
            </p>
            {preview.data?.bots.length ? (
              <ul className="space-y-1">
                {preview.data.bots.map((bot) => (
                  <li key={bot.botId}>
                    <span className="font-medium">
                      {names[bot.botId] ?? bot.botId}
                    </span>
                    : {describeApproval(bot.exposure, language)}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        {preview.error || change.error ? (
          <p className="mt-4 text-destructive text-sm" role="alert">
            {(change.error ?? preview.error)?.message}
          </p>
        ) : null}
        <DialogFooter className="mt-4">
          <Button
            onClick={() => onOpenChange(false)}
            size="sm"
            variant="outline"
          >
            {bm ? "Batal" : "Cancel"}
          </Button>
          <Button
            disabled={!preview.data || change.isPending}
            onClick={() => change.mutate({ serverId, mode: target })}
            size="sm"
            variant="destructive"
          >
            {action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
