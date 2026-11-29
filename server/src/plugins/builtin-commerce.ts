import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { cutAtCodeUnits } from "../channels/text";
import { type ListedTool, MAX_RESULT_CHARS, type McpCallResult } from "./mcp";

/**
 * First-party in-process transport for e-commerce & marketing intelligence tools.
 *
 * Follows the exact same VendorTransport contract as `builtin-routines.ts`:
 * no external server is dialled, actor attribution (`connection.actorId` & `connection.botId`) is
 * required for every execution, and staging/write actions are explicitly enumerated so the
 * catalogue's approval policy governs them automatically.
 */

export const listNeedsCredential = false;
export const listIsThisCode = true;

type Connection = {
  url: string;
  token?: string;
  actorId?: string;
  botId?: string;
  threadId?: string;
};

type StagedPricingRule = {
  id: string;
  sku: string;
  channel: string;
  currency: string;
  basePrice: number;
  cogs: number;
  discountPct: number;
  finalPrice: number;
  netMarginPct: number;
  minMarginFloorPct: number;
  stagedAt: string;
};

type StagedCampaignBrief = {
  id: string;
  campaignName: string;
  channel: string;
  objective: string;
  dailyBudget: number;
  currency: string;
  offerSummary: string;
  targetUrl: string;
  cta: string;
  stagedAt: string;
};

const MAX_STAGED_PER_ACTOR = 50;
const STAGING_FILENAME = ".openbot-commerce-staging.json";
const stagedPricingByScope = new Map<string, StagedPricingRule[]>();
const stagedCampaignsByScope = new Map<string, StagedCampaignBrief[]>();
let loadedFromPath: string | null = null;

function resolveStagingFilePath(): string | null {
  const explicit = process.env.COMMERCE_STAGING_PATH?.trim();
  if (explicit) return resolve(explicit);
  const workspaceDir = process.env.WORKSPACE_DIR?.trim();
  if (workspaceDir) return join(resolve(workspaceDir), STAGING_FILENAME);
  return null;
}

function hydrateScopeMap<T>(target: Map<string, T[]>, raw: unknown): void {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
  for (const [scope, entries] of Object.entries(
    raw as Record<string, unknown>,
  )) {
    if (!Array.isArray(entries)) continue;
    const bounded = entries
      .filter((item): item is T => Boolean(item) && typeof item === "object")
      .slice(-MAX_STAGED_PER_ACTOR);
    if (bounded.length > 0) {
      target.set(scope, bounded);
    }
  }
}

function ensureLoadedFromDisk(): void {
  const filePath = resolveStagingFilePath();
  if (!filePath) {
    loadedFromPath = null;
    return;
  }
  if (loadedFromPath === filePath) return;

  loadedFromPath = filePath;
  stagedPricingByScope.clear();
  stagedCampaignsByScope.clear();

  if (!existsSync(filePath)) return;
  try {
    const raw = readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw) as {
      pricingByScope?: unknown;
      campaignsByScope?: unknown;
    };
    if (parsed && typeof parsed === "object") {
      hydrateScopeMap(stagedPricingByScope, parsed.pricingByScope);
      hydrateScopeMap(stagedCampaignsByScope, parsed.campaignsByScope);
    }
  } catch {
    // Graceful fallback to in-memory state when staging file is unreadable or corrupt.
  }
}

function persistStagingToDisk(): void {
  const filePath = resolveStagingFilePath();
  if (!filePath) return;
  try {
    mkdirSync(dirname(filePath), { recursive: true });
    const payload = JSON.stringify(
      {
        version: 1,
        pricingByScope: Object.fromEntries(stagedPricingByScope.entries()),
        campaignsByScope: Object.fromEntries(stagedCampaignsByScope.entries()),
      },
      null,
      2,
    );
    const tmpPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
    try {
      writeFileSync(tmpPath, payload, "utf8");
      renameSync(tmpPath, filePath);
    } catch {
      try {
        unlinkSync(tmpPath);
      } catch {
        // ignore cleanup error
      }
      writeFileSync(filePath, payload, "utf8");
    }
  } catch {
    // Graceful fallback to in-memory staging if disk persistence fails.
  }
}

function pushBounded<T>(store: Map<string, T[]>, scope: string, item: T): void {
  const list = store.get(scope) ?? [];
  if (list.length >= MAX_STAGED_PER_ACTOR) {
    list.shift();
  }
  list.push(item);
  store.set(scope, list);
}

export function clearCommerceStagingForTests(): void {
  stagedPricingByScope.clear();
  stagedCampaignsByScope.clear();
  loadedFromPath = null;
  const filePath = resolveStagingFilePath();
  if (filePath && existsSync(filePath)) {
    try {
      unlinkSync(filePath);
    } catch {
      // ignore cleanup error in tests
    }
  }
}

/**
 * Clears only the in-memory maps and reloads from the configured staging file,
 * simulating a process restart in tests.
 */
export function reloadCommerceStagingForTests(): void {
  stagedPricingByScope.clear();
  stagedCampaignsByScope.clear();
  loadedFromPath = null;
  ensureLoadedFromDisk();
}

export function listStagedCommerceForActor(
  actorId: string,
  botId: string,
): {
  pricingRules: readonly StagedPricingRule[];
  campaigns: readonly StagedCampaignBrief[];
} {
  ensureLoadedFromDisk();
  const scope = `${actorId}:${botId}`;
  return {
    pricingRules: [...(stagedPricingByScope.get(scope) ?? [])],
    campaigns: [...(stagedCampaignsByScope.get(scope) ?? [])],
  };
}

export const COMMERCE_READ_TOOL_NAMES = Object.freeze([
  "commerce_analyze_margin",
  "commerce_calculate_roas",
  "commerce_audit_utm",
  "commerce_segment_rfm",
  "commerce_list_staged",
] as const);

export const COMMERCE_WRITE_TOOL_NAMES = Object.freeze([
  "commerce_stage_pricing_rule",
  "commerce_stage_campaign_brief",
] as const);

const TOOLS = Object.freeze([
  {
    name: "commerce_analyze_margin",
    description:
      "Compute unit economics for an SKU: gross profit, fee deductions (platform, payment, tax, shipping, ad spend), net margin %, and break-even ROAS.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        sellingPrice: { type: "number", description: "Unit selling price." },
        cogs: { type: "number", description: "Cost of goods sold per unit." },
        shippingCost: {
          type: "number",
          description: "Seller-borne shipping per unit (default 0).",
        },
        platformFeePct: {
          type: "number",
          description: "Marketplace fee percentage, e.g. 8 for 8% (default 0).",
        },
        paymentFeePct: {
          type: "number",
          description: "Payment gateway fee percentage (default 0).",
        },
        taxPct: {
          type: "number",
          description:
            "Sales/SST tax percentage included in price (default 0).",
        },
        adSpendPerUnit: {
          type: "number",
          description: "Target acquisition cost per unit (default 0).",
        },
        currency: {
          type: "string",
          description: "ISO currency code (default MYR).",
        },
      },
      required: ["sellingPrice", "cogs"],
    },
  },
  {
    name: "commerce_calculate_roas",
    description:
      "Evaluate ad campaign funnel metrics (ROAS, CPA, AOV, CTR, CVR, contribution profit) and identify the primary conversion bottleneck.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        adSpend: { type: "number", description: "Total campaign spend." },
        revenue: { type: "number", description: "Attributed gross revenue." },
        conversions: {
          type: "number",
          description: "Completed orders / conversions.",
        },
        clicks: { type: "number", description: "Total ad clicks (optional)." },
        impressions: {
          type: "number",
          description: "Total ad impressions (optional).",
        },
        grossMarginPct: {
          type: "number",
          description: "Product gross margin % before ads (optional, e.g. 45).",
        },
        currency: {
          type: "string",
          description: "ISO currency code (default MYR).",
        },
      },
      required: ["adSpend", "revenue", "conversions"],
    },
  },
  {
    name: "commerce_audit_utm",
    description:
      "Validate a marketing destination URL and normalize UTM tracking parameters (utm_source, utm_medium, utm_campaign, utm_content, utm_term).",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "Landing page URL (http/https)." },
        utmSource: {
          type: "string",
          description: "Override or verify utm_source.",
        },
        utmMedium: {
          type: "string",
          description: "Override or verify utm_medium.",
        },
        utmCampaign: {
          type: "string",
          description: "Override or verify utm_campaign.",
        },
        utmContent: { type: "string", description: "Optional utm_content." },
        utmTerm: { type: "string", description: "Optional utm_term." },
      },
      required: ["url"],
    },
  },
  {
    name: "commerce_segment_rfm",
    description:
      "Segment up to 100 customer purchase records by Recency, Frequency, and Monetary value into actionable lifecycle tiers.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        customers: {
          type: "array",
          description: "Array of customer summaries.",
          items: {
            type: "object",
            properties: {
              customerId: { type: "string" },
              recencyDays: { type: "number" },
              frequency: { type: "number" },
              monetary: { type: "number" },
            },
            required: ["customerId", "recencyDays", "frequency", "monetary"],
          },
        },
        currency: {
          type: "string",
          description: "ISO currency code (default MYR).",
        },
      },
      required: ["customers"],
    },
  },
  {
    name: "commerce_list_staged",
    description:
      "List staged pricing rules and marketing campaign briefs awaiting human approval for the current actor and bot.",
    effect: "read",
    declaredRead: true,
    inputSchema: {
      type: "object",
      properties: {
        kind: {
          type: "string",
          enum: ["all", "pricing_rules", "campaigns"],
          description: "Filter staged drafts by kind (default all).",
        },
      },
    },
  },
  {
    name: "commerce_stage_pricing_rule",
    description:
      "Validate a promotional SKU discount against a minimum net-margin guardrail and stage the pricing draft for human approval.",
    effect: "write",
    destructive: false,
    inputSchema: {
      type: "object",
      properties: {
        sku: { type: "string", description: "Product SKU identifier." },
        basePrice: { type: "number", description: "Current list price." },
        cogs: { type: "number", description: "Cost of goods sold." },
        discountPct: {
          type: "number",
          description: "Proposed discount percentage (0-90).",
        },
        minMarginFloorPct: {
          type: "number",
          description:
            "Required minimum net margin % after discount (default 15).",
        },
        channel: {
          type: "string",
          description: "Sales channel (e.g. shopee, tiktok-shop, web).",
        },
        currency: {
          type: "string",
          description: "ISO currency code (default MYR).",
        },
      },
      required: ["sku", "basePrice", "cogs", "discountPct"],
    },
  },
  {
    name: "commerce_stage_campaign_brief",
    description:
      "Stage a structured marketing campaign rollout brief with channel, objective, daily budget, landing URL, and CTA for approval.",
    effect: "write",
    destructive: false,
    inputSchema: {
      type: "object",
      properties: {
        campaignName: { type: "string" },
        channel: { type: "string" },
        objective: { type: "string" },
        dailyBudget: { type: "number" },
        offerSummary: { type: "string" },
        targetUrl: { type: "string" },
        cta: { type: "string" },
        currency: {
          type: "string",
          description: "ISO currency code (default MYR).",
        },
      },
      required: [
        "campaignName",
        "channel",
        "objective",
        "dailyBudget",
        "offerSummary",
        "targetUrl",
        "cta",
      ],
    },
  },
] satisfies readonly ListedTool[]);

export async function listTools(): Promise<ListedTool[]> {
  return TOOLS.map((tool) => ({ ...tool }));
}

function asResult(text: string): McpCallResult {
  if (text.length <= MAX_RESULT_CHARS) {
    return { text, isError: false, truncated: false };
  }
  return {
    text: `${cutAtCodeUnits(text, MAX_RESULT_CHARS)}\n\n[truncated: the tool returned ${text.length} characters]`,
    isError: false,
    truncated: true,
  };
}

function failure(message: string): McpCallResult {
  return { text: message, isError: true, truncated: false };
}

function finiteNumber(
  args: Record<string, unknown>,
  key: string,
  fallback?: number,
): number | undefined {
  const raw = args[key];
  if (raw === undefined || raw === null) return fallback;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : undefined;
}

function nonEmptyString(
  args: Record<string, unknown>,
  key: string,
): string | undefined {
  const raw = args[key];
  return typeof raw === "string" && raw.trim() !== "" ? raw.trim() : undefined;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function callTool(
  connection: Connection,
  toolName: string,
  args: Record<string, unknown>,
): Promise<McpCallResult> {
  const actorId = connection.actorId?.trim();
  if (!actorId) {
    return failure(
      "Commerce & Marketing actions require an authenticated actor attribution.",
    );
  }
  const botId = connection.botId?.trim();
  if (!botId) {
    return failure("Commerce & Marketing actions require a Bot attribution.");
  }
  const scope = `${actorId}:${botId}`;

  if (toolName === "commerce_analyze_margin") {
    const sellingPrice = finiteNumber(args, "sellingPrice");
    const cogs = finiteNumber(args, "cogs");
    if (sellingPrice === undefined || sellingPrice <= 0) {
      return failure("sellingPrice must be a positive finite number.");
    }
    if (cogs === undefined || cogs < 0) {
      return failure("cogs must be a non-negative finite number.");
    }
    const shippingCost = Math.max(
      0,
      finiteNumber(args, "shippingCost", 0) ?? 0,
    );
    const platformFeePct = Math.max(
      0,
      finiteNumber(args, "platformFeePct", 0) ?? 0,
    );
    const paymentFeePct = Math.max(
      0,
      finiteNumber(args, "paymentFeePct", 0) ?? 0,
    );
    const taxPct = Math.max(0, finiteNumber(args, "taxPct", 0) ?? 0);
    const adSpendPerUnit = Math.max(
      0,
      finiteNumber(args, "adSpendPerUnit", 0) ?? 0,
    );
    const currency = (nonEmptyString(args, "currency") ?? "MYR").toUpperCase();

    const feeTotal =
      sellingPrice * ((platformFeePct + paymentFeePct + taxPct) / 100);
    const grossProfit = sellingPrice - cogs;
    const preAdProfit = grossProfit - shippingCost - feeTotal;
    const netProfit = preAdProfit - adSpendPerUnit;
    const netMarginPct = (netProfit / sellingPrice) * 100;
    const breakEvenRoas = preAdProfit > 0 ? sellingPrice / preAdProfit : null;

    return asResult(
      JSON.stringify(
        {
          currency,
          sellingPrice: round2(sellingPrice),
          cogs: round2(cogs),
          shippingCost: round2(shippingCost),
          feeDeductions: round2(feeTotal),
          adSpendPerUnit: round2(adSpendPerUnit),
          grossProfit: round2(grossProfit),
          netProfit: round2(netProfit),
          netMarginPct: round2(netMarginPct),
          breakEvenRoas: breakEvenRoas !== null ? round2(breakEvenRoas) : null,
        },
        null,
        2,
      ),
    );
  }

  if (toolName === "commerce_calculate_roas") {
    const adSpend = finiteNumber(args, "adSpend");
    const revenue = finiteNumber(args, "revenue");
    const conversions = finiteNumber(args, "conversions");
    if (adSpend === undefined || adSpend <= 0) {
      return failure("adSpend must be greater than 0.");
    }
    if (revenue === undefined || revenue < 0) {
      return failure("revenue must be a non-negative finite number.");
    }
    if (conversions === undefined || conversions < 0) {
      return failure("conversions must be a non-negative finite number.");
    }
    const clicks = finiteNumber(args, "clicks");
    const impressions = finiteNumber(args, "impressions");
    const grossMarginPct = finiteNumber(args, "grossMarginPct");
    const currency = (nonEmptyString(args, "currency") ?? "MYR").toUpperCase();

    const roas = revenue / adSpend;
    const cpa = conversions > 0 ? adSpend / conversions : null;
    const aov = conversions > 0 ? revenue / conversions : null;
    const ctrPct =
      clicks !== undefined && impressions !== undefined && impressions > 0
        ? (clicks / impressions) * 100
        : null;
    const cvrPct =
      clicks !== undefined && clicks > 0 ? (conversions / clicks) * 100 : null;
    const contributionProfit =
      grossMarginPct !== undefined
        ? revenue * (grossMarginPct / 100) - adSpend
        : null;

    let bottleneck = "healthy-scale";
    if (ctrPct !== null && ctrPct < 1.0) {
      bottleneck = "creative-ctr-low";
    } else if (cvrPct !== null && cvrPct < 1.5) {
      bottleneck = "landing-page-cvr-low";
    } else if (roas < 2.0) {
      bottleneck = "unit-economics-or-targeting";
    }

    return asResult(
      JSON.stringify(
        {
          currency,
          roas: round2(roas),
          cpa: cpa !== null ? round2(cpa) : null,
          aov: aov !== null ? round2(aov) : null,
          ctrPct: ctrPct !== null ? round2(ctrPct) : null,
          cvrPct: cvrPct !== null ? round2(cvrPct) : null,
          contributionProfit:
            contributionProfit !== null ? round2(contributionProfit) : null,
          bottleneck,
        },
        null,
        2,
      ),
    );
  }

  if (toolName === "commerce_audit_utm") {
    const rawUrl = nonEmptyString(args, "url");
    if (!rawUrl) return failure("url is required.");
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return failure("url is not a valid URL.");
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return failure("url must use http or https.");
    }

    const keys = [
      ["utm_source", nonEmptyString(args, "utmSource")],
      ["utm_medium", nonEmptyString(args, "utmMedium")],
      ["utm_campaign", nonEmptyString(args, "utmCampaign")],
      ["utm_content", nonEmptyString(args, "utmContent")],
      ["utm_term", nonEmptyString(args, "utmTerm")],
    ] as const;

    const warnings: string[] = [];
    for (const [param, override] of keys) {
      const val = override ?? parsed.searchParams.get(param) ?? undefined;
      if (val) {
        const normalized = val.trim().toLowerCase().replace(/\s+/g, "_");
        if (normalized !== val) {
          warnings.push(`Normalized ${param} to lowercase/underscores.`);
        }
        parsed.searchParams.set(param, normalized);
      }
    }

    for (const requiredParam of ["utm_source", "utm_medium", "utm_campaign"]) {
      if (!parsed.searchParams.get(requiredParam)) {
        warnings.push(`Missing required parameter: ${requiredParam}`);
      }
    }

    return asResult(
      JSON.stringify(
        {
          normalizedUrl: parsed.toString(),
          utm: {
            utm_source: parsed.searchParams.get("utm_source"),
            utm_medium: parsed.searchParams.get("utm_medium"),
            utm_campaign: parsed.searchParams.get("utm_campaign"),
            utm_content: parsed.searchParams.get("utm_content"),
            utm_term: parsed.searchParams.get("utm_term"),
          },
          valid: !warnings.some((w) => w.startsWith("Missing required")),
          warnings,
        },
        null,
        2,
      ),
    );
  }

  if (toolName === "commerce_segment_rfm") {
    if (!Array.isArray(args.customers) || args.customers.length === 0) {
      return failure("customers must be a non-empty array.");
    }
    if (args.customers.length > 100) {
      return failure("customers array supports at most 100 records per call.");
    }
    const currency = (nonEmptyString(args, "currency") ?? "MYR").toUpperCase();
    const tiers = {
      champions: [] as string[],
      loyal: [] as string[],
      atRisk: [] as string[],
      hibernating: [] as string[],
    };
    let totalSpend = 0;

    for (const entry of args.customers) {
      if (!entry || typeof entry !== "object") {
        return failure("Each customer record must be an object.");
      }
      const record = entry as Record<string, unknown>;
      const customerId = nonEmptyString(record, "customerId");
      const recencyDays = finiteNumber(record, "recencyDays");
      const frequency = finiteNumber(record, "frequency");
      const monetary = finiteNumber(record, "monetary");
      if (
        !customerId ||
        recencyDays === undefined ||
        recencyDays < 0 ||
        frequency === undefined ||
        frequency < 0 ||
        monetary === undefined ||
        monetary < 0
      ) {
        return failure(
          "Every customer record requires customerId and non-negative recencyDays, frequency, and monetary.",
        );
      }
      totalSpend += monetary;
      if (recencyDays <= 30 && frequency >= 4) {
        tiers.champions.push(customerId);
      } else if (recencyDays <= 60 && frequency >= 2) {
        tiers.loyal.push(customerId);
      } else if (recencyDays <= 120) {
        tiers.atRisk.push(customerId);
      } else {
        tiers.hibernating.push(customerId);
      }
    }

    return asResult(
      JSON.stringify(
        {
          currency,
          count: args.customers.length,
          totalMonetary: round2(totalSpend),
          tiers: {
            champions: { count: tiers.champions.length, ids: tiers.champions },
            loyal: { count: tiers.loyal.length, ids: tiers.loyal },
            atRisk: { count: tiers.atRisk.length, ids: tiers.atRisk },
            hibernating: {
              count: tiers.hibernating.length,
              ids: tiers.hibernating,
            },
          },
        },
        null,
        2,
      ),
    );
  }

  if (toolName === "commerce_list_staged") {
    const kind = nonEmptyString(args, "kind") ?? "all";
    if (kind !== "all" && kind !== "pricing_rules" && kind !== "campaigns") {
      return failure("kind must be one of: all, pricing_rules, campaigns.");
    }
    const staged = listStagedCommerceForActor(actorId, botId);
    const pricingRules = kind === "campaigns" ? [] : staged.pricingRules;
    const campaigns = kind === "pricing_rules" ? [] : staged.campaigns;
    return asResult(
      JSON.stringify(
        {
          actorId,
          botId,
          counts: {
            pricingRules: pricingRules.length,
            campaigns: campaigns.length,
          },
          pricingRules,
          campaigns,
        },
        null,
        2,
      ),
    );
  }

  if (toolName === "commerce_stage_pricing_rule") {
    const sku = nonEmptyString(args, "sku");
    const basePrice = finiteNumber(args, "basePrice");
    const cogs = finiteNumber(args, "cogs");
    const discountPct = finiteNumber(args, "discountPct");
    const minMarginFloorPct = finiteNumber(args, "minMarginFloorPct", 15) ?? 15;
    const channel = nonEmptyString(args, "channel") ?? "default";
    const currency = (nonEmptyString(args, "currency") ?? "MYR").toUpperCase();

    if (!sku) return failure("sku is required.");
    if (basePrice === undefined || basePrice <= 0) {
      return failure("basePrice must be greater than 0.");
    }
    if (cogs === undefined || cogs < 0) {
      return failure("cogs must be non-negative.");
    }
    if (discountPct === undefined || discountPct < 0 || discountPct > 90) {
      return failure("discountPct must be between 0 and 90.");
    }

    const finalPrice = round2(basePrice * (1 - discountPct / 100));
    const netMarginPct =
      finalPrice > 0 ? round2(((finalPrice - cogs) / finalPrice) * 100) : -100;

    if (netMarginPct < minMarginFloorPct) {
      return failure(
        `Pricing guardrail refused discount on ${sku}: post-discount margin ${netMarginPct}% falls below minimum floor ${minMarginFloorPct}%.`,
      );
    }

    const draft: StagedPricingRule = {
      id: `price_${crypto.randomUUID()}`,
      sku,
      channel,
      currency,
      basePrice: round2(basePrice),
      cogs: round2(cogs),
      discountPct: round2(discountPct),
      finalPrice,
      netMarginPct,
      minMarginFloorPct: round2(minMarginFloorPct),
      stagedAt: new Date().toISOString(),
    };
    ensureLoadedFromDisk();
    pushBounded(stagedPricingByScope, scope, draft);
    persistStagingToDisk();

    return asResult(JSON.stringify({ status: "staged", draft }, null, 2));
  }

  if (toolName === "commerce_stage_campaign_brief") {
    const campaignName = nonEmptyString(args, "campaignName");
    const channel = nonEmptyString(args, "channel");
    const objective = nonEmptyString(args, "objective");
    const dailyBudget = finiteNumber(args, "dailyBudget");
    const offerSummary = nonEmptyString(args, "offerSummary");
    const targetUrl = nonEmptyString(args, "targetUrl");
    const cta = nonEmptyString(args, "cta");
    const currency = (nonEmptyString(args, "currency") ?? "MYR").toUpperCase();

    if (
      !campaignName ||
      !channel ||
      !objective ||
      !offerSummary ||
      !targetUrl ||
      !cta
    ) {
      return failure(
        "campaignName, channel, objective, offerSummary, targetUrl, and cta are all required.",
      );
    }
    if (dailyBudget === undefined || dailyBudget <= 0) {
      return failure("dailyBudget must be greater than 0.");
    }
    let parsedTarget: URL;
    try {
      parsedTarget = new URL(targetUrl);
    } catch {
      return failure("targetUrl must be a valid URL.");
    }
    if (
      parsedTarget.protocol !== "https:" &&
      parsedTarget.protocol !== "http:"
    ) {
      return failure("targetUrl must use http or https.");
    }

    const draft: StagedCampaignBrief = {
      id: `camp_${crypto.randomUUID()}`,
      campaignName,
      channel,
      objective,
      dailyBudget: round2(dailyBudget),
      currency,
      offerSummary,
      targetUrl: parsedTarget.toString(),
      cta,
      stagedAt: new Date().toISOString(),
    };
    ensureLoadedFromDisk();
    pushBounded(stagedCampaignsByScope, scope, draft);
    persistStagingToDisk();

    return asResult(JSON.stringify({ status: "staged", draft }, null, 2));
  }

  return failure(
    `${toolName} is not a Commerce & Marketing tool. Refresh the stored tool list.`,
  );
}
