import { useMutation, useQuery } from "@tanstack/react-query";
import { Fragment, useId, useState } from "react";
import {
  IconBellRinging,
  IconBrandGithub,
  IconBrandSlack,
  IconBug,
  IconListCheck,
  IconMail,
  IconPlus,
  IconWebhook,
} from "@/components/edition/niaga-icons";
import { SharedAppNotice } from "@/components/plugins/shared-app-notice";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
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
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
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
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { type AutomationCopy, useAutomationCopy } from "@/lib/automation-copy";
import {
  createTriggerMutationOptions,
  type ResponsibilityRecord,
  removeTriggerMutationOptions,
  revealTriggerSecretMutationOptions,
  setTriggerEnabledMutationOptions,
  setTriggerSecretMutationOptions,
  type TriggerConfig,
  type TriggerKind,
  type TriggerRecord,
  triggersQueryOptions,
} from "@/lib/responsibilities";
import { queryClient } from "@/query-client";

export const KIND_LABEL: Record<TriggerKind, string> = {
  webhook: "Webhook",
  github: "GitHub",
  linear: "Linear",
  sentry: "Sentry",
  pagerduty: "PagerDuty",
  email: "Email",
  slack: "Slack",
};
const KIND_ICON: Record<TriggerKind, typeof IconWebhook> = {
  webhook: IconWebhook,
  github: IconBrandGithub,
  linear: IconListCheck,
  sentry: IconBug,
  pagerduty: IconBellRinging,
  email: IconMail,
  slack: IconBrandSlack,
};
const KIND_HELP: Record<TriggerKind, string> = {
  webhook:
    "POST JSON to this URL with the Authorization header, or with Standard Webhooks signature headers. A 200 means it was received, not that the run finished.",
  github:
    "In the repository's Settings → Webhooks, set the payload URL to this URL, content type application/json, and the secret to the key.",
  linear:
    "In Linear, Settings → API → Webhooks: set the URL, then paste the signing secret Linear shows here.",
  sentry:
    "In a Sentry internal integration, set the webhook URL, then paste the integration's client secret here.",
  pagerduty:
    "In PagerDuty, Integrations → Generic Webhooks (v3): set the URL, then paste the secret shown on creation here.",
  email: "Send or forward mail to this address to start a run.",
  slack:
    "Starts on Slack events this Bot receives. Messages sent before you added the trigger are ignored.",
};
const KIND_HELP_BM: Record<TriggerKind, string> = {
  webhook:
    "Hantar POST JSON ke URL ini dengan pengepala Authorization atau tandatangan Standard Webhooks. Kod 200 bermakna permintaan diterima, bukan tugas selesai.",
  github:
    "Dalam Settings → Webhooks repositori, gunakan URL ini sebagai Payload URL, application/json sebagai Content type, dan kunci ini sebagai Secret.",
  linear:
    "Dalam Linear, Settings → API → Webhooks: masukkan URL dan tampal rahsia tandatangan yang dipaparkan di sini.",
  sentry:
    "Dalam integrasi dalaman Sentry, masukkan URL webhook dan tampal rahsia klien integrasi di sini.",
  pagerduty:
    "Dalam PagerDuty, Integrations → Generic Webhooks (v3): masukkan URL dan tampal rahsia yang diberikan ketika dicipta.",
  email: "Hantar atau majukan e-mel ke alamat ini untuk memulakan pelaksanaan.",
  slack:
    "Bermula dengan peristiwa Slack yang diterima Bot ini. Mesej sebelum pencetus ditambah akan diabaikan.",
};

function triggerHelp(kind: TriggerKind, t: AutomationCopy): string {
  return t(KIND_HELP[kind], KIND_HELP_BM[kind]);
}

export function triggerKindLabel(kind: TriggerKind, t: AutomationCopy): string {
  return kind === "email" ? t("Email", "E-mel") : KIND_LABEL[kind];
}

const VENDOR_SECRET: ReadonlySet<TriggerKind> = new Set([
  "linear",
  "sentry",
  "pagerduty",
]);
const SLACK_MODE = {
  mention: "The Bot is mentioned",
  phrase: "A message contains a phrase",
  reaction: "A reaction is added",
  message: "Any message",
} as const;
type SlackMode = keyof typeof SLACK_MODE;
const list = (value: string) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

function CopyButton({ value, label }: { value: string; label: string }) {
  const t = useAutomationCopy();
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="sm"
      type="button"
      variant="outline"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? t("Copied", "Disalin") : label}
    </Button>
  );
}

/** A value somebody copies into another product: a URL, an address, a key. */
function Copyable({ children }: { children: string }) {
  return (
    <code className="break-all rounded bg-background px-2 py-1 text-xs">
      {children}
    </code>
  );
}

function describeFilter(config: TriggerConfig, t: AutomationCopy) {
  if (config.kind === "slack") {
    const where = config.channels.length
      ? `${t("in", "dalam")} ${config.channels.join(", ")}`
      : t(
          "in every channel the Bot is in",
          "di setiap saluran yang disertai Bot",
        );
    const what =
      config.mode === "mention"
        ? t("when the Bot is mentioned", "apabila Bot disebut")
        : config.mode === "message"
          ? t("on any message", "pada sebarang mesej")
          : config.mode === "phrase"
            ? `${t("on messages containing", "pada mesej yang mengandungi")} ${config.phrases.map((phrase) => `"${phrase}"`).join(t(" or ", " atau "))}`
            : `${t("on reactions", "pada reaksi")}${config.reactions.length ? ` :${config.reactions.join(": :")}:` : ""}`;
    return `${what} ${where} (${t("workspace", "ruang kerja")} ${config.teamId})`;
  }
  const parts = [
    config.filter.eventTypes.length
      ? `${t("events", "peristiwa")} ${config.filter.eventTypes.join(", ")}`
      : t("every event", "setiap peristiwa"),
  ];
  if (config.filter.field)
    parts.push(
      `${t("where", "apabila")} ${config.filter.field.path} = ${config.filter.field.equals}`,
    );
  if (config.kind === "github" && config.repository)
    parts.push(`${t("from", "daripada")} ${config.repository}`);
  if (config.kind === "email" && config.allowedSenders.length)
    parts.push(
      `${t("from", "daripada")} ${config.allowedSenders.join(", ")} (${t("authenticated", "disahkan")})`,
    );
  return parts.join(" ");
}

/**
 * What starts a responsibility from outside: one muted row per trigger inside the responsibility's
 * dialog, and a stacked dialog to add one. A fresh key is held here, keyed by trigger, so it survives
 * the list refetching after the write that produced it.
 */
export function Triggers({ goal }: { goal: ResponsibilityRecord }) {
  const t = useAutomationCopy();
  const triggers = useQuery(triggersQueryOptions(goal.id));
  const [adding, setAdding] = useState(false);
  const [freshSecret, setFreshSecret] = useState<{
    id: string;
    secret: string;
  } | null>(null);
  return (
    <section className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium text-sm">{t("Triggers", "Pencetus")}</h3>
        <Button
          size="sm"
          variant="outline"
          type="button"
          onClick={() => setAdding(true)}
        >
          <IconPlus />
          {t("Add trigger", "Tambah pencetus")}
        </Button>
      </div>
      {goal.status !== "active" && (
        <p className="text-muted-foreground text-xs">
          {t(
            `This goal is ${goal.status}. Its triggers won't start it.`,
            goal.status === "paused"
              ? "Matlamat ini dijeda. Pencetusnya tidak akan memulakannya."
              : "Matlamat ini selesai. Pencetusnya tidak akan memulakannya.",
          )}
        </p>
      )}
      {triggers.error && (
        <p role="alert" className="text-destructive text-sm">
          {t(triggers.error.message, "Pencetus gagal dimuatkan.")}
        </p>
      )}
      {triggers.data?.length === 0 && (
        <p className="text-muted-foreground text-xs">
          {t(
            "No triggers. It runs when you press Run now, or on the events above.",
            "Tiada pencetus. Matlamat ini berjalan apabila anda menekan Jalankan sekarang atau apabila peristiwa di atas berlaku.",
          )}
        </p>
      )}
      {triggers.data?.length ? (
        <div className="overflow-hidden rounded-lg">
          {triggers.data.map((trigger, index) => (
            <Fragment key={trigger.id}>
              {index > 0 ? <Separator /> : null}
              <TriggerRow
                trigger={trigger}
                freshSecret={
                  freshSecret?.id === trigger.id ? freshSecret.secret : null
                }
                onChanged={(secret) => {
                  if (secret) setFreshSecret({ id: trigger.id, secret });
                }}
              />
            </Fragment>
          ))}
        </div>
      ) : null}
      {adding ? (
        <NewTriggerDialog
          goalId={goal.id}
          botId={goal.agentId}
          onClose={() => setAdding(false)}
          onCreated={(created) => {
            setAdding(false);
            if (created.secret)
              setFreshSecret({
                id: created.trigger.id,
                secret: created.secret,
              });
          }}
        />
      ) : null}
    </section>
  );
}

/**
 * One trigger. On or off is binary and immediate, so it is a Switch; what it takes to wire the
 * trigger up — its URL, its key, the vendor's signing secret — sits in the footer beneath, where it
 * has the row's whole width.
 */
function TriggerRow({
  trigger,
  freshSecret,
  onChanged,
}: {
  trigger: TriggerRecord;
  freshSecret: string | null;
  /** A write that produced a new key; the triggers list itself refetches from the write. */
  onChanged: (secret: string | null) => void;
}) {
  const t = useAutomationCopy();
  const [secret, setSecret] = useState<string | null>(freshSecret);
  const [pasted, setPasted] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const shown = freshSecret ?? secret;
  const reveal = useMutation(revealTriggerSecretMutationOptions());
  const rotate = useMutation(setTriggerSecretMutationOptions(queryClient));
  const remove = useMutation(removeTriggerMutationOptions(queryClient));
  const toggle = useMutation(setTriggerEnabledMutationOptions(queryClient));
  const rotateSecret = () =>
    rotate.mutate(
      {
        trigger,
        secret: VENDOR_SECRET.has(trigger.kind) ? pasted : undefined,
      },
      {
        onSuccess: (result) => {
          setPasted("");
          setSecret(result.secret);
          onChanged(result.secret);
        },
      },
    );
  const url = trigger.path ? `${window.location.origin}${trigger.path}` : null;
  const generated = trigger.kind === "webhook" || trigger.kind === "github";
  const Icon = KIND_ICON[trigger.kind];
  return (
    <Item size="sm" variant="muted">
      <ItemMedia variant="icon">
        <Icon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{triggerKindLabel(trigger.kind, t)}</ItemTitle>
        <ItemDescription className="line-clamp-none">
          {describeFilter(trigger.config, t)}
          {trigger.enabled ? "" : t(" · Paused", " · Dijeda")}
        </ItemDescription>
      </ItemContent>
      <ItemActions>
        {confirmRemove ? (
          <>
            <Button
              size="sm"
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => remove.mutate(trigger)}
            >
              {t("Remove for good", "Buang secara kekal")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmRemove(false)}
            >
              {t("Keep", "Kekalkan")}
            </Button>
          </>
        ) : (
          <>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmRemove(true)}
            >
              {t("Remove", "Buang")}
            </Button>
            <Switch
              aria-label={t(
                `Run on this ${KIND_LABEL[trigger.kind]} trigger`,
                `Jalankan dengan pencetus ${triggerKindLabel(trigger.kind, t)} ini`,
              )}
              checked={trigger.enabled}
              disabled={toggle.isPending}
              onCheckedChange={() =>
                toggle.mutate({ trigger, enabled: !trigger.enabled })
              }
            />
          </>
        )}
      </ItemActions>
      <ItemFooter className="flex-col items-stretch">
        <p className="text-muted-foreground text-xs">
          {triggerHelp(trigger.kind, t)}
        </p>
        {url && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs">{t("POST to", "Hantar POST ke")}</span>
            <Copyable>{url}</Copyable>
            <CopyButton value={url} label={t("Copy URL", "Salin URL")} />
          </div>
        )}
        {trigger.kind === "email" &&
          (trigger.address ? (
            <div className="flex flex-wrap items-center gap-2">
              <Copyable>{trigger.address}</Copyable>
              <CopyButton
                value={trigger.address}
                label={t("Copy address", "Salin alamat")}
              />
            </div>
          ) : (
            <p className="text-amber-600 text-xs dark:text-amber-500">
              {t(
                "Email isn't set up on OpenBot yet, so this address can't receive mail. An admin has to turn it on.",
                "E-mel belum disediakan, jadi alamat ini tidak boleh menerima mesej. Minta pentadbir mengaktifkannya.",
              )}
            </p>
          ))}
        {generated && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs">{t("Key", "Kunci")}</span>
            {shown ? (
              <>
                <Copyable>{shown}</Copyable>
                <CopyButton
                  value={shown}
                  label={t("Copy key", "Salin kunci")}
                />
                {trigger.kind === "webhook" && (
                  <CopyButton
                    value={`Authorization: Bearer ${shown}`}
                    label={t("Copy header", "Salin pengepala")}
                  />
                )}
              </>
            ) : (
              <Button
                size="sm"
                variant="outline"
                disabled={reveal.isPending}
                onClick={() =>
                  reveal.mutate(trigger.id, { onSuccess: setSecret })
                }
              >
                {t("Show key", "Tunjukkan kunci")}
              </Button>
            )}
            <Button
              size="sm"
              variant="outline"
              disabled={rotate.isPending}
              onClick={rotateSecret}
            >
              {t("Replace key", "Ganti kunci")}
            </Button>
          </div>
        )}
        {trigger.kind === "webhook" && shown && (
          <Copyable>{`Authorization: Bearer ${shown}`}</Copyable>
        )}
        {VENDOR_SECRET.has(trigger.kind) && (
          <form
            className="grid gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              rotateSecret();
            }}
          >
            <span
              className={
                trigger.hasSecret
                  ? "text-xs"
                  : "text-amber-600 text-xs dark:text-amber-500"
              }
            >
              {trigger.hasSecret
                ? t("Signing secret saved", "Rahsia tandatangan disimpan")
                : t(
                    "Waiting for the signing secret",
                    "Menunggu rahsia tandatangan",
                  )}
            </span>
            <div className="flex items-center gap-2">
              <Input
                aria-label={t("Signing secret", "Rahsia tandatangan")}
                type="password"
                autoComplete="new-password"
                placeholder={
                  trigger.hasSecret
                    ? t(
                        "Paste a new secret to replace it",
                        "Tampal rahsia baharu untuk menggantikannya",
                      )
                    : t("Paste the signing secret", "Tampal rahsia tandatangan")
                }
                value={pasted}
                onChange={(event) => setPasted(event.target.value)}
                required
              />
              <Button size="sm" type="submit" disabled={rotate.isPending}>
                {t("Save secret", "Simpan rahsia")}
              </Button>
            </div>
          </form>
        )}
        {(reveal.error || rotate.error || remove.error || toggle.error) && (
          <p role="alert" className="text-destructive text-xs">
            {t(
              reveal.error?.message ??
                rotate.error?.message ??
                remove.error?.message ??
                toggle.error?.message ??
                "",
              "Tindakan pencetus gagal. Cuba lagi.",
            )}
          </p>
        )}
      </ItemFooter>
    </Item>
  );
}

/**
 * A new trigger, in a dialog stacked over the responsibility's own. The fields follow the kind: Slack
 * is a workspace, a mode and channels; every other kind is an event filter, plus a repository for
 * GitHub, senders for email, and a signing secret for the vendors that issue their own.
 */
function NewTriggerDialog({
  goalId,
  botId,
  onClose,
  onCreated,
}: {
  goalId: string;
  botId: string;
  onClose: () => void;
  onCreated: (created: {
    trigger: TriggerRecord;
    secret: string | null;
  }) => void;
}) {
  const t = useAutomationCopy();
  const id = useId();
  const [kind, setKind] = useState<TriggerKind>("webhook");
  const [eventTypes, setEventTypes] = useState("");
  const [fieldPath, setFieldPath] = useState("");
  const [fieldEquals, setFieldEquals] = useState("");
  const [repository, setRepository] = useState("");
  const [senders, setSenders] = useState("");
  const [secret, setSecret] = useState("");
  const [teamId, setTeamId] = useState("");
  const [mode, setMode] = useState<SlackMode>("mention");
  const [phrases, setPhrases] = useState("");
  const [reactions, setReactions] = useState("");
  const [channels, setChannels] = useState("");
  const config = (): TriggerConfig => {
    if (kind === "slack")
      return {
        kind,
        teamId: teamId.trim(),
        mode,
        phrases: list(phrases),
        reactions: list(reactions).map((reaction) =>
          reaction.replace(/:/g, ""),
        ),
        channels: list(channels),
      };
    const filter = {
      eventTypes: list(eventTypes),
      ...(fieldPath.trim() && fieldEquals.trim()
        ? { field: { path: fieldPath.trim(), equals: fieldEquals.trim() } }
        : {}),
    };
    if (kind === "github")
      return {
        kind,
        filter,
        ...(repository.trim() ? { repository: repository.trim() } : {}),
      };
    if (kind === "email")
      return { kind, filter, allowedSenders: list(senders) };
    return { kind, filter };
  };
  // The triggers list and the shared-app requests both refetch from the write itself.
  const create = useMutation(createTriggerMutationOptions(queryClient));
  const kindLabels = { ...KIND_LABEL, email: triggerKindLabel("email", t) };
  const slackMode = {
    mention: t(SLACK_MODE.mention, "Bot disebut"),
    phrase: t(SLACK_MODE.phrase, "Mesej mengandungi frasa"),
    reaction: t(SLACK_MODE.reaction, "Reaksi ditambah"),
    message: t(SLACK_MODE.message, "Sebarang mesej"),
  };
  const placeholder: Record<TriggerKind, string> = {
    webhook: t(
      "deploy.finished (blank: any)",
      "deploy.finished (kosong: semua)",
    ),
    github: "issues.opened, pull_request",
    linear: "Issue.create, Comment",
    sentry: "issue.created, event_alert.triggered",
    pagerduty: "incident.triggered",
    email: "received",
    slack: "",
  };
  return (
    <Dialog onOpenChange={(next) => !next && onClose()} open>
      {/* The heavier backdrop, forced: this stacks over the responsibility's dialog, and Base UI
          would otherwise render a nested dialog with no backdrop at all. */}
      <DialogContent overlayClassName="bg-black/20 supports-backdrop-filter:backdrop-blur-sm">
        <DialogHeader>
          <DialogTitle>{t("Add trigger", "Tambah pencetus")}</DialogTitle>
          <DialogDescription>
            {t(
              "Something outside OpenBot that starts work on this goal.",
              "Peristiwa luar yang memulakan kerja untuk matlamat ini.",
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="mt-4 overflow-y-auto">
          {/* The submit button is in the footer and reaches this form by id, so DialogBody stays a
              direct child of DialogContent and keeps scrolling. */}
          <form
            id={`${id}-form`}
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate(
                {
                  responsibilityId: goalId,
                  input: {
                    config: config(),
                    ...(VENDOR_SECRET.has(kind) && secret ? { secret } : {}),
                  },
                },
                { onSuccess: onCreated },
              );
            }}
          >
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor={`${id}-kind`}>
                  {t("Trigger", "Pencetus")}
                </FieldLabel>
                <Select
                  items={kindLabels}
                  onValueChange={(value) => {
                    if (value) setKind(value as TriggerKind);
                  }}
                  value={kind}
                >
                  <SelectTrigger className="w-full" id={`${id}-kind`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(KIND_LABEL) as TriggerKind[]).map((value) => (
                      <SelectItem key={value} value={value}>
                        {kindLabels[value]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>{triggerHelp(kind, t)}</FieldDescription>
              </Field>
              {kind === "slack" ? (
                <FieldGroup className="sm:grid sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor={`${id}-team`}>
                      {t("Slack team ID", "ID pasukan Slack")}
                    </FieldLabel>
                    <Input
                      id={`${id}-team`}
                      required
                      placeholder="T0123ABCD"
                      value={teamId}
                      onChange={(event) => setTeamId(event.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`${id}-mode`}>
                      {t("Fire on", "Dicetuskan apabila")}
                    </FieldLabel>
                    <Select
                      items={slackMode}
                      onValueChange={(value) => {
                        if (value) setMode(value as SlackMode);
                      }}
                      value={mode}
                    >
                      <SelectTrigger className="w-full" id={`${id}-mode`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(SLACK_MODE) as SlackMode[]).map(
                          (value) => (
                            <SelectItem key={value} value={value}>
                              {slackMode[value]}
                            </SelectItem>
                          ),
                        )}
                      </SelectContent>
                    </Select>
                  </Field>
                  {mode === "phrase" && (
                    <Field>
                      <FieldLabel htmlFor={`${id}-phrases`}>
                        {t(
                          "Phrases (comma separated)",
                          "Frasa (dipisahkan dengan koma)",
                        )}
                      </FieldLabel>
                      <Input
                        id={`${id}-phrases`}
                        required
                        value={phrases}
                        onChange={(event) => setPhrases(event.target.value)}
                      />
                    </Field>
                  )}
                  {mode === "reaction" && (
                    <Field>
                      <FieldLabel htmlFor={`${id}-reactions`}>
                        {t("Reactions (blank: any)", "Reaksi (kosong: semua)")}
                      </FieldLabel>
                      <Input
                        id={`${id}-reactions`}
                        placeholder="eyes, rotating_light"
                        value={reactions}
                        onChange={(event) => setReactions(event.target.value)}
                      />
                    </Field>
                  )}
                  <Field>
                    <FieldLabel htmlFor={`${id}-channels`}>
                      {t(
                        "Channel IDs (blank: all the Bot is in)",
                        "ID saluran (kosong: semua saluran yang disertai Bot)",
                      )}
                    </FieldLabel>
                    <Input
                      id={`${id}-channels`}
                      placeholder="C0123ABCD"
                      value={channels}
                      onChange={(event) => setChannels(event.target.value)}
                    />
                  </Field>
                </FieldGroup>
              ) : (
                <FieldGroup className="sm:grid sm:grid-cols-2">
                  <Field className="sm:col-span-2">
                    <FieldLabel htmlFor={`${id}-types`}>
                      {t("Event types", "Jenis peristiwa")}
                    </FieldLabel>
                    <Input
                      id={`${id}-types`}
                      placeholder={placeholder[kind]}
                      value={eventTypes}
                      onChange={(event) => setEventTypes(event.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`${id}-path`}>
                      {t("Only when field", "Hanya apabila medan")}
                    </FieldLabel>
                    <Input
                      id={`${id}-path`}
                      placeholder="data.team.key"
                      value={fieldPath}
                      onChange={(event) => setFieldPath(event.target.value)}
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`${id}-equals`}>
                      {t("equals", "bersamaan")}
                    </FieldLabel>
                    <Input
                      id={`${id}-equals`}
                      placeholder="ENG"
                      value={fieldEquals}
                      onChange={(event) => setFieldEquals(event.target.value)}
                    />
                  </Field>
                  {kind === "github" && (
                    <Field className="sm:col-span-2">
                      <FieldLabel htmlFor={`${id}-repo`}>
                        {t("Repository (optional)", "Repositori (pilihan)")}
                      </FieldLabel>
                      <Input
                        id={`${id}-repo`}
                        placeholder="owner/name"
                        value={repository}
                        onChange={(event) => setRepository(event.target.value)}
                      />
                    </Field>
                  )}
                  {kind === "email" && (
                    <Field className="sm:col-span-2">
                      <FieldLabel htmlFor={`${id}-senders`}>
                        {t(
                          "Allowed senders (blank: anyone)",
                          "Pengirim dibenarkan (kosong: sesiapa sahaja)",
                        )}
                      </FieldLabel>
                      <Input
                        id={`${id}-senders`}
                        placeholder="ops@example.com, example.com"
                        value={senders}
                        onChange={(event) => setSenders(event.target.value)}
                      />
                    </Field>
                  )}
                  {VENDOR_SECRET.has(kind) && (
                    <Field className="sm:col-span-2">
                      <FieldLabel htmlFor={`${id}-secret`}>
                        {t(
                          "Signing secret (can be added later)",
                          "Rahsia tandatangan (boleh ditambah kemudian)",
                        )}
                      </FieldLabel>
                      <Input
                        id={`${id}-secret`}
                        type="password"
                        autoComplete="new-password"
                        value={secret}
                        onChange={(event) => setSecret(event.target.value)}
                      />
                    </Field>
                  )}
                </FieldGroup>
              )}
            </FieldGroup>
          </form>
          <SharedAppNotice botId={botId} reason="trigger" />
          {create.error && (
            <p role="alert" className="text-destructive text-sm">
              {t(
                create.error.message,
                "Pencetus gagal ditambah. Semak butiran dan cuba lagi.",
              )}
            </p>
          )}
        </DialogBody>
        <DialogFooter className="mt-4">
          <Button onClick={onClose} size="sm" type="button" variant="outline">
            {t("Cancel", "Batal")}
          </Button>
          <Button
            disabled={create.isPending}
            form={`${id}-form`}
            size="sm"
            type="submit"
          >
            {create.isPending
              ? t("Adding…", "Sedang menambah…")
              : t(
                  `Add ${KIND_LABEL[kind]} trigger`,
                  `Tambah pencetus ${triggerKindLabel(kind, t)}`,
                )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
