import { afterAll, afterEach, beforeAll, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, render } from "@testing-library/react";
import type { TaskNotice } from "./TaskNotification";

const invokeCalls: Array<{ command: string; args?: unknown }> = [];
let failing = false;

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

mock.module("@tauri-apps/api/core", () => ({
  invoke: async (_command: string, args?: unknown) => {
    invokeCalls.push({ command: "plugin:openbot-desktop|notify", args });
    if (failing) throw new Error("desktop cannot show notifications");
    return undefined;
  },
}));

const {
  notifyTask,
  shouldRaiseTaskNotification,
  taskNoticePath,
  taskNoticeTag,
  TaskNotification,
} = await import("./TaskNotification");

const task: TaskNotice = {
  id: "t-1",
  channelId: "c-1",
  title: "Check the invoice",
  next: "Is this amount right?",
  status: "ready_for_review",
};

afterEach(() => {
  invokeCalls.length = 0;
  failing = false;
  cleanup();
});

test("raises a native task notification that deep-links to the task's conversation", async () => {
  const didRaise = await notifyTask(task);
  expect(didRaise).toBe(true);
  expect(invokeCalls).toHaveLength(1);
  expect(invokeCalls[0]?.command).toBe("plugin:openbot-desktop|notify");
  expect(invokeCalls[0]?.args).toMatchObject({
    title: "Task: Check the invoice",
    body: "Is this amount right?",
    path: "/channel/c-1",
    tag: "task-t-1",
    reply: true,
  });
});

test("skips a resolved task: no stale or unauthorized notification", async () => {
  const didRaise = await notifyTask({ ...task, status: "resolved" });
  expect(didRaise).toBe(false);
  expect(invokeCalls).toHaveLength(0);
});

test("skips a task with no conversation to open", async () => {
  const didRaise = await notifyTask({ ...task, channelId: "" });
  expect(didRaise).toBe(false);
  expect(invokeCalls).toHaveLength(0);
});

test("falls back gracefully when the desktop cannot show a notification", async () => {
  failing = true;
  const didRaise = await notifyTask(task);
  expect(didRaise).toBe(false);
  expect(invokeCalls).toHaveLength(1);
});

test("shouldRaiseTaskNotification and the path and tag helpers", () => {
  expect(shouldRaiseTaskNotification(task)).toBe(true);
  expect(shouldRaiseTaskNotification({ ...task, status: "resolved" })).toBe(
    false,
  );
  expect(shouldRaiseTaskNotification({ ...task, channelId: "   " })).toBe(
    false,
  );
  expect(taskNoticePath("c-1")).toBe("/channel/c-1");
  expect(taskNoticeTag("t-1")).toBe("task-t-1");
});

test("renders nothing and raises the notification when mounted", async () => {
  const view = render(<TaskNotification task={task} />);
  expect(view.container.children).toHaveLength(0);
  await act(async () => {});
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(invokeCalls).toHaveLength(1);
  expect(invokeCalls[0]?.args).toMatchObject({
    path: "/channel/c-1",
    reply: true,
  });
});
