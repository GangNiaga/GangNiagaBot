import { isPersonBrowserId } from "@openbot/shared/openbot-browser";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import {
  ClearBrowserDialog,
  useClearBrowserData,
} from "@/components/browser/browser-bar";
import {
  IconAlertTriangle,
  IconBolt,
  IconDeviceDesktop,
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { useBotNames } from "@/lib/agents/bot-names";
import { agentListQueryOptions } from "@/lib/agents/queries";
import { clearBrowserMutationOptions } from "@/lib/browser/mutations";
import {
  type HostAccessPendingOperation,
  type HostFolderGrant,
  hostAccessQueryOptions,
  requestHostFolderGrantMutationOptions,
  revokeHostFolderGrantMutationOptions,
  stopHostAccessMutationOptions,
} from "@/lib/computers/host-access";
import { setComputerStateMutationOptions } from "@/lib/computers/mutations";
import {
  type ComputerProfile,
  computerFleetQueryOptions,
} from "@/lib/computers/queries";
import { deploymentCapabilitiesQueryOptions } from "@/lib/deployment/queries";
import { useManagePaths } from "@/lib/manage-paths";
import { useUiLanguage } from "@/lib/ui-language";

/** One row's identity: the computer, and on a shared computer the Bot's seat on it. */
function rowId(computer: ComputerProfile): string {
  return `${computer.computer}|${computer.botId ?? ""}`;
}

/**
 * A person's own OpenBot browser, the one Teach a Bot records in. It is listed beside the Bots' browsers, under an id
 * that is no Bot's, so it read "A Bot no longer here" until it was named for what it is.
 */
function isOwnBrowser(computer: ComputerProfile): boolean {
  return computer.botId !== undefined && isPersonBrowserId(computer.botId);
}

/**
 * `children` are sections only the team edition's Admin adds below the page's own (the admin's
 * controls for these). The personal edition's Settings renders this page with none.
 *
 * In the personal edition this is one person's one computer. What only a team can act on goes: the
 * notice about giving each person a computer of their own, whose seat a row is, and where its
 * traffic leaves. Each Bot's browser stays, with Stop and Reset, because this is the one place the
 * person can sign a Bot out of everything.
 */
export function ComputersPage({ children }: { children?: ReactNode } = {}) {
  const bm = useUiLanguage() === "bm";
  const paths = useManagePaths();
  const personal =
    useQuery(deploymentCapabilitiesQueryOptions()).data?.edition === "personal";
  /** The row currently running a stop/reset request. */
  const [busy, setBusy] = useState<string | null>(null);
  /** Reset deletes the browser profiles, so it requires confirmation. */
  const [confirming, setConfirming] = useState<ComputerProfile | null>(null);
  /** Updating restarts a running computer mid-task, so it is confirmed too. */
  const [confirmingUpdate, setConfirmingUpdate] =
    useState<ComputerProfile | null>(null);
  const queryClient = useQueryClient();
  const nameFor = useBotNames();
  /*
   * The person's own OpenBot browser is cleared the way Teach a Bot clears it: a recording in it ends first, and its
   * Recorder connection ends with the profile. A Bot's Reset does neither.
   */
  const clearOwnBrowser = useMutation(clearBrowserMutationOptions(queryClient));
  const clearing = useClearBrowserData(clearOwnBrowser);

  const fleet = useQuery(computerFleetQueryOptions());
  const hostAccess = useQuery(hostAccessQueryOptions());
  const agents = useQuery(agentListQueryOptions());
  const setState = useMutation(setComputerStateMutationOptions(queryClient));
  const requestGrant = useMutation(
    requestHostFolderGrantMutationOptions(queryClient),
  );
  const revokeGrant = useMutation(
    revokeHostFolderGrantMutationOptions(queryClient),
  );
  const stopHostAccess = useMutation(
    stopHostAccessMutationOptions(queryClient),
  );

  const computers = fleet.data?.computers ?? null;
  const isolation = fleet.data?.isolation ?? null;
  /*
   * A list that could not be read. A refused stop, reset or update is said beside the buttons
   * instead, because the top of this page is a long scroll away from them.
   */
  const problem = fleet.error
    ? bm
      ? "Komputer tidak dapat dimuatkan. Muat semula halaman."
      : "Couldn't load the computers. Reload the page."
    : null;
  const hostProblem = hostAccess.error
    ? hostAccess.error.message
    : requestGrant.error
      ? requestGrant.error.message
      : revokeGrant.error
        ? revokeGrant.error.message
        : stopHostAccess.error
          ? stopHostAccess.error.message
          : null;

  const run = (
    computer: ComputerProfile,
    action: "stop" | "reset" | "update",
  ) => {
    setBusy(rowId(computer));
    setConfirming(null);
    setConfirmingUpdate(null);
    setState.mutate(
      {
        action,
        computer: computer.computer,
        ...(computer.botId ? { botId: computer.botId } : {}),
      },
      { onSettled: () => setBusy(null) },
    );
  };

  /**
   * Whose computer a row is, in the words the rest of Admin uses.
   *
   * A person's computer is named for the person. An isolated Bot's is named for the Bot. On a shared
   * computer a row is one person's seat on one Bot, so it names both.
   */
  const titleOf = (computer: ComputerProfile): string => {
    if (isOwnBrowser(computer)) {
      if (personal) return bm ? "Pelayar OpenBot anda" : "Your OpenBot browser";
      const owner = computer.person?.name ?? computer.person?.email;
      return owner
        ? bm
          ? `Pelayar OpenBot ${owner}`
          : `${owner}'s OpenBot browser`
        : bm
          ? "Pelayar OpenBot pengguna"
          : "A person's OpenBot browser";
    }
    // One person, so a row is one of their Bots.
    if (personal)
      return computer.botId
        ? nameFor(computer.botId)
        : bm
          ? "Komputer"
          : "Computer";
    const person =
      computer.person?.name ?? computer.person?.email ?? computer.personId;
    if (computer.kind === "person") {
      return computer.botId
        ? `${person} · ${nameFor(computer.botId)}`
        : bm
          ? `Komputer ${person}`
          : `${person}'s computer`;
    }
    return computer.botId ? nameFor(computer.botId) : computer.computer;
  };

  /** What a row carries, said once before its state. */
  const scopeOf = (computer: ComputerProfile): string => {
    if (isOwnBrowser(computer))
      return bm
        ? "Pelayar sendiri untuk Ajar Bot"
        : "Their own browser for Teach a Bot";
    if (computer.kind === "person") {
      return computer.botId
        ? bm
          ? "Profil dan folder pengguna ini untuk Bot ini"
          : "This person's profile and folder for this Bot"
        : bm
          ? "Menjalankan semua Bot yang digunakan oleh pengguna ini"
          : "Runs every Bot this person uses";
    }
    return isolation === "shared"
      ? bm
        ? "Profil lama Bot ini sebelum setiap pengguna mempunyai profil sendiri"
        : "This Bot's profile from before each person had their own"
      : bm
        ? "Terasing: komputer sendiri yang dikongsi oleh semua pengguna Bot ini"
        : "Isolated: a computer of its own, shared by everyone who uses it";
  };

  /** Whether its browser runs, and when it starts again. */
  const stateOf = (computer: ComputerProfile): string => {
    const since = computer.running
      ? `${bm ? "Pelayar berjalan sejak" : "Browser running since"} ${new Date(computer.startedAt ?? "").toLocaleTimeString(bm ? "ms-MY" : undefined)}`
      : bm
        ? "Tiada pelayar berjalan"
        : "No browser running";
    if (!isOwnBrowser(computer))
      return computer.running
        ? since
        : `${since}. ${bm ? "Pelayar bermula apabila Bot memerlukannya lagi." : "It starts when the Bot next needs it."}`;
    // In the team edition the row already says it is that person's browser for Teach a Bot.
    if (!personal) return since;
    return computer.running
      ? `${since}. ${bm ? "Rakam dengannya menggunakan Ajar Bot." : "You record in it with Teach a Bot."}`
      : `${since}. ${bm ? "Pelayar dibuka apabila anda merakam dengan Ajar Bot." : "It opens when you record with Teach a Bot."}`;
  };

  return (
    <PageShell
      description={
        personal
          ? bm
            ? "Bot anda berkongsi satu komputer. Setiap Bot menyimpan profil pelayar sendiri supaya kekal dilog masuk. Arahan satu Bot masih boleh membaca fail Bot lain."
            : "Your Bots share one computer. Each Bot keeps its own browser profile there, which keeps it signed in. A command one Bot runs can still read another Bot's files."
          : bm
            ? "Komputer setiap pengguna dan setiap Bot terasing. Setiap Bot menyimpan profil pelayar sendiri supaya kekal dilog masuk. Menetapkan semula komputer akan mengelog keluar semua Bot padanya daripada semua perkhidmatan."
            : "Each person's computer, and each isolated Bot's. Every Bot keeps its own browser profile on it, which keeps that Bot signed in. Resetting a computer signs every Bot on it out of everything."
      }
      title={bm ? "Komputer" : personal ? "Computer" : "Computers"}
    >
      {problem ? (
        <p
          className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm"
          role="alert"
        >
          {problem}
        </p>
      ) : null}

      {personal ? null : isolation === "shared" ? (
        <p className="mt-4 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          <span className="font-medium">
            {bm
              ? "Bot semua pengguna berjalan pada satu komputer."
              : "Every person's Bots run on one computer."}
          </span>{" "}
          {bm
            ? "Setiap pengguna mempunyai profil pelayar dan folder sendiri bagi setiap Bot, jadi log masuk tidak dikongsi. Arahan satu Bot masih boleh membaca fail Bot lain. Tetapkan"
            : "Each person keeps their own browser profile and folder for each Bot, so logins aren't shared. A command one Bot runs can still read another's files. Set"}{" "}
          <code>COMPUTER_SUPERVISOR_URL</code>{" "}
          {bm
            ? "untuk memberikan komputer tersendiri kepada setiap pengguna."
            : "to give each person a computer of their own."}
        </p>
      ) : isolation === "per-person" ? (
        <p className="mt-4 rounded-md border border-border bg-muted/40 px-3 py-2 text-muted-foreground text-sm">
          {bm
            ? "Setiap pengguna mempunyai komputer sendiri. Semua Bot yang digunakan, termasuk Bot awam ciptaan orang lain, berjalan padanya. Setiap Bot menyimpan profil pelayar dan folder sendiri di situ, tetapi arahannya boleh mengakses kandungan lain pada komputer pengguna tersebut. Bot terasing mempunyai komputer tersendiri."
            : "Each person has their own computer, and every Bot they use runs on it, public Bots made by other people included. Each Bot keeps its own browser profile and folder there, but a command one Bot runs can reach anything else on that person's computer. An isolated Bot has a computer of its own."}
        </p>
      ) : null}

      <HostFoldersSection
        connected={hostAccess.data?.connected ?? false}
        desktop={hostAccess.data?.desktop !== false}
        grants={hostAccess.data?.grants ?? []}
        botIds={(agents.data ?? []).map((agent) => agent.id)}
        loading={hostAccess.isPending || agents.isPending}
        nameFor={nameFor}
        onGrant={(botId) => requestGrant.mutate({ botId })}
        onRevoke={(grantId) => revokeGrant.mutate({ grantId })}
        onStop={() => stopHostAccess.mutate()}
        pending={hostAccess.data?.pending ?? []}
        personal={personal}
        problem={hostProblem}
        requestingBotId={
          requestGrant.isPending
            ? (requestGrant.variables?.botId ?? null)
            : null
        }
        revokingGrantId={
          revokeGrant.isPending
            ? (revokeGrant.variables?.grantId ?? null)
            : null
        }
        stopping={stopHostAccess.isPending}
      />

      <PageSection
        title={
          personal
            ? bm
              ? "Pelayar Bot anda"
              : "Your Bots' browsers"
            : bm
              ? "Komputer dalam pemasangan ini"
              : "Computers in this deployment"
        }
      >
        {setState.error ? (
          <p
            className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm"
            role="alert"
          >
            {setState.error.message}
          </p>
        ) : null}
        {computers === null && problem ? (
          <PageEmpty
            icon={IconAlertTriangle}
            title={
              bm ? "Senarai tidak dapat dimuatkan" : "Couldn't load the list"
            }
          />
        ) : computers === null ? null : computers.length === 0 ? (
          <PageEmpty
            icon={IconDeviceDesktop}
            title={
              personal
                ? bm
                  ? "Belum ada pelayar"
                  : "No browsers yet"
                : bm
                  ? "Belum ada komputer"
                  : "No computers yet"
            }
          >
            {personal
              ? bm
                ? "Pelayar bermula kali pertama Bot membuka halaman."
                : "One starts the first time a Bot opens a page."
              : bm
                ? "Komputer akan disenaraikan kali pertama Bot membuka halaman."
                : "One shows up the first time a Bot opens a page."}
          </PageEmpty>
        ) : (
          <PageRows>
            {computers.map((computer, index) => (
              <StaggerItem index={index} key={rowId(computer)}>
                <Item size="sm">
                  <ItemContent>
                    <ItemTitle title={computer.computer}>
                      {titleOf(computer)}
                    </ItemTitle>
                    <ItemDescription>
                      {personal ? null : `${scopeOf(computer)} · `}
                      {stateOf(computer)}
                      {personal
                        ? null
                        : ` · ${
                            computer.egress === undefined
                              ? bm
                                ? "Laluan keluar tidak dilaporkan"
                                : "Egress not reported"
                              : computer.egress === null
                                ? (
                                    bm
                                      ? "Sambungan keluar terus"
                                      : "Leaves directly"
                                  )
                                : bm
                                  ? `Sambungan keluar melalui ${computer.egress}`
                                  : `Leaves through ${computer.egress}`
                          }`}
                      {computer.updateAvailable
                        ? bm
                          ? " · Kemas kini tersedia"
                          : " · Update available"
                        : ""}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    {computer.updateAvailable ? (
                      <Button
                        disabled={busy === rowId(computer)}
                        onClick={() => setConfirmingUpdate(computer)}
                        size="sm"
                        variant="outline"
                      >
                        {bm ? "Kemas kini komputer" : "Update computer"}
                      </Button>
                    ) : null}
                    <Button
                      disabled={busy === rowId(computer) || !computer.running}
                      onClick={() => void run(computer, "stop")}
                      size="sm"
                      variant="outline"
                    >
                      {busy === rowId(computer)
                        ? bm
                          ? "Sedang diproses…"
                          : "Working…"
                        : bm
                          ? "Hentikan pelayar"
                          : "Stop browser"}
                    </Button>
                    {personal && isOwnBrowser(computer) ? (
                      <Button
                        disabled={
                          busy === rowId(computer) || clearOwnBrowser.isPending
                        }
                        onClick={clearing.ask}
                        size="sm"
                        variant="outline"
                      >
                        {bm ? "Kosongkan data pelayar" : "Clear browser data"}
                      </Button>
                    ) : (
                      <Button
                        disabled={busy === rowId(computer)}
                        onClick={() => setConfirming(computer)}
                        size="sm"
                        variant="outline"
                      >
                        {bm ? "Tetapkan semula" : "Reset"}
                      </Button>
                    )}
                  </ItemActions>
                </Item>
                {index !== computers.length - 1 && <Separator />}
              </StaggerItem>
            ))}
          </PageRows>
        )}
      </PageSection>

      {/*
       * A DIALOG RATHER THAN AN INLINE CONFIRM. Resetting signs a Bot out of everything it has ever
       * logged into and cannot be undone, and the row it was confirmed on was one of several
       * identical-looking rows. The dialog names whose computer it is, so the sentence somebody
       * agrees to says which computer it destroys.
       */}
      <Dialog
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
        open={confirming !== null}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {personal
                ? confirming?.botId
                  ? bm
                    ? `Tetapkan semula pelayar ${nameFor(confirming.botId)}?`
                    : `Reset ${nameFor(confirming.botId)}'s browser?`
                  : bm
                    ? "Tetapkan semula komputer?"
                    : "Reset the computer?"
                : `${bm ? "Tetapkan semula" : "Reset"} ${confirming ? titleOf(confirming) : ""}?`}
            </DialogTitle>
            <DialogDescription>
              {confirming?.kind === "person" && !confirming.botId
                ? bm
                  ? "Profil semua Bot pada komputer pengguna ini akan dipadam. Semua Bot dilog keluar daripada setiap perkhidmatan dan bermula tanpa profil lama."
                  : "Every Bot's profile on this person's computer is deleted. Each is signed out of every service and starts clean."
                : confirming && isOwnBrowser(confirming)
                  ? bm
                    ? "Profil pelayar akan dipadam. Pengguna dilog keluar daripada setiap laman yang pernah dilog masuk pada pelayar ini."
                    : "Its profile is deleted. The person is signed out of every site they signed in to in it."
                  : bm
                    ? "Profil pelayar akan dipadam. Bot dilog keluar daripada setiap perkhidmatan dan bermula tanpa profil lama."
                    : "Its profile is deleted. The Bot is signed out of every service and starts clean."}{" "}
              {bm
                ? "Tindakan ini tidak boleh dibatalkan."
                : "You can't undo this."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              onClick={() => setConfirming(null)}
              size="sm"
              variant="ghost"
            >
              {bm ? "Batal" : "Cancel"}
            </Button>
            <Button
              disabled={confirming !== null && busy === rowId(confirming)}
              onClick={() => {
                if (confirming) void run(confirming, "reset");
              }}
              size="sm"
              variant="destructive"
            >
              {confirming !== null && busy === rowId(confirming)
                ? bm
                  ? "Sedang menetapkan semula…"
                  : "Resetting…"
                : bm
                  ? "Tetapkan semula"
                  : "Reset it"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ClearBrowserDialog
        clear={clearOwnBrowser}
        onOpenChange={clearing.setAsking}
        open={clearing.asking}
      />

      <Dialog
        onOpenChange={(open) => {
          if (!open) setConfirmingUpdate(null);
        }}
        open={confirmingUpdate !== null}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {bm ? "Kemas kini" : "Update"}{" "}
              {confirmingUpdate ? titleOf(confirmingUpdate) : ""}?
            </DialogTitle>
            <DialogDescription>
              {bm
                ? `Komputer beralih kepada imej yang sedang digunakan oleh ${paths.deploymentName}. Fail dan log masuk dikekalkan. Jika komputer sedang berjalan, ia akan dimulakan semula dan kerja semasa dihentikan.`
                : `It moves to the computer image ${paths.deploymentName} now runs. Its files and sign-ins are kept. If it's running, it restarts and stops what it's doing.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              onClick={() => setConfirmingUpdate(null)}
              size="sm"
              variant="ghost"
            >
              {bm ? "Batal" : "Cancel"}
            </Button>
            <Button
              disabled={
                confirmingUpdate !== null && busy === rowId(confirmingUpdate)
              }
              onClick={() => {
                if (confirmingUpdate) void run(confirmingUpdate, "update");
              }}
              size="sm"
            >
              {confirmingUpdate !== null && busy === rowId(confirmingUpdate)
                ? bm
                  ? "Sedang mengemas kini…"
                  : "Updating…"
                : bm
                  ? "Kemas kini"
                  : "Update it"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {personal ? (
        <p className="mt-4 text-muted-foreground text-sm">
          <strong>{bm ? "Hentikan pelayar" : "Stop browser"}</strong>{" "}
          {bm
            ? "menutup pelayar tetapi mengekalkan log masuk. Pelayar bermula semula apabila diperlukan."
            : "closes a browser and keeps its sign-ins. It starts again the next time it's needed."}{" "}
          <strong>{bm ? "Tetapkan semula" : "Reset"}</strong>{" "}
          {bm
            ? "memadam profil pelayar Bot dan mengelognya keluar daripada semua perkhidmatan."
            : "deletes a Bot's browser profile and signs it out of everything."}{" "}
          {computers?.some(isOwnBrowser) ? (
            <>
              <strong>
                {bm ? "Kosongkan data pelayar" : "Clear browser data"}
              </strong>{" "}
              {bm
                ? "berbuat perkara yang sama untuk pelayar OpenBot anda."
                : "does the same for your OpenBot browser."}{" "}
            </>
          ) : null}
          {bm ? "Setiap tindakan disenaraikan dalam" : "Each shows in"}{" "}
          <Link className="underline" {...paths.audit()}>
            {bm ? (personal ? "Aktiviti" : "Audit") : paths.auditLabel}
          </Link>
          .
        </p>
      ) : (
        <p className="mt-4 text-muted-foreground text-sm">
          <strong>{bm ? "Hentikan pelayar" : "Stop"}</strong>{" "}
          {bm
            ? "menutup pelayar pada komputer tetapi mengekalkan log masuk. Pelayar bermula semula apabila Bot memerlukannya."
            : "closes the computer's browsers and keeps their logins. It starts again the next time a Bot needs it."}{" "}
          <strong>{bm ? "Tetapkan semula" : "Reset"}</strong>{" "}
          {bm
            ? "memadam profil dan mengelog keluar setiap Bot pada komputer itu."
            : "deletes the profiles and signs every Bot on it out of everything."}{" "}
          <strong>{bm ? "Kemas kini komputer" : "Update computer"}</strong>{" "}
          {bm
            ? "dipaparkan jika komputer menggunakan imej lama. Ia beralih ke imej baharu tanpa memadam fail atau log masuk. Ketiga-tiga tindakan disenaraikan dalam"
            : "shows when a computer runs an older image. It moves the computer to the new one and keeps its files and sign-ins. All three show in"}{" "}
          <Link className="underline" {...paths.audit()}>
            {bm ? (personal ? "Aktiviti" : "Audit") : paths.auditLabel}
          </Link>
          .
        </p>
      )}
      {children}
    </PageShell>
  );
}

type HostFoldersSectionProps = {
  botIds: string[];
  connected: boolean;
  /** This OpenBot runs in OpenBot Desktop. Without it no folder can ever be chosen here. */
  desktop: boolean;
  grants: HostFolderGrant[];
  loading: boolean;
  nameFor: (botId: string) => string;
  onGrant: (botId: string) => void;
  onRevoke: (grantId: string) => void;
  onStop: () => void;
  pending: HostAccessPendingOperation[];
  /**
   * The personal edition, where the person reading is the one OpenBot Desktop asks. In the team
   * edition the desktop's owner may be somebody else, so a waiting request names them instead.
   */
  personal: boolean;
  problem: string | null;
  requestingBotId: string | null;
  revokingGrantId: string | null;
  stopping: boolean;
};

function HostFoldersSection({
  botIds: knownBotIds,
  connected,
  desktop,
  grants,
  loading,
  nameFor,
  onGrant,
  onRevoke,
  onStop,
  pending,
  personal,
  problem,
  requestingBotId,
  revokingGrantId,
  stopping,
}: HostFoldersSectionProps) {
  const bm = useUiLanguage() === "bm";
  const paths = useManagePaths();
  const botIds = Array.from(
    new Set([
      ...knownBotIds,
      ...grants.map((grant) => grant.botId),
      // Stop folder access is addressed to every Bot ("*"), not one: it is no Bot's row.
      ...pending.map((one) => one.botId).filter((botId) => botId !== ALL_BOTS),
    ]),
  ).sort((left, right) => nameFor(left).localeCompare(nameFor(right)));

  return (
    <PageSection
      description={
        bm
          ? "Pilih folder yang boleh dibaca oleh Bot pada komputer ini. Aplikasi desktop meminta kelulusan sebelum sebarang suntingan atau arahan. Akses tamat apabila anda menghentikan OpenBot."
          : "Choose folders a Bot can read on this computer. The desktop app asks before each edit or command. Access ends when you stop OpenBot."
      }
      title={bm ? "Folder pada komputer ini" : "Folders on this computer"}
    >
      {problem ? (
        <p
          className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm"
          role="alert"
        >
          {problem}
        </p>
      ) : null}

      {desktop && !connected && !loading ? (
        <p className="mb-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
          {bm
            ? "Aplikasi desktop di luar talian. Buka aplikasi untuk meluluskan folder atau menjalankan arahan."
            : "The desktop app is offline. Open it to approve folders or run commands."}
        </p>
      ) : null}

      {loading ? null : !desktop ? (
        <PageEmpty
          icon={IconDeviceDesktop}
          title={bm ? "Memerlukan OpenBot Desktop" : "Needs OpenBot Desktop"}
        >
          {bm
            ? "OpenBot tidak berjalan dalam aplikasi desktop. Gunakan OpenBot Desktop untuk membenarkan Bot membaca folder pada komputer ini."
            : "This OpenBot isn't running in the desktop app. Use OpenBot Desktop to let Bots read folders on this computer."}
        </PageEmpty>
      ) : botIds.length === 0 ? (
        <PageEmpty icon={IconBolt} title={bm ? "Belum ada Bot" : "No Bots yet"}>
          {bm
            ? "Cipta Bot, kemudian pilih foldernya."
            : "Create one, then choose its folders."}
        </PageEmpty>
      ) : (
        <PageRows>
          {botIds.map((botId, index) => (
            <StaggerItem index={index} key={botId}>
              <Item size="sm">
                <ItemContent>
                  <ItemTitle>{nameFor(botId)}</ItemTitle>
                  <ItemDescription>
                    {summaryFor(botId, grants, pending, bm)}
                  </ItemDescription>
                  <FolderGrantList
                    botId={botId}
                    grants={grants}
                    onRevoke={onRevoke}
                    pending={pending}
                    personal={personal}
                    revokingGrantId={revokingGrantId}
                  />
                </ItemContent>
                <ItemActions>
                  <Button
                    disabled={!connected || requestingBotId === botId}
                    onClick={() => onGrant(botId)}
                    size="sm"
                    variant="outline"
                  >
                    {requestingBotId === botId
                      ? bm
                        ? "Sedang menunggu…"
                        : "Waiting…"
                      : bm
                        ? "Pilih folder"
                        : "Choose folder"}
                  </Button>
                </ItemActions>
              </Item>
              {index !== botIds.length - 1 && <Separator />}
            </StaggerItem>
          ))}
        </PageRows>
      )}

      {desktop ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-muted-foreground text-sm">
          <p>
            {bm
              ? "Folder adalah baca sahaja. Jika Bot perlu menulis, aplikasi desktop akan meminta kelulusan anda dahulu."
              : "Folders are read-only. When a Bot needs to write, the desktop app asks you first."}
          </p>
          <div className="flex items-center gap-3">
            <Button
              disabled={!connected || stopping}
              onClick={onStop}
              size="sm"
              variant="outline"
            >
              {stopping
                ? bm
                  ? "Sedang menghentikan…"
                  : "Stopping…"
                : bm
                  ? "Hentikan akses folder"
                  : "Stop folder access"}
            </Button>
            <Link className="underline" {...paths.audit()}>
              {bm ? "Buka" : "Open"}{" "}
              {bm ? (personal ? "Aktiviti" : "Audit") : paths.auditLabel}
            </Link>
          </div>
        </div>
      ) : null}
    </PageSection>
  );
}

function FolderGrantList({
  botId,
  grants,
  onRevoke,
  pending,
  personal,
  revokingGrantId,
}: {
  botId: string;
  grants: HostFolderGrant[];
  onRevoke: (grantId: string) => void;
  pending: HostAccessPendingOperation[];
  personal: boolean;
  revokingGrantId: string | null;
}) {
  const bm = useUiLanguage() === "bm";
  const botGrants = grants.filter(
    (grant) => grant.botId === botId && !grant.revoked,
  );
  const botPending = pending.filter((request) => request.botId === botId);

  if (botGrants.length === 0 && botPending.length === 0) return null;

  return (
    <div className="mt-2 flex flex-col gap-2">
      {botGrants.map((grant) => (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-2"
          key={grant.id}
        >
          <div className="min-w-0">
            <p className="truncate font-medium text-sm">{grant.displayName}</p>
            <p className="text-muted-foreground text-xs">
              {personal
                ? bm
                  ? "Baca sahaja"
                  : "Read-only"
                : bm
                  ? `Diluluskan oleh ${ownerLabel(grant, bm)} · Baca sahaja`
                  : `Approved by ${ownerLabel(grant)} · Read-only`}
            </p>
          </div>
          <Button
            disabled={revokingGrantId === grant.id}
            onClick={() => onRevoke(grant.id)}
            size="sm"
            variant="ghost"
          >
            {revokingGrantId === grant.id
              ? bm
                ? "Sedang membatalkan…"
                : "Revoking…"
              : bm
                ? "Batalkan akses"
                : "Revoke"}
          </Button>
        </div>
      ))}
      {botPending.map((request) => (
        <div
          className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm"
          key={request.operationId}
        >
          {pendingSentence(request, personal, bm)}
        </div>
      ))}
    </div>
  );
}

function summaryFor(
  botId: string,
  grants: HostFolderGrant[],
  pending: HostAccessPendingOperation[],
  bm: boolean,
) {
  const active = grants.filter(
    (grant) => grant.botId === botId && !grant.revoked,
  ).length;
  const waiting = pending.filter((request) => request.botId === botId).length;
  const parts = [];
  if (bm) {
    if (active > 0) parts.push(`${active} folder baca sahaja`);
    if (waiting > 0) parts.push(`${waiting} permintaan belum selesai`);
    return parts.join(" · ") || "Tiada folder diluluskan.";
  }
  if (active > 0)
    parts.push(`${active} read-only ${active === 1 ? "folder" : "folders"}`);
  if (waiting > 0)
    parts.push(`${waiting} pending ${waiting === 1 ? "request" : "requests"}`);
  return parts.length > 0 ? parts.join(" · ") : "No folders approved.";
}

/** The Bot id Stop folder access is addressed to: every Bot at once. */
const ALL_BOTS = "*";

function ownerLabel(
  grant: { ownerName?: string; ownerEmail?: string },
  bm = false,
) {
  return (
    grant.ownerName ??
    grant.ownerEmail ??
    (bm ? "pemilik desktop" : "the desktop owner")
  );
}

/**
 * What a folder request still open is waiting on, as a sentence.
 *
 * Reading and listing need nobody's answer, so they say only what is happening. A folder, a file
 * change or a command waits for the person at the computer: in the personal edition that is the
 * person reading, so it says OpenBot Desktop is asking them, in a window. It used to say "waiting for
 * approval from the desktop owner" to the desktop's owner, and "Listing files from the desktop owner".
 */
function pendingSentence(
  request: HostAccessPendingOperation,
  personal: boolean,
  bm: boolean,
): string {
  switch (request.kind) {
    case "list_files":
      return bm ? "Sedang menyenaraikan fail." : "Listing files.";
    case "read_file":
      return bm ? "Sedang membaca fail." : "Reading a file.";
    case "cancel":
    case "stop":
      return bm ? "Sedang menghentikan kerja folder." : "Stopping folder work.";
  }
  if (personal) {
    switch (request.kind) {
      case "write_file":
        return bm
          ? "Perubahan fail menunggu kelulusan anda. Buka tetingkap permintaan OpenBot Desktop."
          : "A file change is waiting for you. OpenBot Desktop is asking you in a window.";
      case "run_command":
        return bm
          ? "Arahan menunggu kelulusan anda atau sedang berjalan. OpenBot Desktop memaparkan tetingkap permintaan."
          : "A command is waiting for you or still running. OpenBot Desktop asks you in a window.";
      default:
        return bm
          ? "Akses folder menunggu kelulusan anda. Buka tetingkap permintaan OpenBot Desktop."
          : "Folder access is waiting for you. OpenBot Desktop is asking you in a window.";
    }
  }
  const owner = ownerLabel(request, bm);
  switch (request.kind) {
    case "write_file":
      return bm
        ? `Perubahan fail menunggu kelulusan ${owner} atau sedang disiapkan.`
        : `File change waiting for approval from ${owner}, or to finish.`;
    case "run_command":
      return bm
        ? `Arahan menunggu kelulusan ${owner} atau sedang berjalan.`
        : `Command waiting for approval from ${owner}, or to finish.`;
    default:
      return bm
        ? `Akses folder menunggu kelulusan ${owner}.`
        : `Folder access waiting for approval from ${owner}.`;
  }
}
