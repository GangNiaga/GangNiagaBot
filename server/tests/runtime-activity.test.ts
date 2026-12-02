import { expect, test } from "bun:test";
import type { AbstractAgent, BaseEvent, RunAgentInput } from "@ag-ui/client";
import { EventType } from "@ag-ui/core";
import { Subject } from "rxjs";
import { createRuntimeActivity } from "../src/agents/runtime-activity";

const input = { runId: "run", threadId: "thread" } as RunAgentInput;
function stream(
  registry: ReturnType<typeof createRuntimeActivity>,
  actor = "u1",
  agent = "bot",
  asked?: (input: RunAgentInput) => boolean,
) {
  const events = new Subject<BaseEvent>();
  const middleware = registry.middleware(actor, agent, asked);
  const subscription = middleware(input, {
    run: () => events,
  } as unknown as AbstractAgent).subscribe({ error: () => {} });
  const start = () =>
    events.next({
      type: EventType.RUN_STARTED,
      runId: "run",
      threadId: "thread",
    } as BaseEvent);
  const finish = () =>
    events.next({
      type: EventType.RUN_FINISHED,
      runId: "run",
      threadId: "thread",
    } as BaseEvent);
  return { events, subscription, start, finish };
}
test("only started streams produce positive evidence for the exact actor and Bot", () => {
  const activity = createRuntimeActivity();
  const s = stream(activity);
  expect(activity.hasActive("u1", "bot")).toBe(false);
  s.start();
  expect(activity.hasActive("u1", "bot")).toBe(true);
  expect(activity.hasActive("u2", "bot")).toBe(false);
  expect(activity.hasActive("u1", "other")).toBe(false);
  s.finish();
  expect(activity.hasActive("u1", "bot")).toBe(false);
  s.start();
  expect(activity.hasActive("u1", "bot")).toBe(false);
  s.subscription.unsubscribe();
});
test("concurrent runs are independent and unsubscribe or error clears the right run", () => {
  const activity = createRuntimeActivity();
  const a = stream(activity),
    b = stream(activity);
  a.start();
  b.start();
  a.subscription.unsubscribe();
  expect(activity.hasActive("u1", "bot")).toBe(true);
  b.events.error(new Error("stream failed"));
  expect(activity.hasActive("u1", "bot")).toBe(false);
});
test("internal runs, mismatched starts, capacity and expired evidence fail closed", () => {
  let now = 0;
  const activity = createRuntimeActivity(() => now, 100, 1);
  const internal = stream(activity, "u1", "bot", () => false);
  internal.start();
  expect(activity.hasActive("u1", "bot")).toBe(false);
  const a = stream(activity),
    b = stream(activity, "u2");
  a.events.next({
    type: EventType.RUN_STARTED,
    runId: "wrong",
    threadId: "thread",
  } as BaseEvent);
  expect(activity.hasActive("u1", "bot")).toBe(false);
  a.start();
  b.start();
  expect(activity.hasActive("u1", "bot")).toBe(true);
  expect(activity.hasActive("u2", "bot")).toBe(false);
  now = 100;
  expect(activity.hasActive("u1", "bot")).toBe(false);
  for (const s of [a, b, internal]) s.subscription.unsubscribe();
});
test("RUN_ERROR and completion clear status even without a RUN_FINISHED", () => {
  const activity = createRuntimeActivity();
  const a = stream(activity);
  a.start();
  a.events.next({ type: EventType.RUN_ERROR, message: "failed" } as BaseEvent);
  expect(activity.hasActive("u1", "bot")).toBe(false);
  a.subscription.unsubscribe();
  const b = stream(activity);
  b.start();
  b.events.complete();
  expect(activity.hasActive("u1", "bot")).toBe(false);
});

test("capacity drops emit rate-limited warning and two-actor streams stay isolated", () => {
  let now = 1_000;
  const drops: Array<{ size: number; capacity: number }> = [];
  const activity = createRuntimeActivity(
    () => now,
    10_000,
    1,
    (info) => drops.push(info),
    5_000,
  );
  const a = stream(activity, "actor-a", "hermes");
  const b = stream(activity, "actor-b", "hermes");
  const c = stream(activity, "actor-c", "hermes");
  a.start();
  b.start();
  c.start();
  expect(activity.hasActive("actor-a", "hermes")).toBe(true);
  expect(activity.hasActive("actor-b", "hermes")).toBe(false);
  expect(drops).toHaveLength(1);
  expect(drops[0]).toEqual({ size: 1, capacity: 1 });

  // After cooldown expires, another overflow warns again.
  now += 5_000;
  const d = stream(activity, "actor-d", "hermes");
  d.start();
  expect(drops).toHaveLength(2);

  // Nested subagent finish must not terminate parent active record.
  a.events.next({
    type: EventType.RUN_FINISHED,
    runId: "run",
    subagentRunId: "sub-1",
  } as unknown as BaseEvent);
  expect(activity.hasActive("actor-a", "hermes")).toBe(true);

  a.finish();
  expect(activity.hasActive("actor-a", "hermes")).toBe(false);
  for (const s of [a, b, c, d]) s.subscription.unsubscribe();
});
