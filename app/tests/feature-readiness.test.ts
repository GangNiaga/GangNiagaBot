import { afterEach, expect, test } from "bun:test";
import { fetchFeatureReadiness } from "@/lib/admin/feature-readiness";

const originalFetch = global.fetch;
afterEach(() => {
  global.fetch = originalFetch;
});

test("fetchFeatureReadiness derives 15 core items truthfully from checklist and live GET endpoints", async () => {
  global.fetch = Object.assign(
    async (url: string | URL | Request) => {
      const u = typeof url === "string" ? url : url.toString();

      if (u.includes("/api/setup")) {
        return Response.json({
          checklist: {
            rows: [
              {
                id: "intelligence",
                status: "ready",
                ready: true,
                detail: "Intelligence connected",
              },
              {
                id: "model",
                status: "not_checked",
                ready: false,
                detail: "Model key not verified yet",
              },
              {
                id: "computer",
                status: "ready",
                ready: true,
                detail: "Computer ready",
              },
              {
                id: "apps",
                status: "needs_setup",
                ready: false,
                detail: "Need Composio",
              },
            ],
          },
        });
      }

      if (u.includes("/api/admin/status")) {
        return Response.json({ status: "ok" });
      }
      if (u.includes("/api/computers/fleet")) {
        return Response.json({
          isolation: "shared",
          computers: [{ computer: "bot-1", running: true }],
        });
      }
      if (u.includes("/api/admin/credentials")) {
        return Response.json({ credentials: [{ id: "cred-1" }] });
      }
      if (u.includes("/api/computers/policy")) {
        return Response.json({ mode: "dry-run", deny: [], allow: [] });
      }
      if (u.includes("/api/approvals")) {
        return Response.json({ enabled: true, requests: [] });
      }
      if (u.includes("/api/plugins")) {
        return Response.json({
          servers: [{ id: "p1", title: "Drive" }],
          skills: [{ id: "s1" }],
        });
      }
      if (u.includes("/api/admin/learning/overview")) {
        return Response.json({
          overview: {
            configuration: "configured",
            pendingThreadCount: 2,
            latestRunStatus: "succeeded",
          },
        });
      }
      if (u.includes("/api/proactive/settings")) {
        return Response.json({ allowed: true, settings: [] });
      }
      if (u.includes("/api/components")) {
        return Response.json([{ name: "summary", published: true }]);
      }
      if (u.includes("/api/admin/people")) {
        return Response.json({ people: [{ id: "u1" }] });
      }
      if (u.includes("/api/admin/identity-providers")) {
        return Response.json({ providers: [] });
      }
      if (u.includes("/api/admin/organization-templates")) {
        return Response.json({
          templates: [{ id: "gangniaga-internal" }, { id: "my-sme" }],
          roles: [],
          departments: [],
        });
      }
      if (u.includes("/api/admin/audit-events")) {
        return Response.json({ events: [] });
      }

      return new Response("Not found", { status: 404 });
    },
    { preconnect: originalFetch.preconnect },
  );

  const report = await fetchFeatureReadiness();

  expect(report.items.length).toBe(15);
  expect(report.counts.total).toBe(15);
  expect(
    report.counts.ready +
      report.counts.needsSetup +
      report.counts.unavailable +
      report.counts.loading,
  ).toBe(15);

  expect(report.items.find((i) => i.id === "overview")?.status).toBe("ready");
  expect(report.items.find((i) => i.id === "organization")?.status).toBe(
    "ready",
  );
  expect(report.items.find((i) => i.id === "computers")?.status).toBe("ready");
  expect(report.items.find((i) => i.id === "credentials")?.status).toBe(
    "ready",
  );
  expect(report.items.find((i) => i.id === "boundaries")?.status).toBe(
    "needs_setup",
  );
  expect(report.items.find((i) => i.id === "providers")?.status).toBe(
    "needs_setup",
  );
  expect(report.items.find((i) => i.id === "providers")?.detail).toContain(
    "Not yet verified",
  );
  expect(report.items.find((i) => i.id === "learning")?.status).toBe("ready");
  expect(report.items.find((i) => i.id === "identity_providers")?.status).toBe(
    "needs_setup",
  );
});

test("fetchFeatureReadiness maps HTTP and network failures strictly to unavailable", async () => {
  global.fetch = Object.assign(
    async () => {
      throw new Error("Network timeout or connection refused");
    },
    { preconnect: originalFetch.preconnect },
  );

  const networkReport = await fetchFeatureReadiness();

  expect(networkReport.items).toHaveLength(15);
  expect(networkReport.counts.unavailable).toBe(15);
  expect(networkReport.counts.ready).toBe(0);
  expect(networkReport.counts.needsSetup).toBe(0);
  for (const item of networkReport.items) {
    expect(item.status).toBe("unavailable");
  }

  global.fetch = Object.assign(
    async () => new Response("Service unavailable", { status: 503 }),
    { preconnect: originalFetch.preconnect },
  );

  const httpErrorReport = await fetchFeatureReadiness();
  expect(httpErrorReport.counts.unavailable).toBe(15);
  expect(httpErrorReport.counts.ready).toBe(0);
  expect(httpErrorReport.counts.needsSetup).toBe(0);
});
