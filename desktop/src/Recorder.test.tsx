import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Recorder, type RecorderProps, type RecorderStep } from "./Recorder";

beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());
afterEach(() => {
  cleanup();
});

type SavedPayload = Parameters<NonNullable<RecorderProps["onSave"]>>[0];

function renderRecorder(overrides: Partial<RecorderProps> = {}) {
  const saved: SavedPayload[] = [];
  const view = render(
    <Recorder
      ownerUserId="user-1"
      onSave={(payload) => {
        saved.push(payload);
      }}
      {...overrides}
    />,
  );
  return { view, saved };
}

async function giveConsent(view: ReturnType<typeof render>) {
  const consent = view.getByRole("checkbox");
  await userEvent.click(consent);
  return consent;
}

test("starts idle and requires opt-in before recording is enabled", async () => {
  const { view } = renderRecorder();
  expect(
    (view.getByRole("button", { name: "Start recording" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  expect(view.queryByRole("status", { name: /Recording/ })).toBeNull();
  await giveConsent(view);
  expect(
    (view.getByRole("button", { name: "Start recording" }) as HTMLButtonElement)
      .disabled,
  ).toBe(false);
});

test("shows a visible recording indicator while recording and hides it after stop", async () => {
  const { view } = renderRecorder();
  await giveConsent(view);
  await userEvent.click(view.getByRole("button", { name: "Start recording" }));
  const indicator = view.getByRole("status", { name: /Recording/ });
  expect(indicator.textContent).toContain("Recording");
  await userEvent.click(view.getByRole("button", { name: "Stop recording" }));
  expect(view.queryByRole("status", { name: /Recording/ })).toBeNull();
});

test("captures steps during recording, shows them in preview, and cancels back to idle", async () => {
  const { view, saved } = renderRecorder();
  await giveConsent(view);
  await userEvent.click(view.getByRole("button", { name: "Start recording" }));
  await userEvent.click(view.getByRole("button", { name: "Navigate" }));
  await userEvent.click(view.getByRole("button", { name: "Click Sign In" }));
  await userEvent.click(view.getByRole("button", { name: "Type Username" }));
  await userEvent.click(view.getByRole("button", { name: "Stop recording" }));
  expect(saved).toHaveLength(0);
  expect(
    (
      view.getByRole("button", {
        name: "Save as versioned skill",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(false);
  await userEvent.click(view.getByRole("button", { name: "Record again" }));
  expect(view.getByRole("button", { name: "Start recording" })).not.toBeNull();
  expect(saved).toHaveLength(0);
});

test("never stores a raw secret: a password field becomes a private sign-in takeover", async () => {
  const { view, saved } = renderRecorder();
  await giveConsent(view);
  await userEvent.click(view.getByRole("button", { name: "Start recording" }));
  await userEvent.click(
    view.getByRole("button", { name: "Type Password (redacted)" }),
  );
  await userEvent.click(view.getByRole("button", { name: "Stop recording" }));
  await userEvent.click(
    view.getByRole("button", { name: "Save as versioned skill" }),
  );
  const [payload] = saved;
  expect(payload).toBeDefined();
  const rawSteps = payload.rawSteps as RecorderStep[];
  expect(JSON.stringify(rawSteps)).not.toContain("s3cr3t");
  expect(rawSteps.find((step) => step.kind === "sign_in")).toBeDefined();
});

test("save packages the demonstration as a versioned skill payload", async () => {
  const { view, saved } = renderRecorder();
  await giveConsent(view);
  await userEvent.click(view.getByRole("button", { name: "Start recording" }));
  await userEvent.click(view.getByRole("button", { name: "Navigate" }));
  await userEvent.click(view.getByRole("button", { name: "Stop recording" }));
  await userEvent.click(
    view.getByRole("button", { name: "Save as versioned skill" }),
  );
  expect(saved).toHaveLength(1);
  const [payload] = saved;
  expect(typeof payload.recordingId).toBe("string");
  expect(payload.name).toBe("Demonstration");
  expect(payload.ownerUserId).toBe("user-1");
  expect(payload.allowedOrigins).toEqual(["http://127.0.0.1:3010"]);
  expect(payload.preconditions).toEqual([
    "Person consented to visible recording.",
  ]);
  expect(Array.isArray(payload.rawSteps)).toBe(true);
  expect(payload.rawSteps.length).toBe(1);
  expect(payload.rawSteps[0]).toMatchObject({ kind: "navigate" });
});

test("save is disabled with no steps, and Start is disabled without an owner", async () => {
  const { view } = renderRecorder();
  await giveConsent(view);
  await userEvent.click(view.getByRole("button", { name: "Start recording" }));
  await userEvent.click(view.getByRole("button", { name: "Stop recording" }));
  expect(
    (
      view.getByRole("button", {
        name: "Save as versioned skill",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);

  const { view: noOwnerView } = renderRecorder({ ownerUserId: undefined });
  expect(
    (
      noOwnerView.getByRole("button", {
        name: "Start recording",
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true);
});
