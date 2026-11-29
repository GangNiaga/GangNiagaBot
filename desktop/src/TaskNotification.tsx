import { invoke } from "@tauri-apps/api/core";
import { useCallback, useEffect, useState } from "react";

/** The desktop shell's notification command, as app/src/lib/notifications/show.ts invokes it. */
const NOTIFY = "plugin:openbot-desktop|notify";

/** One of the person's tasks, as the server's `/api/tasks` describes it. */
export type TaskNotice = {
  id: string;
  channelId: string;
  title: string;
  /** The Bot's last line: what comes next in the task. Null while nothing has been said. */
  next: string | null;
  status:
    | "needs_input"
    | "working"
    | "resolved"
    | "failed"
    | "ready_for_review";
};

export function taskNoticePath(channelId: string): string {
  return `/channel/${encodeURIComponent(channelId)}`;
}

export function taskNoticeTag(taskId: string): string {
  return `task-${taskId}`;
}

/** Whether a task should raise a native notification: not resolved, with a conversation to open. */
export function shouldRaiseTaskNotification(task: TaskNotice): boolean {
  if (!task.channelId || !task.channelId.trim()) return false;
  if (task.status === "resolved") return false;
  return true;
}

/**
 * Raises the native task notification: a toast whose tap, and whose Reply action, opens the
 * task's own conversation inline so the person can answer it. Returns whether the desktop was
 * asked to show it. When there is no desktop shell, notifications are not permitted, or the OS
 * cannot show one, the call returns false and nothing is raised: a graceful fallback, never a
 * surfaced failure the person cannot act on.
 */
export async function notifyTask(task: TaskNotice): Promise<boolean> {
  if (!shouldRaiseTaskNotification(task)) return false;
  const path = taskNoticePath(task.channelId);
  const title = `Task: ${task.title}`;
  const body = task.next ?? task.title;
  try {
    await invoke(NOTIFY, {
      title,
      body,
      path,
      tag: taskNoticeTag(task.id),
      reply: true,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Raises a task's native notification when the component mounts, once per task. Renders nothing:
 * the notification is the OS toast, not a screen surface.
 */
export function TaskNotification({ task }: { task: TaskNotice }): null {
  const [raised, setRaised] = useState(false);
  const raise = useCallback(() => {
    let current = true;
    void notifyTask(task).then((didRaise) => {
      if (current) setRaised(didRaise);
    });
    return () => {
      current = false;
    };
  }, [task]);
  useEffect(() => {
    const cancel = raise();
    return cancel;
  }, [raise]);
  return null;
}
