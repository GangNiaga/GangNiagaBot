import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { cleanup, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { WebdevPublishPanel } from "@/components/studio/webdev-publish-panel";

beforeAll(() => {
  GlobalRegistrator.register({ url: "http://localhost/" });
});
afterEach(() => {
  cleanup();
});
afterAll(() => {
  GlobalRegistrator.unregister();
});

function renderPanel(
  props: Partial<React.ComponentProps<typeof WebdevPublishPanel>> = {},
) {
  return render(<WebdevPublishPanel {...props} />);
}

test("builds locally by default, with no cloud transfer fields shown", () => {
  const view = renderPanel();
  expect(
    view.getByRole("combobox", { name: "Build destination" }),
  ).toBeTruthy();
  expect(view.queryByPlaceholderText("https://build.example.com")).toBeNull();
  expect(view.queryByPlaceholderText("scoped cloud build token")).toBeNull();
});

test("build is disabled until a project path is given, then enabled", async () => {
  const build = (input: unknown) => void 0;
  const view = renderPanel({ onBuild: build });
  const buildButton = view.getByRole("button", { name: "Build" });
  expect((buildButton as HTMLButtonElement).disabled).toBe(true);

  const path = view.getByPlaceholderText("site");
  const user = userEvent.setup({ document });
  await user.type(path, "site");
  expect((buildButton as HTMLButtonElement).disabled).toBe(false);
});

test("build calls onBuild with local args and no cloud fields", async () => {
  let received: unknown;
  const view = renderPanel({
    onBuild: (input) => {
      received = input;
    },
  });
  const path = view.getByPlaceholderText("site");
  const user = userEvent.setup({ document });
  await user.type(path, "site");
  await user.click(view.getByRole("button", { name: "Build" }));
  expect(received).toEqual({
    buildType: "local",
    projectPath: "site",
  });
});

test("publish is disabled until a site URL is given, then calls onPublish", async () => {
  let received: unknown;
  const view = renderPanel({
    onPublish: (input) => {
      received = input;
    },
  });
  const publishButton = view.getByRole("button", { name: "Publish" });
  expect((publishButton as HTMLButtonElement).disabled).toBe(true);

  const url = view.getByPlaceholderText("https://site.example.com");
  const user = userEvent.setup({ document });
  await user.type(url, "https://site.example.com");
  await user.click(publishButton);
  expect(received).toEqual({
    buildType: "local",
    projectPath: "",
    siteUrl: "https://site.example.com",
  });
});

test("preview calls onPreview with the site URL", async () => {
  let received: string | undefined;
  const view = renderPanel({
    onPreview: (siteUrl) => {
      received = siteUrl;
    },
  });
  const url = view.getByPlaceholderText("https://site.example.com");
  const user = userEvent.setup({ document });
  await user.type(url, "https://site.example.com");
  await user.click(view.getByRole("button", { name: "Preview" }));
  expect(received).toBe("https://site.example.com");
});

test("shows real build output and byte count", () => {
  const view = renderPanel({
    buildResult: {
      output: "https://cdn.example.com/site\n",
      buildType: "cloud",
    },
  });
  expect(view.getByText(/https:\/\/cdn\.example\.com\/site/)).toBeTruthy();
  expect(view.getByText(/cloud build.*bytes/)).toBeTruthy();
});

test("shows an unavailable state when no build engine or cloud destination is configured", () => {
  const view = renderPanel({ unavailable: true });
  expect(
    view.getByText(
      /Unavailable: no build engine or authorized cloud destination is configured/,
    ),
  ).toBeTruthy();
});
