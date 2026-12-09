import { useForm } from "@tanstack/react-form";
import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { AbstractAvatar } from "@/components/agents/abstract-avatar";
import { PageCard, PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { agentListQueryOptions } from "@/lib/agents/queries";
import { type AutomationCopy, useAutomationCopy } from "@/lib/automation-copy";
import { untitledLine } from "@/lib/channels/label";
import {
  type ChannelSummary,
  channelListQueryOptions,
} from "@/lib/channels/queries";
import {
  browserTimeZone,
  cronFrom,
  MONTH_DAYS,
  NEW_CONVERSATION,
  REPEAT_LABEL,
  REPEATS,
  type Repeat,
  type RoutineFormValues,
  routineFormSchema,
  scheduleSentence,
  WEEKDAY_LABEL,
} from "@/lib/routines/form";
import { createRoutineMutationOptions } from "@/lib/routines/mutations";
import { openingOf } from "@/lib/voice/cut";
import { queryClient } from "@/query-client";

/** The conversations a routine for this Bot may post in: live ones the Bot is in. */
function conversationsWith(
  channels: ChannelSummary[] | undefined,
  agentId: string,
): ChannelSummary[] {
  return (channels ?? []).filter(
    (channel) =>
      channel.active && !channel.task && channel.agentIds.includes(agentId),
  );
}

function conversationName(channel: ChannelSummary, t: AutomationCopy): string {
  const title = (channel.summary || untitledLine(channel) || "").trim();
  // What the sidebar calls one nobody has named or written in yet.
  return title
    ? openingOf(title, 60)
    : t("New conversation", "Perbualan baharu");
}

const MONTH_DAY_LABEL = Object.fromEntries(
  MONTH_DAYS.map((day) => [day, day]),
) as Record<string, string>;

const DAY_BM = ["Ahad", "Isnin", "Selasa", "Rabu", "Khamis", "Jumaat", "Sabtu"];
const REPEAT_BM: Record<Repeat, string> = {
  daily: "Setiap hari",
  weekdays: "Setiap hari bekerja",
  weekly: "Setiap minggu",
  monthly: "Setiap bulan",
  hourly: "Setiap jam",
};

function routineScheduleSentence(
  values: RoutineFormValues,
  t: AutomationCopy,
): string {
  const day = DAY_BM[Number(values.weekday)] ?? "Isnin";
  const scheduleBm =
    values.repeat === "hourly"
      ? "Setiap jam tepat"
      : values.repeat === "weekly"
        ? `Setiap ${day} pada pukul ${values.time}`
        : values.repeat === "monthly"
          ? `Pada ${values.monthDay} hari bulan, pukul ${values.time}`
          : `${REPEAT_BM[values.repeat]} pada pukul ${values.time}`;
  return t(scheduleSentence(values), scheduleBm);
}

function routineFieldErrors(
  errors: Array<{ message?: string } | undefined>,
  t: AutomationCopy,
) {
  const malay: Record<string, string> = {
    "Choose a Bot.": "Pilih Bot.",
    "Say what the Bot should do.": "Nyatakan tugasan Bot.",
    "Keep the name under 100 characters.":
      "Pastikan nama tidak melebihi 100 aksara.",
    "Choose a time.": "Pilih masa.",
    "Choose where it posts.": "Pilih tempat hasil akan dihantar.",
  };
  return errors.map((error) =>
    error?.message
      ? {
          message: t(error.message, malay[error.message] ?? "Semak nilai ini."),
        }
      : error,
  );
}

/**
 * New routine, on a screen of its own: a Bot, what it does, when, and where it posts.
 *
 * The shape other assistants use for scheduled work. A frequency picker with a time, read back as
 * a sentence, and a way out for anything the picker does not cover: ask the Bot, which writes any
 * schedule through the same store this page does. `agentId` and `channelId` arrive pre-filled from
 * a Bot's Routines page and from the clock beside a conversation's message box.
 */
export function NewRoutinePage({
  agentId: presetAgentId,
  channelId: presetChannelId,
}: {
  agentId?: string;
  channelId?: string;
}) {
  const t = useAutomationCopy();
  const weekdayLabels = WEEKDAY_LABEL.map((label, index) =>
    t(label, DAY_BM[index] ?? label),
  );
  const weekdayItems = Object.fromEntries(
    weekdayLabels.map((label, index) => [String(index), label]),
  );
  const repeatLabels = Object.fromEntries(
    REPEATS.map((repeat) => [
      repeat,
      t(REPEAT_LABEL[repeat], REPEAT_BM[repeat]),
    ]),
  );
  const navigate = useNavigate();
  const agents = useQuery(agentListQueryOptions());
  const channels = useInfiniteQuery(channelListQueryOptions());
  const createRoutine = useMutation(createRoutineMutationOptions(queryClient));
  const timeZone = browserTimeZone();

  const defaultValues: RoutineFormValues = {
    agentId: presetAgentId ?? "",
    instruction: "",
    title: "",
    repeat: "weekdays",
    time: "09:00",
    weekday: "1",
    monthDay: "1",
    channelId:
      presetChannelId && presetAgentId ? presetChannelId : NEW_CONVERSATION,
  };

  const form = useForm({
    defaultValues,
    validators: { onSubmit: routineFormSchema },
    onSubmit: async ({ value }) => {
      await createRoutine.mutateAsync({
        agentId: value.agentId,
        instruction: value.instruction.trim(),
        ...(value.title.trim() ? { title: value.title.trim() } : {}),
        cron: cronFrom(value),
        timezone: timeZone,
        channelId: value.channelId,
      });
      await navigate({ to: "/routines" });
    },
  });

  const botItems = Object.fromEntries(
    (agents.data ?? []).map((agent) => [agent.id, agent.name]),
  ) as Record<string, string>;

  return (
    <PageShell
      backButton={{
        label: t("Routines", "Rutin"),
        linkProps: { to: "/routines" },
      }}
      description={t(
        "Pick a Bot, say what it should do, and choose when. It posts what it did in a conversation with you.",
        "Pilih Bot, nyatakan tugasan dan tetapkan masa. Bot akan menghantar hasil dalam perbualan anda.",
      )}
      title={t("New routine", "Rutin baharu")}
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit();
        }}
      >
        <PageCard
          footer={
            <>
              <Button
                render={(props) => <Link {...props} to="/routines" />}
                variant="outline"
              >
                {t("Cancel", "Batal")}
              </Button>
              <form.Subscribe
                selector={(state) => [state.canSubmit, state.isSubmitting]}
              >
                {([canSubmit, isSubmitting]) => (
                  <Button
                    disabled={
                      !canSubmit || isSubmitting || createRoutine.isPending
                    }
                    type="submit"
                  >
                    {isSubmitting || createRoutine.isPending
                      ? t("Creating…", "Sedang mencipta…")
                      : t("Create routine", "Cipta rutin")}
                  </Button>
                )}
              </form.Subscribe>
            </>
          }
        >
          <FieldGroup>
            <form.Field name="agentId">
              {(field) => {
                const isInvalid =
                  field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>Bot</FieldLabel>
                    <Select
                      items={botItems}
                      onValueChange={(value) => {
                        const next = String(value ?? "");
                        field.handleChange(next);
                        // Another Bot is in other conversations: start a new one unless this one is shared.
                        const current = form.getFieldValue("channelId");
                        if (
                          !conversationsWith(channels.data, next).some(
                            (channel) => channel.id === current,
                          )
                        ) {
                          form.setFieldValue("channelId", NEW_CONVERSATION);
                        }
                      }}
                      value={field.state.value || null}
                    >
                      <SelectTrigger
                        aria-invalid={isInvalid}
                        className="w-full"
                        id={field.name}
                      >
                        <SelectValue
                          placeholder={t("Choose a Bot", "Pilih Bot")}
                        />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {(agents.data ?? []).map((agent) => (
                            <SelectItem key={agent.id} value={agent.id}>
                              {/* Hidden: the name beside it already says who. */}
                              <span aria-hidden="true" className="contents">
                                <AbstractAvatar
                                  name={agent.name}
                                  seed={agent.avatarSeed}
                                  size={18}
                                />
                              </span>
                              {agent.name}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                    {isInvalid ? (
                      <FieldError
                        errors={routineFieldErrors(field.state.meta.errors, t)}
                      />
                    ) : null}
                  </Field>
                );
              }}
            </form.Field>

            <form.Field name="instruction">
              {(field) => {
                const isInvalid =
                  field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>
                      {t("What to do", "Tugasan")}
                    </FieldLabel>
                    <FieldDescription>
                      {t(
                        "Write it as one run of the work. Leave the schedule out.",
                        "Tulis arahan untuk satu pelaksanaan sahaja. Tetapkan jadual di bawah.",
                      )}
                    </FieldDescription>
                    <Textarea
                      aria-invalid={isInvalid}
                      id={field.name}
                      name={field.name}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      placeholder={t(
                        "Send me a summary of yesterday's new leads",
                        "Hantar ringkasan prospek baharu semalam",
                      )}
                      rows={3}
                      value={field.state.value}
                    />
                    {isInvalid ? (
                      <FieldError
                        errors={routineFieldErrors(field.state.meta.errors, t)}
                      />
                    ) : null}
                  </Field>
                );
              }}
            </form.Field>

            <Field>
              <FieldLabel htmlFor="repeat">{t("When", "Bila")}</FieldLabel>
              <div className="flex flex-wrap gap-3">
                <form.Field name="repeat">
                  {(field) => (
                    <Select
                      items={repeatLabels}
                      onValueChange={(value) =>
                        field.handleChange(value as Repeat)
                      }
                      value={field.state.value}
                    >
                      <SelectTrigger className="min-w-40 flex-1" id="repeat">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {REPEATS.map((repeat) => (
                            <SelectItem key={repeat} value={repeat}>
                              {repeatLabels[repeat]}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  )}
                </form.Field>
                <form.Subscribe selector={(state) => state.values.repeat}>
                  {(repeat) => (
                    <>
                      {repeat === "weekly" ? (
                        <form.Field name="weekday">
                          {(field) => (
                            <Select
                              items={weekdayItems}
                              onValueChange={(value) =>
                                field.handleChange(String(value))
                              }
                              value={field.state.value}
                            >
                              <SelectTrigger
                                aria-label={t(
                                  "Day of the week",
                                  "Hari dalam minggu",
                                )}
                                className="min-w-36 flex-1"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectGroup>
                                  {weekdayLabels.map((label, index) => (
                                    <SelectItem
                                      key={label}
                                      value={String(index)}
                                    >
                                      {label}
                                    </SelectItem>
                                  ))}
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                          )}
                        </form.Field>
                      ) : null}
                      {repeat === "monthly" ? (
                        <form.Field name="monthDay">
                          {(field) => (
                            <Select
                              items={MONTH_DAY_LABEL}
                              onValueChange={(value) =>
                                field.handleChange(String(value))
                              }
                              value={field.state.value}
                            >
                              <SelectTrigger
                                aria-label={t(
                                  "Day of the month",
                                  "Hari dalam bulan",
                                )}
                                className="min-w-24"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectGroup>
                                  {MONTH_DAYS.map((day) => (
                                    <SelectItem key={day} value={day}>
                                      {day}
                                    </SelectItem>
                                  ))}
                                </SelectGroup>
                              </SelectContent>
                            </Select>
                          )}
                        </form.Field>
                      ) : null}
                      {repeat === "hourly" ? null : (
                        <form.Field name="time">
                          {(field) => (
                            <Input
                              aria-label={t("Time", "Masa")}
                              className="w-32"
                              onChange={(event) =>
                                field.handleChange(event.target.value)
                              }
                              step={900}
                              type="time"
                              value={field.state.value}
                            />
                          )}
                        </form.Field>
                      )}
                    </>
                  )}
                </form.Subscribe>
              </div>
              <form.Subscribe selector={(state) => state.values}>
                {(values) => (
                  <FieldDescription>
                    <span className="font-medium text-foreground">
                      {routineScheduleSentence(values, t)}
                    </span>
                    {t(
                      `, your time (${timeZone}). For anything else, like every other Tuesday, ask the Bot in a conversation.`,
                      `, waktu anda (${timeZone}). Untuk jadual lain seperti selang minggu, minta Bot dalam perbualan.`,
                    )}
                  </FieldDescription>
                )}
              </form.Subscribe>
            </Field>

            <form.Subscribe selector={(state) => state.values.agentId}>
              {(agentId) => {
                const shared = conversationsWith(channels.data, agentId);
                // The conversation the clock was pressed in, second and called what it is to the
                // person who just left it, even when it is past the roster's first page. The server
                // still checks the Bot is in it.
                const here =
                  presetChannelId && agentId === presetAgentId
                    ? {
                        [presetChannelId]: t(
                          "This conversation",
                          "Perbualan ini",
                        ),
                      }
                    : {};
                const items: Record<string, string> = {
                  [NEW_CONVERSATION]: t(
                    "A new conversation",
                    "Perbualan baharu",
                  ),
                  ...here,
                  ...Object.fromEntries(
                    shared.map((channel) => [
                      channel.id,
                      conversationName(channel, t),
                    ]),
                  ),
                  ...here,
                };
                const choices = Object.entries(items);
                return (
                  <form.Field name="channelId">
                    {(field) => (
                      <Field>
                        <FieldLabel htmlFor={field.name}>
                          {t("Posts in", "Hantar hasil ke")}
                        </FieldLabel>
                        <FieldDescription>
                          {field.state.value === NEW_CONVERSATION
                            ? t(
                                "OpenBot starts a conversation for this routine, named after it.",
                                "Aplikasi akan memulakan perbualan dengan nama rutin ini.",
                              )
                            : t(
                                "Each run posts in this conversation.",
                                "Setiap pelaksanaan menghantar hasil dalam perbualan ini.",
                              )}
                        </FieldDescription>
                        <Select
                          disabled={!agentId}
                          items={items}
                          onValueChange={(value) =>
                            field.handleChange(String(value))
                          }
                          value={
                            field.state.value in items
                              ? field.state.value
                              : NEW_CONVERSATION
                          }
                        >
                          <SelectTrigger className="w-full" id={field.name}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {choices.map(([value, label]) => (
                                <SelectItem key={value} value={value}>
                                  {label}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                    )}
                  </form.Field>
                );
              }}
            </form.Subscribe>

            <form.Field name="title">
              {(field) => {
                const isInvalid =
                  field.state.meta.isTouched && !field.state.meta.isValid;
                return (
                  <Field data-invalid={isInvalid}>
                    <FieldLabel htmlFor={field.name}>
                      {t("Name", "Nama")}
                    </FieldLabel>
                    <FieldDescription>
                      {t(
                        "Optional. The Routines page shows it by this name.",
                        "Pilihan. Nama ini dipaparkan pada halaman Rutin.",
                      )}
                    </FieldDescription>
                    <Input
                      aria-invalid={isInvalid}
                      id={field.name}
                      name={field.name}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      placeholder={t("Morning leads", "Prospek pagi")}
                      value={field.state.value}
                    />
                    {isInvalid ? (
                      <FieldError
                        errors={routineFieldErrors(field.state.meta.errors, t)}
                      />
                    ) : null}
                  </Field>
                );
              }}
            </form.Field>
          </FieldGroup>
          {createRoutine.error ? (
            <p className="mt-5 text-destructive text-sm" role="alert">
              {t(
                createRoutine.error.message,
                "Rutin gagal dicipta. Semak butiran dan cuba lagi.",
              )}
            </p>
          ) : null}
        </PageCard>
      </form>
    </PageShell>
  );
}
