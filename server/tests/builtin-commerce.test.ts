import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  COMMERCE_READ_TOOL_NAMES,
  COMMERCE_WRITE_TOOL_NAMES,
  callTool,
  clearCommerceStagingForTests,
  listIsThisCode,
  listNeedsCredential,
  listStagedCommerceForActor,
  listTools,
  reloadCommerceStagingForTests,
} from "../src/plugins/builtin-commerce";

const CONN = {
  url: "builtin://commerce-marketing",
  actorId: "actor_1",
  botId: "bot_1",
};

const originalStagingPath = process.env.COMMERCE_STAGING_PATH;
const originalWorkspaceDir = process.env.WORKSPACE_DIR;
const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "openbot-commerce-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  clearCommerceStagingForTests();
  if (originalStagingPath === undefined) {
    delete process.env.COMMERCE_STAGING_PATH;
  } else {
    process.env.COMMERCE_STAGING_PATH = originalStagingPath;
  }
  if (originalWorkspaceDir === undefined) {
    delete process.env.WORKSPACE_DIR;
  } else {
    process.env.WORKSPACE_DIR = originalWorkspaceDir;
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("builtin-commerce listing and metadata", () => {
  test("uses declaredRead: true on all read tools without legacy readOnly field", async () => {
    expect(listNeedsCredential).toBe(false);
    expect(listIsThisCode).toBe(true);

    const tools = await listTools();
    expect(tools.length).toBe(7);

    const readTools = tools.filter((t) => t.effect === "read");
    const writeTools = tools.filter((t) => t.effect === "write");

    expect(readTools.map((t) => t.name)).toEqual([...COMMERCE_READ_TOOL_NAMES]);
    expect(writeTools.map((t) => t.name)).toEqual([
      ...COMMERCE_WRITE_TOOL_NAMES,
    ]);

    for (const t of readTools) {
      expect(t.declaredRead).toBe(true);
      expect("readOnly" in t).toBe(false);
    }
    for (const t of writeTools) {
      expect(t.destructive).toBe(false);
      expect("readOnly" in t).toBe(false);
    }
  });
});

describe("builtin-commerce analytics and UTM/RFM tools", () => {
  test("commerce_analyze_margin computes unit economics and break-even ROAS", async () => {
    const res = await callTool(CONN, "commerce_analyze_margin", {
      sellingPrice: 100,
      cogs: 40,
      shippingCost: 5,
      platformFeePct: 8,
      paymentFeePct: 2,
      adSpendPerUnit: 15,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.currency).toBe("MYR");
    expect(parsed.grossProfit).toBe(60);
    expect(parsed.feeDeductions).toBe(10);
    expect(parsed.netProfit).toBe(30);
    expect(parsed.netMarginPct).toBe(30);
    expect(parsed.breakEvenRoas).toBe(2.22);
  });

  test("commerce_calculate_roas evaluates campaign funnel bottleneck", async () => {
    const res = await callTool(CONN, "commerce_calculate_roas", {
      adSpend: 500,
      revenue: 2500,
      conversions: 25,
      clicks: 1000,
      impressions: 50000,
      grossMarginPct: 50,
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.roas).toBe(5);
    expect(parsed.cpa).toBe(20);
    expect(parsed.aov).toBe(100);
    expect(parsed.ctrPct).toBe(2);
    expect(parsed.cvrPct).toBe(2.5);
    expect(parsed.contributionProfit).toBe(750);
    expect(parsed.bottleneck).toBe("healthy-scale");
  });

  test("commerce_audit_utm normalizes params and flags missing required UTMs", async () => {
    const res = await callTool(CONN, "commerce_audit_utm", {
      url: "https://gangniaga.my/promo",
      utmSource: "TikTok Ads",
      utmMedium: "Paid Social",
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.utm.utm_source).toBe("tiktok_ads");
    expect(parsed.utm.utm_medium).toBe("paid_social");
    expect(parsed.valid).toBe(false);
    expect(parsed.warnings).toContain(
      "Missing required parameter: utm_campaign",
    );
  });

  test("commerce_segment_rfm groups customers into lifecycle tiers", async () => {
    const res = await callTool(CONN, "commerce_segment_rfm", {
      customers: [
        { customerId: "c1", recencyDays: 10, frequency: 5, monetary: 500 },
        { customerId: "c2", recencyDays: 45, frequency: 2, monetary: 200 },
        { customerId: "c3", recencyDays: 90, frequency: 1, monetary: 100 },
        { customerId: "c4", recencyDays: 180, frequency: 1, monetary: 50 },
      ],
    });
    expect(res.isError).toBe(false);
    const parsed = JSON.parse(res.text);
    expect(parsed.count).toBe(4);
    expect(parsed.totalMonetary).toBe(850);
    expect(parsed.tiers.champions.ids).toEqual(["c1"]);
    expect(parsed.tiers.loyal.ids).toEqual(["c2"]);
    expect(parsed.tiers.atRisk.ids).toEqual(["c3"]);
    expect(parsed.tiers.hibernating.ids).toEqual(["c4"]);
  });
});

describe("commerce_list_staged & staging persistence", () => {
  test("stages pricing rules and campaign briefs and reads them via commerce_list_staged", async () => {
    delete process.env.COMMERCE_STAGING_PATH;
    delete process.env.WORKSPACE_DIR;

    const priceRes = await callTool(CONN, "commerce_stage_pricing_rule", {
      sku: "SKU-MY-01",
      basePrice: 120,
      cogs: 50,
      discountPct: 15,
      minMarginFloorPct: 20,
      channel: "shopee",
    });
    expect(priceRes.isError).toBe(false);

    const campRes = await callTool(CONN, "commerce_stage_campaign_brief", {
      campaignName: "Merdeka Flash Sale",
      channel: "tiktok-shop",
      objective: "conversions",
      dailyBudget: 300,
      offerSummary: "15% off starter bundle",
      targetUrl: "https://gangniaga.my/merdeka",
      cta: "Buy Now",
    });
    expect(campRes.isError).toBe(false);

    const listAll = await callTool(CONN, "commerce_list_staged", {});
    expect(listAll.isError).toBe(false);
    const allJson = JSON.parse(listAll.text);
    expect(allJson.counts.pricingRules).toBe(1);
    expect(allJson.counts.campaigns).toBe(1);
    expect(allJson.pricingRules[0].sku).toBe("SKU-MY-01");
    expect(allJson.campaigns[0].campaignName).toBe("Merdeka Flash Sale");

    const onlyPricing = await callTool(CONN, "commerce_list_staged", {
      kind: "pricing_rules",
    });
    const pricingJson = JSON.parse(onlyPricing.text);
    expect(pricingJson.counts.pricingRules).toBe(1);
    expect(pricingJson.counts.campaigns).toBe(0);

    // Other actors cannot see this actor's staged drafts.
    const otherActor = await callTool(
      { url: CONN.url, actorId: "actor_other", botId: "bot_1" },
      "commerce_list_staged",
      {},
    );
    expect(JSON.parse(otherActor.text).counts).toEqual({
      pricingRules: 0,
      campaigns: 0,
    });
  });

  test("persists staged items to COMMERCE_STAGING_PATH across simulated restarts", async () => {
    const dir = makeTempDir();
    const stagingFile = join(dir, "staging.json");
    process.env.COMMERCE_STAGING_PATH = stagingFile;

    await callTool(CONN, "commerce_stage_pricing_rule", {
      sku: "SKU-PERSIST",
      basePrice: 100,
      cogs: 40,
      discountPct: 10,
      minMarginFloorPct: 20,
    });
    expect(existsSync(stagingFile)).toBe(true);

    // Simulate process restart by clearing in-memory maps and reloading from disk.
    reloadCommerceStagingForTests();

    const staged = listStagedCommerceForActor(CONN.actorId, CONN.botId);
    expect(staged.pricingRules.length).toBe(1);
    expect(staged.pricingRules[0]!.sku).toBe("SKU-PERSIST");

    const listed = await callTool(CONN, "commerce_list_staged", {});
    expect(JSON.parse(listed.text).pricingRules[0].sku).toBe("SKU-PERSIST");
  });

  test("persists to WORKSPACE_DIR/.openbot-commerce-staging.json and handles corrupt files gracefully", async () => {
    const dir = makeTempDir();
    delete process.env.COMMERCE_STAGING_PATH;
    process.env.WORKSPACE_DIR = dir;

    const corruptPath = join(dir, ".openbot-commerce-staging.json");
    writeFileSync(corruptPath, "{not-valid-json", "utf8");

    // Should not crash when reading corrupt staging file.
    reloadCommerceStagingForTests();
    expect(listStagedCommerceForActor(CONN.actorId, CONN.botId)).toEqual({
      pricingRules: [],
      campaigns: [],
    });

    await callTool(CONN, "commerce_stage_campaign_brief", {
      campaignName: "Raya Bundle",
      channel: "meta",
      objective: "leads",
      dailyBudget: 150,
      offerSummary: "Free onboarding",
      targetUrl: "https://gangniaga.my/raya",
      cta: "Book Demo",
    });

    reloadCommerceStagingForTests();
    expect(
      listStagedCommerceForActor(CONN.actorId, CONN.botId).campaigns[0]!
        .campaignName,
    ).toBe("Raya Bundle");
  });
});
