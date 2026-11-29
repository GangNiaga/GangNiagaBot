import { afterAll, beforeAll, expect, spyOn, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as approvals from "@/components/approvals/inline-approval";
import * as transcript from "@/components/channels/channel-chat";
import { takeFirstMessage } from "@/components/channels/transcript-messages";
import { StudioSideChat } from "@/components/studio/studio-side-chat";

const NativeResponse = globalThis.Response;
beforeAll(() => GlobalRegistrator.register());
afterAll(() => GlobalRegistrator.unregister());

test("the first question creates a separate authenticated channel and reopens it after remount", async () => {
  const main = {
    id: "parent",
    threadId: "thread-parent",
    agentIds: ["bot"],
    active: true,
    name: "Parent",
    lastMessageAt: null,
  };
  const side = { ...main, id: "side", threadId: "thread-side", name: "Side" };
  const posts: RequestInit[] = [];
  const network = spyOn(globalThis, "fetch").mockImplementation(
    (async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input);
      if (path === "/api/me")
        return NativeResponse.json({
          user: { id: "viewer", onboarding: null },
        });
      if (path === "/api/channels/parent")
        return NativeResponse.json({ channel: main });
      if (path === "/api/channels/side")
        return NativeResponse.json({ channel: side });
      if (path === "/api/copilotkit/threads/thread-parent/messages?agentId=bot")
        return NativeResponse.json({
          messages: [
            { id: "a", role: "assistant", content: "October estimates" },
          ],
        });
      if (path === "/api/channels" && init?.method === "POST") {
        posts.push(init);
        return NativeResponse.json({ channel: side });
      }
      return new NativeResponse(null, { status: 404 });
    }) as typeof fetch,
  );
  const chats = spyOn(transcript, "ChannelChat").mockImplementation(
    ({ channel }) => <div>{channel.threadId}</div>,
  );
  const decisions = spyOn(
    approvals,
    "ConversationApprovals",
  ).mockImplementation(({ threadId }) => <div>Approval for {threadId}</div>);
  function mount() {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={client}>
        <StudioSideChat parentChannelId="parent" agentId="bot" />
      </QueryClientProvider>,
    );
  }
  try {
    const ui = mount();
    const user = userEvent.setup({ document: window.document });
    await user.type(
      await ui.findByRole("textbox", { name: "Side question" }),
      "Why?",
    );
    fireEvent.click(
      ui.getByRole("button", { name: "Quote latest main-chat message" }),
    );
    expect(
      (
        (await ui.findByRole("textbox", {
          name: "Quoted context",
        })) as HTMLTextAreaElement
      ).value,
    ).toBe("October estimates");
    fireEvent.click(ui.getByRole("button", { name: "Send side question" }));
    await ui.findByText("thread-side");
    expect(ui.getByText("Approval for thread-side")).toBeTruthy();
    expect(
      posts.map((item) => [item.credentials, JSON.parse(String(item.body))]),
    ).toEqual([["include", { agentIds: ["bot"] }]]);
    expect(takeFirstMessage("side")?.text).toContain(
      "October estimates\n\nSide question:\nWhy?",
    );
    expect(takeFirstMessage("parent")).toBeNull();
    ui.unmount();
    const reopened = mount();
    await waitFor(() => expect(reopened.getByText("thread-side")).toBeTruthy());
    expect(posts).toHaveLength(1);
    fireEvent.click(reopened.getByRole("button", { name: "New side chat" }));
    expect(
      await reopened.findByRole("textbox", { name: "Side question" }),
    ).toBeTruthy();
  } finally {
    cleanup();
    sessionStorage.clear();
    decisions.mockRestore();
    chats.mockRestore();
    network.mockRestore();
  }
});
