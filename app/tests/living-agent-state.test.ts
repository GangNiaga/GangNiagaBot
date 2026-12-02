import { expect, test } from "bun:test";
import {
  freshActivity,
  resolveLivingStatus,
  petdexRowFor,
  PETDEX_ROWS,
  type LivingPhase,
} from "@/lib/living-agent-state";
import type {
  ActivityItem,
  BotActivity,
  BotAttention,
} from "@/lib/bot-lifecycle/queries";
const attention: BotAttention = {
  agentId: "general-assistant",
  name: "CEO",
  questions: 0,
  approvals: 0,
  handoffs: 0,
  unread: 0,
  paused: false,
  notify: "all",
  items: 0,
  tasks: { needsInput: 0, ready: 0, failed: 0 },
};
const item = (changes: Partial<ActivityItem> = {}): ActivityItem => ({
  id: "1",
  kind: "routine",
  title: "Routine",
  detail: null,
  status: "running",
  at: "2026-11-30T00:00:00Z",
  channelId: null,
  needsYou: false,
  stoppable: false,
  cancellable: false,
  ...changes,
});
const activity: BotActivity = { inProgress: [], scheduled: [], completed: [] };
const phase = (
  a: Partial<BotAttention> = {},
  b: Partial<BotActivity> = {},
  fresh = true,
) =>
  resolveLivingStatus({
    attention: { ...attention, ...a },
    activity: { ...activity, ...b },
    fresh,
  }).phase;
test("fail closed on absent, stale and paused query snapshots", () => {
  expect(resolveLivingStatus({ fresh: true }).phase).toBe("unknown");
  expect(phase({}, { inProgress: [item()] }, false)).toBe("unknown");
  expect(
    freshActivity(
      {
        isSuccess: true,
        isError: false,
        fetchStatus: "idle",
        dataUpdatedAt: 1000,
      },
      36000,
    ),
  ).toBe(true);
  expect(
    freshActivity(
      {
        isSuccess: true,
        isError: false,
        fetchStatus: "idle",
        dataUpdatedAt: 1000,
      },
      36001,
    ),
  ).toBe(false);
  expect(
    freshActivity(
      {
        isSuccess: true,
        isError: false,
        fetchStatus: "paused",
        dataUpdatedAt: 1000,
      },
      1001,
    ),
  ).toBe(false);
  expect(
    freshActivity(
      {
        isSuccess: false,
        isError: true,
        fetchStatus: "idle",
        dataUpdatedAt: 1000,
      },
      1001,
    ),
  ).toBe(false);
});
test("scheduled, historical or unknown activity never becomes working or online", () => {
  expect(phase({}, { scheduled: [item()], completed: [item()] })).toBe("quiet");
  expect(phase({}, { inProgress: [item({ status: "queued" })] })).toBe("quiet");
  expect(
    phase({}, { inProgress: [item({ status: "waiting", needsYou: true })] }),
  ).toBe("waiting");
});
test("paused and current approval take precedence over tracked running work", () => {
  expect(phase({ paused: true }, { inProgress: [item()] })).toBe("paused");
  expect(phase({ approvals: 1 }, { inProgress: [item()] })).toBe("approval");
  expect(
    phase(
      {},
      {
        inProgress: [
          item({ kind: "approval", status: "waiting for you", needsYou: true }),
          item(),
        ],
      },
    ),
  ).toBe("approval");
  expect(phase({ questions: 1 }, { inProgress: [item()] })).toBe("waiting");
});
test("only explicit running work, handoff, failure and ready evidence drive distinct states", () => {
  expect(phase({}, { inProgress: [item()] })).toBe("working");
  expect(phase({}, { inProgress: [item({ kind: "handoff" })] })).toBe(
    "handoff",
  );
  expect(
    phase(
      {},
      {
        inProgress: [
          item({ kind: "handoff", status: "failed", needsYou: true }),
        ],
      },
    ),
  ).toBe("failed");
  expect(phase({ tasks: { needsInput: 0, ready: 1, failed: 0 } })).toBe(
    "review",
  );
});
test("Petdex state mapping uses actual nine-row order", () => {
  expect(PETDEX_ROWS).toHaveLength(9);
  expect(PETDEX_ROWS.indexOf(petdexRowFor("working"))).toBe(7);
  expect(PETDEX_ROWS.indexOf(petdexRowFor("approval"))).toBe(6);
  expect(PETDEX_ROWS.indexOf(petdexRowFor("failed"))).toBe(5);
  for (const p of [
    "quiet",
    "unknown",
    "paused",
    "working",
    "handoff",
    "approval",
    "waiting",
    "failed",
    "review",
  ] as LivingPhase[])
    expect(PETDEX_ROWS).toContain(petdexRowFor(p));
});

test("positive runtime evidence drives work but never overrides pause or approval", () => {
  expect(phase({}, { localRuntimeActive: true })).toBe("working");
  expect(phase({ paused: true }, { localRuntimeActive: true })).toBe("paused");
  expect(phase({ approvals: 1 }, { localRuntimeActive: true })).toBe(
    "approval",
  );
  expect(phase({}, { localRuntimeActive: true }, false)).toBe("unknown");
});
