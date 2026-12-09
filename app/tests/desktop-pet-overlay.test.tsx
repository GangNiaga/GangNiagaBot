import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
} from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  canRoamNow,
  DesktopPetOverlay,
} from "@/components/desktop/desktop-pet-overlay";

const originalFetch = globalThis.fetch;

beforeAll(() => GlobalRegistrator.register({ url: "http://localhost/" }));
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
});
afterAll(async () => GlobalRegistrator.unregister());

describe("LIVE-02: Native Desktop Pet Overlay", () => {
  test("canRoamNow enforces idle-only roaming and respects reduced motion, drag, and open composer", () => {
    expect(
      canRoamNow({
        phase: "quiet",
        roamingEnabled: true,
        reducedMotion: false,
        dragging: false,
        composerOpen: false,
      }),
    ).toBe(true);
    expect(
      canRoamNow({
        phase: "working",
        roamingEnabled: true,
        reducedMotion: false,
        dragging: false,
        composerOpen: false,
      }),
    ).toBe(false);
    expect(
      canRoamNow({
        phase: "quiet",
        roamingEnabled: true,
        reducedMotion: true,
        dragging: false,
        composerOpen: false,
      }),
    ).toBe(false);
    expect(
      canRoamNow({
        phase: "quiet",
        roamingEnabled: true,
        reducedMotion: false,
        dragging: true,
        composerOpen: false,
      }),
    ).toBe(false);
    expect(
      canRoamNow({
        phase: "quiet",
        roamingEnabled: true,
        reducedMotion: false,
        dragging: false,
        composerOpen: true,
      }),
    ).toBe(false);
  });

  test("honestly distinguishes browser preview vs native Tauri runtime and invokes native hide/restore/resize", async () => {
    const invoked: Array<{ cmd: string; args?: Record<string, unknown> }> = [];
    const fakeInvoke = async <T,>(
      cmd: string,
      args?: Record<string, unknown>,
    ): Promise<T> => {
      invoked.push({ cmd, args });
      return undefined as T;
    };

    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url === "/api/agents") {
          return Response.json({
            agents: [
              {
                id: "general-assistant",
                name: "GangNiaga General Assistant",
                avatarSeed: "general-assistant",
                hidden: false,
              },
            ],
          });
        }
        if (url === "/api/bots/attention") {
          return Response.json({
            bots: [
              {
                agentId: "general-assistant",
                name: "GangNiaga General Assistant",
                questions: 0,
                approvals: 0,
                handoffs: 0,
                unread: 0,
                paused: false,
                notify: "all",
                items: 0,
                tasks: { running: 0, ready: 0, failed: 0, needsInput: 0 },
              },
            ],
          });
        }
        if (url === "/api/bots/general-assistant/activity") {
          return Response.json({
            activity: {
              inProgress: [],
              scheduled: [],
              onDemand: [],
              completed: [],
            },
          });
        }
        return new Response("Not found", { status: 404 });
      },
      { preconnect: originalFetch.preconnect },
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const rendered = render(
      <QueryClientProvider client={client}>
        <DesktopPetOverlay tauriInvokeOverride={fakeInvoke} />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(rendered.container.textContent).toContain("NATIVE");
      expect(rendered.container.textContent).toContain("Roaming: idle-active");
    });

    fireEvent.click(rendered.getByRole("button", { name: "Expanded" }));
    fireEvent.click(rendered.getByRole("button", { name: "Hide Desktop Pet" }));
    await waitFor(() => {
      expect(rendered.container.textContent).toContain("Desktop Pet hidden");
    });
    fireEvent.click(rendered.getByRole("button", { name: "Restore Pet" }));

    expect(invoked.map((i) => i.cmd)).toEqual([
      "update_desktop_pet_bounds",
      "hide_desktop_pet",
      "open_desktop_pet",
    ]);
  });

  test("never sends chat implicitly and requires authorized Bot + explicit send", async () => {
    const sent: Array<{ agentId: string; text: string }> = [];
    globalThis.fetch = Object.assign(
      async () => Response.json({ agents: [], bots: [] }),
      { preconnect: originalFetch.preconnect },
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const rendered = render(
      <QueryClientProvider client={client}>
        <DesktopPetOverlay
          tauriInvokeOverride={null}
          onSendAuthorizedChat={async (agentId, text) => {
            sent.push({ agentId, text });
          }}
        />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(rendered.container.textContent).toContain("Browser preview only");
      expect(rendered.container.textContent).toContain("Not authorized");
    });
    const quickChatBtn = rendered.getByRole("button", {
      name: "Quick chat",
    }) as HTMLButtonElement;
    expect(quickChatBtn.disabled).toBe(true);
    expect(sent).toHaveLength(0);
  });

  test("keeps working phase on stage when reduced motion is switched On", async () => {
    const fakeInvoke = async <T,>(
      _cmd: string,
      _args?: Record<string, unknown>,
    ): Promise<T> => {
      return undefined as T;
    };

    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        const url = typeof input === "string" ? input : input.toString();
        if (url === "/api/agents") {
          return Response.json({
            agents: [
              {
                id: "general-assistant",
                name: "GangNiaga General Assistant",
                avatarSeed: "general-assistant",
                hidden: false,
              },
            ],
          });
        }
        if (url === "/api/bots/attention") {
          return Response.json({
            bots: [
              {
                agentId: "general-assistant",
                name: "GangNiaga General Assistant",
                questions: 0,
                approvals: 0,
                handoffs: 0,
                unread: 0,
                paused: false,
                notify: "all",
                items: 0,
                tasks: { running: 1, ready: 0, failed: 0, needsInput: 0 },
              },
            ],
          });
        }
        if (url === "/api/bots/general-assistant/activity") {
          return Response.json({
            activity: {
              inProgress: [
                {
                  id: "t1",
                  title: "Audit",
                  kind: "routine",
                  status: "running",
                  detail: null,
                  at: new Date().toISOString(),
                  channelId: null,
                  needsYou: false,
                  stoppable: false,
                  cancellable: false,
                },
              ],
              scheduled: [],
              onDemand: [],
              completed: [],
            },
          });
        }
        return new Response("Not found", { status: 404 });
      },
      { preconnect: originalFetch.preconnect },
    );

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const rendered = render(
      <QueryClientProvider client={client}>
        <DesktopPetOverlay tauriInvokeOverride={fakeInvoke} />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(rendered.container.textContent).toContain("Tracked work active");
    });

    const stage = () =>
      rendered.container.querySelector(
        ".niaga-living-stage",
      ) as HTMLElement | null;

    expect(
      rendered.getByRole("button", { name: "Reduced motion: Off" }),
    ).toBeTruthy();
    expect(stage()?.getAttribute("data-phase")).toBe("working");
    expect(stage()?.getAttribute("data-reduced-motion")).toBeNull();

    fireEvent.click(
      rendered.getByRole("button", { name: "Reduced motion: Off" }),
    );

    expect(
      rendered.getByRole("button", { name: "Reduced motion: On" }),
    ).toBeTruthy();
    expect(stage()?.getAttribute("data-phase")).toBe("working");
    expect(stage()?.getAttribute("data-reduced-motion")).toBe("true");
  });

  describe("LIVE-02: Desktop Pet quick-chat wiring (overlay)", () => {
    const AGENT = {
      id: "general-assistant",
      name: "General Assistant",
      title: "Assistant",
      roleDescription: "A general assistant.",
      avatarSeed: "general-assistant",
      visibility: "public" as const,
      endpoint: null,
      builtIn: true,
      hasAuth: true,
      hasCallbackToken: true,
      hidden: false,
      pinned: false,
      systemOwned: true,
      canManage: true,
      mine: true,
      isolated: false,
      isolationActive: false,
      isolationOffReason: null,
    };

    function serveRoster() {
      globalThis.fetch = Object.assign(
        async (input: RequestInfo | URL) => {
          const url = typeof input === "string" ? input : input.toString();
          if (url === "/api/agents") {
            return Response.json({ agents: [AGENT] });
          }
          if (url === "/api/bots/attention") {
            return Response.json({
              bots: [
                {
                  agentId: "general-assistant",
                  name: "General Assistant",
                  questions: 0,
                  approvals: 0,
                  handoffs: 0,
                  unread: 0,
                  paused: false,
                  notify: "all",
                  items: 0,
                  tasks: { running: 0, ready: 0, failed: 0, needsInput: 0 },
                },
              ],
            });
          }
          if (url === "/api/bots/general-assistant/activity") {
            return Response.json({
              activity: {
                inProgress: [],
                scheduled: [],
                onDemand: [],
                completed: [],
              },
            });
          }
          return new Response("Not found", { status: 404 });
        },
        { preconnect: originalFetch.preconnect },
      );
    }

    function renderOverlay(
      onSend: (agentId: string, text: string) => Promise<void>,
      onActiveAgentChange?: (agentId: string | undefined) => void,
    ) {
      const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      const rendered = render(
        <QueryClientProvider client={client}>
          <DesktopPetOverlay
            onSendAuthorizedChat={onSend}
            onActiveAgentChange={onActiveAgentChange}
          />
        </QueryClientProvider>,
      );
      return { rendered, client };
    }

    async function waitForQuickChatEnabled(
      rendered: ReturnType<typeof render>,
    ) {
      await waitFor(
        () => {
          const btn = rendered.getByRole("button", {
            name: "Quick chat",
          }) as HTMLButtonElement;
          expect(btn.disabled).toBe(false);
        },
        { timeout: 4000 },
      );
    }

    async function submitComposer(
      rendered: ReturnType<typeof render>,
      text: string,
    ) {
      // Open composer if closed; if already open, proceed to send.
      const quickChat = rendered.queryByRole("button", {
        name: "Quick chat",
      });
      if (quickChat) {
        fireEvent.click(quickChat);
      }
      const textarea = rendered.getByRole("textbox", {
        name: /Message/,
      }) as HTMLTextAreaElement;
      const user = userEvent.setup({ document: textarea.ownerDocument });
      await user.clear(textarea);
      await user.type(textarea, text);
      await waitFor(
        () => {
          const sendBtn = rendered.getByRole("button", {
            name: "Send",
          }) as HTMLButtonElement;
          expect(sendBtn.disabled).toBe(false);
        },
        { timeout: 2000 },
      );
      const sendBtn = rendered.getByRole("button", {
        name: "Send",
      }) as HTMLButtonElement;
      fireEvent.click(sendBtn);
    }

    test("quick chat calls onSendAuthorizedChat with agentId and text", async () => {
      const sent: Array<{ agentId: string; text: string }> = [];
      serveRoster();
      const { rendered } = renderOverlay(
        async (agentId: string, text: string) => {
          sent.push({ agentId, text });
        },
      );

      await waitForQuickChatEnabled(rendered);

      await submitComposer(rendered, "Hello Bot");

      await waitFor(
        () => {
          expect(sent).toHaveLength(1);
          expect(rendered.container.textContent).toContain(
            "Sent explicitly to General Assistant.",
          );
        },
        { timeout: 4000 },
      );

      expect(sent[0].agentId).toBe("general-assistant");
      expect(sent[0].text).toBe("Hello Bot");

      // Reopening composer confirms draft was cleared after successful send.
      fireEvent.click(rendered.getByRole("button", { name: "Quick chat" }));
      const textareaAfterSend = rendered.getByRole("textbox", {
        name: /Message/,
      }) as HTMLTextAreaElement;
      expect(textareaAfterSend.value).toBe("");
    });

    test("double click while sending stays a single conversation", async () => {
      let releaseSend: () => void = () => {};
      const sendDeferred = new Promise<void>((resolve) => {
        releaseSend = resolve;
      });
      const sent: Array<{ agentId: string; text: string }> = [];

      serveRoster();
      const { rendered } = renderOverlay(
        async (_agentId: string, _text: string) => {
          sent.push({ agentId: "general-assistant", text: "Hello Bot" });
          await sendDeferred;
        },
      );

      await waitForQuickChatEnabled(rendered);

      await submitComposer(rendered, "Hello Bot");

      // While `sending` is true, a second submit must not start another run.
      const form = rendered.container.querySelector("form");
      expect(form).toBeTruthy();
      fireEvent.submit(form as HTMLFormElement);

      await waitFor(
        () => {
          expect(sent).toHaveLength(1);
        },
        { timeout: 4000 },
      );

      releaseSend?.();
      await waitFor(
        () => {
          expect(rendered.container.textContent).toContain(
            "Sent explicitly to General Assistant.",
          );
        },
        { timeout: 4000 },
      );
      expect(sent).toHaveLength(1);
    });

    test("draft is retained when send is rejected", async () => {
      const sent: Array<{ agentId: string; text: string }> = [];

      serveRoster();
      const { rendered } = renderOverlay(
        async (_agentId: string, _text: string) => {
          sent.push({ agentId: "general-assistant", text: "Draft survives" });
          throw new Error("Access denied");
        },
      );

      await waitForQuickChatEnabled(rendered);

      await submitComposer(rendered, "Draft survives");

      // Rejection leaves the draft in the box and shows the error notice.
      await waitFor(
        () => {
          expect(rendered.container.textContent).toContain("Access denied");
        },
        { timeout: 4000 },
      );

      const textarea = rendered.getByRole("textbox", {
        name: /Message/,
      }) as HTMLTextAreaElement;
      expect(textarea.value).toBe("Draft survives");
      expect(sent).toHaveLength(1);
    });

    test("onActiveAgentChange reports the matched authorized Bot id", async () => {
      const changes: Array<string | undefined> = [];
      serveRoster();
      renderOverlay(
        async () => {},
        (id) => changes.push(id),
      );

      await waitFor(() => {
        expect(changes).toContain("general-assistant");
      });
      expect(changes.at(-1)).toBe("general-assistant");
    });
  });
});
