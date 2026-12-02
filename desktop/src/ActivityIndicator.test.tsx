import { afterAll, afterEach, beforeAll, expect, mock, test } from "bun:test";
import "@testing-library/jest-dom";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import {
  ActivityIndicator,
  type ActivityIndicatorStatus,
} from "./ActivityIndicator";

const KEEP_AWAKE = "plugin:openbot-desktop|keep-awake";

const invokeCalls: Array<{ command: string; args?: unknown }> = [];
let failing = false;

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

mock.module("@tauri-apps/api/core", () => ({
  invoke: async (_command: string, args?: unknown) => {
    invokeCalls.push({ command: _command, args });
    if (failing) throw new Error("desktop cannot keep awake");
    return undefined;
  },
}));

afterEach(() => {
  invokeCalls.length = 0;
  failing = false;
  cleanup();
});

/** Press Space and flush the component's async keep-awake round trip. */
async function startAwake(_view: ReturnType<typeof render>) {
  await act(async () => {
    fireEvent.keyDown(document.documentElement, { key: " " });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

test("renders nothing when idle and not pinned", () => {
  const view = render(<ActivityIndicator />);
  expect(view.queryByRole("status")).toBeNull();
  expect(invokeCalls).toHaveLength(0);
});

test("shows an idle indicator when pinned and requests nothing yet", () => {
  const view = render(<ActivityIndicator pinned />);
  expect(view.getByRole("status", { name: /Idle/ })).toBeInTheDocument();
  expect(invokeCalls).toHaveLength(0);
});

test("clicking Start on a pinned idle indicator starts awake", async () => {
  const view = render(<ActivityIndicator pinned />);
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "Start" }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(invokeCalls).toEqual([
    { command: KEEP_AWAKE, args: { active: true } },
  ]);
  expect(view.getByRole("status", { name: /Awake/ })).toBeInTheDocument();
});

test("starts awake on Space, asks the desktop to keep awake, and shows the indicator", async () => {
  const view = render(<ActivityIndicator label="Presenting" />);
  await startAwake(view);
  expect(invokeCalls).toEqual([
    { command: KEEP_AWAKE, args: { active: true } },
  ]);
  expect(view.getByRole("status", { name: /Awake/ })).toBeInTheDocument();
  expect(view.getByText("Presenting")).toBeInTheDocument();
});

test("starts awake on Enter too", async () => {
  const view = render(<ActivityIndicator />);
  await act(async () => {
    fireEvent.keyDown(document.documentElement, { key: "Enter" });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(invokeCalls).toEqual([
    { command: KEEP_AWAKE, args: { active: true } },
  ]);
  expect(view.getByRole("status", { name: /Awake/ })).toBeInTheDocument();
});

test("ignores Space while already awake", async () => {
  const view = render(<ActivityIndicator />);
  await startAwake(view);
  invokeCalls.length = 0;
  await act(async () => {
    fireEvent.keyDown(document.documentElement, { key: " " });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(invokeCalls).toHaveLength(0);
  expect(view.getByRole("status", { name: /Awake/ })).toBeInTheDocument();
});

test("stop asks the desktop to release keep-awake", async () => {
  const view = render(<ActivityIndicator />);
  await startAwake(view);
  invokeCalls.length = 0;
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "Stop" }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(invokeCalls).toEqual([
    { command: KEEP_AWAKE, args: { active: false } },
  ]);
  expect(view.getByRole("button", { name: "Reset" })).toBeInTheDocument();
});

test("reset returns to idle and releases keep-awake", async () => {
  const view = render(<ActivityIndicator />);
  await startAwake(view);
  invokeCalls.length = 0;
  await act(async () => {
    fireEvent.keyDown(document.documentElement, { key: "Escape" });
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(invokeCalls).toEqual([
    { command: KEEP_AWAKE, args: { active: false } },
  ]);
  expect(view.queryByRole("status")).toBeNull();
});

test("reset after stop returns to idle", async () => {
  const view = render(<ActivityIndicator pinned />);
  await startAwake(view);
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "Stop" }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "Reset" }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(view.getByRole("status", { name: /Idle/ })).toBeInTheDocument();
});

test("fires onAwake when started and onRelease when stopped", async () => {
  const awake = mock<() => Promise<void>>();
  const release = mock<() => Promise<void>>();
  const view = render(
    <ActivityIndicator onAwake={awake} onRelease={release} />,
  );
  await startAwake(view);
  expect(awake).toHaveBeenCalledTimes(1);
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "Stop" }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(release).toHaveBeenCalledTimes(1);
});

test("reports status changes so views share one state", () => {
  const changes = mock<(status: ActivityIndicatorStatus) => void>();
  render(<ActivityIndicator onStatusChange={changes} />);
  expect(changes).toHaveBeenLastCalledWith("idle");
});

test("a failing keep-awake does not crash starting or stopping", async () => {
  failing = true;
  const view = render(<ActivityIndicator />);
  await startAwake(view);
  // Still awake in the UI even though the desktop could not keep the system awake.
  expect(view.getByRole("status", { name: /Awake/ })).toBeInTheDocument();
  failing = false;
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "Stop" }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(view.getByRole("button", { name: "Reset" })).toBeInTheDocument();
});

test("a failing onAwake returns to idle instead of staying awake", async () => {
  const view = render(
    <ActivityIndicator
      onAwake={() => {
        throw new Error("refused");
      }}
    />,
  );
  await startAwake(view);
  expect(view.queryByRole("status")).toBeNull();
  expect(invokeCalls).toEqual([
    { command: KEEP_AWAKE, args: { active: true } },
  ]);
});
