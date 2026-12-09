import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
  within,
} from "@testing-library/react";
import { setUiLanguage } from "@/lib/ui-language";
import { OrganizationPage } from "@/routes/_authed/admin/organization";

beforeAll(() => GlobalRegistrator.register({ url: "http://localhost/" }));
const originalFetch = global.fetch;
const clients: QueryClient[] = [];

afterEach(() => {
  cleanup();
  for (const client of clients.splice(0)) client.clear();
  global.fetch = originalFetch;
  setUiLanguage("en");
});

afterAll(async () => {
  GlobalRegistrator.unregister();
});

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  clients.push(client);

  return render(
    <QueryClientProvider client={client}>
      <OrganizationPage />
    </QueryClientProvider>,
  );
}

function mockFetch(
  handler: (url: string, init?: RequestInit) => Promise<Response>,
) {
  const customFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    return handler(url, init);
  }) as typeof fetch;
  global.fetch = Object.assign(customFetch, {
    preconnect: originalFetch.preconnect,
  });
}

test("renders OrganizationPage with 12 default roles and company name", async () => {
  mockFetch(async (url) => {
    if (url.includes("/api/admin/organization-templates")) {
      return new Response(
        JSON.stringify({
          templates: [
            {
              id: "gangniaga-internal",
              name: { bm: "Operasi Dalaman", en: "Internal" },
            },
            { id: "my-sme", name: { bm: "PKS Malaysia", en: "SME" } },
          ],
          roles: [],
          departments: [],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("/api/agents")) {
      return new Response(JSON.stringify({ agents: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("Not found", { status: 404 });
  });

  const view = renderPage();

  expect(view.getByText("Bot Organization")).toBeTruthy();
  expect(view.getByDisplayValue("GangNiaga Sdn Bhd")).toBeTruthy();
  expect(view.getByDisplayValue("gangniaga-hq")).toBeTruthy();

  // 12 roles exist in the document (English by default)
  expect(view.getByText(/Work Coordinator/i)).toBeTruthy();
  expect(view.getByText(/Finance & Invoicing/i)).toBeTruthy();
  expect(view.getByText(/Knowledge & SOPs/i)).toBeTruthy();
});

test("preview flow calls preview endpoint and renders role breakdown", async () => {
  let previewRequested = false;

  mockFetch(async (url, init) => {
    if (url.includes("/api/admin/organization-templates/preview")) {
      previewRequested = true;
      const body = JSON.parse(init?.body as string);
      return new Response(
        JSON.stringify({
          organizationId: "org-gangniaga-hq-123",
          templateId: body.templateId,
          companyName: body.companyName,
          language: body.language,
          applied: false,
          roles: [
            {
              roleKey: "coordinator",
              botId: "gangniaga-coordinator",
              name: "Lead Coordinator",
              department: "Management",
              state: "created",
              missingCapabilities: ["Selected specialist Bot grants"],
            },
          ],
          departments: [
            {
              departmentKey: "management",
              name: "Management",
              channelId: "channel-mgmt-1",
              state: "created",
            },
          ],
          missingCapabilities: ["Selected specialist Bot grants"],
          delegationGrants: [
            {
              fromBotId: "gangniaga-coordinator",
              toBotId: "gangniaga-finance",
            },
          ],
          auditRecorded: true,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("/api/admin/organization-templates")) {
      return new Response(
        JSON.stringify({ templates: [], roles: [], departments: [] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("/api/agents")) {
      return new Response(JSON.stringify({ agents: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("Not found", { status: 404 });
  });

  const view = renderPage();

  const previewBtn = view.getByRole("button", {
    name: /Generate Organization Preview/i,
  });
  fireEvent.click(previewBtn);

  await waitFor(() => {
    expect(previewRequested).toBe(true);
  });

  await waitFor(() => {
    expect(view.getByText("3. Organization Preview")).toBeTruthy();
    expect(view.getByText("org-gangniaga-hq-123")).toBeTruthy();
    expect(view.getByText("Will Create")).toBeTruthy();
    expect(view.getByText("Selected specialist Bot grants")).toBeTruthy();
  });
});

test("install flow triggers installation and confirms auditRecorded", async () => {
  let installRequested = false;

  mockFetch(async (url, init) => {
    if (url.includes("/api/admin/organization-templates/preview")) {
      const body = JSON.parse(init?.body as string);
      return new Response(
        JSON.stringify({
          organizationId: "org-gangniaga-hq-123",
          templateId: body.templateId,
          companyName: body.companyName,
          language: body.language,
          applied: false,
          roles: [
            {
              roleKey: "coordinator",
              botId: "gangniaga-coordinator",
              name: "Lead Coordinator",
              department: "Management",
              state: "created",
              missingCapabilities: [],
            },
          ],
          departments: [],
          missingCapabilities: [],
          delegationGrants: [],
          auditRecorded: true,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("/api/admin/organization-templates/install")) {
      installRequested = true;
      const body = JSON.parse(init?.body as string);
      return new Response(
        JSON.stringify({
          organizationId: "org-gangniaga-hq-123",
          templateId: body.templateId,
          companyName: body.companyName,
          language: body.language,
          applied: true,
          roles: [
            {
              roleKey: "coordinator",
              botId: "gangniaga-coordinator",
              name: "Lead Coordinator",
              department: "Management",
              state: "created",
              missingCapabilities: [],
            },
          ],
          departments: [],
          missingCapabilities: [],
          delegationGrants: [],
          auditRecorded: true,
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("/api/admin/organization-templates")) {
      return new Response(
        JSON.stringify({ templates: [], roles: [], departments: [] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    if (url.includes("/api/agents")) {
      return new Response(JSON.stringify({ agents: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response("Not found", { status: 404 });
  });

  const view = renderPage();

  // First run preview
  const previewBtn = view.getByRole("button", {
    name: /Generate Organization Preview/i,
  });
  fireEvent.click(previewBtn);

  await waitFor(() => {
    expect(view.getByText("3. Organization Preview")).toBeTruthy();
  });

  // Now Install button is active
  const installBtn = view.getByRole("button", {
    name: /Install Organization Now/i,
  });
  expect(installBtn.hasAttribute("disabled")).toBe(false);
  fireEvent.click(installBtn);

  await waitFor(() => {
    expect(installRequested).toBe(true);
  });

  await waitFor(() => {
    expect(view.getByText("Organization Installed Successfully")).toBeTruthy();
    expect(view.getByText("Audit Recorded")).toBeTruthy();
    expect(view.getByText("Created")).toBeTruthy();
  });
});

test("display language updates organization chrome and does not change Bot operating language", () => {
  mockFetch(async (url) =>
    url.includes("/api/agents")
      ? Response.json({ agents: [] })
      : new Response("Not found", { status: 404 }),
  );
  const view = renderPage();
  act(() => setUiLanguage("bm"));
  expect(view.getByRole("heading", { name: "Organisasi Bot" })).toBeTruthy();
  expect(view.getByText("Ketua Koordinasi")).toBeTruthy();
  const languageGroup = view.getByRole("radiogroup", {
    name: "Bahasa operasi Bot",
  });
  expect(
    (
      within(languageGroup).getByRole("radio", {
        name: "English (EN)",
      }) as HTMLInputElement
    ).checked,
  ).toBe(true);
  fireEvent.click(
    within(languageGroup).getByRole("radio", { name: "Bahasa Melayu (BM)" }),
  );
  act(() => setUiLanguage("en"));
  expect(view.getByRole("heading", { name: "Bot Organization" })).toBeTruthy();
  expect(view.getByText("Work Coordinator")).toBeTruthy();
  expect(
    (
      within(languageGroup).getByRole("radio", {
        name: "Bahasa Melayu (BM)",
      }) as HTMLInputElement
    ).checked,
  ).toBe(true);
});
