import { IconBell, IconHandStop } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { WaitingForYou } from "@/components/approvals/waiting";
import { approvalInboxOptions } from "@/lib/approvals";
import { useUiLanguage } from "@/lib/ui-language";
import { waitingOnYou } from "./model";
import { LinkRow, MuseEmpty, MuseSheet } from "./ui";

/**
 * The bell: what every Bot is waiting on the person for. The list is OpenBot's own `WaitingForYou`,
 * so every question, approval, choice and detail is exactly the one OpenBot's Bot pages show.
 */
export function NotificationsSheet({ onClose }: { onClose: () => void }) {
  const bm = useUiLanguage() === "bm";
  const inbox = useQuery(approvalInboxOptions());
  const nothing =
    inbox.data !== undefined && waitingOnYou(inbox.data).count === 0;
  return (
    <MuseSheet
      onClose={onClose}
      subtitle={
        bm
          ? "Kelulusan dan jawapan yang diperlukan oleh Bot anda."
          : "Approvals and questions your Bots are waiting on."
      }
      title={bm ? "Perlu tindakan anda" : "Needs you"}
    >
      <div className="flex flex-col gap-3.5">
        {nothing ? (
          <MuseEmpty
            detail={
              bm
                ? "Jika Bot perlukan kelulusan atau jawapan anda, ia akan dipaparkan di sini."
                : "When a Bot needs your OK or an answer, it shows up here."
            }
            icon={IconBell}
            title={bm ? "Tiada tindakan diperlukan" : "You're all caught up"}
          />
        ) : (
          <WaitingForYou />
        )}
        <LinkRow
          detail={
            bm
              ? "Tindakan yang Bot boleh buat tanpa bertanya"
              : "What your Bots may do without asking"
          }
          icon={IconHandStop}
          render={<Link onClick={onClose} to="/settings/approvals" />}
          tint="lavender"
          title={bm ? "Peraturan kelulusan" : "Approval rules"}
        />
      </div>
    </MuseSheet>
  );
}
