import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { Composer } from "@/components/channels/composer/composer";
import { settleReactWork } from "./settle-react-work";
beforeAll(() => GlobalRegistrator.register({ url: "http://localhost/" }));
afterEach(cleanup);
afterAll(async () => {
  await settleReactWork();
  GlobalRegistrator.unregister();
});
test("unconfigured voice shows an actionable entry but never starts the provider", () => {
  let started = 0,
    sent = 0;
  const view = render(
    <Composer
      onSubmit={() => {
        sent++;
      }}
      voiceCall={{
        active: false,
        supported: false,
        unavailableReason: "Live voice provider is not configured.",
        onStart: () => {
          started++;
        },
      }}
    />,
  );
  const button = view.getByRole("button", { name: "Start Voice Conversation" });
  expect(button.getAttribute("data-voice-ready")).toBe("false");
  expect(button.getAttribute("title")).toContain("not configured");
  fireEvent.click(button);
  expect(started).toBe(0);
  expect(sent).toBe(0);
});
test("configured voice dispatches only the voice action, never a text message", () => {
  let started = 0,
    sent = 0;
  const view = render(
    <Composer
      onSubmit={() => {
        sent++;
      }}
      voiceCall={{
        active: false,
        supported: true,
        onStart: () => {
          started++;
        },
      }}
    />,
  );
  const button = view.getByRole("button", { name: "Start Voice Conversation" });
  expect(button.getAttribute("data-voice-ready")).toBe("true");
  fireEvent.click(button);
  expect(started).toBe(1);
  expect(sent).toBe(0);
});
